import type { Orbit, Position } from './layout.ts';
import { pointAt } from './layout.ts';
import { clamp, lerp, TAU } from './maths.ts';

/** How the system is seen: where the sun is on screen, pixels per world unit, and the angle above the orbits. */
export type View = { x: number; y: number; zoom: number; tilt: number };
export type Spot = { x: number; y: number };
export type Size = { width: number; height: number };
/** A point on screen, its depth towards the viewer, and the pixels per world unit there. */
export type Projected = Spot & { z: number; scale: number };

/** How far the eye is from the sun, which makes near rocks larger. */
export const EYE = 5200;
/** The whole picture is turned a little, so that the orbits run diagonally. */
export const ROLL = -0.5;
export const USUAL_TILT = 0.66;
const TILTS: [number, number] = [0.12, 1.45];
const CLOSEST = 12;

export function project(view: View, [x, y, z]: Position): Projected {
  const up = y * Math.sin(view.tilt) - z * Math.cos(view.tilt);
  const depth = y * Math.cos(view.tilt) + z * Math.sin(view.tilt);
  const scale = (EYE / (EYE - depth)) * view.zoom;
  const c = Math.cos(ROLL);
  const s = Math.sin(ROLL);
  return {
    x: view.x + (x * c - up * s) * scale,
    y: view.y + (x * s + up * c) * scale,
    z: depth,
    scale,
  };
}

/** The point in the plane of the orbits that is seen at a place on screen. */
export function unproject(view: View, { x, y }: Spot): Position {
  const dx = (x - view.x) / view.zoom;
  const dy = (y - view.y) / view.zoom;
  const across = dx * Math.cos(ROLL) + dy * Math.sin(ROLL);
  const up = -dx * Math.sin(ROLL) + dy * Math.cos(ROLL);
  const planeY = (up * EYE) / (EYE * Math.sin(view.tilt) + up * Math.cos(view.tilt));
  return [(across * (EYE - planeY * Math.cos(view.tilt))) / EYE, planeY, 0];
}

/** The same zoom and tilt, moved so that a point of the system is seen at a place on screen. */
export function seenAt(view: View, point: Position, spot: Spot): View {
  const now = project(view, point);
  return { ...view, x: view.x + spot.x - now.x, y: view.y + spot.y - now.y };
}

/** The view part of the way from one to another. The given point travels straight across the screen. */
export function between(from: View, to: View, t: number, point: Position): View {
  const a = project(from, point);
  const b = project(to, point);
  const view = {
    x: 0,
    y: 0,
    zoom: from.zoom * (to.zoom / from.zoom) ** t,
    tilt: lerp(from.tilt, to.tilt, t),
  };
  return seenAt(view, point, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
}

/** Zooms around a place on screen, which stays where it is. */
export function zoomed(view: View, spot: Spot, by: number, farthest: number): View {
  // A view that is already farther out may stay there, but not go on.
  const zoom = clamp(view.zoom * by, Math.min(farthest, view.zoom), CLOSEST);
  const k = zoom / view.zoom;
  return { ...view, zoom, x: spot.x + (view.x - spot.x) * k, y: spot.y + (view.y - spot.y) * k };
}

/** Tilts around a place on screen. */
export function tilted(view: View, spot: Spot, by: number): View {
  const pivot = unproject(view, spot);
  // Far beyond the horizon there is nothing to turn around.
  const point: Position = Math.hypot(pivot[0], pivot[1]) < EYE ? pivot : [0, 0, 0];
  const at = project(view, point);
  return seenAt({ ...view, tilt: clamp(view.tilt + by, ...TILTS) }, point, at);
}

/** The edges of a set of orbits on screen, around the sun and at a zoom of 1, in axes turned by an angle. */
function boxOf(orbits: Orbit[], tilt: number, turn = 0) {
  const flat: View = { x: 0, y: 0, zoom: 1, tilt };
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const orbit of orbits)
    for (let i = 0; i < 180; i++) {
      const [x, y] = turned(project(flat, pointAt(orbit, (i / 180) * TAU)), -turn);
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
  return box;
}

const turned = ({ x, y }: Spot, angle: number): [number, number] => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
];

/** The view that shows a set of orbits whole. */
export function fit(orbits: Orbit[], tilt: number, { width, height }: Size): View {
  const box = boxOf(orbits, tilt);
  const margin = Math.min(width, height) * 0.08;
  const zoom = Math.min(
    (width - 2 * margin) / (box.right - box.left),
    (height - 2 * margin) / (box.bottom - box.top),
  );
  // On a tall screen the system sits a little above the middle, clear of the controls.
  const middle = height > width ? 0.43 : 0.5;
  return {
    tilt,
    zoom,
    x: width / 2 - ((box.left + box.right) / 2) * zoom,
    y: height * middle - ((box.top + box.bottom) / 2) * zoom,
  };
}

/**
 * Moves a view back so far that the middle of the screen is inside the outermost orbit. A view that
 * starts out farther away may stay there, but not move on.
 */
export function kept(view: View, orbits: Orbit[], size: Size, before = view): View {
  const limit = before === view ? 1 : Math.max(1, offCentre(before, orbits, size).away);
  const { away, x, y } = offCentre(view, orbits, size);
  if (away <= limit) return view;
  const back = 1 - limit / away;
  const [dx, dy] = turned({ x: x * back, y: y * back }, ROLL);
  return { ...view, x: view.x + dx * view.zoom, y: view.y + dy * view.zoom };
}

/** How far the middle of the screen is from that of the system, where 1 is the outermost orbit. */
function offCentre(view: View, orbits: Orbit[], { width, height }: Size) {
  // Along its own axes, the outermost orbit looks like an upright ellipse.
  const box = boxOf(orbits.slice(-1), view.tilt, ROLL);
  const [x, y] = turned(
    { x: (width / 2 - view.x) / view.zoom, y: (height / 2 - view.y) / view.zoom },
    -ROLL,
  );
  const middle = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
  const [dx, dy] = [x - middle.x, y - middle.y];
  return {
    x: dx,
    y: dy,
    away: Math.hypot(dx / (box.right - middle.x), dy / (box.bottom - middle.y)),
  };
}
