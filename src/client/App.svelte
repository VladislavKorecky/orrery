<script lang="ts">
  import { tick } from 'svelte';
  import { dayOf, endOfDay } from '../shared/day.ts';
  import type { NewRock, Rock } from '../shared/rock.ts';
  import Choice from './Choice.svelte';
  import Controls from './Controls.svelte';
  import { inWords } from './dates.ts';
  import Day from './Day.svelte';
  import Hint from './Hint.svelte';
  import Login from './Login.svelte';
  import Place from './Place.svelte';
  import { readyMade } from './rock/ready-made.ts';
  import { SYSTEM_SIZE } from './sky/layout.ts';
  import type { Sky, SkyRock } from './sky/sky.ts';
  import SkyView from './SkyView.svelte';
  import Steps from './Steps.svelte';
  import { createStore, newId } from './store.svelte.ts';
  import { visit } from './visits.ts';

  const store = createStore();
  const rocks = $derived(store.rocks);
  /**
   * What lies over the sky: nothing, the controls, an open day, a rock that waits to be placed, the steps
   * that make it the owner's, or the choice between two rocks for one day.
   */
  let scene: 'sky' | 'controls' | 'day' | 'place' | 'steps' | 'choice' = $state('sky');
  const adding = $derived.by(() => ['place', 'steps', 'choice'].includes(scene));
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
    if (adding) outdated = true;
    else void store.load();
  }
  $effect(() => {
    if (adding || !outdated) return;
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
    else if (scene === 'steps') move(-1);
    else if (scene === 'place' && through) startSteps('note');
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
    void sky?.visit(rock.slot, { size: rock.size, down: 0.25 });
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
  let slot = $state(0);
  let placed = $state(false);
  /** Whether the steps were gone through just now, so that tapping the sky leads back to the last one. */
  let through = $state(false);

  const makeRock = (): NewRock => ({ ...readyMade(), id: newId(), ...dated() });
  const dated = () => ({ date: today, undoUntil: endOfDay(now).getTime() });

  function startPlacing(rock: NewRock, from: 'below' | 'slot' = 'below') {
    fresh = rock;
    slot = rocks!.length;
    sky?.hold(rock, from);
    showPlace(false);
  }

  /** Shows the rock below its place in the orbit. */
  function showPlace(afterSteps: boolean) {
    through = afterSteps;
    placed = false;
    go('place');
    void sky?.release('below');
    void sky?.visit(slot, { size: fresh!.size, down: 0.33 });
  }

  function leavePlace() {
    // A rock with nothing of the owner's in it can be left behind.
    if (store.unsaved && !store.unsaved.own && !store.unsaved.tried) store.forget();
    [fresh, rival] = [null, null];
    sky?.drop();
    go('sky');
    void sky?.leave();
  }

  const TROUBLES = {
    offline: 'No connection. The rock is kept here, place it again later',
    undone: 'This rock was undone on another device. Place it again to keep it',
    refused: 'The rock was not accepted. Is the date of this device right?',
  };

  const word = $derived(through ? null : store.unsaved?.own ? 'Change it' : 'Make it yours');
  /** A rock that waited longer than its day says which one it is for. */
  const remark = $derived.by(() =>
    fresh && fresh === waiting && fresh.date !== today ? `For ${inWords(fresh.date)}` : '',
  );

  // ---------- making it the owner's own

  const STEPS = ['shape', 'colour', 'size', 'note'] as const;
  let step: (typeof STEPS)[number] = $state('shape');

  function startSteps(first: typeof step) {
    step = first;
    go('steps');
  }

  function move(by: 1 | -1) {
    const next = STEPS[STEPS.indexOf(step) + by];
    if (next) step = next;
    else showPlace(by === 1);
  }

  /** Every change is kept on the device right away. */
  function change(changes: Partial<NewRock>) {
    fresh = { ...fresh!, ...changes };
    store.keep(fresh, true);
    // What the store holds is the same object, so that a waiting rock is recognised.
    fresh = store.unsaved!.rock;
    sky?.reshape(fresh);
  }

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

  // ---------- two rocks for one day

  let rival: Rock | null = $state.raw(null);

  /** The day already has another rock. Nothing of the owner's is thrown away without asking. */
  function meet(rock: Rock) {
    if (!store.unsaved?.own) {
      store.forget();
      fresh = null;
      sky!.drop();
      openDay(rock);
      return;
    }
    rival = rock;
    fresh = store.unsaved.rock;
    go('choice');
    const size = Math.max(rock.size, fresh.size);
    void sky!.visit(rock.slot, { size, across: 0.27, down: 0.33 });
    sky!.pose({ across: 0.73, down: 0.33 });
  }

  async function settleFor(which: 'theirs' | 'mine') {
    if (busy || !rival) return;
    if (which === 'theirs') {
      store.forget();
      return leavePlace();
    }
    busy = true;
    trouble = '';
    const result = await store.replace(rival);
    busy = false;
    if (result.outcome === 'saved') leavePlace();
    else if (result.outcome === 'taken') {
      meet(result.rock);
      trouble = 'The other rock was changed just now';
    } else if (result.outcome === 'undone') {
      // The day is free again, so the rock can be placed after all.
      startPlacing(store.unsaved!.rock);
    } else if (result.outcome !== 'logged out') trouble = TROUBLES[result.outcome];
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
    locked={scene === 'day' || adding}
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
      <Place
        {sky}
        outline={fresh.outline}
        placing={busy}
        {placed}
        trouble={trouble || remark}
        {word}
        onplace={place}
        onword={() => startSteps('shape')}
      />
    {:else if scene === 'steps' && fresh && sky}
      <Steps {sky} rock={fresh} {step} {slot} onchange={change} onmove={move} />
    {:else if scene === 'choice' && fresh && rival}
      <Choice theirs={rival} mine={fresh} {today} {busy} {trouble} onchoose={settleFor} />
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
