import { beforeEach, describe, expect, it } from 'vitest';
import { createAccess, readPassword } from './access.ts';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import { createRocks } from './rocks.ts';

const PASSWORD = 'one push-up';
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const YEAR = 365 * DAY;

describe('access', () => {
  let now: number;
  let database: ReturnType<typeof openDatabase>;
  let app: ReturnType<typeof createApp>;
  const start = (password: string) =>
    createApp({
      pages: '.',
      rocks: createRocks(database),
      access: createAccess(database, password, () => now),
    });
  beforeEach(() => {
    now = Date.parse('2027-01-02T21:00:00Z');
    database = openDatabase(':memory:');
    app = start(PASSWORD);
  });

  const logIn = (password: unknown, headers = {}) =>
    app.request('/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ password }),
    });
  const cookieOf = (response: Response) => response.headers.get('set-cookie')?.split(';')[0] ?? '';
  const rocks = (cookie: string) => app.request('/api/rocks', { headers: { cookie } });

  it.each([
    ['GET', '/api/rocks'],
    ['POST', '/api/rocks'],
    ['PUT', '/api/rocks/rock-number-000001'],
    ['DELETE', '/api/rocks/rock-number-000001?version=1'],
    ['GET', '/api/anything-else'],
  ])('is refused without a session: %s %s', async (method, path) => {
    for (const cookie of ['', 'orrery-session=', 'orrery-session=guess'])
      expect((await app.request(path, { method, headers: { cookie } })).status).toBe(401);
  });

  it('is given for the password', async () => {
    const response = await logIn(PASSWORD);
    expect(response.status).toBe(204);
    const answer = await rocks(cookieOf(response));
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
  });

  it.each(['', 'one push-up ', 'One push-up'])('is refused for "%s"', async (password) => {
    const response = await logIn(password);
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('keeps the session away from scripts and other websites', async () => {
    const plain = (await logIn(PASSWORD)).headers.get('set-cookie');
    expect(plain).toContain('HttpOnly');
    expect(plain).toContain('SameSite=Strict');
    expect(plain).not.toContain('Secure');
    for (const proto of ['https', 'https, http']) {
      const proxied = await logIn(PASSWORD, { 'x-forwarded-proto': proto });
      expect(proxied.headers.get('set-cookie')).toContain('Secure');
    }
  });

  it('does not take a login that is not declared as JSON', async () => {
    expect((await logIn(PASSWORD, { 'content-type': 'text/plain' })).status).toBe(400);
  });

  it('lasts a year', async () => {
    const response = await logIn(PASSWORD);
    expect(response.headers.get('set-cookie')).toContain(`Max-Age=${YEAR / 1000}`);
    now += YEAR - 1;
    expect((await rocks(cookieOf(response))).status).toBe(200);
  });

  it('ends after a year without a visit', async () => {
    const cookie = cookieOf(await logIn(PASSWORD));
    now += YEAR;
    expect((await rocks(cookie)).status).toBe(401);
  });

  it('renews with every visit', async () => {
    const cookie = cookieOf(await logIn(PASSWORD));
    for (let month = 0; month < 30; month++) {
      now += 30 * DAY;
      const visit = await rocks(cookie);
      expect(visit.status).toBe(200);
      expect(cookieOf(visit)).toBe(cookie);
    }
  });

  it('ends with logging out', async () => {
    const cookie = cookieOf(await logIn(PASSWORD));
    const other = cookieOf(await logIn(PASSWORD));
    await app.request('/api/session', { method: 'DELETE', headers: { cookie } });
    expect((await rocks(cookie)).status).toBe(401);
    expect((await rocks(other)).status).toBe(200);
  });

  it('survives a restart, but not a new password', async () => {
    const cookie = cookieOf(await logIn(PASSWORD));
    app = start(PASSWORD);
    expect((await rocks(cookie)).status).toBe(200);
    app = start('two push-ups');
    expect((await rocks(cookie)).status).toBe(401);
  });

  it('limits failed attempts, also simultaneous ones, and then lets one through every minute', async () => {
    const tries = await Promise.all(Array.from({ length: 30 }, () => logIn('guess')));
    expect(tries.filter((r) => r.status === 401)).toHaveLength(10);
    const blocked = await logIn(PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    now += MINUTE;
    expect((await logIn('guess')).status).toBe(401);
    expect((await logIn('guess')).status).toBe(429);
    now += MINUTE;
    expect((await logIn(PASSWORD)).status).toBe(204);
  });

  it('forgets failed attempts after the right password', async () => {
    for (let i = 0; i < 9; i++) await logIn('guess');
    await logIn(PASSWORD);
    for (let i = 0; i < 9; i++) expect((await logIn('guess')).status).toBe(401);
    expect((await logIn(PASSWORD)).status).toBe(204);
  });
});

describe('readPassword', () => {
  it('refuses to go without a real password', () => {
    for (const value of [undefined, '', 'short'])
      expect(() => readPassword(value)).toThrow('PASSWORD');
    expect(readPassword(PASSWORD)).toBe(PASSWORD);
  });
});
