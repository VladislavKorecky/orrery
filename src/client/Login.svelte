<script lang="ts">
  import { logIn } from './api.ts';
  import Haze from './Haze.svelte';
  import { TAU } from './sky/maths.ts';
  import type { Sky } from './sky/sky.ts';
  import type { Spot } from './sky/view.ts';

  const { sky, onlogin }: { sky: Sky | undefined; onlogin: () => Promise<boolean> } = $props();

  let password = $state('');
  let lights: Spot[] = $state.raw([]);
  let checking = $state(false);
  /** What went wrong, for the eyes and for screen readers. */
  let trouble = $state('');

  // Every character is a light on the orbit, from the lower left towards the right.
  const FIRST = 2.2;
  const APART = 0.35;
  const count = $derived([...password].length);
  /** The lowest point of the orbit, below which the field stands. */
  let orbitEnds = $state(0);
  $effect(() => {
    if (!sky) return;
    const seen = sky;
    const apart = Math.min(APART, TAU / (count + 1));
    return seen.follow(() => {
      orbitEnds = Math.max(
        ...Array.from({ length: 48 }, (_, i) => seen.onFirstOrbit((i / 48) * TAU).y),
      );
      lights = Array.from({ length: count }, (_, i) => seen.onFirstOrbit(FIRST - i * apart));
    });
  });

  const TROUBLES = {
    wrong: 'Wrong password',
    wait: 'Too many tries, wait a minute',
    offline: 'No connection',
    forgotten: 'This browser does not keep the login',
  };
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (checking || !password) return;
    checking = true;
    trouble = '';
    let result: keyof typeof TROUBLES | 'in' = await logIn(password).catch(() => 'offline');
    if (result === 'in' && !(await onlogin())) result = 'forgotten';
    checking = false;
    if (result === 'in') return;
    trouble = TROUBLES[result];
    if (result === 'wrong') password = '';
  }

  let field: HTMLInputElement | undefined = $state();
  /** Typing starts right away, without a click into the field first. */
  function type({ key, ctrlKey, metaKey, altKey }: KeyboardEvent) {
    if ([...key].length === 1 && !ctrlKey && !metaKey && !altKey) field?.focus();
  }

  /** The bottom of what the keyboard of a phone leaves free, so that the field stays above it. */
  let free = $state(innerHeight);
  const measure = () => {
    if (visualViewport) free = visualViewport.offsetTop + visualViewport.height;
  };
  $effect(() => {
    visualViewport?.addEventListener('resize', measure);
    visualViewport?.addEventListener('scroll', measure);
    return () => {
      visualViewport?.removeEventListener('resize', measure);
      visualViewport?.removeEventListener('scroll', measure);
    };
  });
  const top = $derived(Math.min(orbitEnds + Math.max(56, innerHeight * 0.09), free - 84));
</script>

<svelte:window onkeydown={type} />

<Haze wide={1000} tall={760} strength={0.72} shown />
{#each lights as { x, y }, i (i)}
  <i class={{ checking }} style:left="{x}px" style:top="{y}px"></i>
{/each}
<form onsubmit={submit} style:top="{top}px">
  <input
    type="password"
    name="password"
    placeholder="Password"
    aria-label="Password"
    autocomplete="current-password"
    enterkeyhint="go"
    bind:value={password}
    bind:this={field}
    oninput={() => (trouble = '')}
  />
  <p role="status">{trouble}</p>
  <button class="unseen" tabindex="-1">Log in</button>
</form>

<style>
  form {
    position: fixed;
    right: 0;
    left: 0;
    text-align: center;
  }
  input {
    display: block;
    box-sizing: border-box;
    width: min(100%, 430px);
    height: 48px;
    margin: 0 auto;
    padding: 0 24px;
    border: 0;
    background: none;
    font: inherit;
    font-size: 26px;
    color: var(--words);
    text-align: center;
    caret-color: var(--warm);
  }
  input::placeholder {
    color: var(--quiet);
    opacity: 1;
  }
  input:focus::placeholder {
    opacity: 0;
  }
  p {
    margin: 4px 0 0;
    color: var(--quiet);
  }
  i {
    position: fixed;
    width: 6px;
    height: 6px;
    margin: -3px;
    border-radius: 50%;
    background: #fff0d6;
    box-shadow: 0 0 12px 4px rgb(255 207 138 / 45%);
    animation: appear 0.25s;
  }
  .checking {
    animation: wait 0.9s infinite alternate;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @keyframes wait {
    to {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .checking {
      animation: none;
    }
  }
</style>
