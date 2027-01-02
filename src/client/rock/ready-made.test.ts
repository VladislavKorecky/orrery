import { describe, expect, it } from 'vitest';
import { readContent } from '../../shared/rock.ts';
import { random } from '../sky/maths.ts';
import { readyMade } from './ready-made.ts';

const rocks = Array.from({ length: 500 }, (_, seed) => readyMade(random(seed)));

describe('a ready-made rock', () => {
  it('is accepted by the server as it is', () => {
    for (const rock of rocks) {
      const content = { ...rock, date: '2027-01-02' };
      expect(readContent(content)).toEqual(content);
    }
  });

  it('is small, and has no note and no drawn line', () => {
    for (const { size, note, line } of rocks) {
      expect(size).toBeLessThan(0.2);
      expect([note, line]).toEqual(['', null]);
    }
  });

  it('comes in every colour and always with another shape', () => {
    expect(new Set(rocks.map((rock) => rock.colour)).size).toBe(8);
    expect(new Set(rocks.map((rock) => JSON.stringify(rock.outline))).size).toBe(rocks.length);
  });

  it('has about ten corners around its centre, one after another', () => {
    for (const { outline } of rocks) {
      expect(outline.length).toBeGreaterThanOrEqual(7);
      expect(outline.length).toBeLessThanOrEqual(10);
      for (const [i, [x, y]] of outline.entries()) {
        const [u, v] = outline[(i + 1) % outline.length]!;
        expect(x * v - y * u).toBeGreaterThan(0);
      }
    }
  });
});
