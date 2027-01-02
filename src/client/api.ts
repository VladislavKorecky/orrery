import type { Rock } from '../shared/rock.ts';

/** All rocks in the order they were added. */
export async function loadRocks(): Promise<Rock[]> {
  const response = await fetch('/api/rocks');
  if (!response.ok) throw new Error(`The rocks could not be loaded: ${response.status}`);
  return ((await response.json()) as { rocks: Rock[] }).rocks;
}
