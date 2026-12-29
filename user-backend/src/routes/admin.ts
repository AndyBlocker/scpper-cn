import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import {
  linkWikidotUser,
  pinCollectionOwnerBeforeIdentityTransition,
  unlinkWikidotUser
} from '../cli/linkWikidot.js';

const listSchema = z.object({
  query: z.string().trim().max(200).optional(),
  status: z.enum(['ACTIVE', 'DISABLED', 'PENDING_VERIFICATION']).optional(),
  binding: z.enum(['bound', 'unbound']).optional(),
  linkedId: z.coerce.number().int().positive().max(2147483647).optional(),
  limit: z.string().trim().optional(),
  offset: z.string().trim().optional()
});

const bindingSnapshot = z.object({
  expectedLinkedId: z.number().int().positive().max(2147483647).nullable().optional()
});

const linkSchema = bindingSnapshot.extend({
  expectedOwnerId: z.string().min(1).nullable().optional(),
  wikidotId: z.number().int().positive().max(2147483647),
  force: z.boolean().optional(),
  takeover: z.boolean().optional()
});

export async function deleteAccountWithCollectionPin(
  id: string,
  actingAccountId: string | undefined
): Promise<{ deletedEmail: string } | null> {
  const account = await prisma.userAccount.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      linkedWikidotId: true
    }
  });
  if (!account) return null;
  if (actingAccountId === id) {
    throw new Error('无法删除当前登录的账号');
  }
  if (account.linkedWikidotId != null) {
    await pinCollectionOwnerBeforeIdentityTransition(
      account.id,
      account.linkedWikidotId
    );
  }

  // The identity snapshot used for pre-pin is part of the delete predicate.
  // A concurrent rebind therefore makes this a no-op instead of releasing an
  // unpinned identity.
  const deleted = await prisma.userAccount.deleteMany({
    where: {
      id: account.id,
      linkedWikidotId: account.linkedWikidotId
    }
  });
  if (deleted.count !== 1) {
    throw new Error('账号绑定状态已变化，请重试');
  }
  return { deletedEmail: account.email };
}

export function adminRouter() {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  // BFF-owned moderation data uses this session check and the same admin allowlist.
  router.get('/session', requireAdmin, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.authUser) return res.status(401).json({ error: 'unauthenticated' });
    res.json({ ok: true, id: req.authUser.id });
  });

  // List user accounts (admin-only)
  router.get('/accounts', requireAdmin, async (req, res, next) => {
    try {
      const { query, status, binding, linkedId, limit = '20', offset = '0' } = listSchema.parse(req.query ?? {});
      const limitInt = Math.max(1, Math.min(parseInt(String(limit), 10) || 20, 200));
      const offsetInt = Math.max(0, parseInt(String(offset), 10) || 0);

      const where: Prisma.UserAccountWhereInput = { status };
      if (linkedId) where.linkedWikidotId = linkedId;
      else if (binding) where.linkedWikidotId = binding === 'bound' ? { not: null } : null;
      if (query) {
        where.OR = [
          { id: query },
          { email: { contains: query, mode: 'insensitive' } },
          { displayName: { contains: query, mode: 'insensitive' } }
        ];
        if (/^\d+$/.test(query) && Number(query) > 0 && Number(query) <= 2147483647) {
          where.OR.push({ linkedWikidotId: Number(query) });
        }
      }

      const [items, total, totalUsers, boundUsers, pendingUsers] = await Promise.all([
        prisma.userAccount.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: offsetInt,
          take: limitInt,
          select: {
            id: true,
            email: true,
            displayName: true,
            status: true,
            linkedWikidotId: true,
            createdAt: true,
            lastLoginAt: true
          }
        }),
        prisma.userAccount.count({ where }),
        prisma.userAccount.count(),
        prisma.userAccount.count({ where: { linkedWikidotId: { not: null } } }),
        prisma.userAccount.count({ where: { status: 'PENDING_VERIFICATION' } })
      ]);

      res.json({
        items: items.map((i) => ({
          ...i,
          linkedWikidotId: i.linkedWikidotId ?? null
        })),
        total,
        overview: { totalUsers, boundUsers, pendingUsers },
        limit: limitInt,
        offset: offsetInt
      });
    } catch (err) {
      next(err);
    }
  });

  // Link wikidotId to account by account id (admin-only)
  router.post('/accounts/:id/link', requireAdmin, async (req, res, next) => {
    try {
      const { id } = req.params as Record<string, string>;
      const payload = linkSchema.parse(req.body ?? {});
      const account = await prisma.userAccount.findUnique({ where: { id } });
      if (!account) {
        return res.status(404).json({ error: '账号不存在' });
      }
      const result = await linkWikidotUser({
        email: account.email,
        expectedAccountId: id,
        expectedLinkedId: payload.expectedLinkedId,
        expectedOwnerId: payload.expectedOwnerId,
        wikidotId: payload.wikidotId,
        force: payload.force,
        takeover: payload.takeover
      });
      res.json({ ok: true, result });
    } catch (err) {
      if (err instanceof z.ZodError) return next(err);
      const message = err instanceof Error ? err.message : '绑定失败';
      res.status(400).json({ error: message });
    }
  });

  // Unlink wikidotId from account by account id (admin-only)
  router.post('/accounts/:id/unlink', requireAdmin, async (req, res, next) => {
    try {
      const { id } = req.params as Record<string, string>;
      const account = await prisma.userAccount.findUnique({ where: { id } });
      if (!account) {
        return res.status(404).json({ error: '账号不存在' });
      }
      if (!account.linkedWikidotId) {
        return res.status(400).json({ error: '该账号未绑定 wikidotId' });
      }
      const { expectedLinkedId } = bindingSnapshot.parse(req.body ?? {});
      const result = await unlinkWikidotUser({ email: account.email, expectedAccountId: id, expectedLinkedId });
      res.json({ ok: true, result });
    } catch (err) {
      if (err instanceof z.ZodError) return next(err);
      const message = err instanceof Error ? err.message : '解绑失败';
      res.status(400).json({ error: message });
    }
  });

  // Delete account by account id (admin-only)
  router.delete('/accounts/:id', requireAdmin, async (req, res, next) => {
    try {
      const { id } = req.params as Record<string, string>;
      const result = await deleteAccountWithCollectionPin(
        id,
        req.authUser?.id
      );
      if (!result) {
        return res.status(404).json({ error: '账号不存在' });
      }
      res.json({ ok: true, deletedEmail: result.deletedEmail });
    } catch (err) {
      const message = err instanceof Error ? err.message : '删除失败';
      res.status(400).json({ error: message });
    }
  });

  // ===== Calendar Events Management =====
  const eventCreateSchema = z.object({
    title: z.string().trim().min(1),
    summary: z.string().trim().optional().nullable(),
    color: z.string().trim().optional().nullable(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    detailsMd: z.string().optional().nullable(),
    isPublished: z.boolean().optional()
  });

  const eventUpdateSchema = z.object({
    expectedUpdatedAt: z.string().datetime().optional(),
    title: z.string().trim().min(1).optional(),
    summary: z.string().trim().optional().nullable(),
    color: z.string().trim().optional().nullable(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    detailsMd: z.string().optional().nullable(),
    isPublished: z.boolean().optional()
  });

  // List all events (admin-only)
  router.get('/events', requireAdmin, async (_req, res, next) => {
    try {
      const items = await prisma.calendarEvent.findMany({
        orderBy: [{ startsAt: 'desc' }, { updatedAt: 'desc' }]
      });
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  // Create event (admin-only)
  router.post('/events', requireAdmin, async (req, res, next) => {
    try {
      const payload = eventCreateSchema.parse(req.body ?? {});
      const startsAt = new Date(payload.startsAt);
      const endsAt = new Date(payload.endsAt);
      if (!(startsAt instanceof Date && !isNaN(startsAt.valueOf())) || !(endsAt instanceof Date && !isNaN(endsAt.valueOf()))) {
        return res.status(400).json({ error: '开始或结束时间无效' });
      }
      if (endsAt < startsAt) {
        return res.status(400).json({ error: '结束时间不能早于开始时间' });
      }
      const event = await prisma.calendarEvent.create({
        data: {
          title: payload.title,
          summary: payload.summary ?? null,
          color: payload.color ?? null,
          startsAt,
          endsAt,
          detailsMd: payload.detailsMd ?? null,
          isPublished: payload.isPublished ?? true,
          createdById: req.authUser?.id
        }
      });
      res.json({ ok: true, event });
    } catch (err) {
      next(err);
    }
  });

  // Update event (admin-only)
  router.patch('/events/:id', requireAdmin, async (req, res, next) => {
    try {
      const { id } = req.params as Record<string, string>;
      const { expectedUpdatedAt, ...payload } = eventUpdateSchema.parse(req.body ?? {});
      const existing = await prisma.calendarEvent.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: '活动不存在' });
      const startsAt = payload.startsAt ? new Date(payload.startsAt) : existing.startsAt;
      const endsAt = payload.endsAt ? new Date(payload.endsAt) : existing.endsAt;
      if (endsAt < startsAt) {
        return res.status(400).json({ error: '结束时间不能早于开始时间' });
      }
      const event = await prisma.calendarEvent.update({
        where: { id, updatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : existing.updatedAt },
        data: payload
      });
      res.json({ ok: true, event });
    } catch (err) {
      next(err);
    }
  });

  // Delete event (admin-only)
  router.delete('/events/:id', requireAdmin, async (req, res, next) => {
    try {
      const { id } = req.params as Record<string, string>;
      const expectedUpdatedAt = z.string().datetime().optional().parse(req.query.expectedUpdatedAt);
      await prisma.calendarEvent.delete({ where: { id, updatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : undefined } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.use((error: unknown, _req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    if (error instanceof z.ZodError) return res.status(400).json({ error: '请检查筛选条件或表单内容' });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return res.status(409).json({ error: '记录已被更改或移除，请刷新后重试' });
    }
    next(error);
  });
  return router;
}
