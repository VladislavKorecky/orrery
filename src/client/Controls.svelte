<script lang="ts">
  import Haze from './Haze.svelte';

  type Props = {
    shown: boolean;
    /** What the large word says, or null if nothing can be added. */
    main: 'New day' | 'Today' | null;
    onmain: () => void;
  };
  const { shown, main, onmain }: Props = $props();

  /** Settings and everything else without a place of its own will open here. */
  let asked = $state(false);
  $effect(() => {
    if (!shown) asked = false;
  });
</script>

<Haze wide={1000} tall={320} strength={0.72} {shown} />
<nav class={{ shown }} inert={!shown} aria-label="Controls">
  {#if main}
    <button class="word large" onclick={onmain}>{main}</button>
  {/if}
  <div class="word" style:--turn={1}>
    <button onclick={() => (asked = true)}>More...</button>
    {#if asked}<span role="status">Nothing here yet</span>{/if}
  </div>
</nav>

<style>
  nav {
    position: fixed;
    left: var(--left);
    bottom: calc(20px + env(safe-area-inset-bottom));
    pointer-events: none;
  }
  .shown button {
    pointer-events: auto;
  }
  .large {
    display: block;
    font-size: var(--large);
    line-height: 1;
  }
  div {
    color: var(--quiet);
  }
  button {
    padding-right: 20px;
  }
</style>
