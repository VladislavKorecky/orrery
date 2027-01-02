import type { Point } from '../../shared/rock.ts';
import { createLayout, pointAt, type Position, rockRadius, SYSTEM_SIZE } from './layout.ts';
import { clamp, smooth } from './maths.ts';
import { createRenderer, PLACE_NUMBERS, type Renderer } from './renderer.ts';
import { YELLOW_SUN } from './systems.ts';
import {
  between,
  fit,
  kept,
  project,
  type Projected,
  seenAt,
  type Size,
  type Spot,
  tilted,
  USUAL_TILT,
  type View,
  zoomed,
} from './view.ts';

export type SkyRock = {
  id: string;
  slot: number;
  outline: Point[];
  /** From 0 to 1. */
  size: number;
  colour: number;
};
/** The rock that is being added. It floats over the sky until it is placed. */
export type HeldRock = Pick<SkyRock, 'outline' | 'size' | 'colour'>;
type Held = {
  look: HeldRock;
  at: Spot;
  /** Where it floats to: a place given as shares of the screen, its slot, or the finger that carries it. */
  goal: { across: number; down: number } | 'slot' | 'hand';
  /** The slot it was offered. It stays the same even if the list of rocks changes meanwhile. */
  slot: number;
  /** Whether it was taken out of that slot, instead of being new. */
  lifted: boolean;
  /** When it arrives at the latest, in the time of the page, even if its slot moves away from it. */
  latest: number;
  /** Its radius now, in pixels, and the one it grows to, in units of the design; null is its true size. */
  radius: number;
  pose: number | null;
  hidden: boolean;
  arrive: () => void;
};
const BELOW = { across: 0.5, down: 0.62 };
/** Something the camera can look at. It may move, so it is asked for the view at every moment. */
type Aim = (time: number) => View;
type Flight = {
  from: Aim;
  /** A point that travels straight across the screen during the flight. */
  point: (time: number) => Position;
  start: number;
  duration: number;
  arrive: () => void;
};

/** The smallest radius on screen, in pixels, at which a rock can be tapped. */
const TAPPABLE = 6;
/** How far from its middle a rock can be tapped at least; half of a comfortable 44 pixels. */
const THUMB = 22;
/** The longest time that a released rock takes, in milliseconds. */
const LONGEST_FLOAT = 1200;
/** How long the way from the login to the whole system takes, on which the rocks appear. */
const ARRIVAL = 1600;
const OPENING_HOLD = 1200;
const OPENING_GLIDE = 3600;
const GLIDING = -1;
/** How much darker the sun and the other rocks are around a single rock, so that words stay readable. */
const DIMMED = 0.72;
/** The share of the screen, from the top, that the sky takes behind the login. */
const LOGIN_SHARE = 0.76;
const FRAME = 1000 / 60;

/** The sky on a canvas: it keeps the camera, moves the rocks and draws them. */
export function createSky(canvas: HTMLCanvasElement) {
  const layout = createLayout(YELLOW_SUN);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const SUN: Position = [0, 0, 0];

  let renderer: Renderer | null = null;
  let size: Size = { width: 1, height: 1 };
  let rocks: SkyRock[] = [];
  let numbers = new Float32Array();
  let aim: Aim = () => whole();
  /** The view while the camera is moved by hand. */
  let hand: View = { x: 0, y: 0, zoom: 1, tilt: USUAL_TILT };
  const byHand: Aim = () => hand;
  let flight: Flight | null = null;
  let coast: { x: number; y: number } | null = null;
  /** Changes whenever the camera gets something else to do, so that a fade knows it is outdated. */
  let order = 0;
  /** Where a fade leads that has not got there yet. */
  let ahead: Aim | null = null;
  /** The timer of the opening while it waits, GLIDING while it moves, 0 when it is over. */
  let opening = 0;
  let held: Held | null = null;
  /** Where the camera was before it went to a single rock, and the slot of that rock. */
  let home: { aim: Aim; slot: number } | null = null;
  /** How far the light has gone down while the camera is with a single rock, and that rock's slot. */
  let dim = 0;
  let visited = -1;
  /** Whether the sky stands behind the login, and how far the rocks have grown since, from 0 to 1. */
  let resting = false;
  let grown = 1;
  let frame = 0;
  let last = 0;
  let changed = true;
  const followers = new Set<() => void>();

  /** Seconds since 1970. With reduced motion the rocks stand still, always in the same places. */
  const clock = () => (calm.matches ? 0 : Date.now() / 1000);
  const positionOf = (slot: number, time = clock()) => layout.positionOf(slot, time);
  const orbits = () => layout.usedOrbits(rocks.length);
  const extent = () => orbits().at(-1)!.a * 1.1;

  /** The whole system at a tilt. */
  const whole = (tilt = USUAL_TILT) => fit(orbits(), tilt, size);

  /** An aim that follows a slot and keeps it at a place on screen, given as shares of its size. */
  const following =
    (slot: number, zoom: () => number, across: number, down: number, tilt = USUAL_TILT): Aim =>
    (time) =>
      seenAt({ x: 0, y: 0, zoom: zoom(), tilt }, positionOf(slot, time), {
        x: size.width * across,
        y: size.height * down,
      });

  function view(time = clock()): View {
    if (!flight) return aim(time);
    const t = smooth((performance.now() - flight.start) / flight.duration);
    return between(flight.from(time), aim(time), t, flight.point(time));
  }

  /** Lets go of whatever the camera follows, so that it can be moved by hand. */
  function free(): View {
    const now = view();
    cancelOpening();
    order++;
    endFlight();
    hand = now;
    ahead = null;
    aim = byHand;
    return now;
  }

  function endFlight() {
    const ended = flight;
    flight = null;
    ended?.arrive();
  }

  /** Flies to an aim. With reduced motion the picture fades out and in again instead. */
  function flyTo(to: Aim, duration: number, point: (time: number) => Position = () => SUN) {
    cancelOpening();
    order++;
    coast = null;
    const now = view();
    const from: Aim = flight ? () => now : aim;
    endFlight();
    changed = true;
    if (calm.matches) return fadeTo(to);
    return new Promise<void>((arrive) => {
      flight = { from, point, start: performance.now(), duration, arrive };
      aim = to;
    });
  }

  async function fadeTo(to: Aim) {
    const mine = order;
    ahead = to;
    await canvas.animate({ opacity: [1, 0] }, 250).finished;
    if (mine !== order) return;
    ahead = null;
    aim = to;
    changed = true;
    await canvas.animate({ opacity: [0, 1] }, 350).finished;
  }

  function cancelOpening() {
    clearTimeout(opening);
    opening = 0;
  }

  function moveTo(next: View) {
    hand = kept(next, orbits(), size, hand);
    changed = true;
  }

  /** Glides to the newest rock, up close but with its neighbours around it. */
  const glide = (duration: number) => {
    const { slot, size: rockSize } = rocks.at(-1)!;
    // In a young system the whole is already large, and the way still has to lead inwards.
    const zoom = () => Math.max(closeZoom(rockSize) * 0.6, whole().zoom * 1.6);
    return flyTo(following(slot, zoom, 0.5, 0.43), duration, (time) => positionOf(slot, time));
  };

  /** The zoom at which a rock fills a good part of the screen. Small rocks still look smaller than big ones. */
  const closeZoom = (rockSize: number) =>
    ((52 + 52 * rockSize) * unit(size)) / rockRadius(rockSize);

  /** Fills in where a rock is drawn. */
  function put(row: number, at: Projected, radius: number, position: Position, sun: Projected) {
    const distance = Math.hypot(sun.x - at.x, sun.y - at.y) || 1;
    numbers.set(
      [
        at.x,
        at.y,
        at.z,
        radius,
        (sun.x - at.x) / distance,
        (sun.y - at.y) / distance,
        at.z / Math.hypot(position[0], position[1]),
        clamp(0.35 - at.z / extent() / 1.75, 0, 0.62),
      ],
      row * PLACE_NUMBERS,
    );
  }

  /** The slot that the next rock takes. */
  const nextSlot = () => held?.slot ?? Math.min(rocks.length, SYSTEM_SIZE - 1);

  function showRocks() {
    const looks: HeldRock[] = held ? [...rocks, held.look] : rocks;
    const used = held?.lifted ? rocks.length : looks.length;
    numbers = new Float32Array(looks.length * PLACE_NUMBERS);
    renderer?.setOrbits(layout.usedOrbits(Math.min(used, SYSTEM_SIZE)));
    renderer?.setRocks(looks);
    changed = true;
  }

  /** Where the next slot is on screen, and how large the held rock is there. */
  function nextPlace(): Spot & { radius: number } {
    const at = project(view(), positionOf(nextSlot()));
    return { x: at.x, y: at.y, radius: rockRadius(held?.look.size ?? 0) * at.scale };
  }

  /** Lets the held rock float a little closer to where it belongs. */
  function float(passed: number) {
    if (!held) return;
    const t = calm.matches ? 1 : 1 - Math.exp(-passed / 130);
    const goalRadius = held.pose === null ? nextPlace().radius : held.pose * unit(size);
    held.radius += (goalRadius - held.radius) * t;
    if (held.goal === 'hand') return;
    const { goal, at } = held;
    const to =
      goal === 'slot' ? nextPlace() : { x: size.width * goal.across, y: size.height * goal.down };
    at.x += (to.x - at.x) * t;
    at.y += (to.y - at.y) * t;
    const arrived = Math.hypot(to.x - at.x, to.y - at.y) < 0.7;
    if (!arrived && performance.now() < held.latest) return;
    Object.assign(at, { x: to.x, y: to.y });
    held.arrive();
  }

  function draw() {
    if (!renderer) return;
    const time = clock();
    const now = view(time);
    const sun = project(now, SUN);
    rocks.forEach((rock, row) => {
      const position = positionOf(rock.slot, time);
      const at = project(now, position);
      // A rock that was lifted out is the one that is held.
      const radius =
        held?.lifted && held.slot === rock.slot
          ? 0
          : rockRadius(rock.size) * at.scale * smooth(grown);
      put(row, at, radius, position, sun);
    });
    if (held) {
      const position = positionOf(nextSlot(), time);
      const there = project(now, position);
      // In front of everything else, except that in its slot it takes its place among the others
      const z = held.goal === 'slot' ? there.z : 3000;
      const radius = held.hidden ? 0 : held.radius;
      put(rocks.length, { ...there, ...held.at }, radius, position, sun);
      numbers[rocks.length * PLACE_NUMBERS + 2] = z;
    }
    renderer.draw(now, { ...sun, radius: YELLOW_SUN.sun.radius * sun.scale }, numbers, {
      dim,
      rows: [rocks.findIndex(({ slot }) => slot === visited), held ? rocks.length : -1],
    });
    for (const follow of followers) follow();
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const passed = now - last;
    // Screens that refresh faster than 60 times a second would only cost battery.
    if (passed < FRAME - 2) return;
    // What is left over counts for the next frame, so that any screen gets close to 60.
    last = now - (passed < 2 * FRAME ? Math.max(0, passed - FRAME) : 0);
    if (flight && performance.now() - flight.start >= flight.duration) endFlight();
    if (coast) {
      const step = Math.min(passed, 40);
      const from = free();
      moveTo({ ...from, x: from.x + coast.x * step, y: from.y + coast.y * step });
      const slower = Math.exp(-step / 260);
      coast = { x: coast.x * slower, y: coast.y * slower };
      if (Math.hypot(coast.x, coast.y) < 0.02) coast = null;
    }
    if (grown < 1) {
      grown = Math.min(1, grown + Math.min(passed, 50) / ARRIVAL);
      changed = true;
    }
    const goal = home ? DIMMED : 0;
    const dimming = Math.abs(goal - dim) > 0.002;
    dim =
      dimming && !calm.matches
        ? dim + (goal - dim) * (1 - Math.exp(-Math.min(passed, 50) / 260))
        : goal;
    if (calm.matches && !changed && !flight && !held && !dimming) return;
    float(Math.min(passed, 50));
    changed = false;
    draw();
  }

  function build() {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!gl) throw new Error('This browser cannot draw the sky, because it has no WebGL 2');
    renderer = createRenderer(gl, YELLOW_SUN);
    showRocks();
    resize();
  }

  function resize() {
    const next = { width: canvas.clientWidth, height: canvas.clientHeight };
    if (!next.width || !next.height) return;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(next.width * ratio);
    canvas.height = Math.round(next.height * ratio);
    // What was in the middle stays there, as far as the system remains in sight.
    const middle = { x: (next.width - size.width) / 2, y: (next.height - size.height) / 2 };
    size = next;
    hand = kept({ ...hand, x: hand.x + middle.x, y: hand.y + middle.y }, orbits(), size);
    renderer?.resize(size, ratio);
    changed = true;
    draw();
  }

  function play() {
    cancelAnimationFrame(frame);
    last = 0;
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }

  // Phones may take the graphics memory away while the app is in the background.
  const lost = (event: Event) => {
    event.preventDefault();
    renderer = null;
  };
  const calmed = () => (changed = true);
  const observer = new ResizeObserver(resize);
  build();
  observer.observe(canvas);
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', build);
  document.addEventListener('visibilitychange', play);
  calm.addEventListener('change', calmed);
  play();

  return {
    /** Shows these rocks. The camera stays where it is. */
    setRocks(next: SkyRock[]) {
      rocks = next.filter(({ slot }) => slot < SYSTEM_SIZE);
      showRocks();
    },

    /** Calls a function after every frame, so that things on top of the sky can move with it. */
    follow(onDraw: () => void): () => void {
      followers.add(onDraw);
      changed = true;
      return () => followers.delete(onDraw);
    },

    /** Where a point of the innermost orbit is on screen, by its angle. */
    onFirstOrbit: (angle: number): Spot => project(view(), pointAt(layout.orbits[0]!, angle)),

    /** Shows the sun and its first orbit behind the login, in the middle and with room for a word below. */
    rest() {
      resting = true;
      cancelOpening();
      order++;
      home = null;
      endFlight();
      coast = null;
      aim = () => {
        const { width, height } = size;
        // Always the first orbit alone, also while the rocks are already arriving
        const upper = fit(layout.usedOrbits(0), USUAL_TILT, {
          width,
          height: height * LOGIN_SHARE,
        });
        return { ...upper, x: width / 2 };
      };
      changed = true;
    },

    /** Shows the whole system for a moment, then glides in to the newest rock. */
    open() {
      const arriving = resting;
      resting = false;
      if (arriving) {
        // From the login the camera moves on, instead of starting anew.
        grown = calm.matches ? 1 : 0;
        void flyTo(() => whole(), ARRIVAL);
      } else aim = () => whole();
      changed = true;
      if (!rocks.length) return;
      opening = window.setTimeout(
        async () => {
          const landed = glide(OPENING_GLIDE);
          opening = GLIDING;
          await landed;
          if (opening === GLIDING) opening = 0;
        },
        OPENING_HOLD + (arriving ? ARRIVAL : 0),
      );
    },

    /** Ends the opening at once. Returns whether it was still running. */
    skipOpening(): boolean {
      if (!opening) return false;
      void glide(500);
      return true;
    },

    /**
     * Flies to a slot and stays with it. It is kept at a place on screen, given as shares of its size, at
     * a zoom in units of the design, or at one that suits a rock of the given size.
     */
    visit(
      slot: number,
      to: { down: number; across?: number } & ({ size: number } | { zoom: number }),
      duration = 1400,
    ) {
      // Worked out at every moment, so that it still fits when the phone is turned
      const zoom = () => ('size' in to ? closeZoom(to.size) : to.zoom * unit(size));
      home = { aim: home?.aim ?? ahead ?? aim, slot };
      visited = slot;
      const there = following(slot, zoom, to.across ?? 0.5, to.down);
      return flyTo(there, duration, (time) => positionOf(slot, time));
    },

    /** Flies back to where the camera was before it visited a rock. */
    leave(duration = 1100) {
      const { aim: back, slot } = home ?? { aim: () => whole(), slot: 0 };
      home = null;
      return flyTo(back, duration, (time) => positionOf(slot, time));
    },

    /** Lets a rock float over the sky. A new one comes in from below, and a stored one out of its slot. */
    hold(look: HeldRock, lifted: number | null = null) {
      const at = { x: size.width / 2, y: size.height * 1.15 };
      held = null; // The next slot is counted anew.
      held = {
        look,
        at,
        goal: BELOW,
        slot: lifted ?? nextSlot(),
        lifted: lifted !== null,
        latest: Infinity,
        radius: 0,
        pose: null,
        hidden: false,
        arrive() {},
      };
      const { x, y, radius } = nextPlace();
      if (lifted !== null) Object.assign(at, { x, y });
      held.radius = radius;
      showRocks();
    },

    /** Changes the held rock. */
    reshape(look: HeldRock) {
      if (!held) return;
      const same = held.look.outline === look.outline && held.look.colour === look.colour;
      held.look = look;
      if (!same) showRocks();
    },

    /**
     * Lets the held rock float to a place, given as shares of the screen, at a radius in units of the
     * design or else at its true size. It can start from somewhere else, in pixels.
     */
    pose(
      goal: { across: number; down: number },
      { radius, from }: { radius?: number; from?: Spot & { radius: number } } = {},
    ) {
      if (!held) return;
      held.goal = goal;
      held.pose = radius ?? null;
      held.latest = Infinity;
      if (!from) return;
      held.at = { x: from.x, y: from.y };
      held.radius = from.radius;
    },

    hide(hidden: boolean) {
      if (held) held.hidden = hidden;
    },

    /** Shows the stored rock again that the held one was lifted out of, next to it. */
    compare() {
      if (held) held.lifted = false;
    },

    /** Takes the held rock off the screen. */
    drop() {
      held = null;
      showRocks();
    },

    /** Pixels per unit of the design. */
    unit: () => unit(size),

    /** Where the held rock is, and where it belongs. */
    places: () => (held ? { rock: { ...held.at }, slot: nextPlace() } : null),

    /** Moves the held rock with the finger. */
    carry(x: number, y: number) {
      if (!held) return;
      held.goal = 'hand';
      held.at.x += x;
      held.at.y += y;
    },

    /** Lets the held rock float to its slot, or back below it. */
    release(to: 'slot' | 'below'): Promise<void> {
      return new Promise((arrive) => {
        if (!held) return arrive();
        held.goal = to === 'slot' ? 'slot' : BELOW;
        held.pose = null;
        held.latest = performance.now() + LONGEST_FLOAT;
        held.arrive = arrive;
      });
    },

    /** Flies back until the whole system is in view. */
    showWhole(duration = 2400) {
      const { tilt } = view();
      home = null;
      const newest = rocks.at(-1);
      const point = newest ? (time: number) => positionOf(newest.slot, time) : undefined;
      return flyTo(() => whole(tilt), duration, point);
    },

    /** Stops a sky that is gliding on. Returns whether it was. */
    stop(): boolean {
      const gliding = coast !== null;
      coast = null;
      return gliding;
    },

    drag(x: number, y: number) {
      coast = null;
      const from = free();
      moveTo({ ...from, x: from.x + x, y: from.y + y });
    },

    /** Lets the sky glide on after a quick drag, at a speed in pixels per millisecond. */
    letGo(x: number, y: number) {
      if (!calm.matches) coast = { x, y };
    },

    zoom(spot: Spot, by: number) {
      coast = null;
      const from = free();
      moveTo(zoomed(from, spot, by, whole(from.tilt).zoom * 0.6));
    },

    tilt(spot: Spot, by: number) {
      coast = null;
      moveTo(tilted(free(), spot, by));
    },

    /**
     * The rock at a place on screen, if there is one that is drawn large enough to hit. A finger may miss
     * it by a little; the reach is how far from the middle of a rock it still counts.
     */
    rockAt(spot: Spot, reach = THUMB): SkyRock | undefined {
      const time = clock();
      const now = view(time);
      let found: SkyRock | undefined;
      let best = -Infinity;
      for (const rock of rocks) {
        const at = project(now, positionOf(rock.slot, time));
        const radius = rockRadius(rock.size) * at.scale;
        if (radius < TAPPABLE) continue;
        const beside = Math.hypot(at.x - spot.x, at.y - spot.y) - radius;
        if (beside > Math.max(reach - radius, 6)) continue;
        // The front one of the rocks under the finger, or else the closest one
        const rank = beside <= 0 ? at.z : -1e6 - beside;
        if (rank > best) [found, best] = [rock, rank];
      }
      return found;
    },

    destroy() {
      order++;
      cancelOpening();
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', build);
      document.removeEventListener('visibilitychange', play);
      calm.removeEventListener('change', calmed);
    },
  };
}
export type Sky = ReturnType<typeof createSky>;

/** Pixels per unit of the design, whose screens are 600 units wide and at least 1,000 high. */
export const unit = ({ width, height }: Size) => Math.min(width / 600, height / 1000);
