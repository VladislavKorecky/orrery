import { dayOf } from '../shared/day.ts';
import type { Rock, RockContent } from '../shared/rock.ts';
import * as server from './api.ts';
import { LoggedOut, Refused } from './api.ts';
import { createKeeper, type Keeper, type Unsaved } from './unsaved.ts';

export type Api = Pick<typeof server, 'loadRocks' | 'addRock' | 'editRock' | 'undoRock' | 'logOut'>;

/** What became of a rock that was to be saved. Unless it is saved, it is kept on this device as given here. */
export type Saved =
  | { outcome: 'saved'; rock: Rock }
  /** The day has another rock already. */
  | { outcome: 'taken'; rock: Rock; kept: Unsaved }
  /** The stored rock was undone in the meantime, and this one can be added as a new one. */
  | { outcome: 'undone'; kept: Unsaved }
  | { outcome: 'refused'; kept: Unsaved }
  | { outcome: 'offline'; kept: Unsaved }
  | { outcome: 'logged out' };

/** An ID for a new rock. Unlike crypto.randomUUID, this also works without HTTPS, at home. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join(''); // prettier-ignore

const contentOf = ({ date, outline, line, size, colour, note }: RockContent) =>
  ({ date, outline, line, size, colour, note }) satisfies RockContent;
const sameContent = (a: RockContent, b: RockContent) =>
  JSON.stringify(contentOf(a)) === JSON.stringify(contentOf(b));

/** The rocks as far as this device knows them, and everything that changes them on the server. */
export function createStore(
  api: Api = server,
  keeper: Keeper = createKeeper(),
  now: () => number = Date.now,
) {
  let phase: 'loading' | 'offline' | 'login' | 'in' = $state('loading');
  let rocks: Rock[] | null = $state.raw(null);
  /** What waits on this device. Only known after the login. */
  let unsaved: Unsaved[] = $state.raw([]);
  /** Counts the changes made here and the loads. An answer to an older question must not take back a newer one. */
  let changes = 0;
  let asked = 0;
  let answered = 0;

  function keep(kept: Unsaved): Unsaved {
    keeper.put(kept);
    unsaved = keeper.read();
    return kept;
  }
  function forget(id: string) {
    keeper.remove(id);
    unsaved = keeper.read();
  }

  /** Makes a new rock of a change whose stored rock is gone. It keeps its date. */
  function detach(kept: Unsaved): Unsaved {
    forget(kept.rock.id);
    const rock = { ...kept.rock, id: newId() };
    return keep({ ...kept, rock, tried: true, edits: undefined });
  }

  function leave(): { outcome: 'logged out' } {
    changes++;
    // Behind the login the sky is empty. Unsaved rocks stay on the device for after it.
    [phase, rocks, unsaved] = ['login', [], []];
    return { outcome: 'logged out' };
  }

  function accept(loaded: Rock[]) {
    rocks = loaded;
    phase = 'in';
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- only read, never changed
    const today = dayOf(new Date(now()));
    for (const kept of keeper.read()) {
      if (kept.edits !== undefined) {
        const stored = loaded.find(({ id }) => id === kept.rock.id);
        if (!stored) detach(kept);
        else if (sameContent(stored, kept.rock)) keeper.remove(kept.rock.id);
        continue;
      }
      const { rock, tried, lasting, from } = kept;
      // The answer to an earlier attempt may have got lost although the rock was saved. If it was changed
      // since then, the changes still have to be saved.
      const arrived = loaded.some((other) => sameContent(other, rock));
      const stillThere = loaded.some(({ id }) => id === from);
      // A rock that nobody tried to save belongs to its day.
      const over = !tried && !lasting && !from && rock.date !== today;
      if (arrived || stillThere || over) keeper.remove(rock.id);
      // The undoing got through after all, so this is the only copy left. It no longer depends on its day.
      else if (from) keeper.put({ ...kept, from: undefined, lasting: kept.own });
    }
    unsaved = keeper.read();
  }

  /** Loads the rocks. Returns whether the server let this device in. */
  async function load(): Promise<boolean> {
    const before = changes;
    const number = ++asked;
    const outdated = () => before !== changes || number < answered;
    try {
      const loaded = await api.loadRocks();
      if (!outdated()) {
        answered = number;
        accept(loaded);
      }
    } catch (error) {
      if (outdated()) return phase !== 'login';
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
    const known = others.length < (rocks ?? []).length;
    const expected = known || rock.slot === others.length;
    rocks = [...others, rock].sort((a, b) => a.slot - b.slot);
    if (!expected) await load();
  }

  /** What a failed request means for a rock that was to be saved. */
  function failed(error: unknown, kept: Unsaved): Saved {
    if (error instanceof LoggedOut) return leave();
    if (!(error instanceof Refused)) return { outcome: 'offline', kept };
    // Its date may be the reason, so the next attempt may choose it anew.
    return { outcome: 'refused', kept: keep({ ...kept, tried: false, lasting: true }) };
  }

  /** Saves the change to a stored rock, unless that one was changed elsewhere in the meantime. */
  async function saveEdit(fresh: Unsaved, version: number): Promise<Saved> {
    const { id } = fresh.rock;
    const stored = rocks?.find((rock) => rock.id === id);
    if (stored && !fresh.tried && sameContent(stored, fresh.rock)) {
      forget(id);
      return { outcome: 'saved', rock: stored };
    }
    changes++;
    const kept = keep({ ...fresh, tried: true });
    try {
      const result = await api.editRock({ id, version }, contentOf(fresh.rock));
      if (!('conflict' in result)) {
        forget(id);
        await include(result.rock);
        return { outcome: 'saved', rock: result.rock };
      }
      if (result.rock) {
        await include(result.rock);
        return phase === 'in'
          ? { outcome: 'taken', rock: result.rock, kept }
          : { outcome: 'logged out' };
      }
      const loose = detach(kept);
      await load();
      return phase === 'in' ? { outcome: 'undone', kept: loose } : { outcome: 'logged out' };
    } catch (error) {
      return failed(error, kept);
    }
  }

  return {
    get phase() {
      return phase;
    },
    get rocks() {
      return rocks;
    },
    /** Whether anything would be lost by logging out. */
    get hasUnsaved() {
      return unsaved.length > 0;
    },
    /** The rock that waits to be added next. One whose saving was tried comes first, the oldest before the others. */
    get waiting(): Unsaved | null {
      const added = unsaved.filter((kept) => kept.edits === undefined);
      const tried = added.filter((kept) => kept.tried);
      const oldest = tried.toSorted((a, b) => a.rock.date.localeCompare(b.rock.date))[0];
      return oldest ?? added.findLast((kept) => !kept.from) ?? null;
    },
    load,

    /** A changed copy of a stored rock, left from adding it when the answer got lost. */
    copyOf: (id: string) =>
      unsaved.find((kept) => kept.edits === undefined && kept.rock.id === id) ?? null,

    /** The change to a stored rock that is still kept here, if there is one. */
    editOf: (id: string) =>
      unsaved.find((kept) => kept.edits !== undefined && kept.rock.id === id) ?? null,

    keep,
    forget,

    /** Saves a rock. Until the server has it, it is kept on this device. */
    async save(fresh: Unsaved): Promise<Saved> {
      const { rock } = fresh;
      if (fresh.edits !== undefined) return saveEdit(fresh, fresh.edits);
      changes++;
      const kept = keep({ rock, own: fresh.own, tried: true });
      try {
        let result = await api.addRock(rock);
        if (!('conflict' in result) && !sameContent(result.rock, rock)) {
          // An earlier attempt got through after all, and the rock was changed since. If that happened
          // on another device too, the owner has to choose.
          result =
            result.rock.version === 1
              ? await api.editRock(result.rock, rock)
              : { conflict: 'outdated', rock: result.rock };
        }
        if (!('conflict' in result)) {
          forget(rock.id);
          await include(result.rock);
          return { outcome: 'saved', rock: result.rock };
        }
        if (result.rock) {
          await include(result.rock);
          // Loading may have ended the session.
          return phase === 'in'
            ? { outcome: 'taken', rock: result.rock, kept }
            : { outcome: 'logged out' };
        }
        // The server never takes an undone ID again.
        forget(rock.id);
        return { outcome: 'undone', kept: keep({ ...kept, rock: { ...rock, id: newId() } }) };
      } catch (error) {
        return failed(error, kept);
      }
    },

    /** Puts the content of an unsaved rock into the stored one of the same day, which keeps its slot. */
    async replace(stored: Rock, kept: Unsaved): Promise<Saved> {
      changes++;
      try {
        const result = await api.editRock(stored, { ...contentOf(kept.rock), date: stored.date });
        if (!('conflict' in result)) {
          forget(kept.rock.id);
          await include(result.rock);
          return { outcome: 'saved', rock: result.rock };
        }
        // Without the stored rock, a change to it becomes a new rock.
        const left = !result.rock && kept.edits !== undefined ? detach(kept) : kept;
        if (result.rock) await include(result.rock);
        else await load();
        if (phase !== 'in') return { outcome: 'logged out' };
        return result.rock
          ? { outcome: 'taken', rock: result.rock, kept: left }
          : { outcome: 'undone', kept: left };
      } catch (error) {
        return failed(error, kept);
      }
    },

    /** Takes back the newest rock. It is then kept on this device, loose and with a new ID. */
    async undo(rock: Rock): Promise<Unsaved | 'too late' | 'offline' | 'logged out'> {
      const own = rock.line !== null || rock.note !== '';
      const loose = { ...contentOf(rock), id: newId(), undoUntil: rock.undoUntil };
      changes++;
      for (const earlier of unsaved) if (earlier.from === rock.id) forget(earlier.rock.id);
      // Kept before asking, so that nothing is lost if the answer is.
      const kept = keep({ rock: loose, own, tried: false, from: rock.id });
      try {
        const result = await api.undoRock(rock);
        if (result !== 'undone') {
          forget(loose.id);
          await load();
          return 'too late';
        }
      } catch (error) {
        if (!(error instanceof LoggedOut)) return 'offline';
        // The copy stays. An earlier attempt may have got through, which shows after the login.
        leave();
        return 'logged out';
      }
      changes++;
      rocks = (rocks ?? []).filter(({ id }) => id !== rock.id);
      return keep({ ...kept, from: undefined });
    },

    /** Logs out and discards what was not saved. Returns whether it worked. */
    async logOut(): Promise<boolean> {
      try {
        await api.logOut();
      } catch (error) {
        if (!(error instanceof LoggedOut)) return false;
      }
      keeper.clear();
      leave();
      return true;
    },
  };
}
export type Store = ReturnType<typeof createStore>;
