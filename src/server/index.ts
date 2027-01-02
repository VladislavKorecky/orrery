import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createAccess, readPassword } from './access.ts';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import { readPort } from './port.ts';
import { createRocks } from './rocks.ts';

const pages = fileURLToPath(new URL('../../dist', import.meta.url));
const data =
  process.env.DATA_FOLDER?.trim() || fileURLToPath(new URL('../../data', import.meta.url));
const port = readPort(process.env.PORT);
const password = readPassword(process.env.PASSWORD);
const database = openDatabase(join(data, 'orrery.db'));
const rocks = createRocks(database);
const access = createAccess(database, password);

const server = serve({ fetch: createApp({ pages, rocks, access }).fetch, port }, () =>
  console.log(`Orrery runs on port ${port}`),
);

// Docker asks with SIGTERM before it stops the container. Closing the database leaves one complete file behind.
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    server.close();
    database.close();
    process.exit(0);
  });
