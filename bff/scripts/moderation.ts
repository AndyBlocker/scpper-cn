import 'dotenv/config';
import { userInfo } from 'node:os';
import pg from 'pg';
import { addRule, inspectTarget, listRules, parseTarget, revokeRule, validId } from '../src/web/utils/moderation.js';

const usage = [
  'npm run moderation -- list [offset]',
  'npm run moderation -- preview PAGE|USER_REVISION|USER_PROFILE|FORUM_POST <wikidotId>',
  'npm run moderation -- preview REVISION <pageWikidotId> <revisionWikidotId>',
  'npm run moderation -- add PAGE|USER_REVISION|USER_PROFILE|FORUM_POST <wikidotId> "<reason>"',
  'npm run moderation -- add REVISION <pageWikidotId> <revisionWikidotId> "<reason>"',
  'npm run moderation -- revoke <ruleId>'
].join('\n');

async function main(pool: pg.Pool, [action, type, id, ...args]: string[]) {
  const actor = 'cli:' + userInfo().username;
  if (action === 'list' && id == null && /^\d{1,9}$/.test(type ?? '0')) {
    return listRules(pool, 'all', null, Number(type ?? 0));
  }
  if (action === 'revoke' && validId(Number(type)) && id == null) {
    const rule = await revokeRule(pool, Number(type), actor);
    if (!rule) throw new Error('Rule is missing or already revoked');
    return rule;
  }
  const target = parseTarget(type === 'FORUM_POST'
    ? { type, forumPostId: Number(id) }
    : type === 'USER_REVISION' || type === 'USER_PROFILE'
    ? { type, userWikidotId: Number(id) }
    : { type, pageWikidotId: Number(id), revisionWikidotId: type === 'REVISION' ? Number(args.shift()) : undefined });
  if (!target || !['add', 'preview'].includes(action) || args.length !== Number(action === 'add')) {
    throw new Error(usage);
  }
  const preview = await inspectTarget(pool, target);
  if (!preview) throw new Error('Target not found');
  if (action === 'preview') return preview;
  const reason = args[0].trim();
  if (!reason || reason.length > 500) throw new Error('Reason must contain 1–500 characters');
  const rule = await addRule(pool, target, reason, actor);
  if (!rule) throw new Error('Rule already active');
  return rule;
}

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  console.log(JSON.stringify(await main(pool, process.argv.slice(2)), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Command failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
