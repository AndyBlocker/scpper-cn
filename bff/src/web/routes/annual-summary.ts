import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

// annual-summary 数据根目录：兼容从 bff/ 或 repo root 启动
const DATA_ROOT = (() => {
  const candidates = [
    process.env.ANNUAL_SUMMARY_DATA_DIR,
    path.resolve(process.cwd(), 'data/annual-summary'),
    path.resolve(process.cwd(), 'bff/data/annual-summary')
  ].filter((v): v is string => Boolean(v));

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  return candidates[0] || path.resolve(process.cwd(), 'data/annual-summary');
})();

// 年份白名单：仅允许纯数字
const YEAR_RE = /^\d{4}$/;
// userId 白名单：仅允许纯数字（wikidot userId）
const USER_ID_RE = /^\d+$/;

const CACHE_HEADER = 'no-cache';

// Older annual reports use { wikidotId, displayName }, newer reports use
// { wid, name }. Page objects also have IDs, but carry a title, not a name.
export function publicAnnualData(data: string, hidden?: Set<number>, names?: Set<string>): string {
  if (!hidden?.size) return data;
  const placeholder = '[用户已隐藏]';
  const aliases = new Set(names);
  // Resolve identities while parsing, then apply historical names to bare
  // credits during serialization, regardless of their order in the file.
  const summary = JSON.parse(data, (_key, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    if ('name' in value && hidden.has(Number(value.wid))) {
      if (typeof value.name === 'string' && value.name) aliases.add(value.name);
      value.wid = null;
      value.name = placeholder;
    }
    if (('displayName' in value || 'userName' in value) && hidden.has(Number(value.wikidotId))) {
      for (const name of [value.userName, value.displayName]) {
        if (typeof name === 'string' && name) aliases.add(name);
      }
      value.userId = value.wikidotId = value.userName = value.avatarUrl = null;
      value.displayName = placeholder;
    }
    return value;
  });
  return JSON.stringify(summary, (key, value) => {
    if (key === 'authors' && Array.isArray(value)) {
      return value.map(author => typeof author === 'string' && aliases.has(author) ? placeholder : author);
    }
    return typeof value === 'string' && ['authorDisplayName', 'author', 'authors'].includes(key) && aliases.has(value)
      ? placeholder : value;
  });
}

export function annualSummaryRouter() {
  const router = Router();

  // GET /:year/site.json
  router.get('/:year/site.json', async (req, res) => {
    const { year } = req.params;
    if (!YEAR_RE.test(year)) return res.status(400).json({ error: 'invalid_year' });

    const filePath = path.join(DATA_ROOT, year, 'site.json');
    try {
      const data = await readFile(filePath, 'utf-8');
      res.set('Cache-Control', CACHE_HEADER);
      res.set('Content-Type', 'application/json');
      res.send(publicAnnualData(data, res.locals.hiddenUsers, res.locals.hiddenAuthorNames));
    } catch {
      res.status(404).json({ error: 'not_found' });
    }
  });

  // GET /:year/meta.json
  router.get('/:year/meta.json', async (req, res) => {
    const { year } = req.params;
    if (!YEAR_RE.test(year)) return res.status(400).json({ error: 'invalid_year' });

    const filePath = path.join(DATA_ROOT, year, 'meta.json');
    try {
      const data = await readFile(filePath, 'utf-8');
      res.set('Cache-Control', CACHE_HEADER);
      res.set('Content-Type', 'application/json');
      res.send(publicAnnualData(data, res.locals.hiddenUsers, res.locals.hiddenAuthorNames));
    } catch {
      res.status(404).json({ error: 'not_found' });
    }
  });

  // GET /:year/users/index.json
  router.get('/:year/users/index.json', async (req, res) => {
    const { year } = req.params;
    if (!YEAR_RE.test(year)) return res.status(400).json({ error: 'invalid_year' });

    const filePath = path.join(DATA_ROOT, year, 'users', 'index.json');
    try {
      const data = await readFile(filePath, 'utf-8');
      res.set('Cache-Control', CACHE_HEADER);
      const hidden: Set<number> | undefined = res.locals.hiddenUsers;
      if (hidden?.size) {
        const index = JSON.parse(data);
        for (const id of hidden) delete index.users[id];
        index.totalCount = Object.keys(index.users).length;
        return res.json(index);
      }
      res.set('Content-Type', 'application/json');
      res.send(data);
    } catch {
      res.status(404).json({ error: 'not_found' });
    }
  });

  // GET /:year/users/:userId.json
  router.get('/:year/users/:userId.json', async (req, res) => {
    const { year, userId } = req.params;
    if (!YEAR_RE.test(year)) return res.status(400).json({ error: 'invalid_year' });
    if (!USER_ID_RE.test(userId)) return res.status(400).json({ error: 'invalid_user_id' });

    const filePath = path.join(DATA_ROOT, year, 'users', `${userId}.json`);
    try {
      const data = await readFile(filePath, 'utf-8');
      res.set('Cache-Control', CACHE_HEADER);
      res.set('Content-Type', 'application/json');
      res.send(publicAnnualData(data, res.locals.hiddenUsers, res.locals.hiddenAuthorNames));
    } catch {
      res.status(404).json({ error: 'not_found' });
    }
  });

  return router;
}
