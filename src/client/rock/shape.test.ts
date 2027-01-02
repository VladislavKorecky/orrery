import { describe, expect, it } from 'vitest';
import { type Point, readContent } from '../../shared/rock.ts';
import { random, TAU } from '../sky/maths.ts';
import { triangulate } from '../sky/mesh.ts';
import { cleanUp, crossesItself } from './shape.ts';

/** A line drawn by hand around a centre, in pixels, with a trembling hand. */
function draw(
  radius: (angle: number) => number,
  { from = 0, to = TAU, points = 150, tremor = 1.5, seed = 1 } = {},
): Point[] {
  const R = random(seed);
  return Array.from({ length: points }, (_, i) => {
    const angle = from + ((to - from) * i) / (points - 1);
    const r = radius(angle) + (R() - 0.5) * 2 * tremor;
    return [200 + r * Math.cos(angle), 350 + r * Math.sin(angle)];
  });
}
const area = (path: Point[]) =>
  Math.abs(
    path.reduce((sum, [x, y], i) => {
      const [u, v] = path[(i + 1) % path.length]!;
      return sum + x * v - u * y;
    }, 0),
  ) / 2;
const valid = (shape: NonNullable<ReturnType<typeof cleanUp>>) =>
  readContent({ ...shape, date: '2027-01-02', size: 0.5, colour: 0, note: '' });

describe('a drawn line', () => {
  it('becomes a stone with about ten corners when it is a simple circle', () => {
    const { outline } = cleanUp(draw(() => 90))!;
    expect(outline.length).toBeGreaterThanOrEqual(6);
    expect(outline.length).toBeLessThanOrEqual(14);
    expect(area(outline)).toBeGreaterThan(2.3);
  });

  it('is closed by bending its end to its start', () => {
    const gap = cleanUp(draw(() => 90, { to: TAU * 0.9 }))!;
    const overlap = cleanUp(draw(() => 90, { to: TAU * 1.07 }))!;
    for (const { outline } of [gap, overlap]) {
      expect(crossesItself(outline)).toBe(false);
      expect(area(outline)).toBeGreaterThan(2.1);
    }
  });

  it('keeps the features that were drawn', () => {
    // An L: the corner that is missing from the square has to stay missing.
    const corners: Point[] = [[0, 0], [200, 0], [200, 80], [80, 80], [80, 200], [0, 200], [0, 0]]; // prettier-ignore
    const line = corners.slice(1).flatMap(([x, y], i): Point[] => {
      const [a, b] = corners[i]!;
      return Array.from({ length: 30 }, (_, k) => [a + ((x - a) * k) / 30, b + ((y - b) * k) / 30]);
    });
    const { outline } = cleanUp(line)!;
    const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
    const box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    expect(area(outline) / box).toBeCloseTo(0.64, 1);
  });

  it('becomes one solid rock also when it crosses itself', () => {
    const eight = Array.from({ length: 160 }, (_, i): Point => {
      const t = (i / 160) * TAU;
      return [200 + 110 * Math.sin(t), 350 + 70 * Math.sin(2 * t)];
    });
    const { outline } = cleanUp(eight)!;
    const width = Math.max(...outline.map(([x]) => x)) - Math.min(...outline.map(([x]) => x));
    expect(width).toBeGreaterThan(1.7);
    expect(area(outline)).toBeGreaterThan(0.8);
  });

  it('becomes a long thin stone when it is straight', () => {
    const line = Array.from({ length: 50 }, (_, i): Point => [100 + i * 4, 300 + i]);
    const shape = cleanUp(line)!;
    expect(valid(shape)).toBeTruthy();
    expect(area(shape.outline)).toBeGreaterThan(0.3);
  });

  it.each([
    [[50, 0], [74, 0]],
    [[0, 10], [0, 90]],
    [[50, 50], [51, 51], [90, 90]],
    [[10, 10], [200, 10], [10, 10]],
  ] as Point[][])('becomes a stone when it is perfectly straight: %j, %j', (...line) => {
    const shape = cleanUp(line)!;
    expect(valid(shape)).toBeTruthy();
    expect(area(shape.outline)).toBeGreaterThan(0.3);
  }); // prettier-ignore

  it('is ignored when it is only a touch', () => {
    expect(cleanUp([])).toBeNull();
    expect(cleanUp([[10, 10]])).toBeNull();
    expect(cleanUp([[10, 10], [14, 11], [10, 12]])).toBeNull(); // prettier-ignore
  });

  it('is kept as it was drawn, in the coordinates of the outline', () => {
    const drawn = draw(() => 90);
    const { line, outline } = cleanUp(drawn)!;
    expect(line).toHaveLength(drawn.length);
    const reach = Math.max(...line!.map(([x, y]) => Math.hypot(x, y)));
    expect(reach).toBeGreaterThan(0.9);
    expect(reach).toBeLessThan(1.15);
    expect(outline).not.toEqual(line);
  });

  it('always becomes a rock that can be stored and drawn, however wild it is', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const R = random(seed);
      let [x, y, angle] = [200, 300, 0];
      const scribble = Array.from({ length: 20 + Math.floor(R() * 300) }, (): Point => {
        angle += (R() - 0.5) * 1.6;
        x += Math.cos(angle) * 7;
        y += Math.sin(angle) * 7;
        return [x, y];
      });
      const shape = cleanUp(scribble)!;
      expect(valid(shape)).toBeTruthy();
      expect(area(shape.outline)).toBeGreaterThan(0.1);
      const { vertices, indices } = triangulate(shape.outline);
      expect([...vertices, ...indices].every(Number.isFinite)).toBe(true);
    }
  });
});
