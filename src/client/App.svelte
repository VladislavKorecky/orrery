<script lang="ts">
  import { tick } from 'svelte';
  import { dayOf, endOfDay } from '../shared/day.ts';
  import type { NewRock } from '../shared/rock.ts';
  import Controls from './Controls.svelte';
  import Day from './Day.svelte';
  import Hint from './Hint.svelte';
  import Login from './Login.svelte';
  import Place from './Place.svelte';
  import { readyMade } from './rock/ready-made.ts';
  import { SYSTEM_SIZE } from './sky/layout.ts';
  import type { Sky, SkyRock } from './sky/sky.ts';
  import SkyView from './SkyView.svelte';
  import { createStore, newId } from './store.svelte.ts';
  import { visit } from './visits.ts';

  const store = createStore();
  const rocks = $derived(store.rocks);
  /** What lies over the sky: nothing, the controls, an open day, or a rock that waits to be placed. */
  let scene: 'sky' | 'controls' | 'day' | 'place' = $state('sky');
  let sky: Sky | undefined = $state.raw();
  let stage: HTMLElement | undefined = $state.raw();

  let now = $state(new Date());
  const today = $derived(dayOf(now));
  /** A small line about what went wrong in the current scene. */
  let trouble = $state('');
  /** Whether a request or the flight into the orbit is under way, so that nothing else can start. */
  let busy = $state(false);

  function go(to: typeof scene) {
    scene = to;
    trouble = '';
  }

  // ---------- coming and going

  async function enter(): Promise<boolean> {
    const before = store.phase;
    const allowed = await store.load();
    if (before !== 'in' && store.phase === 'in') greet();
    return allowed;
  }

  let hinting = $state(false);
  let touched = false;
  let hintTimer = 0;
  /** Shows the hint for nine seconds if this visit calls for it and nobody touches the sky first. */
  function greet() {
    if (!visit()) return;
    touched = false;
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      hinting = scene === 'sky' && !touched;
      hintTimer = window.setTimeout(() => (hinting = false), 9000);
    }, 1100);
  }
  function touch() {
    touched = true;
    hinting = false;
  }

  /** Whether the rocks should be loaded again as soon as no rock is being placed. */
  let outdated = false;
  /** A new day may have begun, or another device may have changed the sky, while the app was away. */
  function comeBack() {
    if (document.hidden || store.phase !== 'in') return;
    now = new Date();
    if (scene === 'sky') greet();
    if (scene === 'place') outdated = true;
    else void store.load();
  }
  $effect(() => {
    if (scene === 'place' || !outdated) return;
    outdated = false;
    void store.load();
  });

  // The session can end with any request.
  $effect(() => {
    if (store.phase !== 'login') return;
    sky?.drop();
    fresh = null;
    busy = false;
    go('sky');
  });

  async function logOut() {
    if (!(await store.logOut())) trouble = 'No connection, still logged in';
  }

  // ---------- the sky and its controls

  function tap(rock?: SkyRock) {
    if (busy) return;
    now = new Date();
    if (rock && (scene === 'sky' || scene === 'controls')) openDay(rock);
    else if (scene === 'sky') go('controls');
    else if (scene === 'controls') go('sky');
    else if (scene === 'day') closeDay();
    else leavePlace();
  }

  function press(event: KeyboardEvent) {
    if (event.key !== 'Escape' || scene === 'sky' || store.phase !== 'in') return;
    tap();
    stage?.focus();
  }

  const todaysRock = $derived(rocks?.find((rock) => rock.date === today));
  /** A rock whose saving was tried comes first, even if its day is over. */
  const waiting = $derived(store.unsaved?.tried ? store.unsaved.rock : null);
  const main = $derived.by(() => {
    if (todaysRock && !waiting) return 'Today';
    return rocks && rocks.length < SYSTEM_SIZE ? 'New day' : null;
  });

  function choose() {
    if (!waiting && todaysRock) openDay(todaysRock);
    else startPlacing(store.unsaved?.rock ?? makeRock());
  }

  // ---------- an open day

  let openId: string | null = $state(null);
  const openRock = $derived.by(
    () => (scene === 'day' && rocks?.find((rock) => rock.id === openId)) || null,
  );
  const undoable = $derived(
    openRock !== null && openRock.id === rocks?.at(-1)?.id && openRock.undoUntil > now.getTime(),
  );

  function openDay(rock: SkyRock) {
    openId = rock.id;
    go('day');
    void sky?.visit(rock, 0.25);
  }

  function closeDay() {
    go('sky');
    void sky?.leave();
  }

  // Another device may have undone the rock that is open here.
  $effect(() => {
    if (scene === 'day' && !openRock && !busy) closeDay();
  });

  async function undo() {
    if (!openRock || busy) return;
    busy = true;
    trouble = '';
    const result = await store.undo(openRock);
    now = new Date();
    if (result === 'undone') {
      await tick();
      startPlacing(store.unsaved!.rock, 'slot');
    } else if (result === 'too late') trouble = 'This rock can no longer be undone';
    else if (result === 'offline') trouble = 'No connection';
    busy = false;
  }

  // ---------- adding a rock

  /** The rock that is being added. */
  let fresh: NewRock | null = $state.raw(null);
  let placed = $state(false);

  const makeRock = (): NewRock => ({ ...readyMade(), id: newId(), ...dated() });
  const dated = () => ({ date: today, undoUntil: endOfDay(now).getTime() });

  function startPlacing(rock: NewRock, from: 'below' | 'slot' = 'below') {
    fresh = rock;
    placed = false;
    go('place');
    sky?.hold(rock, from);
    void sky?.visit({ slot: rocks!.length, size: rock.size }, 0.33);
  }

  function leavePlace() {
    // A rock with nothing of the owner's in it can be left behind.
    if (store.unsaved && !store.unsaved.own && !store.unsaved.tried) store.forget();
    fresh = null;
    sky?.drop();
    go('sky');
    void sky?.leave();
  }

  const TROUBLES = {
    offline: 'No connection. The rock is kept here, place it again later',
    undone: 'This rock was undone on another device. Place it again to keep it',
    refused: 'The rock was not accepted. Is the date of this device right?',
  };

  /** Puts the rock into its orbit. Only now it is saved. */
  async function place() {
    if (!fresh || !sky || busy) return;
    busy = true;
    trouble = '';
    // The day of a rock is the one on which it is placed, also if the app was open for longer.
    now = new Date();
    const rock = fresh === waiting ? fresh : { ...fresh, ...dated() };
    const [result] = await Promise.all([
      store.save(rock, store.unsaved?.own ?? false),
      sky.release('slot'),
    ]);
    if (result.outcome === 'saved') await settle();
    else if (result.outcome === 'taken') meet(result.rock);
    else if (result.outcome !== 'logged out') {
      fresh = store.unsaved!.rock;
      trouble = TROUBLES[result.outcome];
      void sky.release('below');
    }
    busy = false;
  }

  /** The rock is in its orbit for good. */
  async function settle() {
    placed = true;
    await tick();
    sky!.drop();
    void sky!.showWhole(3200);
    await new Promise((over) => setTimeout(over, 700));
    if (scene !== 'place') return;
    fresh = null;
    go('sky');
    stage?.focus({ preventScroll: true });
  }

  /** The day already has another rock. */
  function meet(rock: SkyRock) {
    if (store.unsaved?.own) {
      trouble = 'This day already has a rock';
      void sky!.release('below');
      return;
    }
    store.forget();
    fresh = null;
    sky!.drop();
    openDay(rock);
  }

  void enter();
</script>

<svelte:window onkeydown={press} />
<svelte:document onvisibilitychange={comeBack} />

<main>
  <SkyView
    {rocks}
    bind:sky
    bind:stage
    guest={store.phase === 'login'}
    locked={scene === 'day' || scene === 'place'}
    label="The sky. Arrow keys look around, plus and minus zoom, Enter shows the controls, Space opens the rock closest to the middle."
    ontouch={touch}
    ontap={tap}
  />
  {#if store.phase === 'login'}
    <Login {sky} onlogin={enter} />
  {:else if store.phase === 'offline'}
    <button class="offline" onclick={enter}>The sky is out of reach. Try again</button>
  {:else if store.phase === 'in'}
    <Hint shown={hinting && scene === 'sky'} />
    <Controls
      shown={scene === 'controls'}
      {main}
      unsaved={store.unsaved !== null}
      {trouble}
      onmain={choose}
      onlogout={logOut}
    />
    <Day rock={openRock} {undoable} {trouble} onundo={undo} />
    {#if scene === 'place' && fresh && sky}
      <Place {sky} outline={fresh.outline} placing={busy} {placed} {trouble} onplace={place} />
    {/if}
  {/if}
</main>

<style>
  .offline {
    position: fixed;
    inset: auto 0 20%;
    width: 100%;
    text-align: center;
  }
</style>
