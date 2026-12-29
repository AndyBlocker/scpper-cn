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
    ), '{}'::int[]) AS hidden,
    COALESCE((SELECT json_agg(h) FROM "HiddenUserProfile" h), '[]'::json) AS profiles
  FROM "ContentModerationRule"
`;

export function contentVisibility(pool: Pool): RequestHandler {
  const reader = getReadPoolSync(pool);
  return async (req, res, next) => {
    try {
      const [primary, replica] = await Promise.all([
        pool.query<{ epoch: string; hidden: number[]; profiles: { id: number; wikidotId: number }[] }>(stateSql),
        reader === pool ? null : reader.query(stateSql)
      ]);
      const { epoch, hidden, profiles = [] } = primary.rows[0];
      if (replica && replica.rows[0].epoch !== epoch) {
        return res.status(503).json({ error: 'visibility_sync_pending' });
      }
      res.locals.hiddenPages = new Set(hidden);
      const hiddenUsers = new Set(profiles.map(p => p.wikidotId));
      res.locals.hiddenUsers = hiddenUsers;
      let path: string;
      try {
        // Follow the pathname Express matched, including mounted prefixes.
        path = decodeURIComponent(req.baseUrl + req.path);
      } catch {
        return res.status(400).json({ error: 'invalid_path' });
      }
      if (hiddenUsers.size && /^\/annual-summary\//i.test(path)) {
        // Legacy summaries sometimes store an author label without an ID.
        const { rows } = await pool.query<{ displayName: string | null; username: string | null }>(
          'SELECT "displayName", username FROM "User" WHERE "wikidotId" = ANY($1::int[])', [[...hiddenUsers]]
        );
        res.locals.hiddenAuthorNames = new Set(rows.flatMap(row => [row.displayName, row.username]).filter(Boolean));
      }
      // Forward only the avatar agent's single-segment paths. In particular,
      // proxy path normalization must never turn an unchecked //ID into /ID.
      if (/^\/avatar(?:\/|$)/i.test(path) && !/^\/avatar\/(?:default|\d+)\/?$/i.test(path)) {
        return res.status(404).json({ error: 'not_found' });
      }
      // /users/:id and /stats/users/:id/daily use local IDs. Other profile
      // resources take a Wikidot ID, which is a separate number space.
      const internal = /^\/(?:users\/(\d+)\/?$|stats\/users\/(\d+)\/daily\/?$)/i.exec(path);
      const external = /^\/(?:users|forums\/users|collections\/public\/user|embed\/user-(?:card|history)|avatar|annual-summary\/\d{4}\/users)\/(\d+)(?:[./]|$)/i.exec(path);
      if (internal ? profiles.some(p => p.id === Number(internal[1] ?? internal[2]))
        : external && hiddenUsers.has(Number(external[1]))) {
        return res.status(404).json({ error: 'not_found' });
      }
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
