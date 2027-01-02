import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { Access } from './access.ts';
import { createAccessApi, requireLogin } from './access-api.ts';
import type { Rocks } from './rocks.ts';
import { createRocksApi } from './rocks-api.ts';
import { VERSION_HEADER } from '../shared/version.ts';

type Parts = {
  /** The folder with the built page. */
  pages: string;
  rocks: Rocks;
  access: Access;
};

/** Names the built page by its content, which changes with every new version. */
function versionOf(pages: string): string | null {
  try {
    const page = readFileSync(join(pages, 'index.html'));
    return createHash('sha256').update(page).digest('hex').slice(0, 16);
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
    if (version) c.header(VERSION_HEADER, version);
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
