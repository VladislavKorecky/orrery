import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import type { Rocks } from './rocks.ts';
import { createRocksApi } from './rocks-api.ts';

type Parts = {
  /** The folder with the built page. */
  pages: string;
  rocks: Rocks;
};

/** The whole server: the API under /api, and the built page. */
export function createApp({ pages, rocks }: Parts) {
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ status: 'ok' }));
  app.route('/api/rocks', createRocksApi(rocks));
  app.all('/api/*', (c) => c.json({ error: 'not found' }, 404));
  app.use(
    '*',
    serveStatic({
      root: pages,
      onFound: (_path, c) => {
        // Built files have a hash in their name; everything else can change under the same name.
        const built = c.req.path.startsWith('/assets/');
        c.header('Cache-Control', built ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  return app;
}
