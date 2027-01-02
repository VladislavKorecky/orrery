import { beforeEach, describe, expect, it } from 'vitest';
import type { NewRock, Rock } from '../shared/rock.ts';
import { LoggedOut, Refused } from './api.ts';
import { type Api, createStore, newId } from './store.svelte.ts';
import { createKeeper } from './unsaved.ts';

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
    expect(await store.save(fresh(), false)).toMatchObject({ outcome: 'saved', rock: { slot: 2 } });
    expect([store.rocks?.length, store.unsaved, shelf.size]).toEqual([3, null, 0]);
  });

  it('also shows what another device added before', async () => {
    const store = open();
    await store.load();
    remote.push(stored(2));
    await store.save(fresh(), false);
    expect(store.rocks?.map(({ slot }) => slot)).toEqual([0, 1, 2, 3]);
  });

  it('keeps a rock that could not be saved, with its date, over a restart', async () => {
    const store = open();
    await store.load();
    api.addRock = fail(new TypeError('network'));
    const rock = fresh({ note: 'Socks' });
    expect(await store.save(rock, true)).toEqual({ outcome: 'offline' });
    now = new Date(2027, 0, 9, 22);
    const later = open();
    expect(later.unsaved).toBeNull();
    await later.load();
    expect(later.unsaved).toEqual({ rock, own: true, tried: true });
  });

  it('shows an unsaved rock only after the login', async () => {
    const store = open();
    await store.load();
    api.addRock = fail(new LoggedOut());
    const rock = fresh();
    expect(await store.save(rock, true)).toEqual({ outcome: 'logged out' });
    expect([store.phase, store.rocks, store.unsaved]).toEqual(['login', [], null]);
    await store.load();
    expect(store.unsaved?.rock).toEqual(rock);
  });

  it('notices on every loading that a rock arrived although the answer got lost', async () => {
    const store = open();
    await store.load();
    const add = api.addRock;
    api.addRock = async (rock) => {
      await add(rock);
      throw new TypeError('network');
    };
    await store.save(fresh(), false);
    expect(store.unsaved).not.toBeNull();
    await store.load();
    expect([store.unsaved, store.rocks?.length]).toEqual([null, 3]);
  });

  it('keeps the unsaved rock when the day has another one, and shows that one', async () => {
    const store = open();
    await store.load();
    const other = stored(2, { date: '2027-01-02' });
    remote.push(other);
    api.addRock = async () => ({ conflict: 'date taken', rock: other });
    const rock = fresh({ note: 'Mine' });
    expect(await store.save(rock, true)).toEqual({ outcome: 'taken', rock: other });
    expect(store.unsaved?.rock).toEqual(rock);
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
    const rock = fresh();
    await store.save(rock, true);
    store.keep({ ...rock, note: 'Later' }, true);
    expect(store.unsaved?.tried).toBe(true);
    await store.load();
    expect(store.unsaved?.rock.note).toBe('Later');
    // The server answers a repeated request with the rock as it is there.
    api.addRock = async () => ({ rock: { ...remote.at(-1)! } });
    expect(await store.save(store.unsaved!.rock, true)).toMatchObject({ outcome: 'saved' });
    expect([remote.length, remote.at(-1)?.note]).toEqual([3, 'Later']);
    expect([store.unsaved, store.rocks?.at(-1)?.note]).toEqual([null, 'Later']);
  });

  it('puts the chosen content into the stored rock, which keeps its slot and date', async () => {
    const other = stored(0, { date: '2027-01-02', note: 'Theirs' });
    remote = [other, stored(1)];
    const store = open();
    await store.load();
    store.keep(fresh({ date: '2027-01-01', note: 'Mine' }), true);
    expect(await store.replace(other)).toMatchObject({ outcome: 'saved' });
    expect(store.rocks).toHaveLength(2);
    expect(store.rocks?.[0]).toMatchObject({
      id: other.id,
      slot: 0,
      date: '2027-01-02',
      note: 'Mine',
    });
    expect(store.unsaved).toBeNull();
  });

  it('asks again when the stored rock changed while choosing', async () => {
    const other = stored(0, { date: '2027-01-02' });
    remote = [{ ...other, version: 2, note: 'Newer' }];
    const store = open();
    await store.load();
    store.keep(fresh({ note: 'Mine' }), true);
    expect(await store.replace(other)).toMatchObject({ outcome: 'taken', rock: { note: 'Newer' } });
    expect(store.unsaved?.rock.note).toBe('Mine');
  });

  it('gives a rock that was undone elsewhere a new ID, but not another date', async () => {
    const store = open();
    await store.load();
    api.addRock = async () => ({ conflict: 'undone' });
    const rock = fresh({ date: '2027-01-01' });
    expect(await store.save(rock, false)).toEqual({ outcome: 'undone' });
    expect(store.unsaved).toMatchObject({ rock: { date: '2027-01-01' }, tried: true });
    expect(store.unsaved?.rock.id).not.toBe(rock.id);
  });

  it('tells a refusal from a lost connection, and lets the date be chosen anew', async () => {
    const store = open();
    await store.load();
    api.addRock = fail(new Refused('invalid date'));
    expect(await store.save(fresh(), true)).toEqual({ outcome: 'refused' });
    expect(store.unsaved?.tried).toBe(false);
  });

  it('keeps an undone rock on the device', async () => {
    const store = open();
    await store.load();
    const { rock } = (await store.save(fresh({ note: 'Socks' }), true)) as { rock: Rock };
    expect(await store.undo(rock)).toBe('undone');
    expect(store.rocks).toHaveLength(2);
    expect(store.unsaved).toMatchObject({ rock: { note: 'Socks' }, own: true, tried: false });
    expect(store.unsaved?.rock.id).not.toBe(rock.id);
    expect(store.unsaved?.rock).not.toHaveProperty('slot');
    expect(shelf.size).toBe(1);
  });

  it('forgets a rock that nobody tried to save when its day is over', async () => {
    const store = open();
    await store.load();
    store.keep(fresh(), true);
    now = new Date(2027, 0, 3, 3, 59);
    await store.load();
    expect(store.unsaved).not.toBeNull();
    now = new Date(2027, 0, 3, 4);
    await store.load();
    expect(store.unsaved).toBeNull();
  });

  it('does not let a slow answer bring back what was changed since', async () => {
    const store = open();
    await store.load();
    let answer: (rocks: Rock[]) => void = () => {};
    api.loadRocks = () => new Promise((resolve) => (answer = resolve));
    const old = [...remote];
    const loading = store.load();
    await store.save(fresh(), false);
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
    store.keep(fresh(), true);
    expect(await store.logOut()).toBe(true);
    answer(remote);
    expect(await loading).toBe(false);
    expect([store.phase, store.rocks, shelf.size]).toEqual(['login', [], 0]);
  });

  it('stays logged in, with the unsaved rock, when logging out fails', async () => {
    const store = open();
    await store.load();
    store.keep(fresh(), true);
    api.logOut = fail(new TypeError('network'));
    expect(await store.logOut()).toBe(false);
    expect([store.phase, store.unsaved !== null]).toEqual(['in', true]);
  });
});
