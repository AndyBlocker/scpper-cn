import { createServer as createUpstream, get as httpGet } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { createServer } from '../src/start';

jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation(() => ({
    query: async (sql: string, params?: [number[]]) => {
      if (sql.includes('AS profiles')) return { rows: [{ epoch: '1', hidden: [], profiles: [{ id: 5, wikidotId: 42 }] }] };
      if (sql.includes('FROM "HiddenUserProfile"')) return { rows: params?.[0].includes(42) ? [{}] : [] };
      throw new Error('Unexpected query in avatar test');
    }
  }))
}));

test('the full BFF stack guards direct and legacy avatars before proxying', async () => {
  const paths: string[] = [];
  const upstream = createUpstream((req, res) => {
    paths.push(req.url!);
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end('fixture');
  });
  const previous = process.env.AVATAR_AGENT_BASE_URL;
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  try {
    process.env.AVATAR_AGENT_BASE_URL = 'http://127.0.0.1:' + (upstream.address() as AddressInfo).port;
    const app = await createServer();
    for (const path of ['/avatar/42', '/avatar/%34%32?x=1', '/avatar/00042', '/avatar//42', '/avatar/%2F42']) {
      await request(app).get(path).expect(404);
    }
    await request(app).head('/avatar//42').expect(404);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const port = (server.address() as AddressInfo).port;
      const status = await new Promise<number | undefined>((resolve, reject) => {
        httpGet({ host: '127.0.0.1', port, path: 'http://localhost/avatar/42' }, res => {
          res.resume();
          resolve(res.statusCode);
        }).on('error', reject);
      });
      expect(status).toBe(404);
    } finally {
      server.close();
    }
    for (const path of ['/css-proxy', '/api/css-proxy']) {
      for (const query of ['userid=42', 'userid=7&amp;userid=42']) {
        const url = 'https://www.wikidot.com/avatar.php?' + query;
        await request(app).get(path).query({ url }).expect(404);
        await request(app).get(path).query({ url }).set('Accept', 'text/css').expect(404);
      }
    }
    expect(paths).toEqual([]);
    await request(app).get('/avatar/7').expect(200);
    await request(app).get('/avatar/default').expect(200);
    expect(paths).toEqual(['/avatar/7', '/avatar/default']);
  } finally {
    if (previous == null) delete process.env.AVATAR_AGENT_BASE_URL;
    else process.env.AVATAR_AGENT_BASE_URL = previous;
    upstream.close();
  }
});
