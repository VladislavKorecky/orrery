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
const OPENING_HOLD = 1200;
const OPENING_GLIDE = 3600;
const GLIDING = -1;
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
  /** The timer of the opening while it waits, GLIDING while it moves, 0 when it is over. */
  let opening = 0;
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
    (slot: number, zoom: number, across: number, down: number, tilt = USUAL_TILT): Aim =>
    (time) =>
      seenAt({ x: 0, y: 0, zoom, tilt }, positionOf(slot, time), {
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
    await canvas.animate({ opacity: [1, 0] }, 250).finished;
    if (mine !== order) return;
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
    const zoom = Math.max(closeZoom(rockSize) * 0.6, whole().zoom * 1.6);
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

  function draw() {
    if (!renderer) return;
    const time = clock();
    const now = view(time);
    const sun = project(now, SUN);
    rocks.forEach((rock, row) => {
      const position = positionOf(rock.slot, time);
      const at = project(now, position);
      put(row, at, rockRadius(rock.size) * at.scale, position, sun);
    });
    renderer.draw(now, { ...sun, radius: YELLOW_SUN.sun.radius * sun.scale }, numbers);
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
    if (calm.matches && !changed && !flight) return;
    changed = false;
    draw();
  }

  function build() {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!gl) throw new Error('This browser cannot draw the sky, because it has no WebGL 2');
    renderer = createRenderer(gl, YELLOW_SUN);
    renderer.setOrbits(orbits());
    renderer.setRocks(rocks);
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
      numbers = new Float32Array(rocks.length * PLACE_NUMBERS);
      renderer?.setOrbits(orbits());
      renderer?.setRocks(rocks);
      changed = true;
    },

    /** Calls a function after every frame, so that things on top of the sky can move with it. */
    follow(onDraw: () => void): () => void {
      followers.add(onDraw);
      changed = true;
      return () => followers.delete(onDraw);
    },

    /** Where a point of the innermost orbit is on screen, by its angle. */
    onFirstOrbit: (angle: number): Spot => project(view(), pointAt(layout.orbits[0]!, angle)),

    /** Shows the whole system and stays there. */
    rest() {
      cancelOpening();
      endFlight();
      coast = null;
      aim = () => whole();
      changed = true;
    },

    /** Shows the whole system for a moment, then glides in to the newest rock. */
    open() {
      aim = () => whole();
      changed = true;
      if (!rocks.length) return;
      opening = window.setTimeout(async () => {
        const landed = glide(OPENING_GLIDE);
        opening = GLIDING;
        await landed;
        if (opening === GLIDING) opening = 0;
      }, OPENING_HOLD);
    },

    /** Ends the opening at once. Returns whether it was still running. */
    skipOpening(): boolean {
      if (!opening) return false;
      void glide(500);
      return true;
    },

    /** Flies back until the whole system is in view. */
    showWhole(duration = 2400) {
      const { tilt } = view();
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

    /** The rock at a place on screen, if there is one that is drawn large enough to hit. */
    rockAt(spot: Spot): SkyRock | undefined {
      const time = clock();
      const now = view(time);
      let found: SkyRock | undefined;
      let best = -Infinity;
      for (const rock of rocks) {
        const at = project(now, positionOf(rock.slot, time));
        const radius = rockRadius(rock.size) * at.scale;
        if (radius < TAPPABLE) continue;
        const beside = Math.hypot(at.x - spot.x, at.y - spot.y) - radius;
        if (beside > Math.max(THUMB - radius, 6)) continue;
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
