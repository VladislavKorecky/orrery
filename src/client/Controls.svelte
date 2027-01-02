<script lang="ts">
  import Haze from './Haze.svelte';

  type Props = {
    shown: boolean;
    /** What the large word says, or null if nothing can be added. */
    main: 'New day' | 'Today' | null;
    /** Whether logging out would lose a rock that is only on this device. */
    unsaved: boolean;
    trouble: string;
    onmain: () => void;
    onlogout: () => void;
  };
  const { shown, main, unsaved, trouble, onmain, onlogout }: Props = $props();

  let warned = $state(false);
  $effect(() => {
    if (!shown) warned = false;
  });

  function leave() {
    if (unsaved && !warned) warned = true;
    else onlogout();
  }
</script>

<Haze wide={1000} tall={320} strength={0.72} {shown} />
<nav class={{ shown }} inert={!shown} aria-label="Controls">
  {#if main}
    <button class="word large" onclick={onmain}>{main}</button>
  {/if}
  <div class="word" style:--turn={1}>
    {#if warned}
      <p role="alert">A rock is only on this device and would be lost.</p>
    {/if}
    {#if trouble}<p role="alert">{trouble}</p>{/if}
    <button onclick={leave}>{warned ? 'Log out anyway' : 'Log out'}</button>
  </div>
</nav>

<style>
  nav {
    position: fixed;
    left: max(calc(52 * var(--unit)), env(safe-area-inset-left));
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
  p {
    margin: 6px 0 0;
  }
  button {
    padding-right: 20px;
  }
</style>
