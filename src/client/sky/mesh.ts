import earcut from 'earcut';
import type { Point } from '../../shared/rock.ts';
import { lerp } from './maths.ts';

/** How far from a corner its softening starts, as a share of the edge. */
const SOFT = 0.13;
/** Width of the lit edge, where the rock has a radius of 1. */
const RIM = 0.055;

const between = (a: Point, b: Point, t: number): Point => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
];

/** The outline with slightly softened corners, as it is drawn everywhere. */
export function soften(corners: Point[]): Point[] {
  return corners.flatMap((corner, i) => {
    const before = between(corner, corners.at(i - 1)!, SOFT);
    const after = between(corner, corners[(i + 1) % corners.length]!, SOFT);
    return [0, 1 / 3, 2 / 3, 1].map((t) =>
      between(between(before, corner, t), between(corner, after, t), t),
    );
  });
}

/** Twice the area; positive if the outline runs clockwise on screen. */
const turning = (path: Point[]) =>
  path.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = path[(i + 1) % path.length]!;
    return sum + x * nextY - nextX * y;
  }, 0);

/**
 * Splits a rock into triangles: the whole shape, and over it a strip along the edge for the light.
 * Each vertex is x, y and its closeness to the edge, from 0 to 1.
 */
export function triangulate(corners: Point[]): { vertices: number[]; indices: number[] } {
  const path = soften(corners);
  const n = path.length;
  const inwards = turning(path) > 0 ? 1 : -1;
  const inner = path.map(([x, y], i): Point => {
    const [ax, ay] = path.at(i - 1)!;
    const [bx, by] = path[(i + 1) % n]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return [x - ((by - ay) / length) * RIM * inwards, y + ((bx - ax) / length) * RIM * inwards];
  });
  const vertices = [
    ...path.flatMap(([x, y]) => [x, y, 0]),
    ...path.flatMap(([x, y]) => [x, y, 1]),
    ...inner.flatMap(([x, y]) => [x, y, 0]),
  ];
  const strip = path.flatMap((_, i) => {
    const next = (i + 1) % n;
    return [n + i, n + next, 2 * n + i, 2 * n + i, n + next, 2 * n + next];
  });
  return { vertices, indices: [...earcut(path.flat()), ...strip] };
}
