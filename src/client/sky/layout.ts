import { random, TAU } from './maths.ts';

// The growth rule of docs/sky.md: where the slots are, and how they move. Any change here moves rocks
// that are already in the sky.

/** Orbits that belong together: how many, how stretched, where they point, the gap before them, their lean. */
export type Group = { orbits: number; stretch: number; turn: number; gap: number; lean: number };
export type Position = [x: number, y: number, z: number];

/** An ellipse with the sun at one focus. */
export type Orbit = {
  group: number;
  /** Semi-major axis and eccentricity. */
  a: number;
  e: number;
  /** The direction of the point closest to the sun. */
  turn: number;
  lean: number;
  leanTo: number;
  /** The distance travelled from angle 0 after each of STEPS equal angles. */
  length: number[];
};
type Slot = {
  orbit: Orbit;
  /** Distance along the orbit at time 0. */ start: number;
  lift: number;
};
type Rule = { orbitSeed: number; slotSeed: number; first: number; groups: Group[] };

export const SYSTEM_SIZE = 1000;
const ROCK_SCALE = 1.35;
const BUMPS = 1.12;
const LARGEST_ROCK = 22 * ROCK_SCALE * BUMPS;
const ORBIT_ROOM = 2 * LARGEST_ROCK + 14;
export const SLOT_ROOM = ORBIT_ROOM * 1.06;
const STEPS = 720;
const FIRST_ROUND = 60;

/** The distance from the centre of a rock to its farthest corner, for a size from 0 to 1. */
export const rockRadius = (size: number) => (4 + 18 * size) * ROCK_SCALE * BUMPS;

const radiusAt = (o: Omit<Orbit, 'length'>, angle: number) =>
  (o.a * (1 - o.e * o.e)) / (1 + o.e * Math.cos(angle - o.turn));

export function pointAt(orbit: Omit<Orbit, 'length'>, angle: number): Position {
  const r = radiusAt(orbit, angle);
  return [
    Math.cos(angle) * r,
    Math.sin(angle) * r,
    orbit.lean * r * Math.cos(angle - orbit.leanTo),
  ];
}

function measure(orbit: Omit<Orbit, 'length'>): number[] {
  const length = [0];
  let a = pointAt(orbit, 0);
  for (let i = 1; i <= STEPS; i++) {
    const b = pointAt(orbit, (i / STEPS) * TAU);
    length.push(length[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    a = b;
  }
  return length;
}

const wholeLength = (orbit: Orbit) => orbit.length[STEPS]!;

/** The angle reached after a distance along an orbit. */
function angleAfter(length: number[], distance: number): number {
  let low = 0;
  let high = STEPS;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (length[middle]! <= distance) low = middle;
    else high = middle;
  }
  return ((low + (distance - length[low]!) / (length[high]! - length[low]!)) / STEPS) * TAU;
}

/** Makes the orbits from the inside out. Each one grows until it keeps its distance from the previous one. */
function makeOrbits({ first, groups, orbitSeed }: Rule): Orbit[] {
  const R = random(orbitSeed);
  const orbits: Orbit[] = [];
  groups.forEach(({ orbits: count, stretch, turn, gap, lean }, group) => {
    const [stretchRange, turnRange] = group < 2 ? [0.07, 0.35] : [0.04, 0.2];
    for (let i = 0; i < count; i++) {
      const previous = orbits.at(-1);
      const orbit = {
        group,
        a: previous ? previous.a : first,
        e: stretch + (R() - 0.5) * stretchRange,
        turn: turn + (R() - 0.5) * turnRange,
        lean,
        leanTo: turn,
      };
      const room = i ? ORBIT_ROOM + R() ** 2 * 62 : gap;
      while (previous && closest(orbit, previous) < room) orbit.a += 2;
      orbits.push({ ...orbit, length: measure(orbit) });
    }
  });
  return orbits;
}

function closest(outer: Omit<Orbit, 'length'>, inner: Orbit): number {
  let room = Infinity;
  for (let k = 0; k < 72; k++) {
    const angle = (k / 72) * TAU;
    room = Math.min(room, radiusAt(outer, angle) - radiusAt(inner, angle));
  }
  return room;
}

const angleBetween = (a: number, b: number) =>
  Math.abs(((((a - b + Math.PI) % TAU) + TAU) % TAU) - Math.PI);

/** Places slots unevenly along an orbit: clusters, thin stretches, and an arc that stays empty for good. */
function spreadPlaces(R: () => number, { group, length }: Orbit): number[] {
  const whole = length[STEPS]!;
  const p = R() * TAU;
  const q = R() * TAU;
  const clusters = 2 + Math.floor(R() * 2);
  const hole = R() * TAU;
  const holeWidth = group ? 0.2 + R() * 0.45 : 0;
  const density = (angle: number) =>
    angleBetween(angle, hole) < holeWidth
      ? 0
      : Math.max(
          0.12,
          0.85 +
            0.75 * Math.sin(clusters * angle + p) +
            0.45 * Math.sin((clusters + 3) * angle + q),
        );
  const total = [0];
  for (let i = 1; i <= STEPS; i++)
    total.push(total[i - 1]! + density((i / STEPS) * TAU) * (length[i]! - length[i - 1]!));
  const endOfHole = (distance: number) => {
    let n = length.findIndex((l) => l > distance);
    while (n < STEPS && density((n / STEPS) * TAU) === 0) n++;
    return length[n]!;
  };

  const count = Math.floor(Math.floor(whole / 118) * (0.8 + R() * 0.3));
  const places: number[] = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const c = ((i + 0.5 + (R() - 0.5) * 0.7) / count) * total[STEPS]!;
    while (total[j + 1]! < c) j++;
    const share = (c - total[j]!) / (total[j + 1]! - total[j]!);
    let place = length[j]! + share * (length[j + 1]! - length[j]!);
    if (places.length) place = Math.max(place, places.at(-1)! + SLOT_ROOM);
    if (place < whole && density(angleAfter(length, place)) === 0) place = endOfHole(place);
    if (place >= whole || whole - place + (places[0] ?? place) < SLOT_ROOM) break;
    places.push(place);
  }
  return places;
}

/** The order in which places are taken: each rock goes where the orbit is emptiest. */
function fillingOrder(places: number[], whole: number): number[] {
  const order = [0];
  const room = places.map(() => Infinity);
  while (order.length < places.length) {
    const latest = places[order.at(-1)!]!;
    let best = -1;
    let widest = 0;
    places.forEach((place, i) => {
      const apart = Math.abs(place - latest);
      room[i] = Math.min(room[i]!, apart, whole - apart);
      if (room[i]! > widest + 1e-6) {
        widest = room[i]!;
        best = i;
      }
    });
    order.push(best);
  }
  return order;
}

function makeSlots(slotSeed: number, orbits: Orbit[]): Slot[] {
  return orbits.flatMap((orbit, i) => {
    const R = random(slotSeed * 100 + i);
    const places = spreadPlaces(R, orbit);
    const lifts = places.map(() => (R() - 0.5) * 10);
    return fillingOrder(places, wholeLength(orbit)).map((n) => ({
      orbit,
      start: places[n]!,
      lift: lifts[n]!,
    }));
  });
}

/** The layout of a system: its orbits, and where each slot is at any time. */
export function createLayout(rule: Rule) {
  const all = makeOrbits(rule);
  const slots = makeSlots(rule.slotSeed, all).slice(0, SYSTEM_SIZE);
  const orbitOf = (slot: number) => slots[slot]!.orbit;
  const orbits = all.slice(0, all.indexOf(orbitOf(SYSTEM_SIZE - 1)) + 1);
  return {
    orbits,
    orbitOf,

    /** The orbits in use with a number of rocks. An empty system already shows its first orbit. */
    usedOrbits: (rocks: number) =>
      orbits.slice(0, rocks ? orbits.indexOf(orbitOf(rocks - 1)) + 1 : 1),

    /** Where a slot is at a time in seconds since 1970. All rocks move against the clock. */
    positionOf(slot: number, time: number): Position {
      const { orbit, start, lift } = slots[slot]!;
      const whole = wholeLength(orbit);
      const turns = start / whole - time / (FIRST_ROUND * (orbit.a / rule.first));
      const [x, y, z] = pointAt(
        orbit,
        angleAfter(orbit.length, (turns - Math.floor(turns)) * whole),
      );
      return [x, y, z + lift];
    },
  };
}
export type Layout = ReturnType<typeof createLayout>;
