import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { getReadPoolSync } from './dbPool.js';
import { cacheScope } from './cache.js';

// Rules are append-only. Each insert or first revocation increments this epoch.
// Reading it once per request also protects worker-local caches, CLI changes,
// and old in-flight loaders. Never put results from a lagging replica in a new epoch.
const stateSql = `
  SELECT COUNT(*) + COUNT("revokedAt") AS epoch,
    COALESCE(array_agg("pageWikidotId") FILTER (
      WHERE type = 'PAGE' AND "revokedAt" IS NULL
    ), '{}'::int[]) AS hidden
  FROM "ContentModerationRule"
`;

export function contentVisibility(pool: Pool): RequestHandler {
  const reader = getReadPoolSync(pool);
  return async (req, res, next) => {
    try {
      const [primary, replica] = await Promise.all([
        pool.query<{ epoch: string; hidden: number[] }>(stateSql),
        reader === pool ? null : reader.query(stateSql)
      ]);
      const { epoch, hidden } = primary.rows[0];
      if (replica && replica.rows[0].epoch !== epoch) {
        return res.status(503).json({ error: 'visibility_sync_pending' });
      }
      res.locals.hiddenPages = new Set(hidden);
      const path = req.originalUrl.split('?')[0];
      const match = /^\/(?:pages|stats\/pages|forums\/pages|quotes\/from-page)\/([0-9]+)(?:\/|$)/i.exec(path);
      if (match && res.locals.hiddenPages.has(Number(match[1]))) {
        return res.status(404).json({ error: 'not_found' });
      }
      cacheScope.run(`visibility:${epoch}:`, next);
    } catch (error) {
      next(error);
    }
  };
}
