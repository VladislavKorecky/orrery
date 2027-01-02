<script lang="ts">
  import { listen } from './sky/gestures.ts';
  import { createSky, type Sky, type SkyRock } from './sky/sky.ts';

  type Props = {
    /** The rocks in the sky, or null while they are being loaded. */
    rocks: SkyRock[] | null;
    label: string;
    /** Whether the sky only stands behind the login. */
    guest?: boolean;
    /** Whether the camera stays where it is, so that only taps count. */
    locked?: boolean;
    sky?: Sky;
    /** The element that takes the keyboard. */
    stage?: HTMLElement;
    ontouch?: () => void;
    /** A tap, and the rock under it if that is large enough to hit. */
    ontap?: (rock: SkyRock | undefined) => void;
  };
  let {
    rocks,
    label,
    guest = false,
    locked = false,
    sky = $bindable(),
    stage = $bindable(),
    ontouch,
    ontap,
  }: Props = $props();

  let failed = $state(false);
  let opened = false;

  function start(element: HTMLElement) {
    stage = element;
    let made: Sky;
    try {
      made = createSky(element.querySelector('canvas')!);
    } catch (error) {
      console.error(error);
      failed = true;
      return;
    }
    sky = made;
    let caught = false;
    let hit: SkyRock | undefined;
    const deafen = listen(element, {
      touch(spot) {
        caught = made.stop();
        // The rocks move on while the finger is down, so what counts is where it came down.
        hit = made.rockAt(spot);
        ontouch?.();
      },
      tap() {
        // A touch that stops the gliding sky does nothing else.
        if (!caught && !made.skipOpening()) ontap?.(hit);
      },
      drag(x, y) {
        if (!locked) made.drag(x, y);
      },
      letGo(x, y) {
        if (!locked) made.letGo(x, y);
      },
      zoom(spot, by) {
        if (!locked) made.zoom(spot, by);
      },
      tilt(spot, by) {
        if (!locked) made.tilt(spot, by);
      },
    });
    return () => {
      deafen();
      made.destroy();
    };
  }

  $effect(() => {
    if (!sky || !rocks) return;
    sky.setRocks(rocks);
    if (guest) sky.rest();
    else if (!opened) sky.open();
    opened = !guest;
  });

  const STEP = 60;
  function press(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    if (!sky || event.ctrlKey || event.metaKey || event.altKey) return;
    ontouch?.();
    const { clientWidth: width, clientHeight: height } = event.currentTarget;
    const middle = { x: width / 2, y: height / 2 };
    const { key, shiftKey } = event;
    if (key === 'Enter') {
      if (!sky.skipOpening()) ontap?.(undefined);
    } else if (key === ' ') {
      if (!sky.skipOpening()) ontap?.(sky.rockAt(middle, Infinity));
    } else if (locked) return;
    else if (key === 'ArrowLeft') sky.drag(STEP, 0);
    else if (key === 'ArrowRight') sky.drag(-STEP, 0);
    else if (key === 'ArrowUp' && shiftKey) sky.tilt(middle, 0.08);
    else if (key === 'ArrowDown' && shiftKey) sky.tilt(middle, -0.08);
    else if (key === 'ArrowUp') sky.drag(0, STEP);
    else if (key === 'ArrowDown') sky.drag(0, -STEP);
    else if (key === '+' || key === '=') sky.zoom(middle, 1.25);
    else if (key === '-') sky.zoom(middle, 0.8);
    else return;
    event.preventDefault();
  }
</script>

{#if failed}
  <p>This browser cannot draw the sky.</p>
{/if}
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class={{ ready: rocks !== null }}
  role="application"
  aria-label={label}
  inert={guest}
  tabindex={guest ? -1 : 0}
  onkeydown={press}
  {@attach start}
>
  <canvas></canvas>
</div>

<style>
  div {
    position: fixed;
    inset: 0;
    opacity: 0;
    transition: opacity 0.8s;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .ready {
    opacity: 1;
  }
  div:focus-visible {
    outline-offset: -4px;
  }
  p {
    position: fixed;
    inset: 40% 10% auto;
    text-align: center;
  }
</style>
