<script lang="ts">
  import type { Rock } from '../shared/rock.ts';
  import Haze from './Haze.svelte';

  type Props = {
    /** The open day, or null. */
    rock: Rock | null;
    /** Whether the rock can still be undone. */
    undoable: boolean;
    trouble: string;
    onundo: () => void;
  };
  const { rock, undoable, trouble, onundo }: Props = $props();

  // The last day stays readable while it fades away.
  let shownRock: Rock | null = $state.raw(null);
  $effect.pre(() => {
    if (rock) shownRock = rock;
  });
  const date = (day: string) =>
    new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
</script>

<Haze wide={900} tall={818} strength={1} shown={rock !== null} even />
<section class={{ shown: rock !== null }} inert={rock === null} aria-live="polite">
  {#if shownRock}
    <h1 class="word" style:--turn={2}>{date(shownRock.date)}</h1>
    {#if shownRock.note}
      <p class="word note" style:--turn={3}>{shownRock.note}</p>
    {/if}
    {#if undoable}
      <button class="word" style:--turn={4} onclick={onundo}>Undo</button>
    {/if}
    <p class="word" role="status">{trouble}</p>
  {/if}
</section>

<style>
  section {
    position: fixed;
    left: calc(52 * var(--unit));
    bottom: calc(20px + env(safe-area-inset-bottom));
    width: min(calc(100vw - 100 * var(--unit)), 34em);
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
