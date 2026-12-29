import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { PageMetricMonitorJob } from '../src/jobs/PageMetricMonitorJob.js';
import { findSuppressedDedupeKeys } from '../src/jobs/NotificationDispatchJob.js';

const url = process.env.MODERATION_TEST_DATABASE_URL;

test('moderation cancels queued deliveries and cannot synthesize new edits', { skip: !url }, async () => {
  assert.equal(new URL(url!).pathname, '/scpper_moderation_test');
  const prisma = new PrismaClient({ datasourceUrl: url });
  const rollback = new Error('fixture rollback');
  try {
    await prisma.$transaction(async tx => {
      const db = tx as unknown as PrismaClient;
      const monitor = new PageMetricMonitorJob(db);
      await tx.$executeRaw`INSERT INTO "Page" (id,"wikidotId",url,"currentUrl","updatedAt")
        VALUES (81,81001,'fixture','https://example.invalid/fixture',now())`;
      await tx.$executeRaw`INSERT INTO "PageVersion" (id,"pageId","wikidotId",title,"validFrom","updatedAt")
        VALUES (82,81,81001,'fixture',now(),now())`;
      await tx.$executeRaw`INSERT INTO "User" (id,"wikidotId","displayName") VALUES (83,83001,'owner'),(84,84001,'editor')`;
      await tx.$executeRaw`INSERT INTO "Revision" (id,"pageVersionId","userId","wikidotId",timestamp,type)
        VALUES (85,82,84,85001,now(),'SOURCE_CHANGED')`;
      const watch = await tx.pageMetricWatch.create({
        data: { pageId: 81, userId: 83, metric: 'REVISION_COUNT', source: 'AUTO_OWNERSHIP', lastObserved: 1 }
      });
      const scan = async () => {
        await monitor.processRevisionChanges([81]);
        return tx.pageMetricWatch.findUniqueOrThrow({ where: { id: watch.id } });
      };
      const restore = () => tx.$executeRaw`UPDATE "ContentModerationRule" SET "revokedAt" = now(), "revokedBy" = 'tester'
        WHERE "createdBy" = 'jobs-fixture' AND "revokedAt" IS NULL`;
      await tx.$executeRaw`INSERT INTO "ContentModerationRule" (type,"pageWikidotId",reason,"createdBy")
        VALUES ('PAGE',81001,'test','jobs-fixture')`;
      assert.equal((await scan()).lastObserved, 1);
      await restore();
      assert.equal((await scan()).lastObserved, 1);
      await tx.$executeRaw`INSERT INTO "ContentModerationRule" (type,"userWikidotId",reason,"createdBy")
        VALUES ('USER_REVISION',84001,'test','jobs-fixture')`;
      assert.equal((await scan()).lastObserved, 0);
      await restore();
      assert.equal((await scan()).lastObserved, 1);
      assert.equal(await tx.pageMetricAlert.count({ where: { watchId: watch.id } }), 0);

      await tx.$executeRaw`INSERT INTO "User" (id,"wikidotId","displayName") VALUES (94,94001,'new editor')`;
      await tx.$executeRaw`INSERT INTO "ContentModerationRule" (type,"userWikidotId",reason,"createdBy")
        VALUES ('USER_REVISION',94001,'test','jobs-fixture')`;
      await restore();
      await scan();
      // A non-string default from a preview build also represents no active rules.
      await tx.pageMetricWatch.update({ where: { id: watch.id }, data: { config: { revisionPolicyVersion: 0 } } });
      await tx.$executeRaw`INSERT INTO "Revision" (id,"pageVersionId","userId","wikidotId",timestamp,type)
        VALUES (86,82,94,86001,now(),'SOURCE_CHANGED')`;
      assert.equal((await scan()).lastObserved, 2);
      const alert = await tx.pageMetricAlert.findFirstOrThrow({ where: { watchId: watch.id } });
      assert.equal(alert.diffValue, 1);

      await tx.$executeRaw`INSERT INTO "ForumCategory" (id,title,"updatedAt") VALUES (80,'fixture',now())`;
      await tx.$executeRaw`INSERT INTO "ForumThread" (id,"categoryId",title,"updatedFieldAt") VALUES (89,80,'fixture',now())`;
      await tx.$executeRaw`INSERT INTO "ForumPost" (id,"threadId",title) VALUES (88,89,'first'),(91,89,'second')`;
      await tx.$executeRaw`INSERT INTO "ForumInteractionAlert" (id,"recipientUserId",type,"postId","threadId")
        VALUES (87,83,'DIRECT_REPLY',88,89),(90,83,'DIRECT_REPLY',91,89)`;
      await tx.$executeRaw`INSERT INTO "UserFollow" (id,"followerId","targetUserId") VALUES (92,83,84)`;
      await tx.$executeRaw`INSERT INTO "UserActivityAlert" (id,"followId","followerId","targetUserId","pageId",type,"revisionId")
        VALUES (93,92,83,84,81,'REVISION',86)`;
      const metric = `pma:${alert.id}:2:0`;
      const keys = [metric, 'uaa:93:86', 'uaa:93:85', 'fia:87', 'fia:90', 'fia:404', 'bad'];
      assert.deepEqual(await findSuppressedDedupeKeys(db, keys), new Set(['uaa:93:85', 'fia:404', 'bad']));
      await tx.$executeRaw`INSERT INTO "ContentModerationRule" (type,"forumPostId",reason,"createdBy")
        VALUES ('FORUM_POST',88,'test','jobs-fixture')`;
      await tx.$executeRaw`INSERT INTO "ContentModerationRule" (type,"pageWikidotId",reason,"createdBy")
        VALUES ('PAGE',81001,'test','jobs-fixture')`;
      assert.deepEqual(await findSuppressedDedupeKeys(db, keys), new Set(keys.filter(key => key !== 'fia:90')));
      await tx.$executeRaw`UPDATE "ForumInteractionAlert" SET "acknowledgedAt" = now() WHERE id = 90`;
      assert.deepEqual(await findSuppressedDedupeKeys(db, keys), new Set(keys));
      // Simulate a preference write between loading the watch and saving its baseline.
      await restore();
      await tx.pageMetricWatch.update({ where: { id: watch.id }, data: { lastObserved: null } });
      const race = new PageMetricMonitorJob({
        $queryRaw: db.$queryRaw.bind(db),
        pageMetricWatch: {
          findMany: async () => {
            const original = await tx.pageMetricWatch.findMany({ where: { id: watch.id } });
            await tx.pageMetricWatch.update({
              where: { id: watch.id }, data: { config: { revisionFilter: 'NON_OWNER' }, lastObserved: null }
            });
            return original;
          },
          updateMany: tx.pageMetricWatch.updateMany.bind(tx.pageMetricWatch)
        }
      } as unknown as PrismaClient);
      await race.processRevisionChanges([81]);
      const saved = await tx.pageMetricWatch.findUniqueOrThrow({ where: { id: watch.id } });
      assert.deepEqual(saved.config, { revisionFilter: 'NON_OWNER' });
      assert.equal(saved.lastObserved, null);
      throw rollback;
    }, { timeout: 15000 });
    assert.fail('expected a rolled-back fixture');
  } catch (err) {
    if (err !== rollback) throw err;
  } finally {
    await prisma.$disconnect();
  }
});
