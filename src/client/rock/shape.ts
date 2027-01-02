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
  if (Math.abs(area) < 1e-9) {
    // A line there and back has no inside, so its points are all there is.
    const [sumX, sumY] = path.reduce(([a, b], [px, py]) => [a + px, b + py], [0, 0]);
    return { area: 0, x: sumX / path.length, y: sumY / path.length };
  }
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

// ---------- from a drawn line to a stone

/** A line shorter than this across, in pixels, is a touch and not a drawing. */
const SMALLEST = 24;
const EVEN_POINTS = 220;
/** How far the smoothing looks, in points. */
const TREMOR = 2.5;
/** How far the outline may leave the line, as a share of its reach. */
const LOOSE = 0.075;
/** The share of the line that is bent to join its ends. */
const BEND = 0.3;
/** The least area, where the farthest corner is at a distance of 1. Thinner drawings are widened. */
const THINNEST = 0.35;

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];

/**
 * Turns a drawn line, in pixels, into the outline of a stone and the line in the same coordinates.
 * Returns null if it is too short to be a drawing. The steps are described in docs/product.md.
 */
export function cleanUp(line: Point[]): { outline: Point[]; line: Point[] } | null {
  const xs = line.map(([x]) => x);
  const ys = line.map(([, y]) => y);
  const across = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (line.length < 2 || across < SMALLEST) return null;
  const closed = smoothed(evenly(joined(evenly(line, EVEN_POINTS, false)), EVEN_POINTS, true));
  const stone = widened(chiselled(outerEdge(closed)));
  const place = toUnit(stone);
  return { outline: place(stone), line: place(line) };
}

/** Points at equal distances along a path. */
function evenly(path: Point[], count: number, closed: boolean): Point[] {
  const all = closed ? [...path, path[0]!] : path;
  const length = [0];
  for (let i = 1; i < all.length; i++) length.push(length[i - 1]! + distance(all[i]!, all[i - 1]!));
  const whole = length.at(-1)!;
  let j = 0;
  return Array.from({ length: count }, (_, i) => {
    const at = (i / (closed ? count : count - 1)) * whole;
    while (j < all.length - 2 && length[j + 1]! < at) j++;
    return mix(all[j]!, all[j + 1]!, (at - length[j]!) / (length[j + 1]! - length[j]! || 1));
  });
}

/** Bends the last part of a line so that it ends where it started. */
function joined(line: Point[]): Point[] {
  const [dx, dy] = minus(line[0]!, line.at(-1)!);
  return line.map(([x, y], i) => {
    const t = Math.max(0, (i / (line.length - 1) - 1 + BEND) / BEND);
    const eased = t * t * (3 - 2 * t);
    return [x + dx * eased, y + dy * eased];
  });
}

/** Takes the tremor out of a closed path. */
function smoothed(path: Point[]): Point[] {
  const reach = Math.ceil(TREMOR * 3);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) =>
    Math.exp(-((i - reach) ** 2) / (2 * TREMOR ** 2)),
  );
  const sum = weights.reduce((a, b) => a + b);
  return path.map((_, i) => {
    let [x, y] = [0, 0];
    weights.forEach((weight, k) => {
      const point = path.at((i + k - reach) % path.length)!;
      x += point[0] * weight;
      y += point[1] * weight;
    });
    return [x / sum, y / sum];
  });
}

/** Where two edges cross, as shares of both, or null. */
function crossing(a: Point, b: Point, c: Point, d: Point): [number, number] | null {
  const along = minus(b, a);
  const other = minus(d, c);
  const slant = cross(along, other);
  if (Math.abs(slant) < 1e-12) return null;
  const t = cross(minus(c, a), other) / slant;
  const u = cross(minus(c, a), along) / slant;
  return t > 0 && t < 1 && u > 0 && u < 1 ? [t, u] : null;
}

/** All places where a closed path crosses itself. */
function* crossings(path: Point[]) {
  const n = path.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const at = crossing(path[i]!, path[i + 1]!, path[j]!, path[(j + 1) % n]!);
      if (at) yield { i, j, t: at[0], u: at[1] };
    }
}

export const crossesItself = (path: Point[]) => !crossings(path).next().done;

/** The outer edge of everything that a closed path surrounds, so that loops leave no holes. */
function outerEdge(path: Point[]): Point[] {
  const nodes = [...path];
  const along: [share: number, node: number][][] = path.map((_, i) => [[0, i]]);
  for (const { i, j, t, u } of crossings(path)) {
    nodes.push(mix(path[i]!, path[(i + 1) % path.length]!, t));
    along[i]!.push([t, nodes.length - 1]);
    along[j]!.push([u, nodes.length - 1]);
  }
  if (nodes.length === path.length) return path;

  const round = along.flatMap((edge) => edge.sort((a, b) => a[0] - b[0]).map(([, node]) => node));
  const neighbours = nodes.map((): Set<number> => new Set());
  round.forEach((node, i) => {
    const next = round[(i + 1) % round.length]!;
    neighbours[node]!.add(next);
    neighbours[next]!.add(node);
  });

  // Walk along the outside: start at the far left, and at every crossing take the outermost turn.
  let start = 0;
  nodes.forEach((point, i) => {
    if (point[0] < nodes[start]![0]) start = i;
  });
  const edge: Point[] = [];
  let here = start;
  let first = -1;
  let back: Point = [-1, 0];
  for (let steps = 0; steps < nodes.length * 4; steps++) {
    const from = Math.atan2(back[1], back[0]);
    let next = -1;
    let least = Infinity;
    for (const candidate of neighbours[here]!) {
      const way = minus(nodes[candidate]!, nodes[here]!);
      const turn = (Math.atan2(way[1], way[0]) - from + 4 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
      if (turn < least) [next, least] = [candidate, turn];
    }
    if (here === start && next === first) break;
    if (first < 0) first = next;
    edge.push(nodes[here]!);
    back = minus(nodes[here]!, nodes[next]!);
    here = next;
  }
  return edge;
}

/** Keeps only the points that define the shape, and never so few that the outline crosses itself. */
function chiselled(path: Point[]): Point[] {
  const { x, y } = weigh(path);
  const centre: Point = [x, y];
  const reach = Math.max(...path.map((point) => distance(point, centre)));
  // Two points that are far apart are certain to stay: the farthest from the centre, and the farthest from it.
  const far = farthest(path, centre);
  const turned = [...path.slice(far), ...path.slice(0, far)];
  const opposite = farthest(turned, turned[0]!);
  for (let loose = LOOSE; loose > 0.01; loose *= 0.6) {
    const corners = [
      ...simplified(turned.slice(0, opposite + 1), loose * reach).slice(0, -1),
      ...simplified([...turned.slice(opposite), turned[0]!], loose * reach).slice(0, -1),
    ];
    if (corners.length > 2 && corners.length < 100 && !crossesItself(corners)) return corners;
  }
  return evenly(path, 100, true);
}

const farthest = (path: Point[], from: Point) =>
  path.reduce((best, point, i) => (distance(point, from) > distance(path[best]!, from) ? i : best), 0); // prettier-ignore

/** Leaves out the points of an open path that are close to the straight line between the others. */
function simplified(path: Point[], tolerance: number): Point[] {
  const [a, b] = [path[0]!, path.at(-1)!];
  const along = minus(b, a);
  const length = Math.hypot(...along) || 1;
  let widest = 0;
  let at = 0;
  path.forEach((point, i) => {
    const away = Math.abs(cross(along, minus(point, a))) / length;
    if (away > widest) [widest, at] = [away, i];
  });
  if (widest < tolerance) return [a, b];
  return [
    ...simplified(path.slice(0, at + 1), tolerance).slice(0, -1),
    ...simplified(path.slice(at), tolerance),
  ];
}

/** Gives a drawing without much inside, like a single stroke, the body of a long thin stone. */
function widened(outline: Point[]): Point[] {
  const end = outline[farthest(outline, outline[0]!)]!;
  const start = outline[farthest(outline, end)]!;
  const half = distance(start, end) / 2;
  if (Math.abs(weigh(outline).area) / 2 >= THINNEST * half * half) return outline;
  const [x, y] = mix(start, end, 0.5);
  const [ux, uy] = [(end[0] - start[0]) / 2, (end[1] - start[1]) / 2];
  const sliver: Point[] = [[-1, 0.02], [-0.62, -0.2], [0.3, -0.24], [1, -0.03], [0.55, 0.21], [-0.4, 0.23]]; // prettier-ignore
  return sliver.map(([a, b]) => [x + ux * a - uy * b, y + uy * a + ux * b]);
}
