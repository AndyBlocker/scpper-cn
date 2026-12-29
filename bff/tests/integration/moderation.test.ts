import express from 'express';
import { Client, type Pool } from 'pg';
import type { RedisClientType } from 'redis';
import request from 'supertest';
import { moderationRouter } from '../../src/web/routes/moderation';
import { forumsRouter } from '../../src/web/routes/forums';
import { referencesRouter } from '../../src/web/routes/references';
import { tagsRouter } from '../../src/web/routes/tags';
import { pagesRouter } from '../../src/web/routes/pages';
import { searchRouter } from '../../src/web/routes/search';
import { usersRouter } from '../../src/web/routes/users';
import { extendStatsRouter, statsRouter } from '../../src/web/routes/stats';
import { contentVisibility } from '../../src/web/utils/contentVisibility';

// Run only against a dedicated empty schema with the migration and PGroonga.
// No DATABASE_URL fallback. The rows, including audit entries, are rolled back.
const url = process.env.MODERATION_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('content moderation on PostgreSQL', () => {
  let connected = false;
  const client = new Client({ connectionString: url });
  // Regex handlers own a transaction. Nest that work under a savepoint to
  // exercise their real queries without committing the surrounding fixture.
  const pool = {
    query: client.query.bind(client),
    connect: async () => ({
      query: (sql: string, params?: unknown[]) => {
        if (sql === 'BEGIN') return client.query('SAVEPOINT regex_search');
        if (sql === 'COMMIT') return client.query('RELEASE SAVEPOINT regex_search');
        if (sql === 'ROLLBACK') return client.query('ROLLBACK TO SAVEPOINT regex_search');
        return client.query(sql, params);
      },
      release: () => {}
    })
  } as unknown as Pool;
  const app = express();
  const fetch = global.fetch;
  const cache = new Map<string, string>();
  const redis = { get: async (k: string) => cache.get(k), set: async (k: string, v: string) => cache.set(k, v) } as unknown as RedisClientType;
  const admin = '/admin/moderation';
  const page = { type: 'PAGE', pageWikidotId: 11001, reason: 'test' };
  const user = { type: 'USER_REVISION', userWikidotId: 22001, reason: 'test' };
  const revision = { type: 'REVISION', pageWikidotId: 11002, revisionWikidotId: 33002, reason: 'test' };
  const post = (path: string, body = {}) => request(app).post(admin + path).send(body);
  const get = (path: string) => request(app).get(path);
  const revoke = (id: number) => post('/' + id + '/revoke').expect(200);

  beforeAll(async () => {
    if (new URL(url!).pathname !== '/scpper_moderation_test') throw new Error('Requires scpper_moderation_test');
    await client.connect();
    connected = true;
    await client.query('BEGIN');
    await client.query(`
      INSERT INTO "Page" (id,"wikidotId",url,"currentUrl","isDeleted","firstPublishedAt","updatedAt") VALUES
       (11,11001,'fixture-hide','http://example.invalid/fixture-hide',true,now(),now()),
       (12,11002,'fixture-keep','http://example.invalid/fixture-keep',false,now(),now()),
       (13,11003,'fixture-ok','http://example.invalid/fixture-ok',false,now(),now());
      INSERT INTO "PageVersion" (id,"pageId","wikidotId",title,tags,source,search_text,"validFrom","validTo","isDeleted","updatedAt") VALUES
       (101,11,11001,'Fixture · 已删除的测试页','{test}','hidden-only','fixture hidden-only',now()-interval '2 days',now()-interval '1 day',false,now()),
       (102,11,null,'Fixture · 已删除的测试页','{}','hidden-only','fixture hidden-only',now()-interval '1 day',null,true,now()),
       (103,12,11002,'Fixture · 历史版本','{test}','old','fixture old',now()-interval '2 days',now()-interval '1 day',false,now()),
       (104,12,11002,'Fixture · 正常文章','{test}','current','fixture current',now()-interval '1 day',null,false,now()),
       (105,13,11003,'Fixture · 第二篇文章','{test}','second','fixture second',now(),null,false,now());
      UPDATE "PageVersion" SET rating = 20 WHERE id IN (101, 104, 105);
      INSERT INTO "User" (id, "wikidotId","displayName","firstActivityDetails") VALUES
       (21,22001,'测试编辑','Created revision #33001'),(22,22002,'正常作者',null);
      INSERT INTO "Revision" (id,"pageVersionId","wikidotId",timestamp,type,comment,"userId") VALUES
       (201,101,33001,now()-interval '3 days','PAGE_CREATED','hidden-only',21),
       (202,103,33002,now()-interval '2 days','SOURCE_CHANGED','private edit',21),
       (203,104,33002,now()-interval '2 days','SOURCE_CHANGED','private edit',21),
       (204,104,33003,now()-interval '1 day','SOURCE_CHANGED','visible edit',22),
       (205,104,33004,now(),'TAGS_CHANGED','private tags',21);
      INSERT INTO "SourceVersion" (id,"pageVersionId","revisionId","revisionNumber",source,"isLatest","updatedAt") VALUES
       (401,103,202,33002,'old',true,now()), (402,104,203,33002,'private source',false,now()), (403,104,204,33003,'current',true,now());
    `);
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, id: 'operator' }) });
    app.use(express.json());
    app.use(admin, moderationRouter(pool, 'http://auth.invalid'));
    app.use(contentVisibility(pool));
    app.use('/forums', forumsRouter(pool, redis));
    app.use('/references', referencesRouter(pool, redis));
    app.use('/tags', tagsRouter(pool, redis));
    app.use('/pages', pagesRouter(pool, redis));
    app.use('/search', searchRouter(pool, redis));
    app.use('/users', usersRouter(pool, redis));
    app.use('/stats', extendStatsRouter(pool, redis));
    app.use('/stats', statsRouter(pool, redis));
  });

  afterAll(async () => {
    global.fetch = fetch;
    if (connected) {
      try { await client.query('ROLLBACK'); } finally { await client.end(); }
    }
  });

  test('deleted snapshots, PGroonga, regex, lists, totals, source and cached results', async () => {
    const query = '/search/pages?query=fixture&deletedFilter=any';
    expect((await get(query).expect(200)).body.total).toBe(3);
    await get('/pages/by-id?wikidotId=11001').expect(200);
    const { body } = await post('', page).expect(201);
    await post('', page).expect(409);
    expect((await get(query).expect(200)).body.total).toBe(2);
    for (const path of [query, query + '&isRegex=true', '/search/pages?deletedFilter=only',
      '/search/all?query=fixture&deletedFilter=any', '/pages', '/pages/random']) {
      const response = await get(path).expect(200);
      expect(response.text).not.toMatch(/11001|hidden-only|fixture-hide/);
    }
    expect((await get('/search/pages?deletedFilter=only')).body.total).toBe(0);
    expect((await get('/search/all?query=fixture')).body.meta.counts.pages).toBe(2);
    for (const path of ['by-id?wikidotId=11001', 'by-url?url=http://example.invalid/fixture-hide',
      'latest-source?wikidotId=11001', '11001/source', '11001/versions', '11001/versions/101/source',
      '11001/revisions?includeSource=true', '11001/preview', '11001/text-content']) {
      await get('/pages/' + path).expect(404);
    }
    await revoke(body.id);
    expect((await get(query).expect(200)).body.total).toBe(3);
    await get('/pages/by-id?wikidotId=11001').expect(200);
    await post('/' + body.id + '/revoke').expect(404);
  });

  test('overlapping rules, revision snapshots, user activity, counts and history', async () => {
    await post('/preview', { ...revision, pageWikidotId: 11003 }).expect(404);
    expect((await post('/preview', user).expect(200)).body).toMatchObject({ pages: 2, revisions: 3 });
    expect((await get('/users/22001/revisions')).body.total).toBe(2);
    expect((await get('/users/by-wikidot-id?wikidotId=22001')).body.lastActivityComment).toBe('private tags');
    expect((await get('/users/21').expect(200)).body.firstActivityDetails).toBe('Created revision #33001');
    const single = (await post('', revision).expect(201)).body;
    expect((await get('/users/21').expect(200)).body.firstActivityDetails).toBeNull();
    for (const scope of ['latest', 'all']) {
      const path = '/pages/11002/revisions';
      const rows = (await get(path + '?includeSource=true&scope=' + scope).expect(200)).body;
      expect(rows).toHaveLength(2);
      expect(JSON.stringify(rows)).not.toMatch(/private source|private edit/);
      expect((await get(path + '/count?scope=' + scope)).body.total).toBe(rows.length);
    }
    await get('/pages/11002/revisions/203/source').expect(404);
    await get('/pages/11002/versions/103/source').expect(404);
    const all = (await post('', user).expect(201)).body;
    await revoke(single.id);
    expect((await get('/users/22001/revisions')).body).toMatchObject({ total: 0, items: [] });
    const profile = (await get('/users/by-wikidot-id?wikidotId=22001').expect(200)).body;
    expect(profile).toMatchObject({ firstActivityAt: null, lastActivityAt: null, firstActivityDetails: null });
    expect(profile.lastActivityComment).toBeUndefined();
    expect((await get('/stats/users/21/daily').expect(200)).body).toHaveLength(0);
    const visible = (await get('/pages/11002/revisions?scope=latest').expect(200)).body;
    expect(visible.map((r: { comment: string }) => r.comment)).toEqual(['visible edit']);
    expect((await get('/pages/11002/source').expect(200)).body.source).toBe('current');
    await revoke(all.id);
    expect((await get('/users/21').expect(200)).body.firstActivityDetails).toBe('Created revision #33001');
    expect((await get('/users/22001/revisions')).body.total).toBe(2);
    expect((await get(admin + '?state=revoked&targetId=22001')).body.items[0]).toMatchObject({ revokedBy: 'operator' });
    expect((await client.query('SELECT COUNT(*)::int AS n FROM "Revision"')).rows[0].n).toBe(5);
  });

  test('profiles are undiscoverable but articles, votes, replies and their positions survive', async () => {
    await client.query('SAVEPOINT profile_rule');
    try {
      await client.query(`
        UPDATE "User" SET username = 'private_editor' WHERE id = 21;
        INSERT INTO "Attribution" ("pageVerId", "userId", type) VALUES (104, 21, 'AUTHOR');
        INSERT INTO "Vote" ("pageVersionId", "userId", direction, timestamp) VALUES (104, 21, 1, now());
        INSERT INTO "ForumCategory" (id,title,"updatedAt") VALUES (51,'fixture',now());
        INSERT INTO "ForumThread" (id,"categoryId",title,"createdByName","createdByWikidotId","updatedFieldAt")
          VALUES (52,51,'retained title','old name',22001,now());
        INSERT INTO "ForumPost" (id,"threadId","parentId","createdByName","createdByWikidotId","textHtml","createdAt")
          VALUES (53,52,NULL,'old name',22001,'retained post',now()),(54,52,53,'正常作者',22002,'other reply',now());
        INSERT INTO "ForumInteractionAlert" ("recipientUserId",type,"postId","threadId","actorWikidotId","actorName")
          VALUES (22,'DIRECT_REPLY',53,52,22001,'old name');
      `);
      const profileRule = { ...user, type: 'USER_PROFILE' };
      const preview = await post('/preview', profileRule).expect(200);
      expect(preview.body).toMatchObject({ label: '测试编辑', pages: 1, posts: 1, threads: 1 });
      const byId = '/users/by-wikidot-id?wikidotId=22001';
      const search = '/search/users?query=private_editor';
      await get(byId).expect(200);
      expect((await get(search).expect(200)).body.total).toBe(1);
      expect((await get('/forums/threads/52')).text).toContain('old name');
      const hidden = (await post('', profileRule).expect(201)).body;
      await post('', profileRule).expect(409);
      for (const url of [byId, '/users/21', '/users/22001/stats', '/users/22001/votes',
        '/forums/users/22001/posts', '/stats/users/21/daily', '/users/22001/relations/users']) {
        await get(url).expect(404);
      }
      await get('/users/22').expect(200);
      for (const url of [search, search + '&isRegex=true']) {
        expect((await get(url).expect(200)).body).toEqual({ total: 0, results: [] });
      }
      expect((await get('/search/all?query=private_editor').expect(200)).body.meta.counts.users).toBe(0);
      for (const url of ['/pages/11002/attributions', '/pages/11002/votes/fuzzy', '/forums/threads/52']) {
        const response = await get(url).expect(200);
        expect(response.text).toContain('[用户已隐藏]');
        expect(response.text).not.toMatch(/22001|old name|测试编辑|private_editor/);
      }
      const stats = (await get('/forums/stats').expect(200)).body;
      expect(stats.postsCount).toBe(2);
      expect(stats.topPosters.map((row: { wikidotId: number }) => row.wikidotId)).toEqual([22002]);
      const thread = (await get('/forums/threads/52')).body;
      expect(thread.thread).toMatchObject({ title: 'retained title', createdByWikidotId: null });
      expect(thread.posts[0]).toMatchObject({ floor: 1, textHtml: 'retained post', authorExists: false, isHidden: false });
      expect(thread.posts[1]).toMatchObject({ floor: 2, textHtml: 'other reply', parentCreatedByName: '[用户已隐藏]' });
      expect((await client.query('SELECT id FROM "PublicForumInteractionAlert" WHERE "postId" = 53')).rowCount).toBe(0);
      expect((await client.query('SELECT id FROM "PublicRevision" WHERE id = 203')).rowCount).toBe(1);
      const edits = (await post('', user).expect(201)).body;
      await revoke(hidden.id);
      expect((await get(byId).expect(200)).body.displayName).toBe('测试编辑');
      expect((await get('/users/22001/revisions').expect(200)).body.total).toBe(0);
      expect((await get('/forums/threads/52')).text).toContain('old name');
      await revoke(edits.id);
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT profile_rule');
    }
  });

  test('unlinked and moved historical bodies stay hidden until the edit is restored', async () => {
    await client.query('SAVEPOINT rollover');
    try {
      await client.query(`
        UPDATE "SourceVersion" SET "revisionId" = NULL, "revisionNumber" = NULL WHERE id = 401;
        INSERT INTO "PageVersion" (id,"pageId","wikidotId",title,source,"validFrom","validTo","updatedAt")
        VALUES (106,12,11002,'before rollover','private source',now()-interval '4 days',now()-interval '3 days',now());
      `);
      const rule = (await post('', revision).expect(201)).body;
      expect((await client.query('SELECT id FROM "PublicSourceVersion" ORDER BY id')).rows).toEqual([{ id: 403 }]);
      await get('/pages/11002/versions/103/source').expect(404);
      await get('/pages/11002/versions/106/source').expect(404);
      await get('/pages/11002/versions/104/source').expect(200);
      await client.query('UPDATE "SourceVersion" SET "pageVersionId" = 104, "isLatest" = false WHERE id = 401');
      await get('/pages/11002/versions/103/source').expect(404);
      const list = await get('/pages/11002/versions?includeSource=true').expect(200);
      expect(list.text).not.toMatch(/private source|"old"/);
      expect(list.text).toContain('current');
      await revoke(rule.id);
      await get('/pages/11002/versions/103/source').expect(200);
      await get('/pages/11002/versions/106/source').expect(200);
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT rollover');
    }
  });

  test('a moderated live page still occupies its series number', async () => {
    await client.query('SAVEPOINT occupancy');
    try {
      await client.query(`
        UPDATE "Page" SET "currentUrl" = 'https://example.invalid/scp-cn-123' WHERE id = 13;
        UPDATE "PageVersion" SET tags = ARRAY['原创'] WHERE id = 105;
      `);
      await post('', { ...page, pageWikidotId: 11003 }).expect(201);
      const { body } = await get('/stats/series/availability').expect(200);
      expect(body[0].freeNumbers).not.toContain(123);
      expect(body[0].freeNumbers).toContain(124);
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT occupancy');
    }
  });

  test('unlinked discussions and old reference aliases respect a new public owner', async () => {
    await client.query('SAVEPOINT aliases');
    try {
      await client.query(`
        UPDATE "Page" SET "urlHistory" = ARRAY['https://example.invalid/Old-Slug/#top', 'http://example.invalid/fixture-ok/'] WHERE id = 11;
        UPDATE "Page" SET "currentUrl" = 'https://example.invalid/fixture-ok' WHERE id = 13;
        INSERT INTO "PageReference" ("pageVersionId","linkType","targetPath","updatedAt")
        VALUES (104,'link','/OLD-slug/',now()), (104,'link','fixture-ok',now());
        INSERT INTO "ForumCategory" (id,title,"updatedAt") VALUES (675245,'Discussions',now());
        INSERT INTO "ForumThread" (id,"categoryId",title,"updatedFieldAt")
        VALUES (45,675245,' Old-Slug ',now()), (46,675245,'fixture-ok',now());
      `);
      const rule = (await post('', page).expect(201)).body;
      await get('/forums/threads/45').expect(404);
      await get('/forums/threads/46').expect(200);
      const refs = (await get('/pages/11002/references').expect(200)).body.references;
      expect(refs.map((r: { targetPath: string }) => r.targetPath)).toEqual(['fixture-ok']);
      await revoke(rule.id);
      await get('/forums/threads/45').expect(200);
      expect((await get('/pages/11002/references').expect(200)).body.references).toHaveLength(2);
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT aliases');
    }
  });

  test('page rules cover linked discussions, graph edges, tag samples and existing notifications', async () => {
    await client.query(`
      INSERT INTO "ForumCategory" (id, title, "updatedAt") VALUES (41, 'Test', now());
      INSERT INTO "ForumThread" (id, "categoryId", title, "pageId", "updatedFieldAt") VALUES (42, 41, 'fixture-hide', 11, now());
      INSERT INTO "ForumPost" (id, "threadId", title) VALUES (43, 42, 'fixture-hide');
      INSERT INTO "ForumInteractionAlert" ("recipientUserId", type, "postId", "threadId") VALUES (22, 'DIRECT_REPLY', 43, 42);
      INSERT INTO "TagValidationCache" (tag, "samplePages") VALUES ('fixture', ARRAY['11001','11002']);
      INSERT INTO "PageReferenceGraphSnapshot" (label, stats) VALUES ('fixture',
        '{"topInbound":[{"wikidotId":11001,"title":"fixture-hide"}],"graph":{"nodes":[{"wikidotId":11001},{"wikidotId":11002}],"edges":[{"source":11002,"target":11001}]}}');
    `);
    await get('/forums/threads/42').expect(200);
    const active = (await post('', page).expect(201)).body;
    await get('/forums/threads/42').expect(404);
    const graph = (await get('/references/graph').expect(200)).body.data;
    expect(graph).toMatchObject({ topInbound: [], graph: { nodeCount: 1, edgeCount: 0, edges: [] } });
    expect((await get('/tags/definitions/invalid').expect(200)).body.invalidTags[0].samplePages).toEqual(['11002']);
    expect((await client.query('SELECT id FROM "PublicForumInteractionAlert"')).rowCount).toBe(0);
    await revoke(active.id);
    await get('/forums/threads/42').expect(200);
    expect((await client.query('SELECT id FROM "PublicForumInteractionAlert"')).rowCount).toBe(1);
  });

  test('standalone threads are reviewed and revoked individually, never by author wildcard', async () => {
    await client.query(`
      INSERT INTO "ForumCategory" (id, title, "threadsCount", "postsCount", "updatedAt") VALUES (61, 'Review', 3, 1, now());
      INSERT INTO "ForumThread" (id, "categoryId", title, "createdByWikidotId", "postCount", "updatedFieldAt") VALUES
        (62, 61, 'moderatedthread', 22001, 1, now()),
        (63, 61, 'emptythread', 22001, 0, now()),
        (64, 61, 'unrelated', 22002, 0, now());
      INSERT INTO "ForumPost" (id, "threadId", "createdByWikidotId", title) VALUES (65, 62, 22002, 'reply');
      INSERT INTO "ForumInteractionAlert" ("recipientUserId", type, "postId", "threadId") VALUES (22, 'DIRECT_REPLY', 65, 62);
    `);
    const path = '/forums/categories/61/threads';
    const category = async () => (await get('/forums/categories').expect(200)).body.find((c: { id: number }) => c.id === 61);
    const apply = (threadIds: number[]) => post('/forum/apply', { authorId: 22001, threadIds, reason: 'test' });
    await get('/forums/threads/62').expect(200);
    expect((await get(path)).body.total).toBe(3);
    expect(await category()).toMatchObject({ threadsCount: 3, postsCount: 1 });
    const preview = (await post('/forum/preview', { authorId: 22001 }).expect(200)).body;
    expect(preview.total).toBe(2);
    expect(preview.items).toContainEqual(expect.objectContaining({ id: 62, linked: false, posts: 1, others: 1 }));
    expect(preview.items).toContainEqual(expect.objectContaining({ id: 63, posts: 0, others: 0 }));
    await apply([62,64]).expect(409);
    await apply([62,62]).expect(400);
    expect((await get('/forums/search?q=moderatedthread')).body.total).toBe(1);
    const { items } = (await apply([62,63]).expect(201)).body;
    expect(items).toHaveLength(2);
    await apply([62,63]).expect(409);
    const matching = (await get(admin + '?type=FORUM_THREAD&targetId=62')).body;
    expect(matching.total).toBe(1);
    expect(matching.items[0]).toMatchObject({ type: 'FORUM_THREAD', forumThreadId: 62 });
    expect((await post('/forum/preview', { threadId: 62 })).body.items[0].hidden).toBe(true);
    await get('/forums/threads/62').expect(404);
    await get('/forums/threads/64').expect(200);
    expect((await get(path)).body.total).toBe(1);
    expect(await category()).toMatchObject({ threadsCount: 1, postsCount: 0 });
    expect((await get('/forums/search?q=moderatedthread')).body.total).toBe(0);
    expect((await client.query('SELECT id FROM "PublicForumInteractionAlert" WHERE "threadId"=62')).rowCount).toBe(0);
    await client.query(`INSERT INTO "ForumThread" (id, "categoryId", title, "createdByWikidotId", "updatedFieldAt")
      VALUES (66, 61, 'new', 22001, now())`);
    await get('/forums/threads/66').expect(200);
    await revoke(matching.items[0].id);
    await get('/forums/threads/62').expect(200);
    await get('/forums/threads/63').expect(404);
    await revoke(items.find((item: { forumThreadId: number }) => item.forumThreadId === 63).id);
    expect((await get(path)).body.total).toBe(4);
  });

  test('a single hidden reply keeps its floor but cannot leak into discovery or cross-page replies', async () => {
    await client.query(`
      INSERT INTO "ForumCategory" (id, title, "updatedAt") VALUES (71, 'Test', now());
      INSERT INTO "ForumThread" (id, "categoryId", title, "postCount", "updatedFieldAt")
        VALUES (72, 71, 'moderation-test', 3, now());
      INSERT INTO "ForumPost" (id, "threadId", "parentId", title, "textHtml", "createdByName", "createdByWikidotId", "createdAt")
        VALUES (73, 72, NULL, 'start', 'root', 'Root', 22002, now()),
               (74, 72, 73, 'secret-title', '<p>hiddenphrase</p>', 'secret-author', 22001, now()),
               (75, 72, 74, 'follow-up', 'safe', 'Child', 22002, now());
      INSERT INTO "ForumInteractionAlert" ("recipientUserId", type, "postId", "parentPostId", "threadId", "postExcerpt")
        VALUES (22, 'DIRECT_REPLY', 74, 73, 72, 'hiddenphrase'), (21, 'DIRECT_REPLY', 75, 74, 72, 'safe');
    `);
    const target = { type: 'FORUM_POST', forumPostId: 74, reason: 'reviewed' };
    const thread = '/forums/threads/72';
    const locate = '/forums/posts/75/locate?limit=1';
    const searches = ['/forums/search?q=hiddenphrase', '/search/forums?query=hiddenphrase'];
    await post('/preview', { ...target, forumPostId: 9999 }).expect(404);
    expect((await post('/preview', target).expect(200)).body).toMatchObject({
      postId: 74, threadId: 72, author: 'secret-author', replies: 1, hidden: false
    });
    expect((await get(thread)).body.posts[2].parentCreatedByName).toBe('secret-author');
    expect((await get(locate)).body.page).toBe(3);
    for (const path of searches) expect((await get(path).expect(200)).body.total).toBe(1);
    const before = (await get('/forums/users/22001/posts')).body.total;
    const active = (await post('', target).expect(201)).body;
    await post('', target).expect(409);
    expect((await get(admin + '?type=FORUM_POST&targetId=74')).body.items).toHaveLength(1);
    const result = (await get(thread).expect(200)).body;
    expect(result.total).toBe(3);
    expect(result.posts[1]).toMatchObject({ id: 74, floor: 2, isHidden: true, sourcePostUrl: null,
      sourceThreadUrl: null, title: null, textHtml: null, authorDisplayName: null, createdByWikidotId: null });
    expect(JSON.stringify(result)).not.toMatch(/secret-|hiddenphrase/);
    expect((await get(thread + '?limit=1&page=3')).body.posts[0]).toMatchObject({
      id: 75, floor: 3, parentId: 74, parentFloor: 2, parentCreatedByName: null, textHtml: 'safe'
    });
    await get('/forums/posts/74/locate').expect(404);
    expect((await get(locate)).body.page).toBe(3);
    expect((await get(locate + '&order=desc')).body.page).toBe(1);
    for (const path of searches) expect((await get(path)).body.total).toBe(0);
    expect((await get('/forums/users/22001/posts')).body.total).toBe(before - 1);
    expect((await get('/forums/recent-posts')).text).not.toContain('hiddenphrase');
    const alerts = () => client.query('SELECT id FROM "PublicForumInteractionAlert" WHERE "threadId"=72');
    expect((await alerts()).rowCount).toBe(0);
    const sibling = (await post('', { ...target, forumPostId: 73 }).expect(201)).body;
    const whole = (await post('/forum/apply', { threadIds: [72], reason: 'reviewed' }).expect(201)).body.items[0];
    await revoke(sibling.id);
    await get(thread).expect(404);
    await revoke(whole.id);
    expect((await get(thread)).body.posts.map((p: { isHidden: boolean }) => p.isHidden)).toEqual([false, true, false]);
    await revoke(active.id);
    expect((await get(thread)).body.posts[1].textHtml).toBe('<p>hiddenphrase</p>');
    expect((await alerts()).rowCount).toBe(2);
  });

  test('user rules apply to future imports and hide old activity alerts while preserving attribution', async () => {
    await client.query(`
      INSERT INTO "UserFollow" (id, "followerId", "targetUserId") VALUES (51, 22, 21);
      INSERT INTO "UserActivityAlert" ("followId", "followerId", "targetUserId", "pageId", type, "revisionId")
        VALUES (51,22,21,12,'REVISION',203), (51,22,21,12,'ATTRIBUTION',NULL);
    `);
    const active = (await post('', user).expect(201)).body;
    await client.query(`
      INSERT INTO "Revision" (id,"pageVersionId","wikidotId",timestamp,type,comment,"userId")
        VALUES (206,105,33005,now(),'SOURCE_CHANGED','later edit',21);
      INSERT INTO "SourceVersion" (id,"pageVersionId","revisionNumber",source,"isLatest","updatedAt")
        VALUES (404,105,33005,'legacy edit',true,now());
    `);
    expect((await get('/pages/11003/revisions/count').expect(200)).body.total).toBe(0);
    expect((await client.query('SELECT type FROM "PublicUserActivityAlert"')).rows).toEqual([{ type: 'ATTRIBUTION' }]);
    expect((await client.query('SELECT id FROM "PublicSourceVersion" WHERE id=404')).rowCount).toBe(0);
    await revoke(active.id);
    expect((await get('/pages/11003/revisions/count').expect(200)).body.total).toBe(1);
    expect((await client.query('SELECT id FROM "PublicUserActivityAlert"')).rowCount).toBe(2);
  });
});
