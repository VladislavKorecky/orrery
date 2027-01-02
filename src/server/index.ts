import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { readPort } from './port.ts';

const pages = fileURLToPath(new URL('../../dist', import.meta.url));
const port = readPort(process.env.PORT);

serve({ fetch: createApp(pages).fetch, port }, () => console.log(`Orrery runs on port ${port}`));
