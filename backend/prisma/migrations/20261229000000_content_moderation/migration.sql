BEGIN;

CREATE TYPE "ContentModerationType" AS ENUM ('PAGE', 'USER_REVISION', 'REVISION');

CREATE TABLE "ContentModerationRule" (
  id SERIAL PRIMARY KEY,
  type "ContentModerationType" NOT NULL,
  "pageWikidotId" INTEGER CHECK ("pageWikidotId" > 0),
  "userWikidotId" INTEGER CHECK ("userWikidotId" > 0),
  "revisionWikidotId" INTEGER CHECK ("revisionWikidotId" > 0),
  reason VARCHAR(500) NOT NULL CHECK (btrim(reason) <> ''),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedBy" TEXT,
  "revokedAt" TIMESTAMPTZ(3),
  CHECK (("revokedAt" IS NULL) = ("revokedBy" IS NULL)),
  CHECK (
    (type = 'PAGE' AND "pageWikidotId" IS NOT NULL AND "userWikidotId" IS NULL AND "revisionWikidotId" IS NULL)
    OR (type = 'USER_REVISION' AND "userWikidotId" IS NOT NULL AND "pageWikidotId" IS NULL AND "revisionWikidotId" IS NULL)
    OR (type = 'REVISION' AND "pageWikidotId" IS NOT NULL AND "userWikidotId" IS NULL AND "revisionWikidotId" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX moderation_active_target ON "ContentModerationRule"
  (type, COALESCE("pageWikidotId", 0), COALESCE("userWikidotId", 0), COALESCE("revisionWikidotId", 0))
  WHERE "revokedAt" IS NULL;

-- Shared policy for the BFF and notification workers. The synchronizer and
-- historical aggregate jobs continue to read and write the original tables.
CREATE VIEW "HiddenPage" AS
  SELECT p.id, p."wikidotId", p."currentUrl"
  FROM "ContentModerationRule" m JOIN "Page" p ON p."wikidotId" = m."pageWikidotId"
  WHERE m.type = 'PAGE' AND m."revokedAt" IS NULL;

CREATE VIEW "PublicPage" AS
  SELECT * FROM "Page" WHERE id NOT IN (SELECT id FROM "HiddenPage");

-- The deletion snapshot often has a NULL wikidotId. Match all versions by pageId.
CREATE VIEW "PublicPageVersion" AS
  SELECT * FROM "PageVersion" WHERE "pageId" NOT IN (SELECT id FROM "HiddenPage");

CREATE VIEW "HiddenRevision" AS
  SELECT r.id, r."pageVersionId", r."wikidotId"
  FROM "ContentModerationRule" m
  JOIN "User" u ON u."wikidotId" = m."userWikidotId"
  JOIN "Revision" r ON r."userId" = u.id
  WHERE m.type = 'USER_REVISION' AND m."revokedAt" IS NULL
  UNION ALL
  SELECT r.id, r."pageVersionId", r."wikidotId"
  FROM "ContentModerationRule" m
  JOIN "Page" p ON p."wikidotId" = m."pageWikidotId"
  JOIN "PageVersion" pv ON pv."pageId" = p.id
  JOIN "Revision" r ON r."pageVersionId" = pv.id AND r."wikidotId" = m."revisionWikidotId"
  WHERE m.type = 'REVISION' AND m."revokedAt" IS NULL;

CREATE VIEW "PublicRevision" AS
  SELECT * FROM "Revision" WHERE id NOT IN (SELECT id FROM "HiddenRevision")
    AND "pageVersionId" NOT IN (
      SELECT pv.id FROM "PageVersion" pv JOIN "HiddenPage" h ON h.id = pv."pageId"
    );

-- Older imports may record the Wikidot revision number without the local FK.
CREATE VIEW "HiddenSource" AS
  SELECT s.id, s."pageVersionId", s."isLatest"
  FROM "HiddenRevision" h JOIN "SourceVersion" s ON s."pageVersionId" = h."pageVersionId"
    AND (s."revisionId" = h.id OR (s."revisionId" IS NULL AND s."revisionNumber" = h."wikidotId"));

CREATE VIEW "PublicSourceVersion" AS
  SELECT * FROM "SourceVersion" WHERE id NOT IN (SELECT id FROM "HiddenSource")
    AND "pageVersionId" NOT IN (
      SELECT pv.id FROM "PageVersion" pv JOIN "HiddenPage" h ON h.id = pv."pageId"
    );

CREATE VIEW "PublicHistoryVersion" AS
  SELECT * FROM "PublicPageVersion" WHERE id NOT IN (SELECT "pageVersionId" FROM "HiddenSource" WHERE "isLatest");

CREATE VIEW "PublicUserActivityAlert" AS
  SELECT * FROM "UserActivityAlert"
  WHERE "pageId" NOT IN (SELECT id FROM "HiddenPage")
    AND (type <> 'REVISION' OR (
      ("revisionId" IS NULL OR "revisionId" NOT IN (SELECT id FROM "HiddenRevision"))
      AND "targetUserId" NOT IN (
        SELECT u.id FROM "ContentModerationRule" m JOIN "User" u ON u."wikidotId" = m."userWikidotId"
        WHERE m.type = 'USER_REVISION' AND m."revokedAt" IS NULL
      )
    ));

CREATE VIEW "PublicPageMetricAlert" AS
  SELECT * FROM "PageMetricAlert" WHERE "pageId" NOT IN (SELECT id FROM "HiddenPage");

-- A discussion title or notification can repeat its parent page title.
CREATE VIEW "HiddenForumThread" AS
  SELECT id FROM "ForumThread" WHERE "pageId" IN (SELECT id FROM "HiddenPage");

CREATE VIEW "PublicForumThread" AS
  SELECT * FROM "ForumThread" WHERE id NOT IN (SELECT id FROM "HiddenForumThread");

CREATE VIEW "PublicForumPost" AS
  SELECT * FROM "ForumPost" WHERE "threadId" NOT IN (SELECT id FROM "HiddenForumThread");

CREATE VIEW "PublicForumInteractionAlert" AS
  SELECT * FROM "ForumInteractionAlert"
  WHERE ("pageId" IS NULL OR "pageId" NOT IN (SELECT id FROM "HiddenPage"))
    AND "threadId" NOT IN (SELECT id FROM "HiddenForumThread");

-- Only suppress cached activity fields for people who have hidden events.
-- The full profile endpoint then reconstructs first/last from public activity.
CREATE VIEW "PublicUserProfile" AS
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
    );

COMMIT;
