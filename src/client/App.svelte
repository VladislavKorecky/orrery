<script lang="ts">
  import { tick } from 'svelte';
  import { dayOf, endOfDay } from '../shared/day.ts';
  import type { NewRock, Rock } from '../shared/rock.ts';
  import { addRock, LoggedOut, loadRocks, logOut, undoRock } from './api.ts';
  import Controls from './Controls.svelte';
  import Day from './Day.svelte';
  import Hint from './Hint.svelte';
  import Login from './Login.svelte';
  import Place from './Place.svelte';
  import { readyMade } from './rock/ready-made.ts';
  import { SYSTEM_SIZE } from './sky/layout.ts';
  import type { Sky, SkyRock } from './sky/sky.ts';
  import SkyView from './SkyView.svelte';
  import { forgetUnsaved, keepUnsaved, readUnsaved, type Unsaved } from './unsaved.ts';
  import { visit } from './visits.ts';

  let rocks: Rock[] | null = $state.raw(null);
  let phase: 'loading' | 'offline' | 'login' | 'in' = $state('loading');
  /** What lies over the sky: nothing, the controls, an open day, or a rock that waits to be placed. */
  let scene: 'sky' | 'controls' | 'day' | 'place' = $state('sky');
  let sky: Sky | undefined = $state.raw();
  let stage: HTMLElement | undefined = $state.raw();

  let now = $state(new Date());
  const today = $derived(dayOf(now));
  let openId: string | null = $state(null);
  const openRock = $derived.by(
    () => (scene === 'day' && rocks?.find((rock) => rock.id === openId)) || null,
  );
  /** The rock that is being added. */
  let fresh: NewRock | null = $state.raw(null);
  /** A rock of which the server may not know yet. */
  let unsaved: Unsaved | null = $state.raw(null);
  let placing = $state(false);
  let placed = $state(false);
  let trouble = $state('');
  let hinting = $state(false);

  const NOT_SAVED = 'No connection. The rock is kept here, place it again later';

  // ---------- loading and logging in

  /** Counts the changes made here. */
  let changes = 0;

  /** Loads the rocks. Returns whether the server let this device in. */
  async function load(): Promise<boolean> {
    const before = changes;
    try {
      const loaded = await loadRocks();
      // A list that was asked for before the last change would take that change back.
      if (before !== changes) return true;
      rocks = loaded;
      if (phase !== 'in') welcome(loaded);
      phase = 'in';
    } catch (error) {
      // Once the sky is there, it stays, and the next visit tries again.
      if (error instanceof LoggedOut) leaveToLogin();
      else if (phase !== 'in') [rocks, phase] = [null, 'offline'];
    }
    return phase !== 'login';
  }

  function welcome(loaded: Rock[]) {
    unsaved = readUnsaved();
    // The answer to an earlier attempt may have got lost although the rock was saved.
    if (unsaved && loaded.some((rock) => rock.id === unsaved?.rock.id)) forget();
    if (visit()) {
      setTimeout(() => (hinting = scene === 'sky' && !touched), 1100);
      setTimeout(() => (hinting = false), 10_100);
    }
  }

  function leaveToLogin() {
    sky?.drop();
    [rocks, phase, scene, fresh, unsaved, placing] = [[], 'login', 'sky', null, null, false];
  }

  async function goOut() {
    try {
      await logOut();
    } catch (error) {
      if (!(error instanceof LoggedOut)) return;
    }
    forget();
    leaveToLogin();
  }

  let touched = false;
  function touch() {
    touched = true;
    hinting = false;
  }

  /** A new day may have begun, or another device may have changed the sky, while the app was away. */
  function comeBack() {
    if (document.hidden || phase !== 'in') return;
    now = new Date();
    if (scene === 'sky' || scene === 'controls') {
      visit();
      void load();
    }
  }

  // ---------- the sky and its controls

  function tap() {
    if (placing) return;
    now = new Date();
    if (scene === 'sky') scene = 'controls';
    else if (scene === 'controls') scene = 'sky';
    else if (scene === 'day') closeDay();
    else leavePlace();
  }

  function press(event: KeyboardEvent) {
    if (event.key === 'Escape' && scene !== 'sky' && phase === 'in') {
      tap();
      stage?.focus();
    }
  }

  const todaysRock = $derived.by(() => rocks?.find((rock) => rock.date === today));
  /** A rock whose saving was tried comes first, even if its day is over. */
  const waiting = $derived.by(() => (unsaved?.tried ? unsaved.rock : null));
  const main = $derived.by(() => {
    if (todaysRock && !waiting) return 'Today';
    return rocks && rocks.length < SYSTEM_SIZE ? 'New day' : null;
  });

  function choose() {
    now = new Date();
    if (waiting) startPlacing(waiting);
    else if (todaysRock) openDay(todaysRock);
    else startPlacing(makeRock());
  }

  // ---------- an open day

  function openDay(rock: SkyRock) {
    openId = rock.id;
    trouble = '';
    scene = 'day';
    void sky?.visit(rock, 0.25);
  }

  function closeDay() {
    scene = 'sky';
    void sky?.leave();
  }

  const undoable = $derived.by(
    () =>
      openRock !== null && openRock.id === rocks?.at(-1)?.id && openRock.undoUntil > now.getTime(),
  );

  async function undo() {
    const rock = openRock;
    if (!rock || placing) return;
    placing = true;
    trouble = '';
    try {
      const result = await undoRock(rock);
      if (result !== 'undone') {
        trouble = 'This rock can no longer be undone';
        placing = false;
        now = new Date();
        return void load();
      }
    } catch (error) {
      placing = false;
      if (error instanceof LoggedOut) leaveToLogin();
      else trouble = 'No connection';
      return;
    }
    changes++;
    rocks = (rocks ?? []).filter(({ id }) => id !== rock.id);
    await tick();
    placing = false;
    // The server never takes the old ID again, so the loose rock gets a new one.
    startPlacing({ ...rock, id: crypto.randomUUID() }, 'slot');
  }

  // ---------- adding a rock

  const makeRock = (): NewRock => ({
    ...readyMade(),
    id: crypto.randomUUID(),
    date: today,
    undoUntil: endOfDay(now).getTime(),
  });

  function startPlacing(rock: NewRock, from: 'below' | 'slot' = 'below') {
    fresh = rock;
    trouble = '';
    placed = false;
    scene = 'place';
    sky?.hold(rock, from);
    void sky?.visit({ slot: rocks!.length, size: rock.size }, 0.33);
  }

  function leavePlace() {
    fresh = null;
    sky?.drop();
    scene = 'sky';
    void sky?.leave();
  }

  function forget() {
    unsaved = null;
    forgetUnsaved();
  }

  /** Puts the rock into its orbit. Only now it is saved. */
  async function place() {
    if (!fresh || !sky || placing) return;
    placing = true;
    trouble = '';
    // The day of a rock is the one on which it is placed, also if the app was open for longer.
    now = new Date();
    const rock: NewRock =
      fresh === waiting ? fresh : { ...fresh, date: today, undoUntil: endOfDay(now).getTime() };
    fresh = rock;
    unsaved = { rock, tried: true };
    keepUnsaved(unsaved);
    try {
      const [result] = await Promise.all([addRock(rock), sky.release('slot')]);
      if ('conflict' in result) await settle(result);
      else await keep(result.rock);
    } catch (error) {
      if (error instanceof LoggedOut) return leaveToLogin();
      trouble = NOT_SAVED;
      void sky.release('below');
    }
    placing = false;
  }

  async function keep(rock: Rock) {
    forget();
    placed = true;
    changes++;
    rocks = [...(rocks ?? []).filter(({ id }) => id !== rock.id), rock];
    await tick();
    sky!.drop();
    void sky!.showWhole(3200);
    await new Promise((over) => setTimeout(over, 700));
    fresh = null;
    scene = 'sky';
    stage?.focus({ preventScroll: true });
  }

  /** The server already has a rock for this day, or saw this one being undone. */
  async function settle({ conflict, rock }: { conflict: string; rock?: Rock }) {
    forget();
    if (conflict === 'undone') {
      fresh = { ...fresh!, id: crypto.randomUUID() };
      void sky!.release('below');
      return;
    }
    await load();
    fresh = null;
    sky!.drop();
    if (rock) openDay(rock);
    else scene = 'sky';
  }

  load();
</script>

<svelte:window onkeydown={press} />
<svelte:document onvisibilitychange={comeBack} />

<main>
  <SkyView
    {rocks}
    bind:sky
    bind:stage
    guest={phase === 'login'}
    locked={scene === 'day' || scene === 'place'}
    label="The sky. Arrow keys look around, plus and minus zoom, Enter shows the controls."
    ontouch={touch}
    ontap={tap}
  />
  {#if phase === 'login'}
    <Login {sky} onlogin={load} />
  {:else if phase === 'offline'}
    <button class="offline" onclick={load}>The sky is out of reach. Try again</button>
  {:else if phase === 'in'}
    <Hint shown={hinting && scene === 'sky'} />
    <Controls
      shown={scene === 'controls'}
      {main}
      unsaved={unsaved !== null}
      onmain={choose}
      onlogout={goOut}
    />
    <Day rock={openRock} {undoable} {trouble} onundo={undo} />
    {#if scene === 'place' && fresh && sky}
      <Place {sky} outline={fresh.outline} {placing} {placed} {trouble} onplace={place} />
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
