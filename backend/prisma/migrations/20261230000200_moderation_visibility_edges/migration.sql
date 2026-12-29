BEGIN;

-- The bridge re-parents revisions and sources during snapshot rollovers.
-- Their stable identity is (page, Wikidot revision), not pageVersionId.
CREATE VIEW "ModeratedSourceRevision" AS
  SELECT DISTINCT pv."pageId", r.id, r."wikidotId",
    r.type IN ('PAGE_CREATED', 'SOURCE_CHANGED') AS "changesSource"
  FROM "HiddenRevision" h
  JOIN "Revision" r ON r.id = h.id
  JOIN "PageVersion" pv ON pv.id = r."pageVersionId";

CREATE OR REPLACE VIEW "HiddenSource" AS
  SELECT DISTINCT s.id, s."pageVersionId", s."isLatest"
  FROM "ModeratedSourceRevision" h
  JOIN "PageVersion" pv ON pv."pageId" = h."pageId"
  JOIN "SourceVersion" s ON s."pageVersionId" = pv.id
  WHERE s."revisionId" = h.id OR s."revisionNumber" = h."wikidotId"
    OR (h."changesSource" AND s."revisionId" IS NULL AND s."revisionNumber" IS NULL);

-- A PageVersion can retain a copy of the body after its SourceVersion moved.
-- On affected pages only serve historical copies with proven public provenance.
CREATE OR REPLACE VIEW "PublicHistoryVersion" AS
  WITH hidden AS MATERIALIZED (
    SELECT pv."pageId", pv.id AS "pageVersionId", s.source, h."isLatest"
    FROM "HiddenSource" h JOIN "SourceVersion" s ON s.id = h.id
    JOIN "PageVersion" pv ON pv.id = h."pageVersionId"
  )
  SELECT pv.* FROM "PublicPageVersion" pv
  WHERE NOT EXISTS (
    SELECT 1 FROM hidden h WHERE h."pageId" = pv."pageId"
      AND ((h."pageVersionId" = pv.id AND h."isLatest") OR h.source = pv.source)
  ) AND (
    pv."pageId" NOT IN (SELECT "pageId" FROM "ModeratedSourceRevision" WHERE "changesSource")
    OR EXISTS (
      SELECT 1 FROM "PageVersion" owner
      JOIN "SourceVersion" s ON s."pageVersionId" = owner.id
      JOIN "Revision" r ON r."pageVersionId" = owner.id
        AND (r.id = s."revisionId" OR (s."revisionId" IS NULL AND r."wikidotId" = s."revisionNumber"))
      WHERE owner."pageId" = pv."pageId" AND s.source = pv.source
        AND s.id NOT IN (SELECT id FROM "HiddenSource")
    )
  );

CREATE FUNCTION moderation_slug(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT lower(btrim(regexp_replace(split_part(split_part(btrim($1), '#', 1), '?', 1),
    '^(https?:)?//[^/]+/?', '', 'i'), '/'))
$$;

-- Resolve aliases once for both references and unlinked page discussions.
-- A live public owner takes priority when a deleted article's slug is reused.
CREATE INDEX moderation_live_slug ON "Page" (moderation_slug("currentUrl")) WHERE NOT "isDeleted";
CREATE VIEW "HiddenPageAlias" AS
  SELECT DISTINCT moderation_slug(alias) AS slug
  FROM "HiddenPage" h JOIN "Page" p ON p.id = h.id
  CROSS JOIN LATERAL unnest(ARRAY[p."currentUrl", p.url] || p."urlHistory") AS aliases(alias)
  WHERE moderation_slug(alias) <> ''
    AND NOT EXISTS (
      SELECT 1 FROM "PublicPage" owner
      WHERE NOT owner."isDeleted" AND moderation_slug(owner."currentUrl") = moderation_slug(alias)
    );

CREATE OR REPLACE VIEW "HiddenForumThread" AS
  SELECT t.id FROM "ForumThread" t JOIN "HiddenPage" h ON h.id = t."pageId"
  UNION
  SELECT "forumThreadId" FROM "ContentModerationRule"
  WHERE type = 'FORUM_THREAD' AND "revokedAt" IS NULL
  UNION
  SELECT t.id FROM "ForumThread" t
  WHERE t."pageId" IS NULL AND t."categoryId" = 675245
    AND lower(btrim(t.title)) IN (SELECT slug FROM "HiddenPageAlias");

COMMIT;
