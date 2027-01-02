import { describe, expect, it } from 'vitest';
import { createLayout, pointAt, type Position } from './layout.ts';
import { YELLOW_SUN } from './systems.ts';
import { between, fit, kept, project, tilted, unproject, type View, zoomed } from './view.ts';

const view: View = { x: 180, y: 300, zoom: 0.8, tilt: 0.66 };
const spot = { x: 320, y: 140 };

describe('a view', () => {
  it('shows the sun where the view says', () => {
    expect(project(view, [0, 0, 0])).toMatchObject({ x: 180, y: 300, scale: 0.8 });
  });

  it('shows near rocks larger and in front', () => {
    const near = project(view, [0, 500, 0]);
    const far = project(view, [0, -500, 0]);
    expect(near.scale).toBeGreaterThan(far.scale);
    expect(near.z).toBeGreaterThan(far.z);
  });

  it.each([0.12, 0.66, 1.45])('finds the point under a place on screen at a tilt of %s', (tilt) => {
    const at = project({ ...view, tilt }, [250, -120, 0]);
    const [x, y] = unproject({ ...view, tilt }, at);
    expect(x).toBeCloseTo(250);
    expect(y).toBeCloseTo(-120);
  });

  it.each([
    ['zooming', zoomed(view, spot, 2, 0.01)],
    ['tilting', tilted(view, spot, 0.4)],
  ])('keeps the point under the fingers while %s', (_, after) => {
    const at = project(after, unproject(view, spot));
    expect(at.x).toBeCloseTo(spot.x);
    expect(at.y).toBeCloseTo(spot.y);
  });

  it('stays between almost level and nearly top-down', () => {
    expect(tilted(view, spot, 9).tilt).toBe(1.45);
    expect(tilted(view, spot, -9).tilt).toBe(0.12);
  });

  it('never jumps inwards when zooming out', () => {
    expect(zoomed(view, spot, 0.8, 2).zoom).toBe(view.zoom);
    expect(zoomed(view, spot, 0.5, 0.6).zoom).toBe(0.6);
  });

  it.each([0.12, 0.66, 1.45])('cannot lose the system off screen at a tilt of %s', (tilt) => {
    const layout = createLayout(YELLOW_SUN);
    const size = { width: 390, height: 844 };
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
      [0, -1],
    ] as const) {
      // prettier-ignore
      const far = { x: x * 1e6, y: y * 1e6, zoom: 0.1, tilt };
      const back = kept(far, layout.orbits, size);
      const seen = layout.orbits.some((orbit) =>
        Array.from({ length: 360 }, (_, i) => project(back, pointAt(orbit, i / 57.3))).some(
          (at) => at.x > 0 && at.x < size.width && at.y > 0 && at.y < size.height,
        ),
      );
      expect(seen).toBe(true);
    }
  });

  it('does not jump when a view that is far outside is moved a little', () => {
    const { orbits } = createLayout(YELLOW_SUN);
    const size = { width: 390, height: 844 };
    const far: View = { x: 3000, y: 2000, zoom: 0.2, tilt: 0.66 };
    const inwards = { ...far, x: far.x - 1 };
    expect(kept(inwards, orbits, size, far)).toEqual(inwards);
    const outwards = kept({ ...far, x: far.x + 50 }, orbits, size, far);
    expect(Math.hypot(outwards.x - far.x, outwards.y - far.y)).toBeLessThan(50);
  });

  it('travels from one view to another', () => {
    const to: View = { x: 10, y: 900, zoom: 5, tilt: 1 };
    const point: Position = [300, 80, 2];
    for (const [t, end] of [
      [0, view],
      [1, to],
    ] as const)
      // prettier-ignore
      for (const [key, value] of Object.entries(between(view, to, t, point)))
        expect(value).toBeCloseTo(end[key as keyof View]);
    const [a, b, half] = [view, to, between(view, to, 0.5, point)].map((v) => project(v, point));
    expect(half!.x).toBeCloseTo((a!.x + b!.x) / 2);
  });

  it.each([
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
    { width: 844, height: 390 },
  ])('fits every orbit on a screen of $width by $height', (size) => {
    const layout = createLayout(YELLOW_SUN);
    for (const rocks of [0, 30, 1000]) {
      const whole = fit(layout.usedOrbits(rocks), 0.66, size);
      for (let slot = 0; slot < rocks; slot++) {
        const { x, y } = project(whole, layout.positionOf(slot, 1_800_000_000));
        expect(x > 0 && x < size.width && y > 0 && y < size.height).toBe(true);
      }
    }
  });
});
