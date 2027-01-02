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
/** The part of the front on which the size is set, from the smallest to the biggest. */
const SMALL = Math.PI * 0.85;
const BIG = Math.PI * 0.15;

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

export const angleOfSize = (size: number) => SMALL + (BIG - SMALL) * size;
/** The size at an angle. The back of the ring counts as the end that is closer. */
export function sizeAt(angle: number): number {
  const fromFront = turnBetween(FRONT, angle);
  return clamp((SMALL - FRONT - fromFront) / (SMALL - BIG));
}
