import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { prisma } from '../src/db.js';
import { cardUpdateSchema, publicCardFilter } from '../src/routes/gacha/_helpers.js';
import { registerAdminRoutes } from '../src/routes/gacha/admin.routes.js';
import { INITIAL_WALLET_BALANCE } from '../src/routes/gacha/shared/constants.js';

// Prisma delegates are proxies, so their methods do not have own descriptors.
function stub(t: TestContext, delegate: object, key: string, implementation: (...args: any[]) => unknown) {
  const previous = Reflect.get(delegate, key);
  const fn = t.mock.fn(implementation);
  Reflect.set(delegate, key, fn);
  t.after(() => { Reflect.set(delegate, key, previous); });
  return fn;
}

// Exercise the handlers without a real wallet or draw pool. The production
// router checks requireAdmin before mounting these handlers.
test('admin previews and stale selections', async (t) => {
  const router = express.Router();
  registerAdminRoutes(router);
  const server = express().use(express.json()).use((req, _res, next) => {
    Object.assign(req, { authUser: { id: 'admin' } });
    next();
  }).use(router).listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  function post(path: string, body: unknown) {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  await t.test('batch preview respects search, excludes retired cards and checks for changes', async (t) => {
    let weight = 9;
    const read = stub(t, prisma.gachaCardDefinition, 'findMany', async () => [
      { id: 'first', weight }, { id: 'retired', weight: 0 }
    ]);
    const write = t.mock.fn(() => { throw new Error('unexpected write'); });
    const transaction = stub(t, prisma, '$transaction', (task, options) => {
      assert.equal(options.isolationLevel, 'Serializable');
      return task({ gachaCardDefinition: { findMany: read }, $executeRaw: write });
    });
    const payload = { search: 'Title', includeTags: ['Art'], setWeight: 14 };
    const res = await post('/cards/batch-adjust', { ...payload, preview: true });
    assert.equal(res.status, 200);
    const result = await res.json();
    assert.equal(result.matched, 2);
    assert.equal(result.updated, 1);
    assert.equal(result.retired, 1);
    assert.ok(result.selection);
    assert.deepEqual(read.mock.calls[0].arguments[0].where.AND, [
      { tags: { hasSome: ['art'] } },
      { OR: [{ title: { contains: 'Title', mode: 'insensitive' } }, { tags: { hasSome: ['title'] } }] }
    ]);
    weight++;
    assert.equal((await post('/cards/batch-adjust', { ...payload, selection: result.selection })).status, 409);
    assert.equal((await post('/cards/batch-adjust', payload)).status, 409);
    assert.equal(transaction.mock.callCount(), 1);
    assert.equal(read.mock.callCount(), 2);
    assert.equal(write.mock.callCount(), 0);
  });

  await t.test('wallet preview uses the initialization balance without opening a wallet', async (t) => {
    stub(t, prisma.userAccount, 'findUnique', async () => ({ id: 'fixture' }));
    stub(t, prisma.gachaWallet, 'findUnique', async () => null);
    const create = stub(t, prisma.gachaWallet, 'create', () => { throw new Error('unexpected write'); });
    const res = await post('/wallets/preview', { userId: 'fixture', delta: -INITIAL_WALLET_BALANCE - 1 });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') ?? '', /no-store/);
    const result = await res.json();
    assert.equal(result.balance, INITIAL_WALLET_BALANCE);
    assert.equal(result.willCreate, true);
    assert.equal(result.insufficient, 1);
    assert.ok(result.requestId);
    assert.equal(create.mock.callCount(), 0);
  });

  await t.test('credits work for overdrawn accounts, commits always require expectations', async t => {
    stub(t, prisma.userAccount, 'findUnique', async () => ({ id: 'fixture' }));
    stub(t, prisma.gachaWallet, 'findUnique', async () => ({ balance: -100 }));
    stub(t, prisma.gachaWallet, 'count', async () => 2);
    for (const body of [{ scope: 'user', userId: 'fixture', delta: 10 }, { scope: 'all', delta: 10 }]) {
      const preview = await post('/wallets/preview', body);
      assert.equal((await preview.json()).insufficient, 0);
      assert.equal((await post('/wallets/adjust', body)).status, 400);
    }
  });

  await t.test('managed page images survive updates and arbitrary paths are rejected', () => {
    assert.equal(cardUpdateSchema.parse({ imageUrl: '/page-images/123' }).imageUrl, '/page-images/123');
    for (const imageUrl of ['//other.site', '/private', 'javascript:alert(1)']) {
      assert.equal(cardUpdateSchema.safeParse({ imageUrl }).success, false);
    }
  });

  await t.test('both card identity fields are filtered and unavailable policy fails closed', async t => {
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [{ id: 12, wikidotId: 11002 }] }));
    assert.deepEqual(await publicCardFilter(), { AND: [
      { OR: [{ pageId: null }, { pageId: { notIn: [12] } }] },
      { OR: [{ wikidotId: null }, { wikidotId: { notIn: [11002] } }] }
    ] });
    mock.mock.mockImplementation(async () => Response.json({ items: [{}] }));
    assert.equal(await publicCardFilter(), null);
    mock.mock.mockImplementation(async () => new Response(null, { status: 503 }));
    assert.equal(await publicCardFilter(), null);
  });

  await t.test('rejects missing wallet targets and malformed batch requests', async () => {
    assert.equal((await post('/wallets/preview', { delta: 1 })).status, 400);
    assert.equal((await post('/cards/batch-adjust', { setWeight: 0 })).status, 400);
    assert.equal((await post('/cards/batch-adjust', { poolId: 'other', multiplier: 1.25 })).status, 400);
  });
});
