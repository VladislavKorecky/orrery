import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';

const pages = fileURLToPath(new URL('../../dist', import.meta.url));
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: createApp(pages).fetch, port }, () => console.log(`Orrery runs on port ${port}`));
