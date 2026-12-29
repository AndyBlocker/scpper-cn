import request from 'supertest';
import { createServer } from '../src/start';
const queryMock = jest.fn();

// This suite mocks route-specific queries. Policy and cache epochs use separate integration tests.
jest.mock('../src/web/utils/contentVisibility', () => ({
  contentVisibility: () => (_req: unknown, _res: unknown, next: () => void) => next()
}));

jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation(() => ({
    query: queryMock
  }))
}));

describe('Pages routes', () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  test('GET /pages returns list', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{
        wikidotId: 123,
        url: 'http://scp-wiki-cn.wikidot.com/scp-001',
        title: 'SCP-001',
        rating: 100
      }]
    });
    const app = await createServer();
    const res = await request(app).get('/pages').expect(200);
    expect(res.body[0].wikidotId).toBe(123);
  });

  test('GET /pages/by-url requires url', async () => {
    queryMock.mockResolvedValue({ rows: [] });
    const app = await createServer();
    await request(app).get('/pages/by-url').expect(400);
  });

  test('GET /pages/by-id returns deleted page with fallback data', async () => {
    const deletedRow = {
      pageVersionId: 2048,
      pageId: 99,
      wikidotId: null,
      pageWikidotId: 1460481841,
      isDeleted: true,
      validFrom: '2024-01-02T03:04:05.000Z',
      deletedAt: '2024-01-02T03:04:05.000Z',
      tags: [],
      title: null,
      alternateTitle: null,
      category: null,
      rating: null,
      voteCount: null,
      revisionCount: null,
      commentCount: null,
      attributionCount: null
    } as const;

    const fallbackRow = {
      pageVersionId: 2047,
      rating: 12,
      voteCount: 34,
      revisionCount: 2,
      commentCount: 5,
      attributionCount: 1,
      tags: ['test-tag'],
      title: 'Live title',
      alternateTitle: 'Alt title',
      category: 'scp',
      wikidotId: 1460481841
    } as const;

    queryMock.mockImplementation((sql: string) => {
      if (sql.includes('"PageVersionImage"')) {
        return Promise.resolve({ rows: [] });
      }
      if (sql.includes('FROM "PublicPageVersion" pv') && sql.includes('ORDER BY pv."validTo" IS NULL')) {
        return Promise.resolve({ rows: [deletedRow] });
      }
      if (sql.includes('FROM "PublicPageVersion"') && sql.includes('"isDeleted" = false') && !sql.includes('JOIN')) {
        return Promise.resolve({ rows: [fallbackRow] });
      }
      return Promise.resolve({ rows: [] });
    });

    const app = await createServer();
    const res = await request(app)
      .get('/pages/by-id?wikidotId=1460481841')
      .expect(200);

    expect(res.body.isDeleted).toBe(true);
    expect(res.body.wikidotId).toBe(1460481841);
    expect(res.body.title).toBe('Live title');
    expect(res.body.tags).toEqual(['test-tag']);
    expect(res.body).not.toHaveProperty('pageWikidotId');
  });

  test('GET /pages/:wikidotId/references returns parsed references', async () => {
    queryMock.mockImplementation((sql: string) => {
      if (sql.includes('FROM "PublicPage" WHERE "wikidotId" = $1')) {
        return Promise.resolve({ rows: [{ id: 77 }] });
      }
      if (sql.includes('FROM "PublicPageVersion"') && sql.includes('"validTo" IS NULL')) {
        return Promise.resolve({ rows: [{ id: 501, isDeleted: false }] });
      }
      if (sql.includes('FROM "PageReference"')) {
        return Promise.resolve({
          rows: [
            {
              id: 1,
              linkType: 'TRIPLE',
              targetPath: '/scp-173',
              targetFragment: null,
              displayTexts: ['SCP-173'],
              rawTarget: 'scp-173',
              rawText: '[[[scp-173]]]',
              occurrence: 2,
              createdAt: '2024-01-01T00:00:00.000Z',
              updatedAt: '2024-01-02T00:00:00.000Z'
            }
          ]
        });
      }
      return Promise.resolve({ rows: [] });
    });

    const app = await createServer();
    const res = await request(app)
      .get('/pages/1460481841/references')
      .expect(200);

    expect(res.body.wikidotId).toBe(1460481841);
    expect(res.body.pageId).toBe(77);
    expect(res.body.effectiveVersionId).toBe(501);
    expect(Array.isArray(res.body.references)).toBe(true);
    expect(res.body.references[0]).toMatchObject({
      linkType: 'TRIPLE',
      targetPath: '/scp-173',
      occurrence: 2
    });
  });
});

describe('Tags routes', () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  test('GET /tags returns aggregated tags sorted by count desc by default', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ count: 0 }]
    });
    queryMock.mockResolvedValueOnce({
      rows: [
        {
          tag: 'scp',
          page_count: 12,
          latest_page_date: '2024-05-01T00:00:00.000Z'
        }
      ]
    });
    const app = await createServer();
    const res = await request(app).get('/tags').expect(200);

    expect(queryMock).toHaveBeenCalledTimes(2);
    const [cacheSql] = queryMock.mock.calls[0];
    const [sql] = queryMock.mock.calls[1];
    expect(cacheSql).toContain('FROM "TagValidationCache"');
    expect(sql).toContain('CROSS JOIN LATERAL unnest(pv.tags) AS t(tag)');
    expect(sql).toContain('COUNT(DISTINCT pv."pageId")::int as page_count');
    expect(sql).toContain('MAX(pv."createdAt") as latest_page_date');
    expect(sql).toContain('ORDER BY page_count desc');
    expect(res.body.tags[0]).toEqual({
      tag: 'scp',
      pageCount: 12,
      latestActivity: '2024-05-01T00:00:00.000Z'
    });
    expect(res.body.meta.cached).toBe(false);
    expect(res.body.meta.sort).toBe('count');
    expect(res.body.meta.order).toBe('desc');
    expect(res.body.meta.limit).toBeNull();
    expect(res.body.meta.offset).toBeNull();
  });

  test('GET /tags supports alpha sort and pagination', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ count: 1 }] });
    queryMock.mockResolvedValueOnce({ rows: [] });
    const app = await createServer();
    const res = await request(app).get('/tags?sort=alpha&order=asc&limit=5&offset=10').expect(200);

    const [sql, params] = queryMock.mock.calls[1];
    expect(sql).toContain('ORDER BY tag asc');
    expect(sql).toContain('FROM "TagValidationCache"');
    expect(params).toEqual([5, 10]);
    expect(res.body.meta.cached).toBe(true);
  });

  test('GET /tags rejects unsupported sort option', async () => {
    const app = await createServer();
    await request(app).get('/tags?sort=unknown').expect(400);
    expect(queryMock).not.toHaveBeenCalled();
  });
});
