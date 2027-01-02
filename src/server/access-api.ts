import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { type Access, SESSION_DAYS } from './access.ts';
import { BadRequest, readBody } from './body.ts';

const COOKIE = 'orrery-session';

/** Logging in and out. */
export function createAccessApi(access: Access) {
  const api = new Hono();

  api.post('/', bodyLimit({ maxSize: 10_000 }), async (c) => {
    const { password } = await readBody(c);
    if (typeof password !== 'string') throw new BadRequest('invalid password');
    const result = access.logIn(password);
    if ('wait' in result) {
      c.header('Retry-After', String(result.wait));
      return c.json({ error: 'too many attempts' }, 429);
    }
    if ('wrong' in result) return c.json({ error: 'wrong password' }, 401);
    remember(c, result.token);
    return c.body(null, 204);
  });

  api.delete('/', (c) => {
    const token = getCookie(c, COOKIE);
    if (token) access.logOut(token);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.body(null, 204);
  });

  api.onError((error, c) => {
    if (error instanceof BadRequest) return c.json({ error: error.message }, 400);
    throw error;
  });
  return api;
}

/** Lets only requests with a valid session through, and keeps their answers out of every cache. */
export function requireLogin(access: Access): MiddlewareHandler {
  return async (c, next) => {
    c.header('Cache-Control', 'no-store');
    const token = getCookie(c, COOKIE);
    const { valid, renewed } = token ? access.check(token) : { valid: false, renewed: false };
    if (!token || !valid) return c.json({ error: 'not logged in' }, 401);
    if (renewed) remember(c, token);
    await next();
  };
}

function remember(c: Context, token: string) {
  // The proxy in front ends HTTPS and says so in a header. Without HTTPS, at home, a secure cookie would be lost.
  // With several proxies, the first entry is the one the browser talked to.
  const secure =
    c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' ||
    new URL(c.req.url).protocol === 'https:';
  setCookie(c, COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'Strict',
    secure,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}
