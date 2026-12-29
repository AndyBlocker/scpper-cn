import express from 'express';
import { publicAnnualData } from '../src/web/routes/annual-summary';
import request from 'supertest';
import type { Pool } from 'pg';
import { moderationRouter } from '../src/web/routes/moderation';
import { contentVisibility } from '../src/web/utils/contentVisibility';
import { createCache } from '../src/web/utils/cache';
import { parseTarget } from '../src/web/utils/moderation';

describe('moderation access and input validation', () => {
  const query = jest.fn();
  const app = express().use(express.json()).use('/admin/moderation', moderationRouter({ query } as unknown as Pool, 'http://auth.invalid'));
  const originalFetch = global.fetch;
  const session = (status: number, id?: string) => {
    global.fetch = jest.fn().mockResolvedValue({ status, ok: status === 200, json: async () => ({ ok: true, id }) });
  };
  afterEach(() => { global.fetch = originalFetch; query.mockReset(); });

  test.each([401, 403, 409, 500])('rejects failed admin checks (%s) before DB access', async (status) => {
    session(status);
    for (const path of ['', '/preview', '/forum/preview', '/forum/apply', '/12/revoke']) {
      await request(app).post('/admin/moderation' + path).send({}).expect(status === 500 ? 503 : status);
    }
    await request(app).get('/admin/moderation').expect(status === 500 ? 503 : status);
    expect(query).not.toHaveBeenCalled();
  });

  test('requires an unambiguous lookup and a bounded, explicit thread selection', async () => {
    session(200, 'operator');
    for (const body of [{}, { threadId: 1, authorId: 1 }, { threadId: -1 }, { authorId: 1, offset: -1 }]) {
      await request(app).post('/admin/moderation/forum/preview').send(body).expect(400);
    }
    for (const threadIds of [[], [1, 1], [0], ['1'], Array.from({ length: 51 }, (_, i) => i + 1)]) {
      await request(app).post('/admin/moderation/forum/apply').send({ threadIds, reason: 'test' }).expect(400);
    }
    expect(query).not.toHaveBeenCalled();
  });

  test('forwards identity safeguards and records only the verified operator', async () => {
    session(200, 'operator');
    query.mockResolvedValueOnce({ rows: [{ pages: 1 }] }).mockResolvedValueOnce({ rows: [{ id: 3 }] });
    const response = await request(app).post('/admin/moderation')
      .set('cookie', 'session=valid').set('x-scpper-expected-user-id', 'operator')
      .send({ type: 'PAGE', pageWikidotId: 7, reason: ' reviewed ', createdBy: 'spoofed' }).expect(201);
    expect(response.headers['cache-control']).toContain('no-store');
    const options = (global.fetch as jest.Mock).mock.calls[0][1];
    expect(options.headers.get('cookie')).toBe('session=valid');
    expect(options.headers.get('x-scpper-expected-user-id')).toBe('operator');
    expect(query.mock.calls[1][1]).toEqual(['PAGE', 7, null, null, null, 'reviewed', 'operator']);
  });

  test('malformed sessions and non-JSON writes fail closed', async () => {
    session(200);
    await request(app).get('/admin/moderation').expect(503);
    session(200, 'operator');
    await request(app).post('/admin/moderation/1/revoke').type('form').send({ id: 1 }).expect(415);
    expect(query).not.toHaveBeenCalled();
  });

  test.each([
    { type: 'USER_REVISION', userWikidotId: 0 },
    { type: 'PAGE', pageWikidotId: 2147483648 },
    { type: 'PAGE', pageWikidotId: 7, userWikidotId: 8 },
    { type: 'REVISION', revisionWikidotId: 7 },
    { type: 'REVISION', pageWikidotId: 7, revisionWikidotId: '3' },
    { type: 'FORUM_POST', forumPostId: 0 },
    { type: 'FORUM_POST', forumPostId: 4, forumThreadId: 3 },
    { type: 'FORUM_POST', forumPostId: 4, pageWikidotId: 1 },
    { type: 'PAGE', pageWikidotId: 1, forumPostId: 4 },
    { type: 'USER', userWikidotId: 7 }
  ])('rejects an ambiguous or invalid target %j', input => expect(parseTarget(input)).toBeNull());
});

test('cache epochs isolate previously cached responses and block direct page subresources', async () => {
  let epoch = 0;
  const pool = { query: async () => ({ rows: [{ epoch: String(epoch), hidden: epoch === 1 ? [12] : [] }] }) } as unknown as Pool;
  const app = express().use(contentVisibility(pool));
  const cache = createCache(null, 'moderation-test', { isolatedMemory: true });
  const loader = jest.fn(async () => ({ epoch }));
  app.get('/search/pages', async (_req, res) => res.json(await cache.remember('same', 3600, loader)));
  for (epoch = 0; epoch <= 2; epoch++) {
    await request(app).get('/search/pages').expect(200, { epoch });
    await request(app).get('/search/pages').expect(200, { epoch });
    if (epoch === 1) await request(app).get('/pages/12/versions/3/source').expect(404, { error: 'not_found' });
  }
  expect(loader).toHaveBeenCalledTimes(3);
});

test('annual snapshots distinguish people, credits, and works with the same numeric ID', () => {
  const report = { authors: ['old', 'normal'], top: [
    { wid: 12, name: 'old', n: 3 }, { wid: 12, title: 'retained', authorDisplayName: 'old' },
    { wikidotId: 12, displayName: 'old', userName: 'nickname', avatarUrl: '/avatar/12' },
    { wikidotId: 24, displayName: 'normal' }
  ] };
  const raw = JSON.stringify(report);
  expect(publicAnnualData(raw, new Set())).toBe(raw);
  const data = JSON.parse(publicAnnualData(raw, new Set([12]), new Set(['new nickname'])));
  expect(data.authors).toEqual(['[用户已隐藏]', 'normal']);
  expect(data.top[0]).toEqual({ wid: null, name: '[用户已隐藏]', n: 3 });
  expect(data.top[1]).toEqual({ wid: 12, title: 'retained', authorDisplayName: '[用户已隐藏]' });
  expect(data.top[2]).toMatchObject({ wikidotId: null, userName: null, avatarUrl: null, displayName: '[用户已隐藏]' });
  expect(data.top[3]).toEqual(report.top[3]);
});
