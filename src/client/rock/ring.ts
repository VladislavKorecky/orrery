import { COLOURS } from '../../shared/rock.ts';
import { clamp, TAU } from '../sky/maths.ts';
import type { Spot } from '../sky/view.ts';

// The tilted ring around the rock on which its colour and size are set. Angles grow against the
// clock from the right, and a quarter turn is the front. Distances are in units of the design.

const WIDE = 238;
const HIGH = 150;
const LEAN = -0.42;
export const FRONT = TAU / 4;
/** The palette around the ring, arranged so that neighbours go together. */
export const ORDER = [4, 0, 6, 1, 3, 7, 5, 2];
/** The size goes almost all the way round, from the back over the front to the back. This is half of what is left open. */
const GAP = 0.22;
export const SMALLEST = Math.PI * 1.5 - GAP;
export const BIGGEST = -Math.PI / 2 + GAP;
/** Closer to the middle than this share of the ring, a small movement would be a huge turn. */
const DEAD = 0.4;

/** A place on the ring, from its middle, and how far in front it is, from -1 to 1. */
export function onRing(angle: number): Spot & { near: number } {
  const [x, y] = [Math.cos(angle) * WIDE, Math.sin(angle) * HIGH];
  return {
    x: x * Math.cos(LEAN) - y * Math.sin(LEAN),
    y: x * Math.sin(LEAN) + y * Math.cos(LEAN),
    near: Math.sin(angle),
  };
}

/** The angle on the ring that is closest in direction to a place. */
export function angleOf({ x, y }: Spot): number {
  const across = x * Math.cos(LEAN) + y * Math.sin(LEAN);
  const down = -x * Math.sin(LEAN) + y * Math.cos(LEAN);
  return Math.atan2(down / HIGH, across / WIDE);
}

/** The shortest turn from one angle to another. */
export const turnBetween = (from: number, to: number) => {
  const turn = (to - from) % TAU;
  return turn > Math.PI ? turn - TAU : turn < -Math.PI ? turn + TAU : turn;
};

/** Where a colour is when the ring is turned. Unturned, the first colour of the order is in front. */
export const angleOfColour = (colour: number, turn: number) =>
  FRONT + turn + (ORDER.indexOf(colour) / COLOURS) * TAU;
/** How far the ring has to be turned to bring a colour to the front. */
export const turnFor = (colour: number) => -(ORDER.indexOf(colour) / COLOURS) * TAU;
/** The colour closest to the front. */
export const colourInFront = (turn: number) =>
  ORDER.reduce((best, colour) => {
    const away = (c: number) => Math.abs(turnBetween(FRONT, angleOfColour(c, turn)));
    return away(colour) < away(best) ? colour : best;
  });

export const angleOfSize = (size: number) => SMALLEST + (BIGGEST - SMALLEST) * size;
/** The size at an angle. Beyond the ends it stays the smallest or the biggest. */
export const sizeAt = (angle: number) => clamp((SMALLEST - angle) / (SMALLEST - BIGGEST));

/** How far a place is from the middle, where 1 is on the ring. */
export function reachOf({ x, y }: Spot): number {
  const across = x * Math.cos(LEAN) + y * Math.sin(LEAN);
  const down = -x * Math.sin(LEAN) + y * Math.cos(LEAN);
  return Math.hypot(across / WIDE, down / HIGH);
}
export const isSteady = (spot: Spot) => reachOf(spot) > DEAD;

/** The angle at a place, counted so that the opening at the back is the end and not the middle. */
export const startSlide = (spot: Spot) => FRONT + turnBetween(FRONT, angleOf(spot));
/** Goes on from an angle to where the finger is now. Whoever pulls past an end stays there. */
export function slide(angle: number, spot: Spot): number {
  if (!isSteady(spot)) return angle;
  return clamp(angle + turnBetween(angle, angleOf(spot)), BIGGEST - GAP, SMALLEST + GAP);
}
