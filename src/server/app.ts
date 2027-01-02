import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { Access } from './access.ts';
import { createAccessApi, requireLogin } from './access-api.ts';
import type { Rocks } from './rocks.ts';
import { createRocksApi } from './rocks-api.ts';
import { VERSION_NAME } from '../shared/version.ts';

type Parts = {
  /** The folder with the built page. */
  pages: string;
  rocks: Rocks;
  access: Access;
};

/** The version that the built page carries. */
function versionOf(pages: string): string | null {
  try {
    const page = readFileSync(join(pages, 'index.html'), 'utf8');
    return page.match(new RegExp(`<meta name="${VERSION_NAME}" content="([\\w-]+)"`))?.[1] ?? null;
  } catch {
    return null; // In development, the page is served by Vite.
  }
}

/** The whole server: the API under /api, and the built page. */
export function createApp({ pages, rocks, access }: Parts) {
  const app = new Hono();
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      // The proxy in front decides about HTTPS for the whole domain.
      strictTransportSecurity: false,
      xFrameOptions: 'DENY',
    }),
  );
  app.get('/api/health', (c) => c.json({ status: 'ok' }));
  app.route('/api/session', createAccessApi(access));
  const version = versionOf(pages);
  app.use('/api/*', async (c, next) => {
    if (version) c.header(VERSION_NAME, version);
    await next();
  });
  // Everything below is private.
  app.use('/api/*', requireLogin(access));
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
