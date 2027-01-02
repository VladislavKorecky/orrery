import type { Rock } from '../shared/rock.ts';

/** The server wants a login first. */
export class LoggedOut extends Error {}

async function ask(path: string, method = 'GET', body?: unknown): Promise<Response> {
  const response = await fetch(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (response.status === 401) throw new LoggedOut();
  return response;
}

/** All rocks in the order they were added. */
export async function loadRocks(): Promise<Rock[]> {
  const response = await ask('/api/rocks');
  if (!response.ok) throw new Error(`The rocks could not be loaded: ${response.status}`);
  return ((await response.json()) as { rocks: Rock[] }).rocks;
}

/** Logs in on this device. */
export async function logIn(password: string): Promise<'in' | 'wrong' | 'wait'> {
  try {
    const response = await ask('/api/session', 'POST', { password });
    if (response.ok) return 'in';
    if (response.status === 429) return 'wait';
    throw new Error(`Logging in failed: ${response.status}`);
  } catch (error) {
    if (error instanceof LoggedOut) return 'wrong';
    throw error;
  }
}
