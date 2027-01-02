<script lang="ts">
  import type { NewRock, Rock } from '../shared/rock.ts';
  import { inWords } from './dates.ts';
  import Haze from './Haze.svelte';

  type Props = {
    /** The rock that is stored for the day, and the one that is only on this device. */
    theirs: Rock;
    mine: NewRock;
    today: string;
    busy: boolean;
    trouble: string;
    onchoose: (which: 'theirs' | 'mine') => void;
  };
  const { theirs, mine, today, busy, trouble, onchoose }: Props = $props();
</script>

<Haze wide={900} tall={900} strength={1} shown even />
<section aria-label="Two rocks for one day">
  <h1>
    {theirs.date === today ? 'Today' : inWords(theirs.date)} already has a rock. Which one stays?
  </h1>
  <div>
    {#each [['theirs', theirs, 'Already there'], ['mine', mine, 'From this device']] as const as [which, { note }, label] (which)}
      <button disabled={busy} onclick={() => onchoose(which)}>
        <span class="label">{label}</span>
        <span class="note">{note}</span>
      </button>
    {/each}
  </div>
  <p role="status">{trouble}</p>
</section>

<style>
  section {
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  h1,
  p {
    position: absolute;
    inset: 8% 10% auto;
    margin: 0;
    font: inherit;
    text-align: center;
  }
  p {
    inset: auto 10% calc(24px + env(safe-area-inset-bottom));
    color: var(--quiet);
  }
  div {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: start;
    gap: 24px;
    padding: 17dvh 20px 0;
  }
  button {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
    max-height: 76dvh;
    padding: 33dvh 0 0;
    text-align: center;
    pointer-events: auto;
  }
  button:focus-visible {
    outline-offset: -8px;
  }
  .label {
    color: var(--quiet);
  }
  .note {
    display: -webkit-box;
    overflow: hidden;
    font-family: 'Work Sans', sans-serif;
    line-height: 1.5;
    text-align: left;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 10;
    line-clamp: 10;
  }
</style>
