BEGIN;
ALTER TABLE "ContentModerationRule"
  ADD COLUMN "forumThreadId" INTEGER CHECK ("forumThreadId" > 0),
  DROP CONSTRAINT "ContentModerationRule_check1",
  ADD CONSTRAINT moderation_target_shape CHECK (
    (type = 'PAGE' AND "pageWikidotId" IS NOT NULL AND num_nonnulls("userWikidotId","revisionWikidotId","forumThreadId") = 0)
    OR (type = 'USER_REVISION' AND "userWikidotId" IS NOT NULL AND num_nonnulls("pageWikidotId","revisionWikidotId","forumThreadId") = 0)
    OR (type = 'REVISION' AND "pageWikidotId" IS NOT NULL AND "revisionWikidotId" IS NOT NULL AND num_nonnulls("userWikidotId","forumThreadId") = 0)
    OR (type = 'FORUM_THREAD' AND "forumThreadId" IS NOT NULL AND num_nonnulls("pageWikidotId","userWikidotId","revisionWikidotId") = 0)
  );

CREATE UNIQUE INDEX moderation_active_target_v2 ON "ContentModerationRule"
  (type, COALESCE("pageWikidotId", 0), COALESCE("userWikidotId", 0), COALESCE("revisionWikidotId", 0), COALESCE("forumThreadId", 0))
  WHERE "revokedAt" IS NULL;
DROP INDEX moderation_active_target;

-- A standalone thread can have no page and even no archived posts.
CREATE OR REPLACE VIEW "HiddenForumThread" AS
  SELECT t.id FROM "ForumThread" t JOIN "HiddenPage" h ON h.id = t."pageId"
  UNION
  SELECT "forumThreadId" FROM "ContentModerationRule"
  WHERE type = 'FORUM_THREAD' AND "revokedAt" IS NULL;
COMMIT;
