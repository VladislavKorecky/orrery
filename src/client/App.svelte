<script lang="ts">
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { dayOf, endOfDay } from '../shared/day.ts';
  import type { NewRock, Rock } from '../shared/rock.ts';
  import { pageIsOld } from './api.ts';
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
  import type { Unsaved } from './unsaved.ts';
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

  /** Loads the rocks again, and the whole app if there is a new version of it and nothing is going on. */
  async function refresh() {
    await store.load();
    if (scene !== 'sky') return;
    // Where the browser stores nothing, unsaved rocks would not survive a new page.
    if (pageIsOld() && !store.hasUnsaved) location.reload();
    else greet();
  }

  /** Whether the rocks should be loaded again as soon as no rock is being placed. */
  let outdated = false;
  /** A new day may have begun, or another device may have changed the sky, while the app was away. */
  function comeBack() {
    if (document.hidden || store.phase !== 'in') return;
    now = new Date();
    if (adding) outdated = true;
    else void refresh();
  }
  $effect(() => {
    if (adding || !outdated) return;
    outdated = false;
    void refresh();
  });

  // The session can end with any request.
  $effect(() => {
    if (store.phase !== 'login') return;
    sky?.drop();
    [fresh, original, rival] = [null, null, null];
    busy = false;
    go('sky');
  });

  // ---------- the sky and its controls

  function tap(rock?: SkyRock) {
    now = new Date();
    if (scene !== 'sky' && scene !== 'controls') return;
    if (rock) openDay(rock);
    else go(scene === 'sky' ? 'controls' : 'sky');
  }

  /** What "Back" does in every scene. */
  function back() {
    if (busy) return;
    if (scene === 'controls') go('sky');
    else if (scene === 'day') closeDay();
    else if (scene === 'steps') move(-1);
    else if (scene === 'place' && through) startSteps('note');
    else if (scene !== 'sky') leavePlace();
  }

  // Back in the sky, the keys move it again, whatever was pressed last.
  $effect(() => {
    if (scene === 'sky' && store.phase === 'in')
      void tick().then(() => stage?.focus({ preventScroll: true }));
  });

  function press(event: KeyboardEvent) {
    if (event.key !== 'Escape' || scene === 'sky' || store.phase !== 'in') return;
    back();
  }

  const todaysRock = $derived(rocks?.find((rock) => rock.date === today));
  /**
   * The stored rock of the day for which a rock of the owner's waits here. That one may be a changed copy
   * of it, if the answer to an earlier attempt got lost.
   */
  const inTheWay = $derived.by(() => {
    const { waiting } = store;
    if (!waiting?.own) return undefined;
    return rocks?.find(({ id, date }) => id === waiting.rock.id || date === waiting.rock.date);
  });
  const main = $derived.by(() => {
    const day = inTheWay?.date ?? (store.waiting?.tried ? undefined : todaysRock?.date);
    if (day === today) return 'Today';
    return inTheWay || (rocks && rocks.length < SYSTEM_SIZE) ? 'New day' : null;
  });

  function choose() {
    const { waiting } = store;
    if (waiting && inTheWay) {
      const rock = inTheWay;
      fresh = waiting;
      sky?.hold(waiting.rock);
      meet(rock);
    } else if (todaysRock && !waiting?.tried) openDay(todaysRock);
    else startPlacing(waiting ?? { rock: makeRock(), own: false, tried: false });
  }

  // ---------- an open day

  let openId: string | null = $state(null);
  const openRock = $derived.by(
    () => (scene === 'day' && rocks?.find((rock) => rock.id === openId)) || null,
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

  /** Lifts the open rock out of its orbit, and leads through the steps with it. */
  async function edit() {
    if (!openRock || !sky || busy) return;
    const copy = store.copyOf(openRock.id);
    if (copy?.own) {
      // Another version of this very rock still waits here, so the owner has to choose first.
      fresh = copy;
      sky.hold(copy.rock);
      return meet(openRock);
    }
    busy = true;
    const { id, date, outline, line, size, colour, note, undoUntil, version } = openRock;
    const rock = { id, date, outline, line, size, colour, note, undoUntil };
    // A change that could not be saved before goes on where it was left.
    fresh = store.editOf(id) ?? { rock, own: true, tried: false, edits: version };
    original = openRock;
    slot = openRock.slot;
    sky.hold(openRock, slot);
    sky.reshape(fresh.rock);
    await showPlace(true);
    busy = false;
    if (scene === 'place') startSteps('shape');
  }

  /** Puts the rock back as it was. A change that was to be saved already stays on the device. */
  async function cancelEdit() {
    if (!fresh || !original || !sky) return;
    busy = true;
    if (!fresh.tried) store.forget(fresh.rock.id);
    sky.reshape(original);
    openDay(original);
    await sky.release('slot');
    busy = false;
    [fresh, original] = [null, null];
    if (scene === 'day') sky.drop();
  }
  const unfinished = $derived(
    openRock && store.editOf(openRock.id)?.tried
      ? 'A change is not saved yet. Edit to try again'
      : '',
  );

  // ---------- adding a rock

  /** The rock that is being added or changed. */
  let fresh: Unsaved | null = $state.raw(null);
  /** The stored rock while it is being changed. */
  let original: Rock | null = $state.raw(null);
  let slot = $state(0);
  let placed = $state(false);
  /** Whether the steps were gone through just now, so that "Back" leads to the last one. */
  let through = $state(false);

  const makeRock = (): NewRock => ({ ...readyMade(), id: newId(), ...dated() });
  const dated = () => ({ date: today, undoUntil: endOfDay(now).getTime() });

  function startPlacing(unsaved: Unsaved) {
    [fresh, original] = [unsaved, null];
    slot = rocks!.length;
    sky?.hold(unsaved.rock);
    void showPlace(false);
  }

  /** Shows the rock below its place in the orbit. */
  function showPlace(afterSteps: boolean) {
    through = afterSteps;
    placed = false;
    go('place');
    void sky?.visit(slot, { size: fresh!.rock.size, down: 0.33 });
    return sky?.release('below');
  }

  function leavePlace() {
    // A rock with nothing of the owner's in it can be left behind.
    if (fresh && !fresh.own && !fresh.tried) store.forget(fresh.rock.id);
    [fresh, original, rival] = [null, null, null];
    sky?.drop();
    go('sky');
    void sky?.leave();
  }

  const TROUBLES = {
    offline: 'No connection. The rock is kept here, place it again later',
    undone: 'This rock was undone on another device. Place it again to keep it',
    refused: 'The rock was not accepted. Is the date of this device right?',
  };

  const NOT_CHANGED = 'No connection. The change is kept here, try again later';

  const word = $derived.by(() => {
    if (through) return null;
    return fresh?.own ? 'Change it' : 'Make it yours';
  });
  /** A rock that waited longer than its day says which one it is for. */
  const remark = $derived.by(() =>
    fresh?.tried && fresh.rock.date !== today ? `For ${inWords(fresh.rock.date)}` : '',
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
    else if (by === -1 && original) void cancelEdit();
    else void showPlace(by === 1);
  }

  /** Every change is kept on the device right away. */
  function change(changes: Partial<NewRock>) {
    now = new Date();
    // Until saving is tried, the rock belongs to the day on which it was last changed.
    const day = fresh!.tried || original ? {} : dated();
    fresh = store.keep({ ...fresh!, rock: { ...fresh!.rock, ...changes, ...day }, own: true });
    sky?.reshape(fresh.rock);
  }

  /** Puts the rock into its orbit. Only now it is saved. */
  async function place() {
    if (!fresh || !sky || busy) return;
    busy = true;
    trouble = '';
    // The day of a rock is the one on which it is placed, also if the app was open for longer.
    now = new Date();
    if (!fresh.tried && !original) fresh = { ...fresh, rock: { ...fresh.rock, ...dated() } };
    const [result] = await Promise.all([store.save(fresh), sky.release('slot')]);
    if (result.outcome === 'saved') await settle();
    else if (result.outcome !== 'logged out') {
      fresh = result.kept;
      if (result.outcome === 'taken') meet(result.rock);
      else if (result.outcome === 'undone' && original) {
        // The rock to change is gone, so this becomes a new one for the same day.
        await tick();
        startPlacing(result.kept);
        trouble = TROUBLES.undone;
      } else {
        trouble = result.outcome === 'offline' && original ? NOT_CHANGED : TROUBLES[result.outcome];
        void sky.release('below');
      }
    }
    busy = false;
  }

  /** The rock is in its orbit for good. */
  async function settle() {
    placed = true;
    await tick();
    sky!.drop();
    // After a new rock the whole system comes into view, and after a change the view from before.
    if (original) void sky!.leave(2400);
    else void sky!.showWhole(3200);
    await new Promise((over) => setTimeout(over, 700));
    if (scene !== 'place') return;
    [fresh, original] = [null, null];
    go('sky');
  }

  // ---------- two rocks for one day

  let rival: Rock | null = $state.raw(null);

  /** The day already has another rock. Nothing of the owner's is thrown away without asking. */
  function meet(rock: Rock) {
    if (!fresh!.own) {
      store.forget(fresh!.rock.id);
      fresh = null;
      sky!.drop();
      openDay(rock);
      return;
    }
    rival = rock;
    go('choice');
    sky!.compare();
    const size = Math.max(rock.size, fresh!.rock.size);
    void sky!.visit(rock.slot, { size, across: 0.27, down: 0.33 });
    sky!.pose({ across: 0.73, down: 0.33 });
  }

  const question = $derived.by(() => {
    if (original) return 'This rock was changed on another device. Which one stays?';
    const day = rival?.date === today ? 'Today' : inWords(rival?.date ?? today);
    return `${day} already has a rock. Which one stays?`;
  });

  async function settleFor(which: 'theirs' | 'mine') {
    if (busy || !rival || !fresh) return;
    if (which === 'theirs') {
      store.forget(fresh.rock.id);
      return leavePlace();
    }
    busy = true;
    trouble = '';
    const result = await store.replace(rival, fresh);
    busy = false;
    if (result.outcome === 'saved') leavePlace();
    else if (result.outcome === 'taken') {
      meet(result.rock);
      trouble = 'The other rock was changed just now';
    } else if (result.outcome === 'undone') {
      // The day is free again, so the rock can be placed after all.
      await tick();
      startPlacing(result.kept);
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
    <div out:fade={{ duration: 500 }}><Login {sky} onlogin={enter} /></div>
  {:else if store.phase === 'offline'}
    <button class="offline" onclick={enter}>The sky is out of reach. Try again</button>
  {:else if store.phase === 'in'}
    <Hint shown={hinting && scene === 'sky'} />
    <Controls shown={scene === 'controls'} {main} onmain={choose} />
    <Day rock={openRock} trouble={trouble || unfinished} onedit={edit} onback={back} />
    {#if scene === 'place' && fresh && sky}
      <Place
        {sky}
        outline={fresh.rock.outline}
        placing={busy}
        {placed}
        trouble={trouble || remark}
        {word}
        onplace={place}
        onword={() => startSteps('shape')}
        onback={back}
      />
    {:else if scene === 'steps' && fresh && sky}
      <Steps {sky} rock={fresh.rock} {step} {original} {slot} onchange={change} onmove={move} />
    {:else if scene === 'choice' && fresh && rival}
      <Choice
        theirs={rival}
        mine={fresh.rock}
        {question}
        {busy}
        {trouble}
        onback={back}
        onchoose={settleFor}
      />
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
