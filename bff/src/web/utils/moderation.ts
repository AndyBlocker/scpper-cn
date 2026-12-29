import type { Pool } from 'pg';

export type ModerationTarget = {
  type: 'PAGE' | 'USER_REVISION' | 'USER_PROFILE' | 'REVISION' | 'FORUM_POST';
  forumPostId?: number;
  pageWikidotId?: number;
  userWikidotId?: number;
  revisionWikidotId?: number;
};

export function validId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647;
}

export function parseTarget(input: unknown): ModerationTarget | null {
  if (!input || typeof input !== 'object') return null;
  if ('forumThreadId' in input || 'threadIds' in input || 'floor' in input) return null;
  const { type, pageWikidotId, userWikidotId, revisionWikidotId, forumPostId } = input as ModerationTarget;
  if (type === 'FORUM_POST' && validId(forumPostId) && pageWikidotId == null && userWikidotId == null && revisionWikidotId == null) {
    return { type, forumPostId };
  }
  if (forumPostId != null) return null;
  if ((type === 'USER_REVISION' || type === 'USER_PROFILE') && validId(userWikidotId) && pageWikidotId == null && revisionWikidotId == null) {
    return { type, userWikidotId };
  }
  if (userWikidotId != null || !validId(pageWikidotId)) return null;
  if (type === 'PAGE' && revisionWikidotId == null) return { type, pageWikidotId };
  if (type === 'REVISION' && validId(revisionWikidotId)) return { type, pageWikidotId, revisionWikidotId };
  return null;
}

// Admin-only. Inspect the original rows, including already hidden snapshots.
// Never return source, edit comments, or individual snapshot IDs.
export async function inspectTarget(pool: Pool, target: ModerationTarget) {
  const { type, userWikidotId, pageWikidotId, revisionWikidotId } = target;
  if (type === 'FORUM_POST') {
    const { rows } = await pool.query(`
      SELECT p.id AS "postId", p."threadId", p."createdAt", p."isDeleted",
             left(t.title, 130) AS label, left(p."createdByName", 100) AS author,
             left(p.title, 130) AS title,
             left(regexp_replace(left(p."textHtml", 2000), '<[^>]*>', ' ', 'g'), 220) AS excerpt,
             EXISTS (SELECT 1 FROM "HiddenForumPost" h WHERE h.id = p.id) AS hidden,
             EXISTS (SELECT 1 FROM "HiddenForumThread" h WHERE h.id = p."threadId") AS "threadHidden",
             (SELECT COUNT(*)::int FROM "ForumPost" c
               WHERE c."parentId" = p.id AND c."threadId" = p."threadId" AND NOT c."isDeleted") AS replies
      FROM "ForumPost" p JOIN "ForumThread" t ON t.id = p."threadId"
      WHERE p.id = $1
    `, [target.forumPostId]);
    return rows[0] ?? null;
  }
  if (type === 'USER_PROFILE') {
    const { rows } = await pool.query(`
      SELECT COALESCE(u."displayName", u.username) AS label,
        (SELECT COUNT(DISTINCT pv."pageId")::int FROM "Attribution" a
          JOIN "PageVersion" pv ON pv.id = a."pageVerId" WHERE a."userId" = u.id) AS pages,
        (SELECT COUNT(*)::int FROM "ForumThread" t WHERE t."createdByWikidotId" = u."wikidotId" AND NOT t."isDeleted") AS threads,
        (SELECT COUNT(*)::int FROM "ForumPost" p WHERE p."createdByWikidotId" = u."wikidotId" AND NOT p."isDeleted") AS posts
      FROM "User" u WHERE u."wikidotId" = $1
    `, [userWikidotId]);
    return rows[0] ?? null;
  }
  const result = type === 'USER_REVISION'
    ? await pool.query(`
        SELECT u."displayName" AS label, COUNT(DISTINCT pv."pageId")::int AS pages,
               COUNT(DISTINCT (pv."pageId", r."wikidotId")) FILTER (WHERE r.id IS NOT NULL)::int AS revisions
        FROM "User" u
        LEFT JOIN "Revision" r ON r."userId" = u.id
        LEFT JOIN "PageVersion" pv ON pv.id = r."pageVersionId"
        WHERE u."wikidotId" = $1 GROUP BY u.id
      `, [userWikidotId])
    : await pool.query(`
        SELECT (SELECT LEFT(pv2.title, 100) FROM "PageVersion" pv2 WHERE pv2."pageId" = p.id
                 ORDER BY pv2."validFrom" DESC, pv2.id DESC LIMIT 1) AS label,
               1 AS pages, COUNT(DISTINCT r."wikidotId")::int AS revisions
        FROM "Page" p
        LEFT JOIN "PageVersion" pv ON pv."pageId" = p.id
        LEFT JOIN "Revision" r ON r."pageVersionId" = pv.id
        WHERE p."wikidotId" = $1 AND ($2::int IS NULL OR r."wikidotId" = $2)
        GROUP BY p.id
      `, [pageWikidotId, revisionWikidotId ?? null]);
  return result.rows[0] ?? null;
}

export async function addRule(pool: Pool, target: ModerationTarget, reason: string, actor: string) {
  const { rows } = await pool.query(`
    INSERT INTO "ContentModerationRule"
      (type, "pageWikidotId", "userWikidotId", "revisionWikidotId", "forumPostId", reason, "createdBy")
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT DO NOTHING RETURNING *
  `, [target.type, target.pageWikidotId ?? null, target.userWikidotId ?? null,
    target.revisionWikidotId ?? null, target.forumPostId ?? null, reason, actor]);
  return rows[0] ?? null;
}

export async function revokeRule(pool: Pool, id: number, actor: string) {
  const { rows } = await pool.query(`
    UPDATE "ContentModerationRule" SET "revokedAt" = NOW(), "revokedBy" = $2
    WHERE id = $1 AND "revokedAt" IS NULL RETURNING *
  `, [id, actor]);
  return rows[0] ?? null;
}

export async function listRules(pool: Pool, state: string, targetId: number | null, offset: number, limit = 20, type: string | null = null) {
  const { rows } = await pool.query(`
    WITH filtered AS (
      SELECT * FROM "ContentModerationRule"
      WHERE ($1 = 'all' OR ("revokedAt" IS NULL) = ($1 = 'active'))
        AND ($2::int IS NULL OR $2 IN ("pageWikidotId", "userWikidotId", "revisionWikidotId", "forumThreadId", "forumPostId"))
        AND ($5::text IS NULL OR type::text = $5)
    ), page AS (
      SELECT * FROM filtered ORDER BY id DESC LIMIT $3 OFFSET $4
    )
    SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
           COALESCE((SELECT json_agg(page ORDER BY id DESC) FROM page), '[]'::json) AS items
  `, [state, targetId, limit, offset, type]);
  return rows[0];
}
