import { describe, expect, it } from 'vitest';
import { angleOf, angleOfColour, angleOfSize, colourInFront, FRONT, onRing, ORDER, sizeAt, turnFor } from './ring.ts'; // prettier-ignore

describe('the ring', () => {
  it('finds the angle of a place on it', () => {
    for (const angle of [-3, -1.5, 0, 0.4, FRONT, 3])
      expect(angleOf(onRing(angle))).toBeCloseTo(angle);
  });

  it('holds all eight colours once', () => {
    expect(ORDER.toSorted()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('brings every colour to the front', () => {
    for (const colour of ORDER) {
      expect(angleOfColour(colour, turnFor(colour))).toBeCloseTo(FRONT);
      for (const nudge of [-0.3, 0, 0.3, 2 * Math.PI, -4 * Math.PI])
        expect(colourInFront(turnFor(colour) + nudge)).toBe(colour);
    }
  });

  it('sets small sizes on the left and big ones on the right', () => {
    expect(onRing(angleOfSize(0)).x).toBeLessThan(onRing(angleOfSize(1)).x);
    for (const size of [0, 0.3, 1]) expect(sizeAt(angleOfSize(size))).toBeCloseTo(size);
  });

  it('stays at the closer end behind the ring', () => {
    expect(sizeAt(Math.PI * 1.1)).toBe(0);
    expect(sizeAt(-Math.PI * 0.1)).toBe(1);
    expect(sizeAt(-Math.PI * 0.45)).toBe(1);
  });
});
