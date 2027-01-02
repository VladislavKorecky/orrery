<script lang="ts">
  import { flushSync, untrack } from 'svelte';
  import { COLOURS, type NewRock, type Point } from '../shared/rock.ts';
  import Haze from './Haze.svelte';
  import { readyMade } from './rock/ready-made.ts';
  import { angleOf, angleOfColour, angleOfSize, BIGGEST, colourInFront, isSteady, onRing, ORDER, reachOf, sizeAt, slide, SMALLEST, startSlide, turnBetween, turnFor } from './rock/ring.ts'; // prettier-ignore
  import { cleanUp } from './rock/shape.ts';
  import { rockRadius } from './sky/layout.ts';
  import { clamp } from './sky/maths.ts';
  import { soften } from './sky/mesh.ts';
  import type { Sky } from './sky/sky.ts';
  import { ROCK_COLOURS } from './sky/systems.ts';
  import type { Spot } from './sky/view.ts';

  type Step = 'shape' | 'colour' | 'size' | 'note';
  type Props = {
    sky: Sky;
    rock: NewRock;
    step: Step;
    /** The stored rock that is being changed, or null for a new one. */
    original: Pick<NewRock, 'outline' | 'line'> | null;
    /** The slot that the rock will take. */
    slot: number;
    onchange: (change: Partial<NewRock>) => void;
    /** Goes on to the next step, or back to the one before. */
    onmove: (by: 1 | -1) => void;
  };
  const { sky, rock, step, original, slot, onchange, onmove }: Props = $props();

  const NAMES = ['brown', 'ochre', 'olive', 'sand', 'grey', 'sage', 'rust', 'cream'];
  const MIDDLE = { across: 0.5, down: 0.42 };
  /** The radius while shape and colour are chosen, and the zoom while sizes are true, in units of the design. */
  const SHOWN = 112;
  const CLOSE = 6;
  const TRUE_ZOOM = 3.5;

  let width = $state(innerWidth);
  let height = $state(innerHeight);
  const unit = $derived(Math.min(width / 600, height / 1000));
  const middle = $derived({ x: width * MIDDLE.across, y: height * MIDDLE.down });

  // ---------- the camera and the rock for every step

  type Drawing = Pick<NewRock, 'outline' | 'line'>;
  // svelte-ignore state_referenced_locally
  let drawings: Drawing[] = $state.raw(
    rock.line && JSON.stringify(rock.outline) !== JSON.stringify(original?.outline) ? [rock] : [],
  );
  /** Whether the place in the orbit is shown empty, for a new shape to be drawn into. */
  const empty = $derived(step === 'shape' && !drawings.length && !original);

  let typing = $state(false);
  $effect(() => {
    if (step === 'shape' || step === 'colour') {
      // For a new shape the camera goes so close that the empty place itself is as large as the paper.
      const size = untrack(() => rock.size);
      const zoom = step === 'shape' && !original ? SHOWN / rockRadius(size) : CLOSE;
      void sky.visit(slot, { down: MIDDLE.down, zoom }, 900);
    } else {
      const down = step === 'size' ? MIDDLE.down : typing ? 0.17 : 0.33;
      void sky.visit(slot, { down, zoom: TRUE_ZOOM }, 900);
      sky.pose({ across: 0.5, down });
    }
  });
  $effect(() => {
    // The ready-made rock leaves the picture below, as if the camera went past it.
    if (empty) sky.pose({ across: 0.5, down: 1.4 }, { radius: SHOWN });
    else if (step === 'shape' || step === 'colour') sky.pose(MIDDLE, { radius: SHOWN });
  });

  /** The empty place, as it is seen right now. */
  // svelte-ignore state_referenced_locally
  let place = $state.raw(sky.places()?.slot ?? null);
  $effect(() => {
    if (empty) return sky.follow(() => (place = sky.places()?.slot ?? place));
  });
  /** How much larger the outline is here than where the rock is placed, which also goes for its dots. */
  const closer = $derived(SHOWN / (52 + 52 * rock.size));

  // ---------- drawing

  let stroke: Point[] = $state.raw([]);
  let strokeFades = $state(false);
  $effect(() => {
    // The rock makes way only for the line that is being drawn.
    sky.hide(step === 'shape' && stroke.length > 0 && !strokeFades);
    return () => sky.hide(false);
  });

  function finishStroke() {
    const shape = cleanUp(stroke);
    if (!shape) {
      stroke = [];
      return;
    }
    // The stone appears where the line was drawn, and then floats to the middle.
    const [ax, ay] = stroke[0]!;
    const far = stroke.reduce((a, b) => (Math.hypot(b[0] - ax, b[1] - ay) > Math.hypot(a[0] - ax, a[1] - ay) ? b : a)); // prettier-ignore
    const [ux, uy] = shape.line[0]!;
    const [vx, vy] = shape.line[stroke.indexOf(far)]!;
    const radius = Math.hypot(far[0] - ax, far[1] - ay) / (Math.hypot(vx - ux, vy - uy) || 1);
    drawings = [...drawings, shape];
    onchange(shape);
    sky.pose(MIDDLE, {
      radius: SHOWN,
      from: { x: ax - ux * radius, y: ay - uy * radius, radius },
    });
    strokeFades = true;
    setTimeout(() => {
      if (strokeFades) [stroke, strokeFades] = [[], false];
    }, 500);
  }

  function undoDrawing() {
    drawings = drawings.slice(0, -1);
    // Without any drawing it is the stored rock or a ready-made one again.
    const last = drawings.at(-1) ?? original;
    onchange(last ? { outline: last.outline, line: last.line } : { outline: readyMade().outline, line: null }); // prettier-ignore
  }

  // ---------- colour and size on the ring

  // svelte-ignore state_referenced_locally
  let turn = $state(turnFor(rock.colour));
  let spinning = false;
  let frame = 0;
  /** Turns the ring the short way until a colour is in front. */
  function bring(colour: number) {
    onchange({ colour });
    cancelAnimationFrame(frame);
    const end = turn + turnBetween(turn, turnFor(colour));
    const run = () => {
      turn += (end - turn) * 0.2;
      if (Math.abs(end - turn) > 0.002 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        frame = requestAnimationFrame(run);
      else turn = end;
    };
    run();
  }
  const dots = $derived(
    ORDER.map((colour) => {
      const at = onRing(angleOfColour(colour, turn));
      return { colour, ...at, front: clamp((at.near - 0.7) / 0.3) };
    }).sort((a, b) => a.near - b.near),
  );
  const sizeDot = $derived(onRing(angleOfSize(rock.size)));
  const ringPath = (from: number, to: number) =>
    'M' +
    Array.from({ length: 61 }, (_, i) => {
      const { x, y } = onRing(from + ((to - from) * i) / 60);
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join('L');

  let sizeFrame = 0;
  let sizeGoal = 0;
  /** Follows the finger closely, and glides where it would have to jump. */
  function glideTo(size: number) {
    sizeGoal = size;
    if (sizeFrame) return;
    const run = () => {
      const rest = sizeGoal - rock.size;
      const near = Math.abs(rest) < 0.05 || matchMedia('(prefers-reduced-motion: reduce)').matches;
      onchange({ size: near ? sizeGoal : rock.size + rest * 0.22 });
      sizeFrame = near ? 0 : requestAnimationFrame(run);
    };
    run();
  }
  $effect(() => () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(sizeFrame);
  });

  /** The arrow keys work wherever the focus is, as there is nothing else for them to do. */
  function nudge(event: KeyboardEvent) {
    if (step !== 'colour' && step !== 'size') return;
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    if (step === 'size') glideTo(clamp((sizeFrame ? sizeGoal : rock.size) + by * 0.04));
    else bring(ORDER[(ORDER.indexOf(rock.colour) - by + COLOURS) % COLOURS]!);
  }

  // ---------- one surface for drawing, spinning and sliding

  type Finger = {
    id: number;
    start: Spot;
    /** The last angle on the ring, or null while the finger is too close to the middle to have one. */
    angle: number | null;
    moved: boolean;
    sliding: boolean;
  };
  let finger: Finger | null = null;
  const from = (event: PointerEvent): Spot => ({
    x: (event.clientX - middle.x) / unit,
    y: (event.clientY - middle.y) / unit,
  });
  const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

  function down(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (finger || event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = from(event);
    const angle = isSteady(start) ? startSlide(start) : null;
    finger = { id: event.pointerId, start, angle, moved: false, sliding: false };
    if (step === 'shape') {
      strokeFades = false;
      stroke = [[event.clientX, event.clientY]];
    } else if (step === 'size' && angle !== null && reachOf(start) < 1.6) {
      finger.sliding = true;
      glideTo(sizeAt(angle));
    }
  }

  function move(event: PointerEvent) {
    if (finger?.id !== event.pointerId) return;
    const at = from(event);
    if (step === 'shape') {
      const points = event.getCoalescedEvents?.() ?? [];
      const added = (points.length ? points : [event]).map(({ clientX, clientY }): Point => [clientX, clientY]); // prettier-ignore
      // The limit should follow the length of the line, not how often the device reports.
      const next = [...stroke];
      for (const point of added) {
        const [x, y] = next.at(-1)!;
        if (next.length < 4000 && Math.hypot(point[0] - x, point[1] - y) >= 1.5) next.push(point);
      }
      stroke = next;
      return;
    }
    if (!finger.moved && apart(at, finger.start) * unit < 9) return;
    finger.moved = true;
    if (finger.sliding) {
      finger.angle = slide(finger.angle!, at);
      glideTo(sizeAt(finger.angle));
    } else if (step === 'colour') {
      const angle = isSteady(at) ? angleOf(at) : null;
      if (angle !== null && finger.angle !== null) {
        cancelAnimationFrame(frame);
        spinning = true;
        turn += turnBetween(finger.angle, angle);
        const colour = colourInFront(turn);
        if (colour !== rock.colour) onchange({ colour });
      }
      finger.angle = angle;
    }
  }

  function up(event: PointerEvent) {
    if (finger?.id !== event.pointerId) return;
    const { start, moved, sliding } = finger;
    finger = null;
    if (step === 'shape') return finishStroke();
    if (spinning) {
      spinning = false;
      bring(rock.colour);
      return;
    }
    if (moved || sliding || event.type === 'pointercancel' || step !== 'colour') return;
    const closest = dots.reduce((a, b) => (apart(b, start) < apart(a, start) ? b : a));
    if (apart(closest, start) * unit < 28) bring(closest.colour);
  }

  // ---------- the note

  /** The part of the page that the keyboard of a phone leaves free. */
  let free = $state({ top: 0, height: innerHeight });
  $effect(() => {
    const viewport = visualViewport;
    if (!viewport) return;
    const measure = () => (free = { top: viewport.offsetTop, height: viewport.height });
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  });
  const byTouch = matchMedia('(pointer: coarse)').matches;
  /**
   * On a phone, the rock and the note move up before the keyboard opens, so that it has no reason to push
   * the page. With a real keyboard nothing is in the way, and typing can start at once.
   */
  const settle = (field: HTMLTextAreaElement) => {
    if (!byTouch) field.focus({ preventScroll: true });
  };
  const rise = () => byTouch && flushSync(() => (typing = true));
  let scrolled = false;
  /** Moves the field up within the tap and gives it the focus there, because the finger is no longer over it. */
  function tapNote(event: TouchEvent & { currentTarget: HTMLTextAreaElement }) {
    if (typing || scrolled) return;
    event.preventDefault();
    rise();
    event.currentTarget.focus({ preventScroll: true });
  }
  const noteTop = $derived(typing ? free.top + 0.31 * height : 0.52 * height);
  const noteRoom = $derived((typing ? free.top + free.height : height) - noteTop - 96);

  const ready = (button: HTMLElement) => button.focus({ preventScroll: true });
  const outlinePath = $derived(`M${soften(rock.outline).map((p) => p.join(' ')).join('L')}Z`); // prettier-ignore
  const strokePath = $derived(`M${stroke.map((p) => p.join(' ')).join('L')}`);
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} onkeydown={nudge} />

<Haze wide={1000} tall={440} strength={0.72} shown />
<div
  class={['surface', { drawing: step === 'shape' }]}
  role="presentation"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
>
  <svg aria-hidden="true">
    {#if step === 'shape'}
      {#if empty && place && !stroke.length}
        <path
          class="dotted place"
          d={outlinePath}
          transform="translate({place.x} {place.y}) scale({place.radius})"
          stroke-width={(1.1 * closer) / (SHOWN * unit)}
          stroke-dasharray="{(1.2 * closer) / (SHOWN * unit)} {(5.6 * closer) / (SHOWN * unit)}"
        />
      {/if}
      <path
        class={['dotted', { fades: strokeFades }]}
        d={strokePath}
        stroke-width="2"
        stroke-dasharray="1.3 7.2"
      />
    {:else if step !== 'note'}
      <g class="ring" transform="translate({middle.x} {middle.y}) scale({unit})">
        {#if step === 'size'}
          <path d={ringPath(Math.PI, SMALLEST)} opacity="0.3" />
          <path d={ringPath(BIGGEST, 0)} opacity="0.3" />
        {:else}
          <path d={ringPath(Math.PI, Math.PI * 2)} opacity="0.22" />
        {/if}
        <path d={ringPath(0, Math.PI)} opacity="0.4" />
        {#each dots as { colour, x, y, near, front } (colour)}
          {#if step === 'colour' || colour !== rock.colour}
            <g class={['dot', { gone: step === 'size' }]} fill={ROCK_COLOURS[colour]}>
              <circle class="glow" cx={x} cy={y} r="30" opacity={front * 0.45} />
              <circle cx={x} cy={y} r={10 + near * 2 + front * 5} />
            </g>
          {/if}
        {/each}
        {#if step === 'size'}
          <g fill={ROCK_COLOURS[rock.colour]}>
            <circle class="glow" cx={sizeDot.x} cy={sizeDot.y} r="30" opacity="0.45" />
            <circle cx={sizeDot.x} cy={sizeDot.y} r="17" />
          </g>
        {/if}
      </g>
    {/if}
  </svg>
</div>

{#if step === 'colour' || step === 'size'}
  <div
    class="handle"
    role="slider"
    tabindex="0"
    aria-label={step === 'colour' ? 'Colour' : 'Size'}
    aria-valuemin="0"
    aria-valuemax={step === 'colour' ? COLOURS - 1 : 100}
    aria-valuenow={step === 'colour' ? ORDER.indexOf(rock.colour) : Math.round(rock.size * 100)}
    aria-valuetext={step === 'colour' ? NAMES[rock.colour] : `${Math.round(rock.size * 100)} %`}
    style:left="{middle.x}px"
    style:top="{middle.y}px"
    style:width="{520 * unit}px"
    style:height="{420 * unit}px"
  ></div>
{/if}

{#if step === 'note'}
  <div class="note ground" style:top="{noteTop}px">
    <!-- The hidden copy of the text makes the field as tall as what is written in it. -->
    <div class="copy" style:max-height="{noteRoom}px" aria-hidden="true">{rock.note}&nbsp;</div>
    <textarea
      value={rock.note}
      maxlength="10000"
      placeholder="Leave a note"
      aria-label="Note"
      ontouchstart={() => (scrolled = false)}
      ontouchmove={() => (scrolled = true)}
      ontouchend={tapNote}
      onfocus={rise}
      oninput={(event) => onchange({ note: event.currentTarget.value })}
      onblur={() => (typing = false)}
      {@attach settle}></textarea>
  </div>
{/if}

<!-- Pressing a word must not close the keyboard first, or the word would move away. -->
<nav
  class="bar"
  aria-label="Steps"
  style:bottom={typing
    ? `${height - free.top - free.height + 8}px`
    : 'calc(32px + env(safe-area-inset-bottom))'}
>
  <button
    class="small"
    onpointerdown={(event) => event.preventDefault()}
    onclick={() => onmove(-1)}
  >
    Back
  </button>
  {#if step === 'shape' && drawings.length}
    <button class="small" onclick={undoDrawing}>Undo</button>
  {/if}
  {#key step}
    <button
      class="large"
      onpointerdown={(event) => event.preventDefault()}
      onclick={() => onmove(1)}
      {@attach step === 'note' ? undefined : ready}
    >
      {step === 'note' ? 'Done' : 'Next'}
    </button>
  {/key}
</nav>

<style>
  .surface {
    position: fixed;
    inset: 0;
    touch-action: none;
  }
  .drawing {
    cursor: crosshair;
  }
  svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  path {
    fill: none;
  }
  .dotted {
    stroke: var(--warm);
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  /* The same as where the rock is placed, so that it simply grows from there */
  .place {
    fill: rgb(5 5 7 / 75%);
    opacity: 0.85;
  }
  .fades {
    opacity: 0;
    transition: opacity 0.45s;
  }
  .ring {
    animation: appear 0.6s;
  }
  .ring path {
    stroke: #e8b878;
    stroke-width: 1.4;
  }
  .glow {
    filter: blur(8px);
  }
  .gone {
    opacity: 0;
    animation: vanish 0.5s;
  }
  .handle {
    position: fixed;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .note {
    position: fixed;
    left: 50%;
    display: grid;
    width: min(100vw - var(--left) - var(--right), 430px);
    transform: translateX(-50%);
  }
  .copy,
  textarea {
    grid-area: 1 / 1;
    box-sizing: border-box;
    width: 100%;
    min-height: 3em;
    margin: 0;
    padding: 0;
    border: 0;
    font:
      200 var(--small) / 1.5 'Work Sans',
      sans-serif;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .copy {
    overflow: hidden;
    visibility: hidden;
  }
  textarea {
    height: 100%;
    background: none;
    color: var(--words);
    caret-color: var(--warm);
    resize: none;
    scrollbar-width: none;
  }
  textarea::placeholder {
    color: var(--words);
    opacity: 0.65;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @keyframes vanish {
    from {
      opacity: 1;
    }
  }
</style>
