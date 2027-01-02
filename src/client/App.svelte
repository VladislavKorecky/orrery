<script lang="ts">
  import type { Rock } from '../shared/rock.ts';
  import { LoggedOut, loadRocks } from './api.ts';
  import Login from './Login.svelte';
  import type { Sky } from './sky/sky.ts';
  import SkyView from './SkyView.svelte';

  let rocks: Rock[] | null = $state.raw(null);
  let phase: 'loading' | 'offline' | 'login' | 'in' = $state('loading');
  let sky: Sky | undefined = $state.raw();

  /** Loads the rocks. Returns whether the server let this device in. */
  async function load(): Promise<boolean> {
    try {
      rocks = await loadRocks();
      phase = 'in';
    } catch (error) {
      const loggedOut = error instanceof LoggedOut;
      // Behind the login the sky is empty; while the rocks are out of reach it is not known.
      rocks = loggedOut ? [] : null;
      phase = loggedOut ? 'login' : 'offline';
    }
    return phase !== 'login';
  }
  load();
</script>

<main>
  <SkyView
    {rocks}
    bind:sky
    guest={phase === 'login'}
    label="The sky. Arrow keys look around, plus and minus zoom."
  />
  {#if phase === 'login'}
    <Login {sky} onlogin={load} />
  {:else if phase === 'offline'}
    <button onclick={load}>The sky is out of reach. Try again</button>
  {/if}
</main>

<style>
  main > button {
    position: fixed;
    inset: auto 0 20%;
    width: 100%;
    text-align: center;
  }
</style>
