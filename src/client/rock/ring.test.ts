import { describe, expect, it } from 'vitest';
import { angleOf, angleOfColour, angleOfSize, colourInFront, FRONT, onRing, ORDER, sizeAt, slide, startSlide, turnFor } from './ring.ts'; // prettier-ignore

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

  it('grows clockwise from the back over the left, the front and the right', () => {
    const [left, front, right] = [Math.PI, FRONT, 0].map(sizeAt) as [number, number, number];
    expect(left).toBeLessThan(front);
    expect(front).toBeCloseTo(0.5);
    expect(front).toBeLessThan(right);
    for (const size of [0, 0.3, 1]) expect(sizeAt(angleOfSize(size))).toBeCloseTo(size);
  });

  it('uses almost the whole ring, and leaves a gap between the ends', () => {
    const open = 2 * Math.PI - Math.abs(angleOfSize(1) - angleOfSize(0));
    expect(open).toBeGreaterThan(0.3);
    expect(open).toBeLessThan(0.6);
  });

  it('never loops from one end to the other', () => {
    let angle = startSlide(onRing(angleOfSize(0.9)));
    // On over the back, and down the left side
    for (let turn = 0; turn < 1.8; turn += 0.05)
      angle = slide(angle, onRing(angleOfSize(0.9) - turn));
    expect(sizeAt(angle)).toBe(1);
    angle = startSlide(onRing(angleOfSize(0.1)));
    for (let turn = 0; turn < 1.8; turn += 0.05)
      angle = slide(angle, onRing(angleOfSize(0.1) + turn));
    expect(sizeAt(angle)).toBe(0);
  });

  it('does not jump about when the finger crosses the middle', () => {
    const angle = startSlide(onRing(angleOfSize(0.5)));
    for (const spot of [
      { x: 3, y: 2 },
      { x: -2, y: -3 },
      { x: 20, y: -40 },
    ])
      // prettier-ignore
      expect(slide(angle, spot)).toBe(angle);
  });
});
