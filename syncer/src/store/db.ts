import { createRequire } from 'module';
import pg from 'pg';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PrismaClientModule = require('../../node_modules/.prisma/syncer-client');
const { PrismaClient: PrismaClientCtor } = PrismaClientModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../../.env') });

// ── Syncer DB (VoteSentinelCache / VoteChangeEvent) ──

let syncerPrisma: any = null;

export function getSyncerPrisma(): any {
  if (!syncerPrisma) {
    const url = process.env.SYNCER_DATABASE_URL;
    if (!url) throw new Error('SYNCER_DATABASE_URL is not set');
    syncerPrisma = new PrismaClientCtor({
      datasources: { db: { url } },
      log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });
  }
  return syncerPrisma;
}

// ── Main DB (read-only, for PageVersion bootstrap) ──

let mainPool: pg.Pool | null = null;

export function getMainPool(): pg.Pool {
  if (!mainPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set (main DB for bootstrap reads)');
    // max used to be 3, which serialized every parallelizable write in
    // MainDbBridge (markPagesDeleted, createNewPageVersion, etc.). 10 lets
    // the bridge exploit concurrency within one run without dwarfing the
    // database's total max_connections (=500 in prod).
    const rawMax = Number(process.env.SYNCER_MAIN_POOL_MAX ?? '10');
    const max = Number.isFinite(rawMax) && rawMax > 0 ? Math.min(rawMax, 50) : 10;
    // 主库的时间列都是 `timestamp without time zone`，约定存 UTC（Prisma 就是这样写的）。
    // 两处都要按 UTC，缺一个就会差 8 小时：
    //   - parseInputDatesAsUTC：node-pg 默认把 JS Date 发成本地时间 + 偏移量，PG 转成无时区类型时丢掉偏移量
    //   - 会话时区：SQL 里的 NOW() 按会话时区转成无时区类型，主库默认是 Asia/Shanghai
    pg.defaults.parseInputDatesAsUTC = true;
    mainPool = new pg.Pool({ connectionString: url, max, options: '-c timezone=UTC' });
  }
  return mainPool;
}

// ── Cleanup ──

let signalsBound = false;

/**
 * 清理所有数据库连接（由 CLI 的 finally 块显式调用）
 */
export async function cleanupDb(): Promise<void> {
  try {
    if (syncerPrisma) await syncerPrisma.$disconnect();
    if (mainPool) await mainPool.end();
  } catch (err) {
    console.error('[db] Cleanup error:', err);
  } finally {
    syncerPrisma = null;
    mainPool = null;
  }
}

/**
 * 空操作 — 保持 API 兼容性。
 * 不再注册 SIGINT/SIGTERM handler（由 SyncerLoop 管理信号）。
 * DB 清理由 CLI finally 块调用 cleanupDb()。
 */
export function bindGracefulShutdown(): void {
  // 不注册信号处理器 — SyncerLoop 自己管理生命周期
  signalsBound = true;
}
