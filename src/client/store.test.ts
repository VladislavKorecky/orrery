import { beforeEach, describe, expect, it } from 'vitest';
import type { NewRock, Rock } from '../shared/rock.ts';
import { LoggedOut, Refused } from './api.ts';
import { type Api, createStore, newId } from './store.svelte.ts';
import { createKeeper, type Unsaved } from './unsaved.ts';

const NOW = new Date(2027, 0, 2, 22);
const fresh = (change: Partial<NewRock> = {}): NewRock => ({
  id: newId(),
  date: '2027-01-02',
  outline: [[1, 0], [-0.5, 0.8], [-0.5, -0.8]], // prettier-ignore
  line: null,
  size: 0.1,
  colour: 3,
  note: '',
  undoUntil: new Date(2027, 0, 3, 4).getTime(),
  ...change,
});
const draft = (change: Partial<NewRock> = {}, own = false): Unsaved => ({
  rock: fresh(change),
  own,
  tried: false,
});
const stored = (slot: number, change: Partial<Rock> = {}): Rock => ({
  ...fresh({ date: `2026-12-0${slot + 1}` }),
  slot,
  version: 1,
  ...change,
});

describe('the store', () => {
  let remote: Rock[];
  let api: Api;
  let shelf: Map<string, string>;
  let now: Date;
  const open = () =>
    createStore(
      api,
      createKeeper(() => ({
        getItem: (key) => shelf.get(key) ?? null,
        setItem: (key, value) => void shelf.set(key, value),
        removeItem: (key) => void shelf.delete(key),
      })),
      () => now.getTime(),
    );
  const fail = (error: Error) => () => Promise.reject(error);

  beforeEach(() => {
    now = NOW;
    shelf = new Map();
    remote = [stored(0), stored(1)];
    api = {
      loadRocks: async () => [...remote],
      addRock: async (rock) => {
        const added = { ...rock, slot: remote.length, version: 1 };
        remote.push(added);
        return { rock: added };
      },
      editRock: async ({ id, version }, content) => {
        const now = remote.find((rock) => rock.id === id);
        if (!now) return { conflict: 'undone' };
        if (now.version !== version) return { conflict: 'outdated', rock: now };
        const { date, outline, line, size, colour, note } = content;
        Object.assign(now, { date, outline, line, size, colour, note, version: version + 1 });
        return { rock: { ...now } };
      },
      undoRock: async ({ id }) => {
        remote = remote.filter((rock) => rock.id !== id);
        return 'undone';
      },
      logOut: async () => {},
    };
  });

  it('asks for a login, and has no rocks before it', async () => {
    api.loadRocks = fail(new LoggedOut());
    const store = open();
    expect(await store.load()).toBe(false);
    expect([store.phase, store.rocks]).toEqual(['login', []]);
  });

  it('does not take an unreachable sky for an empty one', async () => {
    api.loadRocks = fail(new TypeError('network'));
    const store = open();
    expect(await store.load()).toBe(true);
    expect([store.phase, store.rocks]).toEqual(['offline', null]);
  });

  it('keeps showing the sky when loading it again fails', async () => {
    const store = open();
    await store.load();
    api.loadRocks = fail(new TypeError('network'));
    await store.load();
    expect([store.phase, store.rocks?.length]).toEqual(['in', 2]);
  });

  it('saves a rock and then has nothing unsaved', async () => {
    const store = open();
    await store.load();
    expect(await store.save(draft())).toMatchObject({ outcome: 'saved', rock: { slot: 2 } });
    expect([store.rocks?.length, store.waiting, shelf.size]).toEqual([3, null, 0]);
  });

  it('also shows what another device added before', async () => {
    const store = open();
    await store.load();
    remote.push(stored(2));
    await store.save(draft());
    expect(store.rocks?.map(({ slot }) => slot)).toEqual([0, 1, 2, 3]);
  });

  it('keeps a rock that could not be saved, with its date, over a restart', async () => {
    const store = open();
    await store.load();
    api.addRock = fail(new TypeError('network'));
    const { rock } = draft({ note: 'Socks' });
    const kept = { rock, own: true, tried: true };
    expect(await store.save({ ...kept, tried: false })).toEqual({ outcome: 'offline', kept });
    now = new Date(2027, 0, 9, 22);
    const later = open();
    expect(later.waiting).toBeNull();
    await later.load();
    expect(later.waiting).toEqual(kept);
  });

  it('shows an unsaved rock only after the login', async () => {
    const store = open();
    await store.load();
    api.addRock = fail(new LoggedOut());
    const { rock } = draft();
    expect(await store.save({ rock, own: true, tried: false })).toEqual({ outcome: 'logged out' });
    expect([store.phase, store.rocks, store.waiting]).toEqual(['login', [], null]);
    await store.load();
    expect(store.waiting?.rock).toEqual(rock);
  });

  it('notices on every loading that a rock arrived although the answer got lost', async () => {
    const store = open();
    await store.load();
    const add = api.addRock;
    api.addRock = async (rock) => {
      await add(rock);
      throw new TypeError('network');
    };
    await store.save(draft());
    expect(store.waiting).not.toBeNull();
    await store.load();
    expect([store.waiting, store.rocks?.length]).toEqual([null, 3]);
  });

  it('keeps the unsaved rock when the day has another one, and shows that one', async () => {
    const store = open();
    await store.load();
    const other = stored(2, { date: '2027-01-02' });
    remote.push(other);
    api.addRock = async () => ({ conflict: 'date taken', rock: other });
    const { rock } = draft({ note: 'Mine' });
    const kept = { rock, own: true, tried: true };
    expect(await store.save(kept)).toEqual({ outcome: 'taken', rock: other, kept });
    expect(store.waiting?.rock).toEqual(rock);
    expect(store.rocks).toContainEqual(other);
  });

  it('saves changes that were made after an attempt whose answer got lost', async () => {
    const store = open();
    await store.load();
    const add = api.addRock;
    api.addRock = async (rock) => {
      await add(rock);
      throw new TypeError('network');
    };
    const { rock } = draft();
    await store.save({ rock, own: true, tried: false });
    store.keep({ rock: { ...rock, note: 'Later' }, own: true, tried: true });
    await store.load();
    expect(store.waiting?.rock.note).toBe('Later');
    // The server answers a repeated request with the rock as it is there.
    api.addRock = async () => ({ rock: { ...remote.at(-1)! } });
    expect(await store.save(store.waiting!)).toMatchObject({ outcome: 'saved' });
    expect([remote.length, remote.at(-1)?.note]).toEqual([3, 'Later']);
    expect([store.waiting, store.rocks?.at(-1)?.note]).toEqual([null, 'Later']);
  });

  it('asks when such a rock was changed on another device too', async () => {
    const store = open();
    await store.load();
    const edited = stored(2, { date: '2027-01-02', version: 2, note: 'Tablet' });
    remote.push(edited);
    api.addRock = async () => ({ rock: edited });
    const mine = { ...draft({ note: 'Phone' }, true), tried: true };
    expect(await store.save(mine)).toEqual({ outcome: 'taken', rock: edited, kept: mine });
    expect(remote.at(-1)?.note).toBe('Tablet');
  });

  it('notices that another device freed the slot that a new rock gets', async () => {
    const store = open();
    await store.load();
    remote.pop();
    await store.save(draft());
    expect(store.rocks?.map(({ slot }) => slot)).toEqual([0, 1]);
  });

  it('puts the chosen content into the stored rock, which keeps its slot and date', async () => {
    const other = stored(0, { date: '2027-01-02', note: 'Theirs' });
    remote = [other, stored(1)];
    const store = open();
    await store.load();
    const mine = store.keep(draft({ note: 'Mine' }, true));
    expect(await store.replace(other, mine)).toMatchObject({ outcome: 'saved' });
    expect(store.rocks).toHaveLength(2);
    expect(store.rocks?.[0]).toMatchObject({
      id: other.id,
      slot: 0,
      date: '2027-01-02',
      note: 'Mine',
    });
    expect(store.waiting).toBeNull();
  });

  it('asks again when the stored rock changed while choosing', async () => {
    const other = stored(0, { date: '2027-01-02' });
    remote = [{ ...other, version: 2, note: 'Newer' }];
    const store = open();
    await store.load();
    const mine = store.keep(draft({ note: 'Mine' }, true));
    expect(await store.replace(other, mine)).toMatchObject({
      outcome: 'taken',
      rock: { note: 'Newer' },
    });
    expect(store.waiting?.rock.note).toBe('Mine');
  });

  it('gives a rock that was undone elsewhere a new ID, but not another date', async () => {
    const store = open();
    await store.load();
    api.addRock = async () => ({ conflict: 'undone' });
    const { rock } = draft({ date: '2027-01-01' });
    expect(await store.save({ rock, own: false, tried: true })).toMatchObject({
      outcome: 'undone',
    });
    expect(store.waiting).toMatchObject({ rock: { date: '2027-01-01' }, tried: true });
    expect(store.waiting?.rock.id).not.toBe(rock.id);
  });

  it('tells a refusal from a lost connection, and lets the date be chosen anew', async () => {
    const store = open();
    await store.load();
    api.addRock = fail(new Refused('invalid date'));
    expect(await store.save(draft({}, true))).toMatchObject({ outcome: 'refused' });
    expect(store.waiting?.tried).toBe(false);
    // Correcting the clock moves the device to another day.
    now = new Date(2026, 11, 30, 22);
    await store.load();
    expect(store.waiting?.own).toBe(true);
  });

  it('keeps an undone rock on the device', async () => {
    const store = open();
    await store.load();
    const { rock } = (await store.save(draft({ note: 'Socks' }, true))) as { rock: Rock };
    expect(await store.undo(rock)).toMatchObject({ rock: { note: 'Socks' } });
    expect(store.rocks).toHaveLength(2);
    expect(store.waiting).toMatchObject({ rock: { note: 'Socks' }, own: true, tried: false });
    expect(store.waiting?.rock.id).not.toBe(rock.id);
    expect(store.waiting?.rock).not.toHaveProperty('slot');
    expect(shelf.size).toBe(1);
  });

  it('does not lose an undone rock when the answer gets lost', async () => {
    const store = open();
    await store.load();
    const { rock } = (await store.save(draft({ note: 'Socks' }, true))) as { rock: Rock };
    const undo = api.undoRock;
    api.undoRock = async (gone) => {
      await undo(gone);
      throw new TypeError('network');
    };
    expect(await store.undo(rock)).toBe('offline');
    await store.load();
    expect(store.rocks).toHaveLength(2);
    expect(store.waiting?.rock.note).toBe('Socks');
  });

  it('keeps such a rock also when it only notices on another day', async () => {
    const store = open();
    await store.load();
    const { rock } = (await store.save(draft({ note: 'Socks' }, true))) as { rock: Rock };
    const undo = api.undoRock;
    api.undoRock = async (gone) => {
      await undo(gone);
      throw new TypeError('network');
    };
    await store.undo(rock);
    // Trying again fails as well, because the session has ended.
    api.undoRock = fail(new LoggedOut());
    expect(await store.undo(rock)).toBe('logged out');
    now = new Date(2027, 0, 3, 22);
    await store.load();
    await store.load();
    expect(store.waiting?.rock.note).toBe('Socks');
  });

  it('does not ask to choose between two rocks that are the same', async () => {
    const other = stored(0, { date: '2027-01-02', note: 'Theirs' });
    remote = [other];
    const store = open();
    await store.load();
    const mine = store.keep(draft({ note: 'Mine' }, true));
    const edit = api.editRock;
    api.editRock = async (rock, content) => {
      await edit(rock, content);
      throw new TypeError('network');
    };
    expect(await store.replace(other, mine)).toMatchObject({ outcome: 'offline' });
    await store.load();
    expect([store.hasUnsaved, store.rocks?.[0]?.note]).toEqual([false, 'Mine']);
  });

  it('keeps no second copy when an undo did not get through', async () => {
    const store = open();
    await store.load();
    const { rock } = (await store.save(draft({ note: 'Socks' }, true))) as { rock: Rock };
    api.undoRock = fail(new TypeError('network'));
    await store.undo(rock);
    expect(store.waiting).toBeNull();
    await store.undo(rock);
    expect(JSON.parse([...shelf.values()][0]!)).toHaveLength(1);
    await store.load();
    expect([store.rocks?.length, store.hasUnsaved]).toEqual([3, false]);
  });

  describe('changing a stored rock', () => {
    const changed = (rock: Rock, note = 'Changed'): Unsaved => {
      return { rock: { ...rock, note }, own: true, tried: false, edits: rock.version };
    };

    it('keeps its slot and date, and leaves nothing behind', async () => {
      const store = open();
      await store.load();
      const [first] = store.rocks!;
      expect(await store.save(store.keep(changed(first!)))).toMatchObject({
        outcome: 'saved',
        rock: { id: first!.id, slot: 0, date: first!.date, note: 'Changed', version: 2 },
      });
      expect([store.rocks?.[0]?.note, store.hasUnsaved]).toEqual(['Changed', false]);
    });

    it('asks the server nothing when nothing was changed', async () => {
      const store = open();
      await store.load();
      const [first] = store.rocks!;
      api.editRock = fail(new Error('asked'));
      expect(await store.save(changed(first!, first!.note))).toMatchObject({ outcome: 'saved' });
    });

    it('is kept with its rock when saving fails, and not offered as a new day', async () => {
      const store = open();
      await store.load();
      const [first] = store.rocks!;
      const edit = api.editRock;
      api.editRock = fail(new TypeError('network'));
      expect(await store.save(changed(first!))).toMatchObject({ outcome: 'offline' });
      now = new Date(2027, 0, 9, 22);
      const later = open();
      await later.load();
      expect(later.waiting).toBeNull();
      expect(later.editOf(first!.id)?.rock.note).toBe('Changed');
      api.editRock = edit;
      expect(await later.save(later.editOf(first!.id)!)).toMatchObject({ outcome: 'saved' });
      expect(later.editOf(first!.id)).toBeNull();
    });

    it('lets the owner choose when the rock was changed elsewhere', async () => {
      const store = open();
      await store.load();
      const [first] = store.rocks!;
      remote[0] = { ...first!, version: 2, note: 'Tablet' };
      const result = await store.save(changed(first!));
      expect(result).toMatchObject({ outcome: 'taken', rock: { note: 'Tablet', version: 2 } });
      if (result.outcome !== 'taken') return;
      expect(await store.replace(result.rock, result.kept)).toMatchObject({ outcome: 'saved' });
      expect([store.rocks?.[0]?.note, store.hasUnsaved]).toEqual(['Changed', false]);
    });

    it('leaves one new rock when the stored one is undone while choosing', async () => {
      const store = open();
      await store.load();
      const last = store.rocks!.at(-1)!;
      const kept = store.keep(changed(last));
      remote.pop();
      const result = await store.replace(last, kept);
      expect(result).toMatchObject({ outcome: 'undone', kept: { rock: { note: 'Changed' } } });
      if (result.outcome !== 'undone') return;
      expect([result.kept.edits, result.kept.rock.id === last.id]).toEqual([undefined, false]);
      expect(JSON.parse([...shelf.values()][0]!)).toHaveLength(1);
      expect(await store.save(result.kept)).toMatchObject({ outcome: 'saved' });
      expect(store.hasUnsaved).toBe(false);
    });

    it('knows of a changed copy that is left from adding the rock', async () => {
      const store = open();
      await store.load();
      const [first] = store.rocks!;
      store.keep({ rock: { ...first!, note: 'Copy' }, own: true, tried: true });
      await store.load();
      expect(store.copyOf(first!.id)?.rock.note).toBe('Copy');
      expect(store.editOf(first!.id)).toBeNull();
    });

    it('becomes a new rock of the same day when the stored one is gone', async () => {
      const store = open();
      await store.load();
      const last = store.rocks!.at(-1)!;
      remote.pop();
      const result = await store.save(changed(last));
      expect(result).toMatchObject({ outcome: 'undone', kept: { rock: { date: last.date } } });
      expect(store.rocks).toHaveLength(1);
      expect(store.waiting?.rock).toMatchObject({ date: last.date, note: 'Changed' });
      expect(store.waiting?.rock.id).not.toBe(last.id);
      expect(await store.save(store.waiting!)).toMatchObject({ outcome: 'saved' });
    });
  });

  it('keeps several unsaved rocks, and offers the oldest first', async () => {
    const store = open();
    await store.load();
    const { rock } = (await store.save(draft({ note: 'Today' }, true))) as { rock: Rock };
    const add = api.addRock;
    api.addRock = fail(new TypeError('network'));
    await store.save(draft({ date: '2027-01-01', note: 'Yesterday' }, true));
    await store.undo(rock);
    expect(store.waiting?.rock.note).toBe('Yesterday');
    api.addRock = add;
    await store.save(store.waiting!);
    expect(store.waiting?.rock.note).toBe('Today');
  });

  it('leaves the unsaved rock of another window alone', async () => {
    const [a, b] = [open(), open()];
    await a.load();
    await b.load();
    const add = api.addRock;
    api.addRock = fail(new TypeError('network'));
    await a.save(draft({ note: 'A' }, true));
    api.addRock = add;
    await b.save(draft({ date: '2027-01-01' }));
    const later = open();
    await later.load();
    expect(later.waiting?.rock.note).toBe('A');
  });

  it('keeps an unsaved rock until the page is closed when the browser stores nothing', async () => {
    const blocked = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    const store = createStore(api, createKeeper(blocked), () => now.getTime());
    await store.load();
    api.addRock = fail(new LoggedOut());
    await store.save(draft({ note: 'Socks' }, true));
    await store.load();
    expect(store.waiting?.rock.note).toBe('Socks');
  });

  it('does not let an older loading win over a newer one', async () => {
    const store = open();
    await store.load();
    const answers: ((rocks: Rock[]) => void)[] = [];
    api.loadRocks = () => new Promise((resolve) => answers.push(resolve));
    const [first, second] = [store.load(), store.load()];
    answers[1]!([...remote, stored(2)]);
    await second;
    answers[0]!([...remote]);
    await first;
    expect(store.rocks).toHaveLength(3);
  });

  it('forgets a rock that nobody tried to save when its day is over', async () => {
    const store = open();
    await store.load();
    store.keep(draft({}, true));
    now = new Date(2027, 0, 3, 3, 59);
    await store.load();
    expect(store.waiting).not.toBeNull();
    now = new Date(2027, 0, 3, 4);
    await store.load();
    expect(store.waiting).toBeNull();
  });

  it('does not let a slow answer bring back what was changed since', async () => {
    const store = open();
    await store.load();
    let answer: (rocks: Rock[]) => void = () => {};
    api.loadRocks = () => new Promise((resolve) => (answer = resolve));
    const old = [...remote];
    const loading = store.load();
    await store.save(draft());
    answer(old);
    await loading;
    expect(store.rocks).toHaveLength(3);
  });

  it('does not show the sky again after logging out', async () => {
    const store = open();
    await store.load();
    let answer: (rocks: Rock[]) => void = () => {};
    api.loadRocks = () => new Promise((resolve) => (answer = resolve));
    const loading = store.load();
    store.keep(draft({}, true));
    expect(await store.logOut()).toBe(true);
    answer(remote);
    expect(await loading).toBe(false);
    expect([store.phase, store.rocks, shelf.size]).toEqual(['login', [], 0]);
  });

  it('stays logged in, with the unsaved rock, when logging out fails', async () => {
    const store = open();
    await store.load();
    store.keep(draft({}, true));
    api.logOut = fail(new TypeError('network'));
    expect(await store.logOut()).toBe(false);
    expect([store.phase, store.waiting !== null]).toEqual(['in', true]);
  });
});
