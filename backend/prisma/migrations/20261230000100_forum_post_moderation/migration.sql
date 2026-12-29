BEGIN;

ALTER TABLE "ContentModerationRule"
  ADD COLUMN "forumPostId" INTEGER CHECK ("forumPostId" > 0),
  DROP CONSTRAINT moderation_target_shape,
  ADD CONSTRAINT moderation_target_shape CHECK (
    CASE type
      WHEN 'PAGE' THEN "pageWikidotId" IS NOT NULL
      WHEN 'USER_REVISION' THEN "userWikidotId" IS NOT NULL
      WHEN 'REVISION' THEN "pageWikidotId" IS NOT NULL AND "revisionWikidotId" IS NOT NULL
      WHEN 'FORUM_THREAD' THEN "forumThreadId" IS NOT NULL
      WHEN 'FORUM_POST' THEN "forumPostId" IS NOT NULL
      ELSE false
    END AND num_nonnulls("pageWikidotId", "userWikidotId", "revisionWikidotId", "forumThreadId", "forumPostId")
      = CASE WHEN type = 'REVISION' THEN 2 ELSE 1 END
  );

-- Each non-revision type has just one ID. The previous index would have
-- treated every individual post as the same all-null target.
CREATE UNIQUE INDEX moderation_active_target_v3 ON "ContentModerationRule"
  (type, COALESCE("pageWikidotId", "userWikidotId", "forumThreadId", "forumPostId"), COALESCE("revisionWikidotId", 0))
  WHERE "revokedAt" IS NULL;
DROP INDEX moderation_active_target_v2;

CREATE VIEW "HiddenForumPost" AS
  SELECT "forumPostId" AS id FROM "ContentModerationRule"
  WHERE type = 'FORUM_POST' AND "revokedAt" IS NULL;

-- Only the floor index needs placeholders. Never project an author or any
-- content from this view, including for a hidden parent on another page.
CREATE VIEW "ForumPostSlot" AS
  SELECT id, "threadId", "parentId", "createdAt" FROM "ForumPost"
  WHERE "threadId" NOT IN (SELECT id FROM "HiddenForumThread");

CREATE OR REPLACE VIEW "PublicForumPost" AS
  SELECT * FROM "ForumPost"
  WHERE "threadId" NOT IN (SELECT id FROM "HiddenForumThread")
    AND id NOT IN (SELECT id FROM "HiddenForumPost");

CREATE OR REPLACE VIEW "PublicForumInteractionAlert" AS
  SELECT * FROM "ForumInteractionAlert"
  WHERE ("pageId" IS NULL OR "pageId" NOT IN (SELECT id FROM "HiddenPage"))
    AND "threadId" NOT IN (SELECT id FROM "HiddenForumThread")
    AND "postId" NOT IN (SELECT id FROM "HiddenForumPost")
    AND ("parentPostId" IS NULL OR "parentPostId" NOT IN (SELECT id FROM "HiddenForumPost"));

CREATE OR REPLACE VIEW "PublicUserProfile" AS
  SELECT u.id, u."wikidotId", u."displayName", u.username, u."isGuest",
    activity."firstActivityAt", activity."firstActivityType", activity."firstActivityDetails", activity."lastActivityAt"
  FROM "User" u
  LEFT JOIN "User" activity ON activity.id = u.id
    AND NOT EXISTS (
      SELECT 1 FROM "HiddenRevision" h JOIN "Revision" r ON r.id = h.id WHERE r."userId" = u.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM "HiddenPage" h JOIN "PageVersion" pv ON pv."pageId" = h.id
      WHERE EXISTS (SELECT 1 FROM "Revision" r WHERE r."pageVersionId" = pv.id AND r."userId" = u.id)
         OR EXISTS (SELECT 1 FROM "Vote" v WHERE v."pageVersionId" = pv.id AND v."userId" = u.id)
         OR EXISTS (SELECT 1 FROM "Attribution" a WHERE a."pageVerId" = pv.id AND a."userId" = u.id)
    )
    AND NOT EXISTS (
      SELECT 1 FROM "HiddenForumThread" h JOIN "ForumPost" fp ON fp."threadId" = h.id
      WHERE fp."createdByWikidotId" = u."wikidotId"
    )
    AND NOT EXISTS (
      SELECT 1 FROM "HiddenForumPost" h JOIN "ForumPost" fp ON fp.id = h.id
      WHERE fp."createdByWikidotId" = u."wikidotId"
    );

COMMIT;
