import { Router } from 'express';
import type { Pool } from 'pg';
import type { RedisClientType } from 'redis';
import { getReadPoolSync } from '../utils/dbPool.js';

export function referencesRouter(pool: Pool, _redis: RedisClientType | null) {
  const router = Router();

  // 读写分离：references 全部是读操作，使用从库
  const readPool = getReadPoolSync(pool);

  router.get('/graph', async (req, res, next) => {
    try {
      const { label } = req.query as { label?: string };
      let row: any | undefined;

      if (label) {
        const result = await readPool.query(
          'SELECT label, description, "generatedAt", stats FROM "PageReferenceGraphSnapshot" WHERE label = $1 LIMIT 1',
          [label]
        );
        row = result.rows[0];
      } else {
        const result = await readPool.query(
          'SELECT label, description, "generatedAt", stats FROM "PageReferenceGraphSnapshot" ORDER BY "generatedAt" DESC LIMIT 1'
        );
        row = result.rows[0];
      }

      if (!row) {
        return res.status(404).json({ error: 'snapshot_not_found' });
      }

      let payload = row.stats;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch (error) {
          return res.status(500).json({ error: 'invalid_snapshot_payload' });
        }
      }

      // Precomputed snapshots contain denormalized titles, URLs and graph edges.
      const hidden: Set<number> = res.locals.hiddenPages;
      if (hidden?.size && payload) {
        const visible = (node: { wikidotId: number }) => !hidden.has(Number(node.wikidotId));
        for (const field of ['topInbound', 'topOutbound']) {
          if (Array.isArray(payload[field])) payload[field] = payload[field].filter(visible);
        }
        const graph = payload.graph;
        if (Array.isArray(graph?.nodes) && Array.isArray(graph?.edges)) {
          graph.nodes = graph.nodes.filter(visible);
          graph.edges = graph.edges.filter((edge: { source: number; target: number }) =>
            !hidden.has(Number(edge.source)) && !hidden.has(Number(edge.target)));
          graph.nodeCount = graph.nodes.length;
          graph.edgeCount = graph.edges.length;
        }
      }

      res.json({
        label: row.label,
        description: row.description,
        generatedAt: row.generatedAt,
        data: payload
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

