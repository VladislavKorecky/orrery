import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { NewRock, Rock, RockContent } from '../shared/rock.ts';
import { createRocksApi } from './rocks-api.ts';
import { openDatabase } from './database.ts';
import { createRocks } from './rocks.ts';

const HOUR = 60 * 60 * 1000;
const EVENING = Date.parse('2027-01-31T21:00:00Z');
const FOUR_IN_THE_MORNING = Date.parse('2027-02-01T03:00:00Z');

const content = (change: Partial<RockContent> = {}): RockContent => ({
  date: '2027-01-02',
  outline: [
    [1, 0],
    [-0.5, 0.8],
    [-0.5, -0.8],
  ],
  line: null,
  size: 0.1,
  colour: 3,
  note: '',
  ...change,
});
const newRock = (n: number, change: Partial<NewRock> = {}): NewRock => ({
  ...content({ date: `2027-01-${String(n).padStart(2, '0')}` }),
  id: `rock-number-${String(n).padStart(6, '0')}`,
  undoUntil: FOUR_IN_THE_MORNING,
  ...change,
});

describe('rocks', () => {
  let now: number;
  let app: ReturnType<typeof createRocksApi>;
  beforeEach(() => {
    now = EVENING;
    app = createRocksApi(createRocks(openDatabase(':memory:'), () => now));
  });

  const send = (method: string, path: string, body?: unknown) =>
    app.request(path || '/', {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const add = (rock: NewRock) => send('POST', '', rock);
  const edit = (id: string, version: number, change: Partial<RockContent>) =>
    send('PUT', `/${id}`, { ...content(), ...change, version });
  const undo = (id: string, version = 1) => send('DELETE', `/${id}?version=${version}`);
  const list = async () => ((await (await send('GET', '')).json()) as { rocks: Rock[] }).rocks;

  it('start out empty', async () => {
    expect(await list()).toEqual([]);
  });

  it('are kept with everything that belongs to them', async () => {
    const rock = newRock(2, {
      line: [
        [0.1, 0.2],
        [0.3, 0.4],
      ],
      size: 0.75,
      note: 'Tři kliky v ponožkách.',
    });
    const response = await add(rock);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ rock: { ...rock, slot: 0, version: 1 } });
    expect(await list()).toEqual([{ ...rock, slot: 0, version: 1 }]);
  });

  it('take the next free slot in the order of adding, not of their dates', async () => {
    for (const n of [5, 2, 9]) await add(newRock(n));
    expect((await list()).map((rock) => [rock.date, rock.slot])).toEqual([
      ['2027-01-05', 0],
      ['2027-01-02', 1],
      ['2027-01-09', 2],
    ]);
  });

  it('are added once when the request is repeated', async () => {
    await add(newRock(2));
    const again = await add(newRock(2));
    expect(again.status).toBe(200);
    expect(await list()).toHaveLength(1);
  });

  it('keep later edits when the add is repeated', async () => {
    await add(newRock(2));
    await edit(newRock(2).id, 1, { note: 'Later' });
    const again = (await (await add(newRock(2))).json()) as { rock: Rock };
    expect(again.rock.note).toBe('Later');
  });

  it('report a taken date together with the rock that has it', async () => {
    await add(newRock(2));
    const response = await add(newRock(3, { date: '2027-01-02' }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: 'date taken',
      rock: { id: newRock(2).id },
    });
    expect(await list()).toHaveLength(1);
  });

  it('get one rock per date and no holes from simultaneous requests', async () => {
    const same = Array.from({ length: 10 }, (_, n) => newRock(n + 1, { date: '2027-01-15' }));
    const different = Array.from({ length: 10 }, (_, n) => newRock(n + 16));
    const responses = await Promise.all([...same, ...different].map(add));
    expect(responses.filter((r) => r.status === 201)).toHaveLength(11);
    expect((await list()).map((rock) => rock.slot)).toEqual([...Array(11).keys()]);
  });

  it('can be edited, which keeps the slot and raises the version', async () => {
    await add(newRock(1));
    await add(newRock(2));
    const response = await edit(newRock(1).id, 1, { date: '2026-12-24', size: 1, note: 'Snow' });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      rock: { date: '2026-12-24', size: 1, note: 'Snow', slot: 0, version: 2 },
    });
  });

  it('report an edit of an outdated version and keep the newer one', async () => {
    await add(newRock(2));
    await edit(newRock(2).id, 1, { note: 'From the phone' });
    const response = await edit(newRock(2).id, 1, { note: 'From the computer' });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: 'outdated',
      rock: { note: 'From the phone', version: 2 },
    });
  });

  it('accept the same edit twice, in case the first answer got lost', async () => {
    await add(newRock(2));
    await edit(newRock(2).id, 1, { note: 'Once' });
    const again = await edit(newRock(2).id, 1, { note: 'Once' });
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ rock: { version: 2 } });
  });

  it('cannot move to a taken date', async () => {
    await add(newRock(1));
    await add(newRock(2));
    const response = await edit(newRock(1).id, 1, { date: '2027-01-02' });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'date taken' });
  });

  it('can be undone, which frees the date and the slot', async () => {
    await add(newRock(1));
    await add(newRock(2));
    expect((await undo(newRock(2).id)).status).toBe(204);
    await add(newRock(3, { date: '2027-01-02' }));
    expect((await list()).map((rock) => [rock.id, rock.slot])).toEqual([
      [newRock(1).id, 0],
      [newRock(3).id, 1],
    ]);
  });

  it('do not come back when the add arrives again after an undo', async () => {
    await add(newRock(2));
    await undo(newRock(2).id);
    const late = await add(newRock(2));
    expect(late.status).toBe(409);
    expect(await late.json()).toEqual({ error: 'undone' });
    expect(await list()).toEqual([]);
  });

  it('accept the same undo twice', async () => {
    await add(newRock(2));
    await undo(newRock(2).id);
    expect((await undo(newRock(2).id)).status).toBe(204);
  });

  it('can be undone after an edit, but only with the version that is stored', async () => {
    await add(newRock(2));
    await edit(newRock(2).id, 1, { note: 'Changed' });
    expect((await undo(newRock(2).id, 1)).status).toBe(409);
    expect((await undo(newRock(2).id, 2)).status).toBe(204);
  });

  it('can be undone until 03:59:59 and not from 04:00', async () => {
    await add(newRock(2));
    now = FOUR_IN_THE_MORNING;
    const late = await undo(newRock(2).id);
    expect(late.status).toBe(409);
    expect(await late.json()).toMatchObject({ error: 'too late' });
    now = FOUR_IN_THE_MORNING - 1;
    expect((await undo(newRock(2).id)).status).toBe(204);
  });

  it('cannot be undone once another rock is added', async () => {
    await add(newRock(1));
    await add(newRock(2));
    const response = await undo(newRock(1).id);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'not the newest' });
  });

  it('cannot be undone for longer than a day, whatever the device says', async () => {
    await add(newRock(2, { undoUntil: EVENING + 1000 * HOUR }));
    now = EVENING + 25 * HOUR;
    expect((await undo(newRock(2).id)).status).toBe(409);
  });

  it('that do not exist cannot be edited or undone', async () => {
    expect((await edit('rock-that-is-nowhere', 1, {})).status).toBe(409);
    expect((await undo('rock-that-is-nowhere')).status).toBe(409);
  });

  it.each([
    ['date', { date: '2027-02-30' }],
    ['outline', { outline: [[0, 0]] }],
    ['outline', { outline: [[0, 0], [0, 0], [0, 0]] }], // prettier-ignore
    ['outline', { outline: [[1, 1], [-1, 1], [-1, -1], [1, -1]] }], // prettier-ignore
    ['outline', { outline: [[2, 0], [0, 1], [1, 1]] }], // prettier-ignore
    ['outline', { outline: [['1', 0], [0, 1], [1, 1]] }], // prettier-ignore
    ['line', { line: 'zigzag' }],
    ['size', { size: 1.1 }],
    ['size', { size: null }],
    ['colour', { colour: 8 }],
    ['colour', { colour: 1.5 }],
    ['note', { note: 'x'.repeat(10_001) }],
    ['id', { id: 'short' }],
    ['undoUntil', { undoUntil: 'tomorrow' }],
  ])('with an invalid %s are refused', async (field, change) => {
    const response = await send('POST', '', { ...newRock(2), ...change });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: `invalid ${field}` });
  });

  it('can have the date of the time zone that is farthest ahead, but none after it', async () => {
    now = Date.parse('2027-01-31T09:59:00Z');
    expect((await add(newRock(1, { date: '2027-02-01' }))).status).toBe(400);
    now = Date.parse('2027-01-31T10:00:00Z');
    expect((await add(newRock(1, { date: '2027-02-01' }))).status).toBe(201);
    expect((await edit(newRock(1).id, 1, { date: '2027-02-02' })).status).toBe(400);
  });

  it('accept an edit twice even if its note ends in half an emoji', async () => {
    await add(newRock(2));
    await edit(newRock(2).id, 1, { note: 'x\ud83d' });
    expect((await edit(newRock(2).id, 1, { note: 'x\ud83d' })).status).toBe(200);
  });

  it('refuse requests that are not JSON objects', async () => {
    const headers = { 'content-type': 'application/json' };
    expect((await app.request('/', { method: 'POST', headers, body: 'rock' })).status).toBe(400);
    const undeclared = await app.request('/', { method: 'POST', body: JSON.stringify(newRock(2)) });
    expect(undeclared.status).toBe(400);
  });

  it('keep the date of the device when the server is in another time zone', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'Pacific/Kiritimati';
    try {
      await add(newRock(2));
      expect((await list())[0]?.date).toBe('2027-01-02');
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
});

describe('the database file', () => {
  const folder = mkdtempSync(join(tmpdir(), 'orrery-'));
  const path = join(folder, 'inner', 'orrery.db');
  afterEach(() => rmSync(folder, { recursive: true }));

  it('keeps rocks across restarts and serves two connections at once', () => {
    const first = openDatabase(path);
    createRocks(first).add(newRock(1));
    const second = openDatabase(path);
    createRocks(second).add(newRock(2));
    expect(createRocks(first).list()).toHaveLength(2);
    first.close();
    second.close();
    const third = openDatabase(path);
    expect(createRocks(third).list()).toHaveLength(2);
    third.close();
  });
});
