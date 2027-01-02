import { describe, expect, it } from 'vitest';
import type { Point } from '../../shared/rock.ts';
import { soften, triangulate } from './mesh.ts';

const area = (path: Point[]) =>
  Math.abs(
    path.reduce((sum, [x, y], i) => {
      const [u, v] = path[(i + 1) % path.length]!;
      return sum + x * v - u * y;
    }, 0),
  ) / 2;

const SHAPES: [string, Point[]][] = [
  ['square', [[0.7, 0.7], [-0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]]], // prettier-ignore
  ['hollowed', [[1, 0], [0.1, 0.1], [0, 1], [-0.7, -0.7]]], // prettier-ignore
];

describe.each(SHAPES)('a %s rock', (_, corners) => {
  it.each([
    ['one way', corners],
    ['the other way', corners.toReversed()],
  ])('is covered by its triangles exactly, drawn %s round', (_, path) => {
    const { vertices, indices } = triangulate(path);
    const fill = indices.slice(0, (soften(path).length - 2) * 3);
    const point = (i: number): Point => [vertices[i * 3]!, vertices[i * 3 + 1]!];
    let covered = 0;
    for (let i = 0; i < fill.length; i += 3)
      covered += area([point(fill[i]!), point(fill[i + 1]!), point(fill[i + 2]!)]);
    expect(covered).toBeCloseTo(area(soften(path)));
  });

  it('has its lit edge inside', () => {
    const { vertices } = triangulate(corners);
    const inner = vertices.slice(-soften(corners).length * 3);
    const ring: Point[] = [];
    for (let i = 0; i < inner.length; i += 3) ring.push([inner[i]!, inner[i + 1]!]);
    expect(area(ring)).toBeLessThan(area(soften(corners)));
  });

  it('keeps its silhouette, only the tips of the corners are cut', () => {
    expect(area(soften(corners)) / area(corners)).toBeGreaterThan(0.93);
  });
});
