import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

/** The whole server: the API under /api, and the built page from the given folder. */
export function createApp(pages: string) {
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ status: 'ok' }));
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
