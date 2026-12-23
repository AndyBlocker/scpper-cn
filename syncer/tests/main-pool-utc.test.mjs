import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import ts from 'typescript';

// 出错的条件是进程时区不是 UTC；CI 机器通常是 UTC，这里固定成生产环境的时区。
process.env.TZ = 'Asia/Shanghai';

const require = createRequire(import.meta.url);
const { prepareValue } = require('pg/lib/utils');
const realPg = require('pg');

async function load(path, prelude, exportsList) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
    transformers: {
      before: [() => node => ts.factory.updateSourceFile(
        node,
        node.statements.filter(statement => !ts.isImportDeclaration(statement)),
      )],
    },
  });
  return import(`data:text/javascript;base64,${Buffer.from(`${prelude}\n${outputText}\n${exportsList}`).toString('base64')}`);
}

test('main pool sends Dates and NOW() to timestamp columns as UTC', async () => {
  const created = [];
  globalThis.__pg = { defaults: realPg.defaults, Pool: class { constructor(options) { created.push(options); } } };
  const source = await readFile(new URL('../src/store/db.ts', import.meta.url), 'utf8');
  const start = source.indexOf('let mainPool');
  const end = source.indexOf('// ── Cleanup ──');
  const { outputText } = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  });
  const db = await import(`data:text/javascript;base64,${Buffer.from(`const pg = globalThis.__pg;\n${outputText}`).toString('base64')}`);

  process.env.DATABASE_URL = 'postgresql://unused';
  db.getMainPool();

  assert.equal(created.length, 1);
  assert.match(created[0].options, /timezone=UTC/i);
  // 真实的 pg 序列化：发出去的文本去掉偏移量之后必须就是 UTC 时间
  assert.match(prepareValue(new Date('2026-04-03T16:59:06Z')), /^2026-04-03T16:59:06\.000\+00:00$/);
});

test('vote dates use the UTC day, matching the main sync', async () => {
  const bridge = await load('../src/bridge/MainDbBridge.ts', 'function getMainPool() {}', '');
  // 北京时间 4 月 4 日 02:00，UTC 仍是 4 月 3 日
  assert.equal(bridge.toVoteDateString(new Date('2026-04-03T18:00:00Z')), '2026-04-03');
  assert.equal(bridge.toVoteDateString(new Date('2026-04-04T00:00:00Z')), '2026-04-04');
});
