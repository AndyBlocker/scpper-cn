import { Router } from 'express';
import type { Pool } from 'pg';
import { EXPECTED_USER_ID_HEADER } from '../utils/auth.js';
import { addRule, inspectTarget, listRules, parseTarget, revokeRule, validId } from '../utils/moderation.js';

export function moderationRouter(pool: Pool, userBackendBase: string) {
  const router = Router();

  // Keep the admin allowlist and session checks in user-backend. Never trust an
  // operator ID, role or email supplied by the browser.
  router.use(async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (userBackendBase === 'disable') return res.status(503).json({ error: 'admin_unavailable' });
    try {
      const headers = new Headers({ cookie: req.headers.cookie ?? '' });
      const expected = req.get(EXPECTED_USER_ID_HEADER);
      if (expected) headers.set(EXPECTED_USER_ID_HEADER, expected);
      const auth = await fetch(userBackendBase.replace(/\/$/, '') + '/admin/session', {
        headers, redirect: 'error', signal: AbortSignal.timeout(3000)
      });
      if (auth.status === 409) return res.status(409).json({ code: 'account_mismatch', error: 'account_mismatch' });
      if (auth.status === 401 || auth.status === 403) return res.status(auth.status).json({ error: 'forbidden' });
      const session = auth.ok ? await auth.json() : null;
      if (session?.ok !== true || typeof session.id !== 'string' || !session.id) {
        return res.status(503).json({ error: 'admin_unavailable' });
      }
      res.locals.actor = session.id;
    } catch {
      return res.status(503).json({ error: 'admin_unavailable' });
    }
    if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: 'json_required' });
    next();
  });

  router.get('/', async (req, res, next) => {
    try {
      const { state = 'active', type, targetId, offset = '0' } = req.query;
      if (typeof state !== 'string' || !['active', 'revoked', 'all'].includes(state)
        || (type != null && (typeof type !== 'string' || !['PAGE', 'USER_REVISION', 'USER_PROFILE', 'REVISION', 'FORUM_THREAD', 'FORUM_POST'].includes(type)))
        || typeof offset !== 'string' || !/^\d{1,9}$/.test(offset)
        || (targetId != null && (typeof targetId !== 'string' || !validId(Number(targetId))))) {
        return res.status(400).json({ error: 'invalid_filter' });
      }
      res.json(await listRules(pool, state, targetId == null ? null : Number(targetId), Number(offset), 20, type ?? null));
    } catch (error) { next(error); }
  });

  router.post(['/', '/preview'], async (req, res, next) => {
    try {
      const target = parseTarget(req.body);
      if (!target) return res.status(400).json({ error: 'invalid_target' });
      const preview = await inspectTarget(pool, target);
      if (!preview) return res.status(404).json({ error: 'target_not_found' });
      if (req.path.toLowerCase().startsWith('/preview')) return res.json(preview);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      if (!reason || reason.length > 500) return res.status(400).json({ error: 'invalid_reason' });
      const rule = await addRule(pool, target, reason, res.locals.actor);
      if (!rule) return res.status(409).json({ error: 'already_hidden' });
      res.status(201).json(rule);
    } catch (error) { next(error); }
  });

  // The author is a lookup key only. Never create a rule on an entire account
  // when the operator has reviewed a finite list of discussion IDs.
  router.post('/forum/preview', async (req, res, next) => {
    try {
      const { authorId, threadId, offset = 0 } = req.body ?? {};
      if (!(validId(authorId) && threadId == null || validId(threadId) && authorId == null)
        || !Number.isInteger(offset) || offset < 0 || offset > 1000000) {
        return res.status(400).json({ error: 'invalid_target' });
      }
      const { rows } = await pool.query(`
        SELECT t.id, left(t.title, 130) AS title, t."createdByWikidotId" AS "authorId",
          t."createdAt", t."isDeleted", c.title AS category, t."pageId" IS NOT NULL AS linked,
          EXISTS (SELECT 1 FROM "HiddenForumThread" h WHERE h.id = t.id) AS hidden,
          impact.posts, impact.others, t.total
        FROM (
          SELECT *, COUNT(*) OVER()::int AS total FROM "ForumThread"
          WHERE ($1::int IS NULL OR "createdByWikidotId" = $1)
            AND ($2::int IS NULL OR id = $2)
          ORDER BY "createdAt" DESC NULLS LAST, id DESC LIMIT 50 OFFSET $3
        ) t LEFT JOIN "ForumCategory" c ON c.id = t."categoryId"
        CROSS JOIN LATERAL (
          SELECT COUNT(*)::int AS posts,
            COUNT(*) FILTER (WHERE p."createdByWikidotId" IS NULL
              OR p."createdByWikidotId" IS DISTINCT FROM t."createdByWikidotId")::int AS others
          FROM "ForumPost" p WHERE p."threadId" = t.id AND NOT p."isDeleted"
        ) impact
        ORDER BY t."createdAt" DESC NULLS LAST, t.id DESC
      `, [authorId ?? null, threadId ?? null, offset]);
      res.json({ items: rows, total: rows[0]?.total ?? 0 });
    } catch (error) { next(error); }
  });

  router.post('/forum/apply', async (req, res, next) => {
    try {
      const { threadIds, authorId, reason } = req.body ?? {};
      if (!Array.isArray(threadIds) || !threadIds.length || threadIds.length > 50 || !threadIds.every(validId)
        || new Set(threadIds).size !== threadIds.length || (authorId != null && !validId(authorId))) {
        return res.status(400).json({ error: 'invalid_target' });
      }
      if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500) {
        return res.status(400).json({ error: 'invalid_reason' });
      }
      const { rows } = await pool.query(`
        WITH targets AS MATERIALIZED (
          SELECT id FROM "ForumThread" WHERE id = ANY($1::int[])
            AND ($2::int IS NULL OR "createdByWikidotId" = $2)
            AND id NOT IN (SELECT id FROM "HiddenForumThread")
        )
        INSERT INTO "ContentModerationRule" (type, "forumThreadId", reason, "createdBy")
        SELECT 'FORUM_THREAD', id, $3, $4 FROM targets
        WHERE (SELECT COUNT(*) FROM targets) = cardinality($1::int[])
        ORDER BY id
        RETURNING id, "forumThreadId"
      `, [threadIds, authorId ?? null, reason.trim(), res.locals.actor]);
      if (!rows.length) return res.status(409).json({ error: 'selection_changed' });
      res.status(201).json({ items: rows });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') return res.status(409).json({ error: 'selection_changed' });
      next(error);
    }
  });

  router.post('/:id/revoke', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!validId(id)) return res.status(400).json({ error: 'invalid_id' });
      const rule = await revokeRule(pool, id, res.locals.actor);
      if (!rule) return res.status(404).json({ error: 'rule_not_active' });
      res.json(rule);
    } catch (error) { next(error); }
  });
  return router;
}
