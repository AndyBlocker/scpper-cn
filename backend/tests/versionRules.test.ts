import assert from 'node:assert/strict';
import test from 'node:test';
import { DirtyQueueStore } from '../src/core/store/DirtyQueueStore.js';
import { PageVersionStore } from '../src/core/store/PageVersionStore.js';
import { normalizeTitle, shouldCreateNewVersion } from '../src/core/store/versionRules.js';

const page = { id: 1, wikidotId: 100, currentUrl: 'http://x/main', isDeleted: false };
const version = {
  id: 10, title: 'Untitled', tags: ['a'], category: null, source: 's', textContent: 't',
  rating: 1, voteCount: 1, revisionCount: 1, attributionCount: 1, isDeleted: false
};
const staging = {
  url: page.currentUrl, title: '', tags: ['a'], category: '_default',
  rating: 1, voteCount: 1, revisionCount: 1, attributionCount: 1, isDeleted: false
};
const remote = { title: '', tags: ['a'], source: 's', textContent: 't' };

const check = (v: object, s: object) => {
  const store = new DirtyQueueStore({} as any) as any;
  return store.processStagingPage(s, page, v);
};

test('空标题统一成 Untitled，正常标题原样保留', () => {
  for (const empty of ['', null, undefined]) assert.equal(normalizeTitle(empty), 'Untitled');
  assert.equal(normalizeTitle('SCP-CN-001'), 'SCP-CN-001');
});

test('远端标题为空、库里是 Untitled：不入队，也不开新版本', () => {
  for (const title of ['', null]) {
    const result = check(version, { ...staging, title });
    assert.equal(result.needPhaseB, false);
    assert.deepEqual(result.reasons, []);
    assert.equal(shouldCreateNewVersion(version, { ...remote, title }), false);
  }
});

test('标题真的变了仍然入队并开新版本', () => {
  for (const [from, to] of [['Untitled', '首页'], ['首页', ''], ['旧名', '新名']]) {
    assert.deepEqual(check({ ...version, title: from }, { ...staging, title: to }).reasons, ['title_changed']);
    assert.equal(shouldCreateNewVersion({ ...version, title: from }, { ...remote, title: to }), true);
  }
});

test('空标题页面的正文、标签或票数变化照常处理', () => {
  assert.equal(shouldCreateNewVersion(version, { ...remote, source: 's2' }), true);
  assert.equal(shouldCreateNewVersion(version, { ...remote, tags: ['b'] }), true);
  assert.deepEqual(check(version, { ...staging, voteCount: 2 }).reasons, ['vote_count_changed']);
});

test('空源码、空正文和库里的 null 视为相同，真的变化仍开新版本', () => {
  const empty = { ...version, title: '首页', source: null, textContent: null };
  assert.equal(shouldCreateNewVersion(empty, { title: '首页', source: '', textContent: '' }), false);
  assert.equal(shouldCreateNewVersion(empty, { title: '首页', source: 's', textContent: '' }), true);
  assert.equal(shouldCreateNewVersion({ ...empty, textContent: 't' }, { title: '首页', source: '', textContent: '' }), true);
});

test('没有拿到标题字段时不当作变更', () => {
  assert.equal(shouldCreateNewVersion({ ...version, title: '首页' }, { source: 's' }), false);
});

test('更新现有版本时空标题也写成 Untitled，缺失则不动', async () => {
  const written: any[] = [];
  const prisma = { pageVersion: { update: async (args: any) => { written.push(args.data.title); } } };
  const store = new PageVersionStore(prisma as any) as any;
  for (const title of ['', '首页', undefined, null]) await store.updateExistingVersion(10, { title });
  assert.deepEqual(written, ['Untitled', '首页', undefined, undefined]);
});
