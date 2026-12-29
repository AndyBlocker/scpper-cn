import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { prisma } from '../src/db.js';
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
  const server = express().use(express.json()).use(router).listen(0, '127.0.0.1');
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
    const write = stub(t, prisma, '$transaction', () => { throw new Error('unexpected write'); });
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

  await t.test('rejects missing wallet targets and malformed batch requests', async () => {
    assert.equal((await post('/wallets/preview', { delta: 1 })).status, 400);
    assert.equal((await post('/cards/batch-adjust', { setWeight: 0 })).status, 400);
    assert.equal((await post('/cards/batch-adjust', { poolId: 'other', multiplier: 1.25 })).status, 400);
  });
});
