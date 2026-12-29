-- One-time moderation decision for the reviewed incident. Match existing data
-- only. Do not seed unrelated installations or reinstate a revoked rule on sync.
BEGIN;

WITH confirmed_pages AS (
  SELECT p."wikidotId"
  FROM "Page" p
  WHERE p."wikidotId" IN (1470383088, 1470383090, 1470383127)
    AND EXISTS (
      SELECT 1 FROM "PageVersion" pv
      JOIN "Revision" r ON r."pageVersionId" = pv.id
      JOIN "User" u ON u.id = r."userId"
      WHERE pv."pageId" = p.id AND r.type = 'PAGE_CREATED'
        AND u."wikidotId" = 10621051
    )
)
INSERT INTO "ContentModerationRule" (type, "pageWikidotId", "userWikidotId", reason, "createdBy")
SELECT 'PAGE'::"ContentModerationType", "wikidotId", NULL::int, '隐藏经核实的违规页面', 'migration:initial-moderation'
FROM confirmed_pages
UNION ALL
SELECT 'USER_REVISION'::"ContentModerationType", NULL::int, 10621051, '隐藏关联账号的违规修订', 'migration:initial-moderation'
WHERE EXISTS (SELECT 1 FROM confirmed_pages)
ON CONFLICT DO NOTHING;

COMMIT;
