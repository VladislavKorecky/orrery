<script lang="ts">
  import type { Rock } from '../shared/rock.ts';
  import { loadRocks } from './api.ts';
  import SkyView from './SkyView.svelte';

  let rocks: Rock[] | null = $state.raw(null);
  let offline = $state(false);

  async function load() {
    try {
      rocks = await loadRocks();
      offline = false;
    } catch {
      offline = true;
    }
  }
  load();
</script>

<main>
  <SkyView {rocks} label="The sky. Arrow keys look around, plus and minus zoom." />
  {#if offline}
    <button onclick={load}>The sky is out of reach. Try again</button>
  {/if}
</main>

<style>
  :global(html, body) {
    height: 100%;
    margin: 0;
    overflow: hidden;
    overscroll-behavior: none;
    background: #050507;
    color: #ebe4d4;
    color-scheme: dark;
  }
  button {
    position: fixed;
    inset: auto 0 20%;
    width: 100%;
    min-height: 44px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
</style>
