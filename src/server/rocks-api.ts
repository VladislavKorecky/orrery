import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { InvalidRock, readContent, readNewRock } from '../shared/rock.ts';
import { Conflict, type Rocks } from './rocks.ts';

class BadRequest extends Error {}

/** The server interface for rocks. Errors are { error }, and conflicts add the stored rock if there is one. */
export function createRocksApi(rocks: Rocks) {
  const api = new Hono();
  api.use(bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ error: 'too large' }, 413) }));

  api.get('/', (c) => c.json({ rocks: rocks.list() }));

  api.post('/', async (c) => {
    const { rock, added } = rocks.add(readNewRock(await readBody(c)));
    return c.json({ rock }, added ? 201 : 200);
  });

  api.put('/:id', async (c) => {
    const body = await readBody(c);
    const rock = rocks.edit(c.req.param('id'), readVersion(body.version), readContent(body));
    return c.json({ rock });
  });

  api.delete('/:id', (c) => {
    rocks.undo(c.req.param('id'), readVersion(Number(c.req.query('version'))));
    return c.body(null, 204);
  });

  api.onError((error, c) => {
    if (error instanceof Conflict) return c.json({ error: error.message, rock: error.rock }, 409);
    if (error instanceof InvalidRock || error instanceof BadRequest)
      return c.json({ error: error.message }, 400);
    throw error;
  });
  return api;
}

async function readBody(c: Context): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  if (typeof body !== 'object' || body === null) throw new BadRequest('invalid JSON');
  return body as Record<string, unknown>;
}

function readVersion(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1)
    throw new BadRequest('invalid version');
  return value as number;
}
