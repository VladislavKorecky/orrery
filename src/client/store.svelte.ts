import { dayOf } from '../shared/day.ts';
import type { NewRock, Rock } from '../shared/rock.ts';
import * as server from './api.ts';
import { LoggedOut, Refused } from './api.ts';
import { createKeeper, type Keeper, type Unsaved } from './unsaved.ts';

export type Api = Pick<typeof server, 'loadRocks' | 'addRock' | 'undoRock' | 'logOut'>;

/** What became of a rock that was to be saved. Unless it is saved, it is still kept on this device. */
export type Saved =
  | { outcome: 'saved'; rock: Rock }
  /** The day has another rock already. */
  | { outcome: 'taken'; rock: Rock }
  /** This rock was undone in the meantime, and can be added as a new one. */
  | { outcome: 'undone' }
  | { outcome: 'refused' }
  | { outcome: 'offline' }
  | { outcome: 'logged out' };

/** An ID for a new rock. Unlike crypto.randomUUID, this also works without HTTPS, at home. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join(''); // prettier-ignore

/** The rocks as far as this device knows them, and everything that changes them on the server. */
export function createStore(
  api: Api = server,
  keeper: Keeper = createKeeper(),
  now: () => number = Date.now,
) {
  let phase: 'loading' | 'offline' | 'login' | 'in' = $state('loading');
  let rocks: Rock[] | null = $state.raw(null);
  let unsaved: Unsaved | null = $state.raw(null);
  /** Counts what happened here. An answer to an older question must not take that back. */
  let changes = 0;

  function keep(next: Unsaved | null) {
    unsaved = next;
    keeper.write(next);
  }

  function leave() {
    changes++;
    // Behind the login the sky is empty. An unsaved rock stays on the device for after it.
    [phase, rocks, unsaved] = ['login', [], null];
  }

  function accept(loaded: Rock[]) {
    rocks = loaded;
    if (phase !== 'in') unsaved = keeper.read();
    phase = 'in';
    if (!unsaved) return;
    const { rock, tried } = unsaved;
    // The answer to an earlier attempt may have got lost although the rock was saved.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- only read, never changed
    const today = dayOf(new Date(now()));
    const arrived = loaded.some(({ id }) => id === rock.id);
    // A rock that nobody tried to save belongs to its day.
    if (arrived || (!tried && rock.date !== today)) keep(null);
  }

  /** Loads the rocks. Returns whether the server let this device in. */
  async function load(): Promise<boolean> {
    const before = changes;
    try {
      const loaded = await api.loadRocks();
      if (before === changes) accept(loaded);
    } catch (error) {
      if (before !== changes) return phase !== 'login';
      if (error instanceof LoggedOut) leave();
      // Once the sky is there, it stays, and the next visit tries again.
      else if (phase !== 'in') [phase, rocks] = ['offline', null];
    }
    return phase !== 'login';
  }

  /** Puts a rock that the server has into the list, and looks for what else is new if it was unexpected. */
  async function include(rock: Rock) {
    changes++;
    const others = (rocks ?? []).filter(({ id }) => id !== rock.id);
    const expected = rock.slot === others.length;
    rocks = [...others, rock].sort((a, b) => a.slot - b.slot);
    if (!expected) await load();
  }

  return {
    get phase() {
      return phase;
    },
    get rocks() {
      return rocks;
    },
    get unsaved() {
      return unsaved;
    },
    load,

    /** Keeps a rock on this device that is not to be saved yet. */
    keep: (rock: NewRock, own: boolean) => keep({ rock, own, tried: false }),
    forget: () => keep(null),

    /** Saves a rock. Until the server has it, it is kept on this device. */
    async save(rock: NewRock, own: boolean): Promise<Saved> {
      keep({ rock, own, tried: true });
      try {
        const result = await api.addRock(rock);
        if (!('conflict' in result)) {
          keep(null);
          await include(result.rock);
          return { outcome: 'saved', rock: result.rock };
        }
        if (result.rock) {
          await include(result.rock);
          // Loading may have ended the session.
          return phase === 'in'
            ? { outcome: 'taken', rock: result.rock }
            : { outcome: 'logged out' };
        }
        // The server never takes an undone ID again.
        keep({ rock: { ...rock, id: newId() }, own, tried: true });
        return { outcome: 'undone' };
      } catch (error) {
        if (error instanceof LoggedOut) {
          leave();
          return { outcome: 'logged out' };
        }
        if (!(error instanceof Refused)) return { outcome: 'offline' };
        // Its date may be the reason, so the next attempt may choose it anew.
        keep({ rock, own, tried: false });
        return { outcome: 'refused' };
      }
    },

    /** Takes back the newest rock. It is kept on this device, loose and with a new ID. */
    async undo(rock: Rock): Promise<'undone' | 'too late' | 'offline' | 'logged out'> {
      const { date, outline, line, size, colour, note, undoUntil } = rock;
      const loose = { id: newId(), date, outline, line, size, colour, note, undoUntil };
      try {
        const result = await api.undoRock(rock);
        if (result !== 'undone') {
          await load();
          return 'too late';
        }
      } catch (error) {
        if (!(error instanceof LoggedOut)) return 'offline';
        leave();
        return 'logged out';
      }
      changes++;
      keep({ rock: loose, own: rock.line !== null || rock.note !== '', tried: false });
      rocks = (rocks ?? []).filter(({ id }) => id !== rock.id);
      return 'undone';
    },

    /** Logs out and discards what was not saved. Returns whether it worked. */
    async logOut(): Promise<boolean> {
      try {
        await api.logOut();
      } catch (error) {
        if (!(error instanceof LoggedOut)) return false;
      }
      keep(null);
      leave();
      return true;
    },
  };
}
export type Store = ReturnType<typeof createStore>;
