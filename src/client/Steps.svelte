<script lang="ts">
  import { COLOURS, type NewRock, type Point } from '../shared/rock.ts';
  import Haze from './Haze.svelte';
  import { readyMade } from './rock/ready-made.ts';
  import { angleOf, angleOfColour, angleOfSize, colourInFront, onRing, ORDER, sizeAt, turnBetween, turnFor } from './rock/ring.ts'; // prettier-ignore
  import { cleanUp } from './rock/shape.ts';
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
    /** The slot that the rock will take. */
    slot: number;
    onchange: (change: Partial<NewRock>) => void;
    /** Goes on to the next step, or back to the one before. */
    onmove: (by: 1 | -1) => void;
  };
  const { sky, rock, step, slot, onchange, onmove }: Props = $props();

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

  let typing = $state(false);
  $effect(() => {
    if (step === 'shape' || step === 'colour') {
      void sky.visit(slot, { down: MIDDLE.down, zoom: CLOSE }, 900);
      sky.pose(MIDDLE, { radius: SHOWN });
    } else {
      const down = step === 'size' ? MIDDLE.down : typing ? 0.17 : 0.33;
      void sky.visit(slot, { down, zoom: TRUE_ZOOM }, 900);
      sky.pose({ across: 0.5, down });
    }
  });

  // ---------- drawing

  type Drawing = Pick<NewRock, 'outline' | 'line'>;
  // svelte-ignore state_referenced_locally
  let drawings: Drawing[] = $state.raw(rock.line ? [rock] : []);
  let stroke: Point[] = $state.raw([]);
  let strokeFades = $state(false);
  $effect(() => {
    sky.hide(step === 'shape' && (!drawings.length || (stroke.length > 0 && !strokeFades)));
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
    // Without any drawing it is a ready-made rock again.
    const last = drawings.at(-1);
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

  function nudge(event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    if (step === 'size') onchange({ size: clamp(rock.size + by * 0.04) });
    else bring(ORDER[(ORDER.indexOf(rock.colour) - by + COLOURS) % COLOURS]!);
  }

  // ---------- one surface for drawing, spinning, sliding and going back

  let finger: { id: number; start: Spot; last: number; moved: boolean; sliding: boolean } | null =
    null;
  const from = (event: PointerEvent): Spot => ({
    x: (event.clientX - middle.x) / unit,
    y: (event.clientY - middle.y) / unit,
  });
  const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

  function down(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (finger || event.button) return;
    if (typing) {
      // The first tap only puts the keyboard away.
      field?.blur();
      typing = false;
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = from(event);
    const angle = angleOf(start);
    finger = { id: event.pointerId, start, last: angle, moved: false, sliding: false };
    if (step === 'shape') {
      strokeFades = false;
      stroke = [[event.clientX, event.clientY]];
    } else if (step === 'size' && start.y > -90 && apart(start, onRing(angle)) < 60) {
      finger.sliding = true;
      onchange({ size: sizeAt(angle) });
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
    const angle = angleOf(at);
    if (finger.sliding) onchange({ size: sizeAt(angle) });
    else if (step === 'colour') {
      cancelAnimationFrame(frame);
      spinning = true;
      turn += turnBetween(finger.last, angle);
      finger.last = angle;
      const colour = colourInFront(turn);
      if (colour !== rock.colour) onchange({ colour });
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
    if (moved || sliding || event.type === 'pointercancel') return;
    if (step === 'colour') {
      const closest = dots.reduce((a, b) => (apart(b, start) < apart(a, start) ? b : a));
      if (apart(closest, start) * unit < 28) return bring(closest.colour);
    }
    // The rock itself is not the empty sky.
    if (Math.hypot(start.x, start.y) > SHOWN || step === 'note') onmove(-1);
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
  let field: HTMLTextAreaElement | undefined = $state();

  /** The field already stands in the upper part, so that the phone has no reason to push the page up. */
  function write() {
    typing = true;
    field?.focus({ preventScroll: true });
  }

  const ready = (button: HTMLElement) => button.focus({ preventScroll: true });
  const outlinePath = $derived(`M${soften(rock.outline).map((p) => p.join(' ')).join('L')}Z`); // prettier-ignore
  const strokePath = $derived(`M${stroke.map((p) => p.join(' ')).join('L')}`);
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

<Haze wide={1000} tall={step === 'note' ? 740 : 440} strength={0.72} shown even={step === 'note'} />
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
      {#if !drawings.length && !stroke.length}
        <path
          class="dotted faint"
          d={outlinePath}
          transform="translate({middle.x} {middle.y}) scale({SHOWN * unit})"
          stroke-width={1.3 / (SHOWN * unit)}
          stroke-dasharray="{1.3 / (SHOWN * unit)} {7 / (SHOWN * unit)}"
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
        <path d={ringPath(Math.PI, Math.PI * 2)} opacity="0.22" />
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
    onkeydown={nudge}
  ></div>
{/if}

{#if step === 'note'}
  <div class={['veil', { typing }]}></div>
  <div
    class="note"
    style:top="{free.top + (typing ? 0.31 : 0.6) * height}px"
    style:max-height="{typing ? free.height - 0.31 * height - 64 : 0.24 * height}px"
  >
    {#if !typing}
      <button class={{ empty: !rock.note }} onclick={write} {@attach ready}>
        {rock.note || 'Leave a note'}
      </button>
    {/if}
    <textarea
      class={{ away: !typing }}
      bind:this={field}
      value={rock.note}
      maxlength="10000"
      aria-label="Note"
      tabindex={typing ? 0 : -1}
      oninput={(event) => onchange({ note: event.currentTarget.value })}
      onblur={() => (typing = false)}
      style:height="{Math.max(60, free.height - 0.31 * height - 64)}px"></textarea>
  </div>
  <!-- Pressing the word must not close the keyboard first, or the word would move away. -->
  <button
    class="large next right"
    style:top="calc({free.top + free.height - 64}px - {typing
      ? '0px'
      : 'env(safe-area-inset-bottom)'})"
    onpointerdown={(event) => event.preventDefault()}
    onclick={() => onmove(1)}
  >
    Done
  </button>
{:else}
  {#key step}
    <div class="next">
      <button class="large" onclick={() => onmove(1)} {@attach ready}>
        {step === 'shape' ? 'Done' : 'Next'}
      </button>
      {#if step === 'shape'}
        <button class="small" onclick={() => (drawings.length ? undoDrawing() : onmove(-1))}>
          {drawings.length ? 'Undo' : 'Back'}
        </button>
      {/if}
    </div>
  {/key}
{/if}

<style>
  .surface {
    position: fixed;
    inset: 0;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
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
  .faint {
    opacity: 0.45;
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
  .next {
    position: fixed;
    bottom: calc(40px + env(safe-area-inset-bottom));
    left: 50%;
    display: grid;
    justify-items: center;
    transform: translateX(-50%);
  }
  .next button {
    padding: 0 24px;
    text-align: center;
  }
  .large {
    font-size: var(--large);
    line-height: 1;
  }
  .small {
    color: var(--quiet);
  }
  .right {
    right: var(--right);
    bottom: auto;
    left: auto;
    transform: none;
  }
  /* While writing, the text stands high among the rocks and needs a ground of its own. */
  .veil {
    position: fixed;
    inset: 24% 0 0;
    background: linear-gradient(
      rgb(var(--dark) / 0%),
      rgb(20 17 13 / 80%) 12%,
      rgb(30 25 19 / 92%) 40%
    );
    opacity: 0;
    transition: opacity 0.4s;
    pointer-events: none;
  }
  .typing {
    opacity: 1;
  }
  .note {
    position: fixed;
    left: var(--left);
    width: min(100vw - var(--left) - var(--right), 34em);
    overflow: hidden auto;
  }
  .note button,
  textarea {
    width: 100%;
    font:
      200 var(--small) / 1.5 'Work Sans',
      sans-serif;
    color: var(--words);
  }
  .note button {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .empty {
    opacity: 0.6;
  }
  textarea {
    display: block;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    outline: none;
    caret-color: var(--warm);
    resize: none;
  }
  .away {
    position: fixed;
    top: 31%;
    opacity: 0;
    pointer-events: none;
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
