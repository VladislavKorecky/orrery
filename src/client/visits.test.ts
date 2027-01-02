import { expect, it } from 'vitest';
import { visit } from './visits.ts';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse('2027-01-02T21:00:00Z');

it('asks for the hint on the first visit and after 14 days without one', () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
  const days = [0, 1, 14, 28, 41.9, 42, 56.1];
  expect(days.map((day) => visit(START + day * DAY, () => storage))).toEqual([
    true,
    false,
    false, // 13 days later
    true,
    false,
    false,
    true,
  ]);
});
