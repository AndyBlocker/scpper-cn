import { Router } from 'express';
import type { Pool } from 'pg';
import type { RedisClientType } from 'redis';
import { extractPreviewCandidates, pickPreview, toPreviewPick, extractExcerptFallback } from '../utils/preview.js';
import { createCache } from '../utils/cache.js';
import { getReadPoolSync } from '../utils/dbPool.js';
import { USER_PAGE_ATTRIBUTION_JOIN } from '../utils/userPageAttribution.js';

export function usersRouter(pool: Pool, redis: RedisClientType | null) {
  const router = Router();
  const cache = createCache(redis);

  // 读写分离：users 全部是读操作，使用从库
  const readPool = getReadPoolSync(pool);

  // GET /users/by-rank?category=overall|scp|story|goi|translation|wanderers|art|forum
  router.get('/by-rank', async (req, res, next) => {
    try {
      const { limit = '20', offset = '0', category = 'overall', sortBy = 'rank', sortDir } = req.query as Record<string, string>;

      // Forum ranking: separate query path
      if (category === 'forum') {
        const limitInt = Math.max(1, Math.min(parseInt(limit, 10) || 20, 100));
        const offsetInt = Math.max(0, parseInt(offset, 10) || 0);
        const sort = (sortBy || 'count').toLowerCase();
        const dir = (sortDir && sortDir.toLowerCase() === 'asc') ? 'ASC' : 'DESC';
        const orderExpr = sort === 'name' ? 'u."displayName"' : '"postCount"';

        const listSql = `
          SELECT
            u.id,
            u."displayName",
            u."wikidotId",
            COUNT(fp.id)::int AS "postCount",
            COUNT(fp.id)::int AS "catCount",
            COUNT(fp.id)::int AS rating
          FROM "PublicForumPost" fp
          JOIN "PublicForumThread" ft ON ft.id = fp."threadId"
          JOIN "PublicUser" u ON u."wikidotId" = fp."createdByWikidotId"
          WHERE fp."isDeleted" = false
            AND ft."isDeleted" = false
            AND fp."createdByWikidotId" IS NOT NULL
            AND fp."createdByType" = 'user'
          GROUP BY u.id, u."displayName", u."wikidotId"
          HAVING COUNT(fp.id) > 0
          ORDER BY ${orderExpr} ${dir}
          LIMIT $1::int OFFSET $2::int
        `;
        const countSql = `
          SELECT COUNT(*)::int AS total FROM (
            SELECT fp."createdByWikidotId"
            FROM "PublicForumPost" fp
            JOIN "PublicForumThread" ft ON ft.id = fp."threadId"
            WHERE fp."isDeleted" = false
              AND ft."isDeleted" = false
              AND fp."createdByWikidotId" IS NOT NULL
              AND fp."createdByType" = 'user'
            GROUP BY fp."createdByWikidotId"
            HAVING COUNT(fp.id) > 0
          ) t
        `;
        const [{ rows: list }, { rows: countRows }] = await Promise.all([
          readPool.query(listSql, [limitInt, offsetInt]),
          readPool.query(countSql)
        ]);
        const total = (countRows[0]?.total as number) || 0;
        return res.json({ total, items: list });
      }

      const categoryMap: Record<string, { rank: string; rating: string }> = {
        // 注意：overall.rating 此处不再作为“总分”，真实返回列会在 SQL 中覆盖为 totalRating
        // 保持为 overallRating 仅用于其它派生表达式的占位，避免破坏既有分支
        overall: { rank: 'overallRank', rating: 'overallRating' },
        scp: { rank: 'scpRank', rating: 'scpRating' },
        story: { rank: 'storyRank', rating: 'storyRating' },
        goi: { rank: 'goiRank', rating: 'goiRating' },
        translation: { rank: 'translationRank', rating: 'translationRating' },
        wanderers: { rank: 'wanderersRank', rating: 'wanderersRating' },
        art: { rank: 'artRank', rating: 'artRating' },
      };
      const fields = categoryMap[category] || categoryMap.overall;
      const countField = fields.rank === 'overallRank'
        ? 'pageCount'
        : fields.rank === 'scpRank' ? 'scpPageCount'
        : fields.rank === 'storyRank' ? 'storyPageCount'
        : fields.rank === 'goiRank' ? 'goiPageCount'
        : fields.rank === 'translationRank' ? 'translationPageCount'
        : fields.rank === 'wanderersRank' ? 'wanderersPageCount'
        : fields.rank === 'artRank' ? 'artPageCount'
        : 'pageCount';

      // Determine ORDER BY clause safely via whitelist
      const sort = (sortBy || 'rank').toLowerCase();
      const dir = (sortDir && sortDir.toLowerCase() === 'desc') ? 'DESC' : (sort === 'rank' ? 'ASC' : 'DESC');
      const orderMapping: Record<string, string> = {
        rank: 'rank',
        rating: 'rating',
        count: '"catCount"',
        mean: '"catMean"',
        up: '"totalUp"',
        down: '"totalDown"',
        name: 'u."displayName"'
      };
      const orderExpr = orderMapping[sort] || 'rank';

      const isOverall = fields.rank === 'overallRank';
      const listSql = `
        SELECT 
          u.id, 
          u."displayName", 
          u."wikidotId", 
          us."${fields.rank}" AS rank, 
          ${isOverall ? 'us."totalRating"' : `us."${fields.rating}"`} AS rating,
          us."pageCount" AS "pageCount",
          us."totalRating" AS "totalRating",
          ${isOverall
            ? 'COALESCE(us."overallRating", 0)::float'
            : `CASE WHEN COALESCE(us."${countField}", 0) > 0 THEN (COALESCE(us."${fields.rating}", 0))::float / NULLIF(us."${countField}", 0)::float ELSE 0::float END`
          } AS "meanRating",
          us."totalUp" AS "totalUp",
          us."totalDown" AS "totalDown",
          us."favTag" AS "favTag",
          us."scpPageCount" AS "scpPageCount",
          us."storyPageCount" AS "storyPageCount",
          us."goiPageCount" AS "goiPageCount",
          us."translationPageCount" AS "translationPageCount",
          us."wanderersPageCount" AS "wanderersPageCount",
          us."artPageCount" AS "artPageCount",
          us."ratingUpdatedAt" AS "ratingUpdatedAt",
          us."${countField}" AS "catCount",
          ${isOverall
            ? 'COALESCE(us."overallRating", 0)::float'
            : `CASE WHEN COALESCE(us."${countField}", 0) > 0 THEN (COALESCE(us."${fields.rating}", 0))::float / NULLIF(us."${countField}", 0)::float ELSE 0::float END`
          } AS "catMean"
        FROM "PublicUser" u
        JOIN "UserStats" us ON us."userId" = u.id
        WHERE us."${fields.rank}" IS NOT NULL
        ORDER BY ${orderExpr} ${dir}, us."${fields.rank}" ASC
        LIMIT $1::int OFFSET $2::int
      `;
      const countSql = `
        SELECT COUNT(*)::int AS total
        FROM "UserStats" us
        JOIN "PublicUser" u ON u.id = us."userId"
        WHERE us."${fields.rank}" IS NOT NULL
      `;
      const [{ rows: list }, { rows: countRows }] = await Promise.all([
        readPool.query(listSql, [limit, offset]),
        readPool.query(countSql)
      ]);
      const total = (countRows[0]?.total as number) || 0;
      res.json({ total, items: list });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/by-wikidot-id
  router.get('/by-wikidot-id', async (req, res, next) => {
    try {
      const { wikidotId } = req.query as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const payload = await cache.remember(`users:profile:${wikidotIdInt}`, 300, async () => {
        const sql = `
          SELECT 
            id,
            "wikidotId",
            "displayName",
            "firstActivityAt",
            "firstActivityType",
            "firstActivityDetails",
            "lastActivityAt",
            username,
            "isGuest"
          FROM "PublicUserProfile"
          WHERE "wikidotId" = $1
        `;
        const { rows } = await readPool.query(sql, [wikidotIdInt]);
        if (rows.length === 0) return null;

        // Use userId (internal id) for Vote/Revision JOINs,
        // and wikidotId directly for ForumPost (no User JOIN needed).
        const userId = rows[0].id;

        const lastActivitySql = `
          WITH last_vote AS (
            SELECT
              v.timestamp,
              'VOTE'::text AS type,
              pv."wikidotId" AS "pageWikidotId",
              pv.title AS "pageTitle",
              pv."alternateTitle" AS "pageAlternateTitle",
              v.direction AS direction,
              NULL::text AS "revisionType",
              NULL::text AS comment,
              NULL::int AS "forumThreadId",
              NULL::int AS "forumPostId",
              NULL::text AS "forumThreadTitle",
              NULL::text AS "forumPostTitle",
              NULL::text AS "forumPostExcerpt"
            FROM "Vote" v
            JOIN "PublicPageVersion" pv ON v."pageVersionId" = pv.id
            WHERE v."userId" = $2 AND pv."validTo" IS NULL AND pv."isDeleted" = false
            ORDER BY v.timestamp DESC
            LIMIT 1
          ),
          last_rev AS (
            SELECT
              r.timestamp,
              'REVISION'::text AS type,
              pv."wikidotId" AS "pageWikidotId",
              pv.title AS "pageTitle",
              pv."alternateTitle" AS "pageAlternateTitle",
              NULL::int AS direction,
              r.type::text AS "revisionType",
              r.comment::text AS comment,
              NULL::int AS "forumThreadId",
              NULL::int AS "forumPostId",
              NULL::text AS "forumThreadTitle",
              NULL::text AS "forumPostTitle",
              NULL::text AS "forumPostExcerpt"
            FROM "PublicRevision" r
            JOIN "PublicPageVersion" pv ON r."pageVersionId" = pv.id
            WHERE r."userId" = $2 AND pv."validTo" IS NULL AND pv."isDeleted" = false
            ORDER BY r.timestamp DESC
            LIMIT 1
          ),
          last_forum AS (
            SELECT
              fp."createdAt" AS timestamp,
              'FORUM_POST'::text AS type,
              NULL::int AS "pageWikidotId",
              NULL::text AS "pageTitle",
              NULL::text AS "pageAlternateTitle",
              NULL::int AS direction,
              NULL::text AS "revisionType",
              NULL::text AS comment,
              fp."threadId" AS "forumThreadId",
              fp.id AS "forumPostId",
              t.title::text AS "forumThreadTitle",
              fp.title::text AS "forumPostTitle",
              LEFT(
                NULLIF(
                  TRIM(
                    regexp_replace(
                      regexp_replace(
                        regexp_replace(COALESCE(fp."textHtml", ''), '<[^>]+>', ' ', 'g'),
                        '&nbsp;',
                        ' ',
                        'gi'
                      ),
                      '\\s+',
                      ' ',
                      'g'
                    )
                  ),
                  ''
                ),
                200
              )::text AS "forumPostExcerpt"
            FROM "PublicForumPost" fp
            JOIN "PublicForumThread" t ON t.id = fp."threadId"
            WHERE fp."createdByWikidotId" = $1
              AND fp."createdAt" IS NOT NULL
              AND fp."isDeleted" = false
              AND fp."createdByType" = 'user'
            ORDER BY fp."createdAt" DESC
            LIMIT 1
          )
          SELECT * FROM (
            SELECT * FROM last_vote
            UNION ALL
            SELECT * FROM last_rev
            UNION ALL
            SELECT * FROM last_forum
          ) t
          ORDER BY timestamp DESC
          LIMIT 1
        `;

        const firstActivitySql = `
          WITH first_vote AS (
            SELECT
              v.timestamp,
              'VOTE'::text AS type,
              pv."wikidotId" AS "pageWikidotId",
              pv.title AS "pageTitle",
              pv."alternateTitle" AS "pageAlternateTitle",
              v.direction AS direction,
              NULL::text AS "revisionType",
              NULL::text AS comment,
              NULL::int AS "forumThreadId",
              NULL::int AS "forumPostId",
              NULL::text AS "forumThreadTitle",
              NULL::text AS "forumPostTitle",
              NULL::text AS "forumPostExcerpt"
            FROM "Vote" v
            JOIN "PublicPageVersion" pv ON v."pageVersionId" = pv.id
            WHERE v."userId" = $2 AND pv."validTo" IS NULL AND pv."isDeleted" = false
            ORDER BY v.timestamp ASC
            LIMIT 1
          ),
          first_rev AS (
            SELECT
              r.timestamp,
              'REVISION'::text AS type,
              pv."wikidotId" AS "pageWikidotId",
              pv.title AS "pageTitle",
              pv."alternateTitle" AS "pageAlternateTitle",
              NULL::int AS direction,
              r.type::text AS "revisionType",
              r.comment::text AS comment,
              NULL::int AS "forumThreadId",
              NULL::int AS "forumPostId",
              NULL::text AS "forumThreadTitle",
              NULL::text AS "forumPostTitle",
              NULL::text AS "forumPostExcerpt"
            FROM "PublicRevision" r
            JOIN "PublicPageVersion" pv ON r."pageVersionId" = pv.id
            WHERE r."userId" = $2 AND pv."validTo" IS NULL AND pv."isDeleted" = false
            ORDER BY r.timestamp ASC
            LIMIT 1
          ),
          first_forum AS (
            SELECT
              fp."createdAt" AS timestamp,
              'FORUM_POST'::text AS type,
              NULL::int AS "pageWikidotId",
              NULL::text AS "pageTitle",
              NULL::text AS "pageAlternateTitle",
              NULL::int AS direction,
              NULL::text AS "revisionType",
              NULL::text AS comment,
              fp."threadId" AS "forumThreadId",
              fp.id AS "forumPostId",
              t.title::text AS "forumThreadTitle",
              fp.title::text AS "forumPostTitle",
              LEFT(
                NULLIF(
                  TRIM(
                    regexp_replace(
                      regexp_replace(
                        regexp_replace(COALESCE(fp."textHtml", ''), '<[^>]+>', ' ', 'g'),
                        '&nbsp;',
                        ' ',
                        'gi'
                      ),
                      '\\s+',
                      ' ',
                      'g'
                    )
                  ),
                  ''
                ),
                200
              )::text AS "forumPostExcerpt"
            FROM "PublicForumPost" fp
            JOIN "PublicForumThread" t ON t.id = fp."threadId"
            WHERE fp."createdByWikidotId" = $1
              AND fp."createdAt" IS NOT NULL
              AND fp."isDeleted" = false
              AND fp."createdByType" = 'user'
            ORDER BY fp."createdAt" ASC
            LIMIT 1
          )
          SELECT * FROM (
            SELECT * FROM first_vote
            UNION ALL
            SELECT * FROM first_rev
            UNION ALL
            SELECT * FROM first_forum
          ) t
          ORDER BY timestamp ASC
          LIMIT 1
        `;

        // Stored activity may point at a hidden revision. Only populate from visible events.
        let payload: any = rows[0];
        try {
          const [laRes, faRes] = await Promise.all([
            readPool.query(lastActivitySql, [wikidotIdInt, userId]),
            readPool.query(firstActivitySql, [wikidotIdInt, userId])
          ]);
          const la = laRes.rows[0];
          const fa = faRes.rows[0];
          if (la) {
            payload = {
              ...payload,
              lastActivityAt: la.timestamp,
              lastActivityType: la.type,
              lastActivityPageWikidotId: la.pageWikidotId,
              lastActivityPageTitle: la.pageTitle,
              lastActivityDirection: la.direction,
              lastActivityRevisionType: la.revisionType,
              lastActivityComment: la.comment,
              lastActivityForumThreadId: la.forumThreadId,
              lastActivityForumPostId: la.forumPostId,
              lastActivityForumThreadTitle: la.forumThreadTitle,
              lastActivityForumPostTitle: la.forumPostTitle,
              lastActivityForumExcerpt: la.forumPostExcerpt,
            };
          }
          if (fa) {
            payload = {
              ...payload,
              firstActivityAt: fa.timestamp,
              firstActivityType: fa.type,
              firstActivityPageWikidotId: fa.pageWikidotId,
              firstActivityPageTitle: fa.pageTitle,
              firstActivityDirection: fa.direction,
              firstActivityRevisionType: fa.revisionType,
              firstActivityComment: fa.comment,
              firstActivityForumThreadId: fa.forumThreadId,
              firstActivityForumPostId: fa.forumPostId,
              firstActivityForumThreadTitle: fa.forumThreadTitle,
              firstActivityForumPostTitle: fa.forumPostTitle,
              firstActivityForumExcerpt: fa.forumPostExcerpt,
            };
          }
        } catch {
          // best-effort enrichment; ignore errors and return base payload
        }

        return payload;
      });

      if (!payload) return res.status(404).json({ error: 'not_found' });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:id (keep for backward compatibility)
  router.get('/:id', async (req, res, next) => {
    try {
      const { id } = req.params as Record<string, string>;
      // v2 bypasses profiles cached before guest owners were excluded.
      const payload = await cache.remember(`users:profile:id:v2:${id}`, 300, async () => {
        const sql = `
          SELECT 
            id,
            "wikidotId",
            "displayName",
            "firstActivityAt",
            "firstActivityType",
            "firstActivityDetails",
            "lastActivityAt",
            username,
            "isGuest"
          FROM "PublicUserProfile"
          WHERE id = $1
            AND "wikidotId" IS NOT NULL
            AND COALESCE("isGuest", FALSE) = FALSE
        `;
        const { rows } = await readPool.query(sql, [id]);
        return rows[0] ?? null;
      });
      if (!payload) return res.status(404).json({ error: 'not_found' });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/stats
  router.get('/:wikidotId/stats', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const payload = await cache.remember(`users:${wikidotIdInt}:stats`, 300, async () => {
        const sql = `
          SELECT 
            us."overallRank" AS rank,
            COALESCE(us."totalRating", 0) AS "totalRating",
            COALESCE(us."overallRating", 0)::float AS "meanRating",
            COALESCE(us."pageCount", 0) AS "pageCount",
            COALESCE(us."scpPageCount", 0) AS "pageCountScp",
            COALESCE(us."storyPageCount", 0) AS "pageCountTale",
            COALESCE(us."goiPageCount", 0) AS "pageCountGoiFormat",
            COALESCE(us."artPageCount", 0) AS "pageCountArtwork",
            COALESCE(us."votesCastUp", 0)::int AS "votesUp",
            COALESCE(us."votesCastDown", 0)::int AS "votesDown",
            COALESCE(us."totalUp", 0)::int AS "totalUp",
            COALESCE(us."totalDown", 0)::int AS "totalDown",
            us."favTag",
            us."goiRank",
            COALESCE(us."goiRating", 0)::float AS "goiRating",
            us."scpRank",
            COALESCE(us."scpRating", 0)::float AS "scpRating",
            us."storyRank",
            COALESCE(us."storyRating", 0)::float AS "storyRating",
            us."translationRank",
            COALESCE(us."translationRating", 0)::float AS "translationRating",
            COALESCE(us."translationPageCount", 0) AS "translationPageCount",
            us."wanderersRank",
            COALESCE(us."wanderersRating", 0)::float AS "wanderersRating",
            COALESCE(us."wanderersPageCount", 0) AS "wanderersPageCount",
            us."artRank",
            COALESCE(us."artRating", 0)::float AS "artRating",
            us."ratingUpdatedAt"
          FROM "UserStats" us
          JOIN "PublicUser" u ON us."userId" = u.id
          WHERE u."wikidotId" = $1
        `;
        const { rows } = await readPool.query(sql, [wikidotIdInt]);
        return rows[0] ?? null;
      });
      if (!payload) return res.status(404).json({ error: 'not_found' });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/pages
  router.get('/:wikidotId/pages', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const { tab = 'all', limit = '20', offset = '0', includeDeleted = 'true', sortBy = 'date', sortDir } = req.query as Record<string, string>;
      const limitInt = Math.max(1, Math.min(parseInt(String(limit), 10) || 20, 100));
      const offsetInt = Math.max(0, parseInt(String(offset), 10) || 0);
      const includeDeletedBool = String(includeDeleted || 'true').toLowerCase() === 'true';

      // Build tab-specific filters
      const excludedCats = ['log-of-anomalous-items-cn', 'short-stories'];
      const tabLower = String(tab).toLowerCase();
      const sort = String(sortBy || 'date').toLowerCase();
      const dir = (String(sortDir || '').toLowerCase() === 'asc') ? 'ASC' : 'DESC';
      const orderExpr = (sort === 'rating') ? 't.rating' : 't."createdAt"';
      const cacheKey = `users:${wikidotIdInt}:pages:v2:${tabLower}:${limitInt}:${offsetInt}:${includeDeletedBool ? 1 : 0}:${sort}:${dir}`;

      const items = await cache.remember(cacheKey, 180, async () => {
        let tabCond = '';
        const params: any[] = [wikidotIdInt, includeDeletedBool];
        // For deleted pages the effective (latest) version often has empty tags,
        // losing classification metadata such as '原创'. Fall back to the last
        // non-deleted version's tags so tab classification remains correct.
        const CLS_TAGS = `COALESCE(NULLIF(effective_pv.tags, ARRAY[]::text[]), hist_tags.tags, ARRAY[]::text[])`;
        switch (tabLower) {
          case 'author':
            tabCond = ` AND a.type IN ('AUTHOR','SUBMITTER')
                        AND ('原创' = ANY(${CLS_TAGS}))
                        AND NOT ('掩盖页' = ANY(${CLS_TAGS}))
                        AND NOT ('段落' = ANY(${CLS_TAGS}))
                        AND NOT (effective_pv.category = ANY($3::text[]))`;
            params.push(excludedCats);
            break;
          case 'translator':
            tabCond = ` AND NOT ('原创' = ANY(${CLS_TAGS}))
                        AND NOT ('作者' = ANY(${CLS_TAGS}))
                        AND NOT ('掩盖页' = ANY(${CLS_TAGS}))
                        AND NOT ('段落' = ANY(${CLS_TAGS}))
                        AND NOT (effective_pv.category = ANY($3::text[]))`;
            params.push(excludedCats);
            break;
          case 'other':
            tabCond = ` AND (('作者' = ANY(${CLS_TAGS}))
                          OR ('掩盖页' = ANY(${CLS_TAGS}))
                          OR ('段落' = ANY(${CLS_TAGS})))
                        AND NOT (effective_pv.category = ANY($3::text[]))`;
            params.push(excludedCats);
            break;
          case 'short_stories':
            tabCond = ` AND effective_pv.category = $3::text`;
            params.push('short-stories');
            break;
          case 'anomalous_log':
            tabCond = ` AND effective_pv.category = $3::text`;
            params.push('log-of-anomalous-items-cn');
            break;
          case 'all':
          default:
            tabCond = '';
            break;
        }

        const sql = `
        SELECT * FROM (
          SELECT DISTINCT ON (pv."pageId")
            COALESCE(pv."wikidotId", p."wikidotId") AS "wikidotId",
            p."currentUrl" AS url,
            COALESCE(effective_pv.title, live_pv.title, pv.title) AS title,
            COALESCE(effective_pv."alternateTitle", live_pv."alternateTitle", pv."alternateTitle") AS "alternateTitle",
            COALESCE(effective_pv.category, pv.category) AS category,
            COALESCE(effective_pv.rating, pv.rating) AS rating,
            COALESCE(NULLIF(effective_pv.tags, ARRAY[]::text[]), hist_tags.tags, pv.tags) AS tags,
            COALESCE(effective_pv."voteCount", pv."voteCount") AS "voteCount",
            COALESCE(effective_pv."commentCount", pv."commentCount") AS "commentCount",
            SUBSTRING(COALESCE(effective_pv."textContent", pv."textContent") FOR 2000) AS "textSnippet",
            COALESCE(effective_pv.source, pv.source) AS source,
            -- Effective created date for this user and page with priority:
            -- (AUTHOR/SUBMITTER -> PAGE_CREATED) else -> earliest attribution date
            -- else -> earliest revision by this user
            -- fallback -> PAGE_CREATED
            COALESCE(
              CASE WHEN EXISTS (
                SELECT 1
                FROM "Attribution" aa
                JOIN "PublicPageVersion" pvx ON aa."pageVerId" = pvx.id
                WHERE pvx."pageId" = pv."pageId" AND aa."userId" = u.id AND aa.type IN ('AUTHOR','SUBMITTER')
              ) THEN (
                SELECT MIN(r2.timestamp)
                FROM "PublicRevision" r2
                JOIN "PublicPageVersion" pva ON r2."pageVersionId" = pva.id
                WHERE pva."pageId" = pv."pageId" AND r2.type = 'PAGE_CREATED'
              ) ELSE NULL END,
              (
                SELECT MIN(a2.date)
                FROM "Attribution" a2
                JOIN "PublicPageVersion" pvA ON a2."pageVerId" = pvA.id
                WHERE pvA."pageId" = pv."pageId" AND a2."userId" = u.id AND a2.date IS NOT NULL
              ),
              (
                SELECT MIN(r.timestamp)
                FROM "PublicRevision" r
                JOIN "PublicPageVersion" pvR ON r."pageVersionId" = pvR.id
                WHERE pvR."pageId" = pv."pageId" AND r."userId" = u.id
              ),
              (
                SELECT MIN(r3.timestamp)
                FROM "PublicRevision" r3
                JOIN "PublicPageVersion" pv3 ON r3."pageVersionId" = pv3.id
                WHERE pv3."pageId" = pv."pageId" AND r3.type = 'PAGE_CREATED'
              )
            ) AS "createdAt",
            pv."revisionCount",
            ps."wilson95",
            ps."controversy",
            COALESCE(p."isDeleted", latest."isDeleted", effective_pv."isDeleted", false) AS "isDeleted",
            CASE 
              WHEN COALESCE(p."isDeleted", latest."isDeleted", effective_pv."isDeleted", false) THEN COALESCE(latest."deletedAt", pv."validTo") 
              ELSE NULL 
            END AS "deletedAt",
            -- Server-side group classification; falls back to hist_tags for deleted pages
            CASE
              WHEN effective_pv.category = 'short-stories' THEN 'short_stories'
              WHEN effective_pv.category = 'log-of-anomalous-items-cn' THEN 'anomalous_log'
              WHEN ('作者' = ANY(${CLS_TAGS}))
                OR ('掩盖页' = ANY(${CLS_TAGS}))
                OR ('段落' = ANY(${CLS_TAGS})) THEN 'other'
              WHEN ('原创' = ANY(${CLS_TAGS})) THEN 'author'
              ELSE 'translator'
            END AS "groupKey"
          FROM "Attribution" a
          JOIN "PublicPageVersion" pv ON pv.id = a."pageVerId"
          JOIN "PublicPage" p ON p.id = pv."pageId"
          LEFT JOIN LATERAL (
            SELECT 
              pv2.id,
              pv2.title,
              pv2."alternateTitle",
              pv2.category,
              pv2.rating,
              pv2.tags,
              pv2."voteCount",
              pv2."commentCount",
              pv2."textContent",
              pv2.source,
              pv2."isDeleted" AS "isDeleted"
            FROM "PublicPageVersion" pv2
            WHERE pv2."pageId" = pv."pageId"
            ORDER BY 
              (pv2."validTo" IS NULL) DESC,
              (NOT pv2."isDeleted") DESC,
              pv2."validFrom" DESC NULLS LAST,
              pv2.id DESC
            LIMIT 1
          ) effective_pv ON TRUE
          ${USER_PAGE_ATTRIBUTION_JOIN}
          -- Historical tags: last non-deleted version with real tags (only for deleted pages)
          LEFT JOIN LATERAL (
            SELECT pv2.tags
            FROM "PublicPageVersion" pv2
            WHERE pv2."pageId" = pv."pageId"
              AND p."isDeleted"
              AND NOT pv2."isDeleted"
              AND pv2.tags != '{}'::text[]
            ORDER BY pv2."validFrom" DESC NULLS LAST, pv2.id DESC
            LIMIT 1
          ) hist_tags ON TRUE
          -- Current (live) snapshot for robust display fallback fields (no effect on inclusion)
          LEFT JOIN LATERAL (
            SELECT pv2.id, pv2.title, pv2."alternateTitle"
            FROM "PublicPageVersion" pv2
            WHERE pv2."pageId" = pv."pageId" AND pv2."validTo" IS NULL
            ORDER BY pv2.id DESC
            LIMIT 1
          ) live_pv ON TRUE
          LEFT JOIN "PageStats" ps ON ps."pageVersionId" = effective_pv.id
          JOIN "PublicUser" u ON a."userId" = u.id
          LEFT JOIN LATERAL (
            SELECT pv2."isDeleted" AS "isDeleted", pv2."validFrom" AS "deletedAt"
            FROM "PublicPageVersion" pv2
            WHERE pv2."pageId" = pv."pageId" AND pv2."validTo" IS NULL
            ORDER BY pv2.id DESC
            LIMIT 1
          ) latest ON TRUE
          WHERE u."wikidotId" = $1
            AND a."pageVerId" = attribution_pv.id
            AND (
              $2::boolean = true
              OR COALESCE(p."isDeleted", latest."isDeleted", effective_pv."isDeleted", false) = false
            )
            ${tabCond}
          ORDER BY pv."pageId", pv."createdAt" DESC
        ) t
        ORDER BY ${orderExpr} ${dir}, t."createdAt" DESC, t.rating DESC
        LIMIT $${params.length + 1}::int OFFSET $${params.length + 2}::int
        `;
        params.push(limitInt, offsetInt);
        const { rows } = await readPool.query(sql, params);
        return rows.map((r: any) => {
          const previews = extractPreviewCandidates(r?.source || null);
          let snippetHtml: string | null = null;
          if (previews && previews.length > 0) {
            const picked = pickPreview(previews);
            if (picked) snippetHtml = toPreviewPick(picked).html;
          }
          if (!snippetHtml) {
            const ex = extractExcerptFallback(r?.textSnippet || null, 150);
            if (ex) snippetHtml = toPreviewPick(ex).html;
          }
          const { source, textSnippet, ...rest } = r;
          return snippetHtml ? { ...rest, snippet: snippetHtml } : rest;
        });
      });

      res.json(items);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/page-counts
  // Returns precise counts for tabs used on the user page
  router.get('/:wikidotId/page-counts', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const { includeDeleted = 'true' } = req.query as Record<string, string>;
      const includeDeletedBool = String(includeDeleted || 'true').toLowerCase() === 'true';
      const cacheKey = `users:${wikidotIdInt}:page-counts:v2:${includeDeletedBool ? 1 : 0}`;
      const row = await cache.remember(cacheKey, 180, async () => {
        const sql = `
          WITH latest_user_pages AS (
            SELECT DISTINCT ON (p."wikidotId")
              p."wikidotId" AS "wikidotId",
              COALESCE(NULLIF(effective_pv.tags, ARRAY[]::text[]), hist_tags.tags, ARRAY[]::text[]) AS tags,
              effective_pv.category AS category,
              effective_pv."validTo" AS "validTo",
              COALESCE(p."isDeleted", latest."isDeleted", effective_pv."isDeleted", false) AS is_deleted
            FROM "Attribution" a
            JOIN "PublicUser" u ON a."userId" = u.id
            JOIN "PublicPageVersion" pv ON pv.id = a."pageVerId"
            JOIN "PublicPage" p ON p.id = pv."pageId"
            LEFT JOIN LATERAL (
              SELECT
                pv2.id AS id,
                pv2.tags,
                pv2.category,
                pv2."validTo",
                pv2."validFrom",
                pv2."isDeleted" AS "isDeleted"
              FROM "PublicPageVersion" pv2
              WHERE pv2."pageId" = p.id
              ORDER BY
                (pv2."validTo" IS NULL) DESC,
                (NOT pv2."isDeleted") DESC,
                pv2."validFrom" DESC NULLS LAST,
                pv2.id DESC
              LIMIT 1
            ) effective_pv ON TRUE
          ${USER_PAGE_ATTRIBUTION_JOIN}
            LEFT JOIN LATERAL (
              SELECT pv2.tags
              FROM "PublicPageVersion" pv2
              WHERE pv2."pageId" = p.id
                AND p."isDeleted"
                AND NOT pv2."isDeleted"
                AND pv2.tags != '{}'::text[]
              ORDER BY pv2."validFrom" DESC NULLS LAST, pv2.id DESC
              LIMIT 1
            ) hist_tags ON TRUE
            LEFT JOIN LATERAL (
              SELECT pv2."isDeleted" AS "isDeleted"
              FROM "PublicPageVersion" pv2
              WHERE pv2."pageId" = p.id AND pv2."validTo" IS NULL
              ORDER BY pv2.id DESC
              LIMIT 1
            ) latest ON TRUE
            WHERE u."wikidotId" = $1
              AND a."pageVerId" = attribution_pv.id
            ORDER BY p."wikidotId", effective_pv.id DESC
          )
          SELECT 
            COUNT(*) AS total,
            COUNT(*) FILTER (
              WHERE ('原创' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT ('掩盖页' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT ('段落' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT (category IN ('log-of-anomalous-items-cn','short-stories'))
            ) AS original,
            COUNT(*) FILTER (
              WHERE NOT ('原创' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT ('作者' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT ('掩盖页' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT ('段落' = ANY(COALESCE(tags, ARRAY[]::text[])))
                AND NOT (category IN ('log-of-anomalous-items-cn','short-stories'))
            ) AS translation,
            COUNT(*) FILTER (
              WHERE category = 'short-stories'
            ) AS "shortStories",
            COUNT(*) FILTER (
              WHERE category = 'log-of-anomalous-items-cn'
            ) AS "anomalousLog",
            COUNT(*) FILTER (
              WHERE ('作者' = ANY(COALESCE(tags, ARRAY[]::text[])))
                 OR ('掩盖页' = ANY(COALESCE(tags, ARRAY[]::text[])))
                 OR ('段落' = ANY(COALESCE(tags, ARRAY[]::text[])))
                 AND NOT (category IN ('log-of-anomalous-items-cn','short-stories'))
            ) AS other
          FROM latest_user_pages
          WHERE (
            $2::boolean = true
            OR COALESCE(is_deleted, false) = false
          )
        `;
        const { rows } = await readPool.query(sql, [wikidotIdInt, includeDeletedBool]);
        return rows[0] || { total: 0, original: 0, translation: 0, shortStories: 0, anomalousLog: 0, other: 0 };
      });

      res.json({
        total: Number(row.total || 0),
        original: Number(row.original || 0),
        translation: Number(row.translation || 0),
        shortStories: Number(row.shortStories || 0),
        anomalousLog: Number(row.anomalousLog || 0),
        other: Number(row.other || 0)
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/votes
  // Returns latest vote per page (dedup by page)
  // Query params:
  //   - limit, offset
  //   - includeDeleted: 'true' to include pages that are currently deleted
  router.get('/:wikidotId/votes', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const { limit = '50', offset = '0', includeDeleted = 'false' } = req.query as Record<string, string>;
      const limitInt = Math.max(1, Math.min(parseInt(String(limit), 10) || 50, 200));
      const offsetInt = Math.max(0, parseInt(String(offset), 10) || 0);
      const includeDeletedBool = String(includeDeleted || 'false').toLowerCase() === 'true';
      const cacheKey = `users:${wikidotIdInt}:votes:v2:${limitInt}:${offsetInt}:${includeDeletedBool ? 1 : 0}`;
      const payload = await cache.remember(cacheKey, 180, async () => {
        // Select latest vote per (user, page)
        const sql = `
          WITH target_user AS (
            SELECT id FROM "PublicUser" WHERE "wikidotId" = $1
          ),
          user_votes AS (
            SELECT v.id, v."pageVersionId", v.timestamp, v.direction, v."userId"
            FROM "Vote" v
            JOIN target_user tu ON v."userId" = tu.id
          ),
          votes_by_page AS (
            SELECT uv.id, uv."userId", pv."pageId", uv.timestamp, uv.direction,
                   ROW_NUMBER() OVER (
                     PARTITION BY pv."pageId", uv."userId"
                     ORDER BY uv.timestamp DESC, uv.id DESC
                   ) AS rn
            FROM user_votes uv
            JOIN "PublicPageVersion" pv ON pv.id = uv."pageVersionId"
          ),
          latest_per_page AS (
            SELECT vbp."pageId", vbp.timestamp, vbp.direction
            FROM votes_by_page vbp
            WHERE vbp.rn = 1
          )
          SELECT 
            lpp.timestamp,
            lpp.direction,
            live_pv."wikidotId" as "pageWikidotId",
            live_pv.title as "pageTitle",
            live_pv."alternateTitle" as "pageAlternateTitle",
            p."currentUrl" as "pageUrl"
          FROM latest_per_page lpp
          JOIN "PublicPage" p ON p.id = lpp."pageId"
          -- Pick a robust display version for the page (prefer current and non-deleted)
          LEFT JOIN LATERAL (
            SELECT pv2.*
            FROM "PublicPageVersion" pv2
            WHERE pv2."pageId" = lpp."pageId"
            ORDER BY 
              (pv2."validTo" IS NULL) DESC,
              (NOT pv2."isDeleted") DESC,
              pv2."validFrom" DESC NULLS LAST,
              pv2.id DESC
            LIMIT 1
          ) live_pv ON TRUE
          WHERE ($2::boolean = true OR COALESCE(live_pv."isDeleted", false) = false)
          ORDER BY lpp.timestamp DESC
          LIMIT $3::int OFFSET $4::int
        `;

        const countSql = `
          WITH target_user AS (
            SELECT id FROM "PublicUser" WHERE "wikidotId" = $1
          ),
          user_pages AS (
            SELECT DISTINCT pv."pageId"
            FROM "Vote" v
            JOIN target_user tu ON v."userId" = tu.id
            JOIN "PublicPageVersion" pv ON pv.id = v."pageVersionId"
          ),
          visible AS (
            SELECT up."pageId",
                   (
                     SELECT pv2."isDeleted"
                     FROM "PublicPageVersion" pv2
                     WHERE pv2."pageId" = up."pageId"
                     ORDER BY 
                       (pv2."validTo" IS NULL) DESC,
                       (NOT pv2."isDeleted") DESC,
                       pv2."validFrom" DESC NULLS LAST,
                       pv2.id DESC
                     LIMIT 1
                   ) AS is_deleted
            FROM user_pages up
          )
          SELECT COUNT(*)::int AS total
          FROM visible v
          WHERE ($2::boolean = true OR COALESCE(v.is_deleted, false) = false)
        `;

        const [listRes, countRes] = await Promise.all([
          readPool.query(sql, [wikidotIdInt, includeDeletedBool, limitInt, offsetInt]),
          readPool.query(countSql, [wikidotIdInt, includeDeletedBool])
        ]);
        const total = Number(countRes.rows?.[0]?.total || 0);
        return {
          items: listRes.rows,
          total,
          limit: limitInt,
          offset: offsetInt
        };
      });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/revisions
  router.get('/:wikidotId/revisions', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const { limit = '50', offset = '0' } = req.query as Record<string, string>;
      const limitInt = Math.max(1, Math.min(parseInt(String(limit), 10) || 50, 200));
      const offsetInt = Math.max(0, parseInt(String(offset), 10) || 0);
      const cacheKey = `users:${wikidotIdInt}:revisions:${limitInt}:${offsetInt}`;
      const payload = await cache.remember(cacheKey, 180, async () => {
        const sql = `
          SELECT 
            r.timestamp,
            r.type,
            r."wikidotId" AS "revisionWikidotId",
            r.comment,
            pv."wikidotId" as "pageWikidotId",
            pv.title as "pageTitle",
            pv."alternateTitle" as "pageAlternateTitle",
            p."currentUrl" as "pageUrl"
          FROM "PublicRevision" r
          JOIN "PublicPageVersion" pv ON r."pageVersionId" = pv.id
          JOIN "PublicPage" p ON pv."pageId" = p.id
          JOIN "PublicUser" u ON r."userId" = u.id
          WHERE u."wikidotId" = $1
            AND pv."validTo" IS NULL AND pv."isDeleted" = false
          ORDER BY r.timestamp DESC
          LIMIT $2::int OFFSET $3::int
        `;
        const countSql = `
          SELECT COUNT(*)::int AS total
          FROM "PublicRevision" r
          JOIN "PublicPageVersion" pv ON r."pageVersionId" = pv.id
          JOIN "PublicUser" u ON r."userId" = u.id
          WHERE u."wikidotId" = $1
            AND pv."validTo" IS NULL
            AND pv."isDeleted" = false
        `;
        const [listRes, countRes] = await Promise.all([
          readPool.query(sql, [wikidotIdInt, limitInt, offsetInt]),
          readPool.query(countSql, [wikidotIdInt])
        ]);
        const total = Number(countRes.rows?.[0]?.total || 0);
        return {
          items: listRes.rows,
          total,
          limit: limitInt,
          offset: offsetInt
        };
      });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/rating-history
  router.get('/:wikidotId/rating-history', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const rawGranularity = String((req.query?.granularity ?? '')).toLowerCase();
      const bucket = rawGranularity === 'month' ? 'month' : 'week';
      const dateLabel = 'YYYY-MM-DD';

      // 与 UserStats 口径保持一致：当用户当前无有效作品时，历史曲线应为空
      const sigSql = `
        SELECT
          COALESCE(us."pageCount", 0)::int AS "pageCount",
          COALESCE(us."totalRating", 0)::int AS "totalRating",
          COALESCE(EXTRACT(EPOCH FROM us."ratingUpdatedAt"), 0)::bigint AS "ratingUpdatedAtEpoch"
        FROM "PublicUser" u
        LEFT JOIN "UserStats" us ON us."userId" = u.id
        WHERE u."wikidotId" = $1
      `;
      const { rows: sigRows } = await readPool.query(sigSql, [wikidotIdInt]);
      if (!sigRows?.length) return res.status(404).json({ error: 'not_found' });
      const sig = sigRows[0] as {
        pageCount: number;
        totalRating: number;
        ratingUpdatedAtEpoch: number | string;
      };
      const pageCount = Number(sig.pageCount ?? 0);
      const totalRating = Number(sig.totalRating ?? 0);
      const ratingUpdatedAtEpoch = Number(sig.ratingUpdatedAtEpoch ?? 0);
      if (pageCount <= 0) {
        return res.json([]);
      }

      const cacheKey = `users:${wikidotIdInt}:rating-history:${bucket}:${pageCount}:${totalRating}:${ratingUpdatedAtEpoch}`;
      const rows = await cache.remember(cacheKey, 300, async () => {
        const sql = `
WITH base_user AS (
  SELECT id, "attributionVotingTimeSeriesCache" AS cache
  FROM "PublicUser"
  WHERE "wikidotId" = $1
),
series_source AS (
  SELECT * FROM base_user WHERE cache IS NOT NULL
),
series AS (
  SELECT
    DATE_TRUNC($2::text, (dates.value)::date)::date AS period,
    SUM(COALESCE((daily_up.value)::int, 0)) AS upvotes,
    SUM(COALESCE((daily_down.value)::int, 0)) AS downvotes
  FROM series_source u
  CROSS JOIN LATERAL jsonb_array_elements_text(u.cache->'dates') WITH ORDINALITY AS dates(value, idx)
  LEFT JOIN LATERAL jsonb_array_elements_text(u.cache->'dailyUpvotes') WITH ORDINALITY AS daily_up(value, idx_up) ON idx_up = dates.idx
  LEFT JOIN LATERAL jsonb_array_elements_text(u.cache->'dailyDownvotes') WITH ORDINALITY AS daily_down(value, idx_down) ON idx_down = dates.idx
  GROUP BY period
),
	latest_versions AS (
	  SELECT
	    pv."pageId",
	    pv.id AS version_id,
	    pv."wikidotId",
	    pv.title,
	    pv."alternateTitle",
	    pv."createdAt"
	  FROM "PublicPageVersion" pv
	  WHERE pv."validTo" IS NULL
	),
	user_related_pages AS (
	  SELECT DISTINCT ON (lv."wikidotId")
	         lv."wikidotId",
	         lv.title,
	         lv."alternateTitle",
	         lv."pageId",
	         EXISTS (
	           SELECT 1
	           FROM "Attribution" aa
	           WHERE aa."pageVerId" = lv.version_id
	             AND aa."userId" = u.id
	             AND aa.type IN ('AUTHOR','SUBMITTER')
	         ) AS has_author_submitter,
	         (
	           SELECT MIN(a2.date)
	           FROM "Attribution" a2
	           JOIN "PublicPageVersion" pv2 ON pv2.id = a2."pageVerId"
	           WHERE pv2."pageId" = lv."pageId"
	             AND a2."userId" = u.id
	             AND a2.date IS NOT NULL
	         ) AS attr_date,
	         (
	           SELECT MIN(r.timestamp)
	           FROM "PublicRevision" r
	           JOIN "PublicPageVersion" pvR ON pvR.id = r."pageVersionId"
	           WHERE pvR."pageId" = lv."pageId"
	             AND r."userId" = u.id
	         ) AS first_user_rev_date,
	         (
	           SELECT MIN(r2.timestamp)
	           FROM "PublicRevision" r2
	           JOIN "PublicPageVersion" pvC ON pvC.id = r2."pageVersionId"
	           WHERE pvC."pageId" = lv."pageId"
	             AND r2.type = 'PAGE_CREATED'
	         ) AS page_created_date
	  FROM latest_versions lv
	  JOIN "Attribution" a ON a."pageVerId" = lv.version_id
	  JOIN base_user u ON a."userId" = u.id
	  ORDER BY lv."wikidotId", lv."createdAt" DESC NULLS LAST
	),
pages_marked AS (
  SELECT
    DATE_TRUNC($2::text, event.event_date)::date AS period,
    JSON_BUILD_OBJECT(
      'wikidotId', urp."wikidotId",
      'title', COALESCE(urp.title, urp."alternateTitle", ''),
      'date', TO_CHAR(event.event_date, 'YYYY-MM-DD')
    ) AS page
  FROM user_related_pages urp
  CROSS JOIN LATERAL (
    SELECT COALESCE(
      CASE WHEN urp.has_author_submitter THEN urp.page_created_date ELSE NULL END,
      urp.attr_date,
      urp.first_user_rev_date,
      urp.page_created_date
    ) AS event_date
  ) event
  WHERE event.event_date IS NOT NULL
),
pages_grouped AS (
  SELECT
    period,
    JSON_AGG(page ORDER BY page->>'date', page->>'wikidotId') AS pages
  FROM pages_marked
  GROUP BY period
),
periods AS (
  SELECT period FROM series
  UNION
  SELECT period FROM pages_grouped
),
combined AS (
  SELECT
    p.period,
    COALESCE(s.upvotes, 0) AS upvotes,
    COALESCE(s.downvotes, 0) AS downvotes,
    COALESCE(pg.pages, '[]'::json) AS pages
  FROM periods p
  LEFT JOIN series s ON s.period = p.period
  LEFT JOIN pages_grouped pg ON pg.period = p.period
),
ordered AS (
  SELECT
    period,
    upvotes,
    downvotes,
    upvotes - downvotes AS net_change,
    SUM(upvotes - downvotes) OVER (ORDER BY period) AS cumulative_rating,
    pages
  FROM combined
)
SELECT
  period::date AS period,
  TO_CHAR(period, $3::text) AS date_str,
  upvotes,
  downvotes,
  net_change,
  cumulative_rating,
  pages
FROM ordered
ORDER BY period;
        `;

        const { rows } = await readPool.query(sql, [wikidotIdInt, bucket, dateLabel]);
        if (!rows?.length) return [];

        let runningTotal = 0;
        return rows.map(row => {
          const upvotes = Number(row.upvotes ?? 0);
          const downvotes = Number(row.downvotes ?? 0);
          const netChange = Number(row.net_change ?? 0);
          runningTotal = Math.max(0, runningTotal + netChange);

          return {
            date: row.date_str,
            upvotes,
            downvotes,
            net_change: netChange,
            cumulative_rating: runningTotal,
            pages: Array.isArray(row.pages) ? row.pages : []
          };
        });
      });

      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/relations/users?direction=targets|sources&polarity=liker|hater&limit=&offset=
  // direction: targets -> 我喜欢谁 (我投给谁)；sources -> 谁喜欢我 (谁投给我)
  // Returns aggregated author interactions with liker/hater sorting
  router.get('/:wikidotId/relations/users', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const { polarity = 'liker', direction = 'targets', limit = '20', offset = '0' } = req.query as Record<string, string>;
      const limitInt = Math.max(1, Math.min(parseInt(String(limit), 10) || 20, 100));
      const offsetInt = Math.max(0, parseInt(String(offset), 10) || 0);

      const dirInput = String(direction || 'targets').toLowerCase();
      const dir = ['sources', 'source', 'from', 'incoming'].includes(dirInput) ? 'sources' : 'targets';
      const polInput = String(polarity || 'liker').toLowerCase();
      const isHater = ['hater', 'haters', 'hate', 'down', 'dv', 'negative'].includes(polInput);
      const orderClause = isHater
        ? 'uvi."downvoteCount" DESC, uvi."upvoteCount" ASC, uvi."totalVotes" DESC, uvi."lastVoteAt" DESC NULLS LAST'
        : 'uvi."upvoteCount" DESC, uvi."downvoteCount" ASC, uvi."totalVotes" DESC, uvi."lastVoteAt" DESC NULLS LAST';

      const cacheKey = `users:${wikidotIdInt}:relations:users:${dir}:${isHater ? 'h' : 'l'}:${limitInt}:${offsetInt}`;
      const rows = await cache.remember(cacheKey, 180, async () => {
        let sql: string;
        if (dir === 'sources') {
          sql = `
            SELECT 
              uvi."fromUserId" AS "userId",
              uFromSrc."displayName",
              uFromSrc."wikidotId",
              uvi."upvoteCount",
              uvi."downvoteCount",
              uvi."totalVotes",
              uvi."lastVoteAt",
              uvi."upvoteCount" AS uv,
              uvi."downvoteCount" AS dv,
              JSON_BUILD_ARRAY(uvi."upvoteCount", uvi."downvoteCount") AS pair
            FROM "UserVoteInteraction" uvi
            JOIN "PublicUser" uMe ON uMe."wikidotId" = $1
            JOIN "PublicUser" uFromSrc ON uFromSrc.id = uvi."fromUserId"
            WHERE uvi."toUserId" = uMe.id
            ORDER BY ${orderClause}
            LIMIT $2::int OFFSET $3::int
          `;
        } else {
          sql = `
            SELECT 
              uvi."toUserId" AS "userId",
              uTo."displayName",
              uTo."wikidotId",
              uvi."upvoteCount",
              uvi."downvoteCount",
              uvi."totalVotes",
              uvi."lastVoteAt",
              uvi."upvoteCount" AS uv,
              uvi."downvoteCount" AS dv,
              JSON_BUILD_ARRAY(uvi."upvoteCount", uvi."downvoteCount") AS pair
            FROM "UserVoteInteraction" uvi
            JOIN "PublicUser" uMe ON uMe."wikidotId" = $1
            JOIN "PublicUser" uTo ON uTo.id = uvi."toUserId"
            WHERE uvi."fromUserId" = uMe.id
            ORDER BY ${orderClause}
            LIMIT $2::int OFFSET $3::int
          `;
        }
        const { rows } = await readPool.query(sql, [wikidotIdInt, limitInt, offsetInt]);
        return rows;
      });

      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/:wikidotId/relations/tags?polarity=liker|hater&limit=&offset=
  // Returns tags that the given user has voted on (aggregated by tag), sorted by liker/hater rules
  router.get('/:wikidotId/relations/tags', async (req, res, next) => {
    try {
      const { wikidotId } = req.params as Record<string, string>;
      const wikidotIdInt = parseInt(wikidotId, 10);
      if (isNaN(wikidotIdInt)) {
        return res.status(400).json({ error: 'Invalid wikidotId' });
      }
      const { polarity = 'liker', limit = '20', offset = '0' } = req.query as Record<string, string>;
      const limitInt = Math.max(1, Math.min(parseInt(String(limit), 10) || 20, 100));
      const offsetInt = Math.max(0, parseInt(String(offset), 10) || 0);

      const polInput = String(polarity || 'liker').toLowerCase();
      const isHater = ['hater', 'haters', 'hate', 'down', 'dv', 'negative'].includes(polInput);
      const orderClause = isHater
        ? 'utp."downvoteCount" DESC, utp."upvoteCount" ASC, utp."totalVotes" DESC, utp."lastVoteAt" DESC NULLS LAST'
        : 'utp."upvoteCount" DESC, utp."downvoteCount" ASC, utp."totalVotes" DESC, utp."lastVoteAt" DESC NULLS LAST';

      const cacheKey = `users:${wikidotIdInt}:relations:tags:${isHater ? 'h' : 'l'}:${limitInt}:${offsetInt}`;
      const rows = await cache.remember(cacheKey, 180, async () => {
        const sql = `
          SELECT 
            utp.tag,
            utp."upvoteCount",
            utp."downvoteCount",
            utp."totalVotes",
            utp."lastVoteAt",
            utp."upvoteCount" AS uv,
            utp."downvoteCount" AS dv,
            JSON_BUILD_ARRAY(utp."upvoteCount", utp."downvoteCount") AS pair
          FROM "UserTagPreference" utp
          JOIN "PublicUser" u ON u.id = utp."userId"
          WHERE u."wikidotId" = $1
          ORDER BY ${orderClause}
          LIMIT $2::int OFFSET $3::int
        `;
        const { rows } = await readPool.query(sql, [wikidotIdInt, limitInt, offsetInt]);
        return rows;
      });

      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
