import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

/** The whole server: the API under /api, and the built page from the given folder. */
export function createApp(pages: string) {
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ status: 'ok' }));
  app.all('/api/*', (c) => c.json({ error: 'not found' }, 404));
  app.use('*', serveStatic({ root: pages }));
  return app;
}
