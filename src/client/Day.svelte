<script lang="ts">
  import { innerWidth } from 'svelte/reactivity/window';
  import type { Rock } from '../shared/rock.ts';
  import { inWords } from './dates.ts';
  import Haze from './Haze.svelte';

  type Props = {
    /** The open day, or null. */
    rock: Rock | null;
    /** Whether the rock can still be undone. */
    undoable: boolean;
    trouble: string;
    onundo: () => void;
    onback: () => void;
  };
  const { rock, undoable, trouble, onundo, onback }: Props = $props();

  // The last day stays readable while it fades away.
  let shownRock: Rock | null = $state.raw(null);
  $effect.pre(() => {
    if (rock) shownRock = rock;
  });

  // The haze is only as large as the text needs.
  let width = $state(0);
  let height = $state(0);
  const unit = $derived(Math.min(innerWidth.current ?? 430, 430) / 600);
</script>

<Haze
  wide={Math.max(700, ((width + 40) * 1.9) / unit)}
  tall={Math.max(320, ((height + 30) * 2) / unit)}
  strength={0.95}
  shown={rock !== null}
/>
<section
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  class={{ shown: rock !== null }}
  inert={rock === null}
  aria-live="polite"
>
  {#if shownRock}
    <h1 class="word" style:--turn={2}>{inWords(shownRock.date)}</h1>
    {#if shownRock.note}
      <p class="word note" style:--turn={3}>{shownRock.note}</p>
    {/if}
    <div class="word" style:--turn={4}>
      {#if undoable}<button onclick={onundo}>Undo</button>{/if}
      <button onclick={onback}>Back</button>
    </div>
    <p class="word" role="status">{trouble}</p>
  {/if}
</section>

<style>
  section {
    position: fixed;
    left: var(--left);
    bottom: calc(20px + env(safe-area-inset-bottom));
    max-width: min(100vw - var(--left) - var(--right), 34em);
    color: var(--quiet);
    pointer-events: none;
  }
  h1 {
    margin: 0 0 16px;
    font: inherit;
  }
  p {
    margin: 0 0 10px;
  }
  .note {
    max-height: 45dvh;
    overflow-y: auto;
    overflow-wrap: anywhere;
    color: var(--words);
    font-family: 'Work Sans', sans-serif;
    line-height: 1.5;
    white-space: pre-wrap;
  }
  .shown .note,
  .shown button {
    pointer-events: auto;
  }
  button {
    padding-right: 20px;
  }
</style>
