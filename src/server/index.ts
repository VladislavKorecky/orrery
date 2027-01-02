import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import { readPort } from './port.ts';
import { createRocks } from './rocks.ts';

const pages = fileURLToPath(new URL('../../dist', import.meta.url));
const data =
  process.env.DATA_FOLDER?.trim() || fileURLToPath(new URL('../../data', import.meta.url));
const port = readPort(process.env.PORT);
const rocks = createRocks(openDatabase(join(data, 'orrery.db')));

serve({ fetch: createApp({ pages, rocks }).fetch, port }, () =>
  console.log(`Orrery runs on port ${port}`),
);
