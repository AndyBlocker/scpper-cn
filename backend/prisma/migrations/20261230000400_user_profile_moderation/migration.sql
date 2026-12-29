BEGIN;

ALTER TABLE "ContentModerationRule"
  DROP CONSTRAINT moderation_target_shape,
  ADD CONSTRAINT moderation_target_shape CHECK (
    CASE type
      WHEN 'PAGE' THEN "pageWikidotId" IS NOT NULL
      WHEN 'USER_REVISION' THEN "userWikidotId" IS NOT NULL
      WHEN 'USER_PROFILE' THEN "userWikidotId" IS NOT NULL
      WHEN 'REVISION' THEN "pageWikidotId" IS NOT NULL AND "revisionWikidotId" IS NOT NULL
      WHEN 'FORUM_THREAD' THEN "forumThreadId" IS NOT NULL
      WHEN 'FORUM_POST' THEN "forumPostId" IS NOT NULL
      ELSE false
    END AND num_nonnulls("pageWikidotId", "userWikidotId", "revisionWikidotId", "forumThreadId", "forumPostId")
      = CASE WHEN type = 'REVISION' THEN 2 ELSE 1 END
  );

CREATE VIEW "HiddenUserProfile" AS
  SELECT u.id, u."wikidotId" FROM "ContentModerationRule" m
  JOIN "User" u ON u."wikidotId" = m."userWikidotId"
  WHERE m.type = 'USER_PROFILE' AND m."revokedAt" IS NULL;

-- Profiles, search, ranks and other discovery queries must exclude the row.
CREATE VIEW "PublicUser" AS
  SELECT * FROM "User" WHERE id NOT IN (SELECT id FROM "HiddenUserProfile");

-- Keep the join key for distinct authors and votes. Suppress the public
-- identifier as well as both names so clients cannot link or fetch an avatar.
CREATE VIEW "PublicAuthor" AS
  SELECT u.id,
         CASE WHEN h.id IS NULL THEN u."wikidotId" END AS "wikidotId",
         CASE WHEN h.id IS NULL THEN u."displayName" ELSE '[用户已隐藏]' END AS "displayName",
         CASE WHEN h.id IS NULL THEN u.username END AS username,
         u."isGuest"
  FROM "User" u LEFT JOIN "HiddenUserProfile" h ON h.id = u.id;

-- Forum names are denormalized. Hiding a profile must not remove a single
-- thread, reply, parent relationship, timestamp or floor.
CREATE OR REPLACE VIEW "PublicForumThread" AS
  SELECT t.id, t."categoryId", t.title, t.description,
    CASE WHEN h.id IS NULL THEN t."createdByName" ELSE '[用户已隐藏]' END AS "createdByName",
    CASE WHEN h.id IS NULL THEN t."createdByWikidotId" END AS "createdByWikidotId",
    t."createdAt", t."postCount", t."postCountAtSync", t."isDeleted",
    t."lastSyncedAt", t."pageId", t."syncedAt", t."updatedFieldAt"
  FROM "ForumThread" t LEFT JOIN "HiddenUserProfile" h ON h."wikidotId" = t."createdByWikidotId"
  WHERE t.id NOT IN (SELECT id FROM "HiddenForumThread");

CREATE OR REPLACE VIEW "PublicForumPost" AS
  SELECT p.id, p."threadId", p."parentId", p.title, p."textHtml",
    CASE WHEN h.id IS NULL THEN p."createdByName" ELSE '[用户已隐藏]' END AS "createdByName",
    CASE WHEN h.id IS NULL THEN p."createdByWikidotId" END AS "createdByWikidotId",
    p."createdByType", p."createdAt", p."editedAt", p."isDeleted", p."syncedAt",
    (h.id IS NOT NULL) AS "authorHidden"
  FROM "ForumPost" p LEFT JOIN "HiddenUserProfile" h ON h."wikidotId" = p."createdByWikidotId"
  WHERE p."threadId" NOT IN (SELECT id FROM "HiddenForumThread")
    AND p.id NOT IN (SELECT id FROM "HiddenForumPost");

-- A queued digest can contain the actor's previous display name.
CREATE OR REPLACE VIEW "PublicForumInteractionAlert" AS
  SELECT * FROM "ForumInteractionAlert"
  WHERE ("pageId" IS NULL OR "pageId" NOT IN (SELECT id FROM "HiddenPage"))
    AND "threadId" NOT IN (SELECT id FROM "HiddenForumThread")
    AND "postId" NOT IN (SELECT id FROM "HiddenForumPost")
    AND ("parentPostId" IS NULL OR "parentPostId" NOT IN (SELECT id FROM "HiddenForumPost"))
    AND ("actorUserId" IS NULL OR "actorUserId" NOT IN (SELECT id FROM "HiddenUserProfile"))
    AND ("actorWikidotId" IS NULL OR "actorWikidotId" NOT IN (SELECT "wikidotId" FROM "HiddenUserProfile"));

CREATE OR REPLACE VIEW "PublicUserActivityAlert" AS
  SELECT * FROM "UserActivityAlert"
  WHERE "targetUserId" NOT IN (SELECT id FROM "HiddenUserProfile")
    AND "pageId" NOT IN (SELECT id FROM "HiddenPage")
    AND (type <> 'REVISION' OR (
      ("revisionId" IS NULL OR "revisionId" NOT IN (SELECT id FROM "HiddenRevision"))
      AND "targetUserId" NOT IN (
        SELECT u.id FROM "ContentModerationRule" m JOIN "User" u ON u."wikidotId" = m."userWikidotId"
        WHERE m.type = 'USER_REVISION' AND m."revokedAt" IS NULL
      )
    ));

CREATE OR REPLACE VIEW "PublicUserProfile" AS
  SELECT u.id, u."wikidotId", u."displayName", u.username, u."isGuest",
    activity."firstActivityAt", activity."firstActivityType", activity."firstActivityDetails", activity."lastActivityAt"
  FROM "PublicUser" u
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
