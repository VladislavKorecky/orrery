import type { Point } from '../../shared/rock.ts';

/** Twice the signed area and the centre of gravity of a closed outline. */
function weigh(path: Point[]): { area: number; x: number; y: number } {
  let area = 0;
  let x = 0;
  let y = 0;
  path.forEach(([ax, ay], i) => {
    const [bx, by] = path[(i + 1) % path.length]!;
    const cross = ax * by - bx * ay;
    area += cross;
    x += (ax + bx) * cross;
    y += (ay + by) * cross;
  });
  return { area, x: x / (3 * area), y: y / (3 * area) };
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Finds out how to move and scale an outline so that its centre of gravity is at 0, 0 and its farthest
 * corner at a distance of 1, which is how rocks are stored.
 */
export function toUnit(outline: Point[]): (path: Point[]) => Point[] {
  const { x, y } = weigh(outline);
  const reach = Math.max(...outline.map(([px, py]) => Math.hypot(px - x, py - y)));
  return (path) => path.map(([px, py]) => [round((px - x) / reach), round((py - y) / reach)]);
}
