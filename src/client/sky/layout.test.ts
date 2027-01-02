import { describe, expect, it } from 'vitest';
import { createLayout, pointAt, type Position, rockRadius, SYSTEM_SIZE } from './layout.ts';
import { TAU } from './maths.ts';
import { YELLOW_SUN } from './systems.ts';

const layout = createLayout(YELLOW_SUN);
const apart = (a: Position, b: Position) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const slotsOf = (orbit: unknown) =>
  Array.from({ length: SYSTEM_SIZE }, (_, slot) => slot).filter((s) => layout.orbitOf(s) === orbit);

// The expected numbers come from the growth rule in docs/sky.md.
describe('the layout of the yellow sun', () => {
  it('completes its groups at 41, 236 and 776 rocks', () => {
    const groups = Array.from({ length: SYSTEM_SIZE }, (_, slot) => layout.orbitOf(slot).group);
    expect([1, 2, 3].map((group) => groups.indexOf(group))).toEqual([41, 236, 776]);
  });

  it('fills the orbits from the inside out', () => {
    const order = Array.from({ length: SYSTEM_SIZE }, (_, slot) => layout.orbitOf(slot).a);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
  });

  it('shows only orbits in use, and the first one when empty', () => {
    expect(layout.usedOrbits(0)).toEqual([layout.orbits[0]]);
    expect(layout.usedOrbits(1)).toEqual([layout.orbits[0]]);
    expect(layout.usedOrbits(SYSTEM_SIZE)).toEqual(layout.orbits);
  });

  it('keeps orbits two of the largest rocks apart', () => {
    const around = layout.orbits.map((orbit) =>
      Array.from({ length: 360 }, (_, i) => pointAt(orbit, (i / 360) * TAU)),
    );
    let least = Infinity;
    for (let i = 1; i < around.length; i++)
      for (const a of around[i - 1]!)
        for (const b of around[i]!) least = Math.min(least, apart(a, b));
    expect(least).toBeGreaterThan(2 * rockRadius(1));
  });

  it('never lets two rocks on one orbit touch or catch up', () => {
    let least = Infinity;
    for (const orbit of layout.orbits) {
      const slots = slotsOf(orbit);
      for (const time of [0, 7, 100, 1000, 1_800_000_000]) {
        const positions = slots.map((slot) => layout.positionOf(slot, time));
        for (let i = 0; i < positions.length; i++)
          for (let j = i + 1; j < positions.length; j++)
            least = Math.min(least, apart(positions[i]!, positions[j]!));
      }
    }
    expect(least).toBeGreaterThan(2 * rockRadius(1));
  });

  it('turns the innermost orbit once a minute and a larger one in proportion to its size', () => {
    const time = 1_800_000_000;
    for (const slot of [0, 100, 999]) {
      const round = (60 * layout.orbitOf(slot).a) / YELLOW_SUN.first;
      const start = layout.positionOf(slot, time);
      expect(apart(layout.positionOf(slot, time + round), start)).toBeLessThan(0.01);
      expect(apart(layout.positionOf(slot, time + round / 2), start)).toBeGreaterThan(100);
    }
  });

  it('moves rocks at a constant speed, against the clock', () => {
    const steps = Array.from({ length: 60 }, (_, second) => layout.positionOf(3, second));
    const speeds = steps.slice(1).map((p, i) => apart(p, steps[i]!));
    expect(Math.max(...speeds) - Math.min(...speeds)).toBeLessThan(0.1);
    // y grows towards the viewer, so a positive cross product is clockwise from above
    const [a, b] = [steps[0]!, steps[1]!];
    expect(a[0] * b[1] - a[1] * b[0]).toBeLessThan(0);
  });

  it('balances an orbit that is only partly filled', () => {
    const [a, b] = [layout.positionOf(0, 0), layout.positionOf(1, 0)];
    expect(apart(a, b)).toBeGreaterThan(YELLOW_SUN.first * 1.5);
  });
});
