<script lang="ts">
  import type { Point } from '../shared/rock.ts';
  import { fade } from 'svelte/transition';
  import Haze from './Haze.svelte';
  import { soften } from './sky/mesh.ts';
  import type { Sky } from './sky/sky.ts';

  type Props = {
    sky: Sky;
    outline: Point[];
    /** Whether the rock is on its way or being saved. */
    placing: boolean;
    /** Whether the rock has arrived for good. */
    placed: boolean;
    trouble: string;
    /** The word that leads to changing the rock, if there is one. */
    word: string | null;
    onplace: () => void;
    onword: () => void;
    onback: () => void;
  };
  const { sky, outline, placing, placed, trouble, word, onplace, onword, onback }: Props = $props();

  let places = $state.raw<ReturnType<Sky['places']>>(null);
  $effect(() =>
    sky.follow(() => {
      places = sky.places() ?? places;
    }),
  );
  const path = $derived(`M${soften(outline).map((p) => p.join(' ')).join('L')}Z`); // prettier-ignore

  /** How close to its outline the rock has to be let go, in pixels, to be placed. */
  const CATCH = 56;
  let hand: { id: number; x: number; y: number; moved: boolean } | null = null;

  // A rock that is on its way is out of the hand, even if the finger is still down.
  $effect(() => {
    if (placing) hand = null;
  });

  function grab(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (placing || hand || event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    hand = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  function carry(event: PointerEvent) {
    if (!hand || hand.id !== event.pointerId) return;
    sky.carry(event.clientX - hand.x, event.clientY - hand.y);
    hand = { id: hand.id, x: event.clientX, y: event.clientY, moved: true };
  }
  function letGo(event: PointerEvent) {
    if (!hand || hand.id !== event.pointerId) return;
    const { moved } = hand;
    hand = null;
    const now = sky.places();
    // The place may pass under a rock that was only touched.
    if (!now || !moved) return;
    const away = Math.hypot(now.rock.x - now.slot.x, now.rock.y - now.slot.y);
    if (event.type === 'pointerup' && away < Math.max(CATCH, now.slot.radius)) onplace();
    else void sky.release('below');
  }
  const touchSize = $derived.by(() => Math.max(44, (places?.slot.radius ?? 0) * 2 + 24));
</script>

<Haze wide={1000} tall={440} strength={0.72} shown={!placed} />
{#if places}
  <svg class={{ placed }} aria-hidden="true" out:fade={{ duration: 300 }}>
    <path
      d={path}
      transform="translate({places.slot.x} {places.slot.y}) scale({places.slot.radius})"
      stroke-width={1.1 / places.slot.radius}
      stroke-dasharray="{1.2 / places.slot.radius} {5.6 / places.slot.radius}"
    />
  </svg>
  <button
    class="spot"
    aria-label="Place the rock in its orbit"
    style:width="{touchSize}px"
    style:height="{touchSize}px"
    style:left="{places.slot.x}px"
    style:top="{places.slot.y}px"
    disabled={placing}
    onclick={onplace}
    {@attach (button) => button.focus({ preventScroll: true })}
  ></button>
  {#if !placing}
    <div
      class="spot rock"
      style:width="{touchSize}px"
      style:height="{touchSize}px"
      style:left="{places.rock.x}px"
      style:top="{places.rock.y}px"
      onpointerdown={grab}
      onpointermove={carry}
      onpointerup={letGo}
      onpointercancel={letGo}
      role="presentation"
    ></div>
  {/if}
{/if}
<p role="status">{trouble}</p>
{#if !placing && !placed}
  <nav class="bar" aria-label="Adding a rock">
    <button class="small" onclick={onback}>Back</button>
    {#if word}<button onclick={onword}>{word}</button>{/if}
  </nav>
{/if}

<style>
  svg {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: rgb(5 5 7 / 75%);
    stroke: var(--warm);
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.85;
    transition: opacity 0.7s;
    pointer-events: none;
    animation: appear 0.9s;
  }
  .placed {
    opacity: 0;
  }
  .spot {
    position: fixed;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    touch-action: none;
  }
  :global([data-keys]) .spot:focus {
    background: radial-gradient(rgb(255 207 138 / 28%), transparent 70%);
  }
  .rock {
    cursor: grab;
  }
  .rock:active {
    cursor: grabbing;
  }
  p {
    position: fixed;
    inset: auto 10% calc(92px + env(safe-area-inset-bottom));
    margin: 0;
    color: var(--quiet);
    text-align: center;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
