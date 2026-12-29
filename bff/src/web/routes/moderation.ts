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
      const { state = 'active', targetId, offset = '0' } = req.query;
      if (typeof state !== 'string' || !['active', 'revoked', 'all'].includes(state)
        || typeof offset !== 'string' || !/^\d{1,9}$/.test(offset)
        || (targetId != null && (typeof targetId !== 'string' || !validId(Number(targetId))))) {
        return res.status(400).json({ error: 'invalid_filter' });
      }
      res.json(await listRules(pool, state, targetId == null ? null : Number(targetId), Number(offset)));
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
