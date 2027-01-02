import type { Context } from 'hono';

export class BadRequest extends Error {}

/**
 * Reads a JSON object from a request. It has to be declared as JSON, because browsers then ask before
 * they send it from another website.
 */
export async function readBody(c: Context): Promise<Record<string, unknown>> {
  const declared = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
  const body: unknown =
    declared === 'application/json' ? await c.req.json().catch(() => null) : null;
  if (typeof body !== 'object' || body === null) throw new BadRequest('invalid JSON');
  return body as Record<string, unknown>;
}
