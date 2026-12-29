import { Router } from 'express';
import type { Pool } from 'pg';
import type { RedisClientType } from 'redis';
import { createCache } from '../utils/cache.js';
import { getReadPoolSync } from '../utils/dbPool.js';

function sanitizePeriod(p?: string): 'day' | 'week' | 'month' {
  const v = String(p || 'day').toLowerCase();
  return (v === 'week' || v === 'month') ? v : 'day';
}

// Category CASE expression shared by endpoints
// IMPORTANT: This expects aliases e_tags (effective tags) and e_category (effective category)
// to be available in the current query scope. These fields should represent the
// current version tags/category, falling back to the last non-deleted version for
// deleted pages, so that deleted pages are still categorized consistently.
const CATEGORY_CASE_SQL = `
  CASE
    WHEN e_tags @> ARRAY['原创','scp']::text[] THEN 'scp'
    WHEN e_tags @> ARRAY['原创','goi格式']::text[] THEN 'goi'
    WHEN e_tags @> ARRAY['原创','故事']::text[] THEN 'story'
    WHEN e_tags @> ARRAY['原创','wanderers']::text[] THEN 'wanderers'
    WHEN e_tags @> ARRAY['原创','艺术作品']::text[] THEN 'art'
    WHEN e_category = 'short-stories' THEN '三句话外围'
    WHEN e_category = 'log-of-anomalous-items-cn' THEN '异常物品'
    WHEN NOT (e_tags @> ARRAY['原创']::text[])
         AND NOT (e_tags @> ARRAY['作者']::text[])
         AND NOT (e_tags @> ARRAY['掩盖页']::text[])
         AND NOT (e_tags @> ARRAY['段落']::text[])
         AND NOT (e_tags @> ARRAY['补充材料']::text[])
         AND e_category NOT IN ('log-of-anomalous-items-cn','short-stories')
    THEN 'translation'
    ELSE 'other'
  END`;

export function analyticsRouter(pool: Pool, redis: RedisClientType | null) {
  const router = Router();
  const cache = createCache(redis);

  // 读写分离：analytics 全部是读操作，使用从库
  const readPool = getReadPoolSync();

  // GET /analytics/pages/category-summary
  router.get('/pages/category-summary', async (req, res, next) => {
    try {
      const { startDate, endDate } = req.query as Record<string, string>;
      const cacheKey = `analytics:pages:category-summary:${startDate || 'null'}:${endDate || 'null'}`;
      const rows = await cache.remember(cacheKey, 600, async () => {
        const sql = `
          WITH pv AS (
            SELECT 
              pv."pageId",
              -- effective tags/category: use current version unless deleted; for deleted, fallback to last non-deleted
              COALESCE(CASE WHEN pv."isDeleted" THEN prev.tags ELSE pv.tags END, ARRAY[]::text[]) AS e_tags,
              COALESCE(CASE WHEN pv."isDeleted" THEN prev.category ELSE pv.category END, pv.category) AS e_category
            FROM "PublicPageVersion" pv
            LEFT JOIN LATERAL (
              SELECT tags, category
              FROM "PublicPageVersion" pv_prev
              WHERE pv_prev."pageId" = pv."pageId"
                AND pv_prev."isDeleted" = false
              ORDER BY pv_prev."validTo" DESC NULLS LAST, pv_prev.id DESC
              LIMIT 1
            ) prev ON TRUE
            WHERE pv."validTo" IS NULL
          ), base AS (
            SELECT 
              ((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai') AS local_ts,
              ${CATEGORY_CASE_SQL} AS category
            FROM "PublicPage" p
            JOIN pv ON pv."pageId" = p.id
            WHERE p."firstPublishedAt" IS NOT NULL
              AND ($1::date IS NULL OR (((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date >= $1::date))
              AND ($2::date IS NULL OR (((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date <= $2::date))
          )
          SELECT category, COUNT(*)::int AS count
          FROM base
          WHERE category != 'other'
          GROUP BY category
          ORDER BY category ASC
        `;
        const params = [startDate || null, endDate || null];
        const { rows } = await readPool.query(sql, params);
        return rows;
      });
      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  // GET /analytics/pages/category-series
  router.get('/pages/category-series', async (req, res, next) => {
    try {
      const { startDate, endDate, period } = req.query as Record<string, string>;
      const p = sanitizePeriod(period);
      const cacheKey = `analytics:pages:category-series:${startDate || 'null'}:${endDate || 'null'}:${p}`;
      const rows = await cache.remember(cacheKey, 600, async () => {
        const sql = `
          WITH pv AS (
            SELECT 
              pv."pageId",
              COALESCE(CASE WHEN pv."isDeleted" THEN prev.tags ELSE pv.tags END, ARRAY[]::text[]) AS e_tags,
              COALESCE(CASE WHEN pv."isDeleted" THEN prev.category ELSE pv.category END, pv.category) AS e_category
            FROM "PublicPageVersion" pv
            LEFT JOIN LATERAL (
              SELECT tags, category
              FROM "PublicPageVersion" pv_prev
              WHERE pv_prev."pageId" = pv."pageId"
                AND pv_prev."isDeleted" = false
              ORDER BY pv_prev."validTo" DESC NULLS LAST, pv_prev.id DESC
              LIMIT 1
            ) prev ON TRUE
            WHERE pv."validTo" IS NULL
          ), base AS (
            -- Use Asia/Shanghai local time for bucketing
            SELECT 
              date_trunc($3::text, ((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai'))::date AS bucket,
              ${CATEGORY_CASE_SQL} AS category
            FROM "PublicPage" p
            JOIN pv ON pv."pageId" = p.id
            WHERE p."firstPublishedAt" IS NOT NULL
              AND ($1::date IS NULL OR (((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date >= $1::date))
              AND ($2::date IS NULL OR (((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date <= $2::date))
          )
          SELECT bucket AS date, category, COUNT(*)::int AS count
          FROM base
          WHERE category != 'other'
          GROUP BY bucket, category
          ORDER BY bucket ASC, category ASC
        `;
        const params = [startDate || null, endDate || null, p];
        const { rows } = await readPool.query(sql, params);
        return rows;
      });
      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  // GET /analytics/users/active-series
  router.get('/users/active-series', async (req, res, next) => {
    try {
      const { startDate, endDate, period } = req.query as Record<string, string>;
      const p = sanitizePeriod(period);
      const cacheKey = `analytics:users:active-series:${startDate || 'null'}:${endDate || 'null'}:${p}`;
      const rows = await cache.remember(cacheKey, 600, async () => {
        const sql = `
          SELECT 
            date_trunc($3::text, date)::date AS date,
            ROUND(AVG("usersActive"))::int AS "activeUsers"
          FROM "SiteOverviewDaily"
          WHERE ($1::date IS NULL OR date >= $1::date)
            AND ($2::date IS NULL OR date <= $2::date)
          GROUP BY 1
          ORDER BY 1 ASC
        `;
        const params = [startDate || null, endDate || null, p];
        const { rows } = await readPool.query(sql, params);
        return rows;
      });
      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  // GET /analytics/pages/tag-series
  router.get('/pages/tag-series', async (req, res, next) => {
    try {
      const { startDate, endDate, period, match = 'all' } = req.query as Record<string, string>;
      const p = sanitizePeriod(period);
      // Normalize tags & excludeTags
      const tagsRaw = (req.query as any).tags;
      const excludeTagsRaw = (req.query as any).excludeTags;
      const tags = Array.isArray(tagsRaw) ? tagsRaw : (tagsRaw ? [String(tagsRaw)] : []);
      const excludeTags = Array.isArray(excludeTagsRaw) ? excludeTagsRaw : (excludeTagsRaw ? [String(excludeTagsRaw)] : []);

      if (!tags || tags.length === 0) {
        return res.status(400).json({ error: 'tags are required' });
      }

      const tagsKey = Array.from(new Set(tags)).sort().join('|');
      const excludeKey = Array.from(new Set(excludeTags)).sort().join('|');
      const matchKey = (String(match || 'all').toLowerCase() === 'any') ? 'any' : 'all';
      const cacheKey = `analytics:pages:tag-series:${tagsKey}:${excludeKey}:${startDate || 'null'}:${endDate || 'null'}:${p}:${matchKey}`;

      const rows = await cache.remember(cacheKey, 600, async () => {
        const sql = `
          WITH pv AS (
            SELECT 
              pv."pageId",
              COALESCE(CASE WHEN pv."isDeleted" THEN prev.tags ELSE pv.tags END, ARRAY[]::text[]) AS e_tags
            FROM "PublicPageVersion" pv
            LEFT JOIN LATERAL (
              SELECT tags
              FROM "PublicPageVersion" pv_prev
              WHERE pv_prev."pageId" = pv."pageId"
                AND pv_prev."isDeleted" = false
              ORDER BY pv_prev."validTo" DESC NULLS LAST, pv_prev.id DESC
              LIMIT 1
            ) prev ON TRUE
            WHERE pv."validTo" IS NULL
          ), base AS (
            SELECT 
              -- Use Asia/Shanghai local time for bucketing
              date_trunc($3::text, ((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai'))::date AS bucket
            FROM "PublicPage" p
            JOIN pv ON pv."pageId" = p.id
            WHERE p."firstPublishedAt" IS NOT NULL
              AND ($1::date IS NULL OR (((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date >= $1::date))
              AND ($2::date IS NULL OR (((p."firstPublishedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date <= $2::date))
              AND (
                ($4::text = 'all' AND pv.e_tags @> $5::text[])
                OR
                ($4::text = 'any' AND pv.e_tags && $5::text[])
              )
              AND ($6::text[] IS NULL OR NOT (pv.e_tags && $6::text[]))
          ), per_bucket AS (
            SELECT bucket AS date, COUNT(*)::int AS new_count
            FROM base
            GROUP BY bucket
          )
          SELECT 
            date,
            new_count AS "newCount",
            SUM(new_count) OVER (ORDER BY date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)::int AS "cumulativeCount"
          FROM per_bucket
          ORDER BY date ASC
        `;

        const params = [
          startDate || null,
          endDate || null,
          p,
          matchKey,
          tags.length > 0 ? tags : null,
          excludeTags.length > 0 ? excludeTags : null
        ];

        const { rows } = await readPool.query(sql, params);
        return rows;
      });

      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  // GET /analytics/pages/by-category
  // Returns paginated list of pages in a given category (using effective tags/category).
  router.get('/pages/by-category', async (req, res, next) => {
    try {
      const { category, startDate, endDate, order = 'recent', limit = '12', offset = '0' } = req.query as Record<string, string>;
      if (!category || !category.trim()) {
        return res.status(400).json({ error: 'category is required' });
      }
      const normalizedOrder = (order === 'rating') ? 'rating' : 'recent';
      const limitInt = Math.min(Math.max(parseInt(String(limit), 10) || 12, 1), 100);
      const offsetInt = Math.max(parseInt(String(offset), 10) || 0, 0);

      const baseSql = `
        WITH pv AS (
          SELECT 
            pv.id,
            pv."pageId",
            COALESCE(pv."wikidotId", p."wikidotId") AS "wikidotId",
            pv.title,
            pv."alternateTitle",
            p."currentUrl" AS url,
            p."firstPublishedAt" AS "firstRevisionAt",
            CASE WHEN pv."isDeleted" THEN prev.rating ELSE pv.rating END AS rating,
            CASE WHEN pv."isDeleted" THEN prev."voteCount" ELSE pv."voteCount" END AS "voteCount",
            pv."revisionCount",
            CASE WHEN pv."isDeleted" THEN prev."commentCount" ELSE pv."commentCount" END AS "commentCount",
            CASE WHEN pv."isDeleted" THEN COALESCE(prev.tags, ARRAY[]::text[]) ELSE COALESCE(pv.tags, ARRAY[]::text[]) END AS e_tags,
            pv."isDeleted" AS "isDeleted",
            CASE WHEN pv."isDeleted" THEN pv."validFrom" ELSE NULL END AS "deletedAt",
            pv."validFrom",
            COALESCE(CASE WHEN pv."isDeleted" THEN prev.category ELSE pv.category END, pv.category) AS e_category,
            ps."wilson95",
            ps."controversy"
          FROM "PublicPageVersion" pv
          JOIN "PublicPage" p ON pv."pageId" = p.id
          LEFT JOIN "PageStats" ps ON ps."pageVersionId" = pv.id
          LEFT JOIN LATERAL (
            SELECT rating, "voteCount", "commentCount", tags, category
            FROM "PublicPageVersion" pv_prev
            WHERE pv_prev."pageId" = pv."pageId"
              AND pv_prev."isDeleted" = false
            ORDER BY pv_prev."validTo" DESC NULLS LAST, pv_prev.id DESC
            LIMIT 1
          ) prev ON TRUE
          WHERE pv."validTo" IS NULL
        ), base AS (
          SELECT *,
            ${CATEGORY_CASE_SQL} AS category
          FROM pv
        )
        SELECT b.*
        FROM base b
        WHERE b.category = $1
          AND b."firstRevisionAt" IS NOT NULL
          AND ($2::date IS NULL OR (((b."firstRevisionAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date >= $2::date))
          AND ($3::date IS NULL OR (((b."firstRevisionAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date <= $3::date))
        ORDER BY 
          CASE WHEN $4 = 'rating' THEN b.rating END DESC NULLS LAST,
          CASE WHEN $4 = 'recent' THEN COALESCE(b."firstRevisionAt", b."validFrom") END DESC,
          b.rating DESC NULLS LAST,
          b."firstRevisionAt" DESC NULLS LAST,
          b.id DESC
        LIMIT $5::int OFFSET $6::int
      `;

      const countSql = `
        WITH pv AS (
          SELECT 
            pv.id,
            pv."pageId",
            COALESCE(CASE WHEN pv."isDeleted" THEN prev.tags ELSE pv.tags END, ARRAY[]::text[]) AS e_tags,
            COALESCE(CASE WHEN pv."isDeleted" THEN prev.category ELSE pv.category END, pv.category) AS e_category,
            p."firstPublishedAt" AS "firstRevisionAt"
          FROM "PublicPageVersion" pv
          JOIN "PublicPage" p ON pv."pageId" = p.id
          LEFT JOIN LATERAL (
            SELECT tags, category
            FROM "PublicPageVersion" pv_prev
            WHERE pv_prev."pageId" = pv."pageId"
              AND pv_prev."isDeleted" = false
            ORDER BY pv_prev."validTo" DESC NULLS LAST, pv_prev.id DESC
            LIMIT 1
          ) prev ON TRUE
          WHERE pv."validTo" IS NULL
        ), base AS (
          SELECT *, ${CATEGORY_CASE_SQL} AS category FROM pv
        )
        SELECT COUNT(*)::int AS total
        FROM base b
        WHERE b.category = $1
          AND b."firstRevisionAt" IS NOT NULL
          AND ($2::date IS NULL OR (((b."firstRevisionAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date >= $2::date))
          AND ($3::date IS NULL OR (((b."firstRevisionAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date <= $3::date))
      `;

      const params = [category, startDate || null, endDate || null, normalizedOrder, limitInt, offsetInt];
      const countParams = [category, startDate || null, endDate || null];
      const [{ rows }, countRes] = await Promise.all([
        readPool.query(baseSql, params),
        readPool.query(countSql, countParams)
      ]);
      const total = Number(countRes.rows?.[0]?.total || 0);
      res.json({ results: rows, total });
    } catch (err) {
      next(err);
    }
  });

  // GET /analytics/tags/:tag/users
  // Returns top lovers and haters for a single tag
  router.get('/tags/:tag/users', async (req, res, next) => {
    try {
      const { tag } = req.params as Record<string, string>;
      const {
        limit = '10',
        offset = '0',
        offsetLovers = undefined,
        offsetHaters = undefined,
        minVotes = '3'
      } = req.query as Record<string, string>;

      if (!tag || !tag.trim()) {
        return res.status(400).json({ error: 'tag is required' });
      }

      const parsedLimit = Math.min(Math.max(parseInt(String(limit), 10) || 10, 1), 100);
      const parsedMinVotes = Math.max(parseInt(String(minVotes), 10) || 3, 0);
      const parsedOffsetLovers = Math.max(parseInt(String(offsetLovers ?? offset), 10) || 0, 0);
      const parsedOffsetHaters = Math.max(parseInt(String(offsetHaters ?? offset), 10) || 0, 0);

      const orderLovers = 'utp."upvoteCount" DESC, utp."downvoteCount" ASC, utp."totalVotes" DESC, utp."lastVoteAt" DESC NULLS LAST';
      const orderHaters = 'utp."downvoteCount" DESC, utp."upvoteCount" ASC, utp."totalVotes" DESC, utp."lastVoteAt" DESC NULLS LAST';

      const baseSelect = `
        SELECT 
          u."displayName",
          u."wikidotId",
          utp."upvoteCount" AS up,
          utp."downvoteCount" AS down,
          utp."totalVotes",
          utp."lastVoteAt"
        FROM "UserTagPreference" utp
        JOIN "User" u ON u.id = utp."userId"
        WHERE utp.tag = $1 AND utp."totalVotes" >= $2
      `;

      const loversSql = `${baseSelect} ORDER BY ${orderLovers} LIMIT $3 OFFSET $4`;
      const hatersSql = `${baseSelect} ORDER BY ${orderHaters} LIMIT $3 OFFSET $4`;
      // COUNT 不需要 JOIN "User"：每条 UserTagPreference 有 FK 到 User，且
      // 查询没有 User 列上的 WHERE 条件，JOIN 仅用于取 displayName/wikidotId
      // 给 lovers/haters 的行用。剥离 JOIN 让 COUNT 只扫 UserTagPreference。
      const countSql = `
        SELECT COUNT(*)::int AS total
        FROM "UserTagPreference" utp
        WHERE utp.tag = $1 AND utp."totalVotes" >= $2
      `;

      const [lovers, haters, total] = await Promise.all([
        readPool.query(loversSql, [tag, parsedMinVotes, parsedLimit, parsedOffsetLovers]),
        readPool.query(hatersSql, [tag, parsedMinVotes, parsedLimit, parsedOffsetHaters]),
        readPool.query(countSql, [tag, parsedMinVotes])
      ]);

      res.json({
        tag,
        lovers: {
          rows: lovers.rows,
          total: (total.rows[0]?.total as number) || 0,
          limit: parsedLimit,
          offset: parsedOffsetLovers
        },
        haters: {
          rows: haters.rows,
          total: (total.rows[0]?.total as number) || 0,
          limit: parsedLimit,
          offset: parsedOffsetHaters
        }
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /analytics/tags/users/batch?tags=原创&tags=scp&...
  // Returns lovers/haters for multiple tags at once (shared limit/offsets)
  router.get('/tags/users/batch', async (req, res, next) => {
    try {
      const tagsRaw = (req.query as any).tags;
      const {
        limit = '10',
        offset = '0',
        offsetLovers = undefined,
        offsetHaters = undefined,
        minVotes = '3'
      } = req.query as Record<string, string>;

      const tags: string[] = Array.isArray(tagsRaw)
        ? tagsRaw.map((t: any) => String(t)).filter((t: string) => !!t && t.trim())
        : (tagsRaw ? [String(tagsRaw)].filter(t => !!t && t.trim()) : []);

      if (!tags || tags.length === 0) {
        return res.status(400).json({ error: 'tags are required' });
      }
      // 限制最大 tag 数量，避免 N*3 查询耗尽连接池
      const MAX_BATCH_TAGS = 20;
      const CONCURRENCY = 5;
      if (tags.length > MAX_BATCH_TAGS) {
        return res.status(400).json({ error: `too many tags (max ${MAX_BATCH_TAGS})` });
      }

      const parsedLimit = Math.min(Math.max(parseInt(String(limit), 10) || 10, 1), 100);
      const parsedMinVotes = Math.max(parseInt(String(minVotes), 10) || 3, 0);
      const parsedOffsetLovers = Math.max(parseInt(String(offsetLovers ?? offset), 10) || 0, 0);
      const parsedOffsetHaters = Math.max(parseInt(String(offsetHaters ?? offset), 10) || 0, 0);

      const orderLovers = 'utp."upvoteCount" DESC, utp."downvoteCount" ASC, utp."totalVotes" DESC, utp."lastVoteAt" DESC NULLS LAST';
      const orderHaters = 'utp."downvoteCount" DESC, utp."upvoteCount" ASC, utp."totalVotes" DESC, utp."lastVoteAt" DESC NULLS LAST';

      const baseSelect = `
        SELECT 
          u."displayName",
          u."wikidotId",
          utp."upvoteCount" AS up,
          utp."downvoteCount" AS down,
          utp."totalVotes",
          utp."lastVoteAt"
        FROM "UserTagPreference" utp
        JOIN "User" u ON u.id = utp."userId"
        WHERE utp.tag = $1 AND utp."totalVotes" >= $2
      `;
      const loversSql = `${baseSelect} ORDER BY ${orderLovers} LIMIT $3 OFFSET $4`;
      const hatersSql = `${baseSelect} ORDER BY ${orderHaters} LIMIT $3 OFFSET $4`;
      // COUNT 不需要 JOIN "User"：每条 UserTagPreference 有 FK 到 User，且
      // 查询没有 User 列上的 WHERE 条件，JOIN 仅用于取 displayName/wikidotId
      // 给 lovers/haters 的行用。剥离 JOIN 让 COUNT 只扫 UserTagPreference。
      const countSql = `
        SELECT COUNT(*)::int AS total
        FROM "UserTagPreference" utp
        WHERE utp.tag = $1 AND utp."totalVotes" >= $2
      `;

      // 分批执行，每批最多 CONCURRENCY 个 tag（每个 tag 3 个查询），避免连接池耗尽
      const queryTag = async (t: string) => {
        const [lovers, haters, total] = await Promise.all([
          readPool.query(loversSql, [t, parsedMinVotes, parsedLimit, parsedOffsetLovers]),
          readPool.query(hatersSql, [t, parsedMinVotes, parsedLimit, parsedOffsetHaters]),
          readPool.query(countSql, [t, parsedMinVotes])
        ]);
        return {
          tag: t,
          lovers: {
            rows: lovers.rows,
            total: (total.rows[0]?.total as number) || 0,
            limit: parsedLimit,
            offset: parsedOffsetLovers
          },
          haters: {
            rows: haters.rows,
            total: (total.rows[0]?.total as number) || 0,
            limit: parsedLimit,
            offset: parsedOffsetHaters
          }
        };
      };
      const results: Awaited<ReturnType<typeof queryTag>>[] = [];
      for (let i = 0; i < tags.length; i += CONCURRENCY) {
        const batch = tags.slice(i, i + CONCURRENCY);
        const batchResults = await Promise.all(batch.map(queryTag));
        results.push(...batchResults);
      }

      res.json({ tags: results });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
