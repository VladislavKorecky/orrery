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
  $effect(() => {
    if (!sky) return;
    const seen = sky;
    const apart = Math.min(APART, TAU / (count + 1));
    return seen.follow(() => {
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

  /** With a keyboard at hand, typing can start right away. A phone would only cover the sky with its own. */
  function start(input: HTMLInputElement) {
    if (matchMedia('(pointer: fine)').matches) input.focus();
  }
</script>

<Haze wide={1000} tall={760} strength={0.72} shown />
{#each lights as { x, y }, i (i)}
  <i class={{ checking }} style:left="{x}px" style:top="{y}px"></i>
{/each}
<form onsubmit={submit}>
  <label for="password">Password</label>
  <p role="status">{trouble}</p>
  <input
    id="password"
    type="password"
    name="password"
    autocomplete="current-password"
    enterkeyhint="go"
    bind:value={password}
    oninput={() => (trouble = '')}
    {@attach start}
  />
  <button class="unseen" tabindex="-1">Log in</button>
</form>

<style>
  form {
    position: fixed;
    inset: 0;
    text-align: center;
  }
  label {
    position: absolute;
    top: 69%;
    left: 50%;
    padding: 9px 24px;
    font-size: 26px;
    line-height: 1;
    color: var(--quiet);
    transform: translateX(-50%);
    cursor: pointer;
  }
  form:has(input:focus-visible) label {
    color: var(--words);
  }
  p {
    position: absolute;
    inset: calc(69% + 52px) 0 auto;
    margin: 0;
    color: var(--quiet);
  }
  /* The field is never seen. It lies high, so that the phone does not push the sky away to show it. */
  input {
    position: absolute;
    top: 30%;
    left: 50%;
    width: 1px;
    font-size: 16px;
    opacity: 0;
    pointer-events: none;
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
