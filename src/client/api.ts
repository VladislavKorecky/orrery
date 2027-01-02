import type { NewRock, Rock, RockContent } from '../shared/rock.ts';
import { VERSION_NAME } from '../shared/version.ts';

/** The server wants a login first. */
export class LoggedOut extends Error {}
/** The server does not accept a request, and never will as it is. */
export class Refused extends Error {}

/** After this long without an answer, the connection counts as lost. */
const PATIENCE = 12_000;

const ownVersion = () =>
  document.querySelector<HTMLMetaElement>(`meta[name="${VERSION_NAME}"]`)?.content ?? null;
let replaced = false;
/** Whether the latest answer came from a server with another version of this page. */
export const pageIsOld = () => replaced;

async function ask(path: string, method = 'GET', body?: unknown): Promise<Response> {
  replaced = false;
  const response = await fetch(path, {
    method,
    signal: AbortSignal.timeout(PATIENCE),
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const version = response.headers.get(VERSION_NAME);
  replaced = version !== null && ownVersion() !== null && version !== ownVersion();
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

export async function logOut(): Promise<void> {
  const response = await ask('/api/session', 'DELETE');
  if (!response.ok) throw new Error(`Logging out failed: ${response.status}`);
}

/** The stored rocks do not allow a change. The rock in the way comes along, if there is one. */
export type Conflict = { conflict: string; rock?: Rock };

async function conflictOr<T>(response: Response, read: () => Promise<T>): Promise<T | Conflict> {
  if (response.ok) return read();
  if (response.status >= 500) throw new Error(`The server failed: ${response.status}`);
  const { error, rock } = (await response.json()) as { error: string; rock?: Rock };
  if (response.status === 409) return { conflict: error, rock };
  throw new Refused(error);
}

/** Adds a rock. Repeating it after a lost answer does no harm. */
export async function addRock(rock: NewRock): Promise<{ rock: Rock } | Conflict> {
  const response = await ask('/api/rocks', 'POST', rock);
  return conflictOr(response, () => response.json() as Promise<{ rock: Rock }>);
}

/** Takes back the newest rock. */
export async function undoRock({ id, version }: Rock): Promise<'undone' | Conflict> {
  const response = await ask(`/api/rocks/${id}?version=${version}`, 'DELETE');
  return conflictOr(response, async () => 'undone' as const);
}

/** Replaces the content of a rock, if it is still at the version that is known here. */
export async function editRock(
  { id, version }: Pick<Rock, 'id' | 'version'>,
  content: RockContent,
): Promise<{ rock: Rock } | Conflict> {
  const { date, outline, line, size, colour, note } = content;
  const body = { version, date, outline, line, size, colour, note };
  const response = await ask(`/api/rocks/${id}`, 'PUT', body);
  return conflictOr(response, () => response.json() as Promise<{ rock: Rock }>);
}
