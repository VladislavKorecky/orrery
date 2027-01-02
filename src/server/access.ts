import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { inTransaction } from './database.ts';

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_DAYS = 365;
const SESSION = SESSION_DAYS * DAY;
/** Failed attempts that are possible in a row. After that, a new one is possible every minute. */
const ATTEMPTS = 10;
const RECOVERY = 60 * 1000;

/** The password from the PASSWORD variable. The server does not start without one. */
export function readPassword(value: string | undefined): string {
  if (!value || value.length < 8) throw new Error('PASSWORD must have at least 8 characters');
  return value;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest();

/** Decides who may see the rocks. There is one password, and a session for every device that logged in. */
export function createAccess(
  database: DatabaseSync,
  password: string,
  now: () => number = Date.now,
) {
  logOutIfChanged(database, password);
  const expected = sha256(password);
  let attempts = ATTEMPTS;
  let counted = now();

  return {
    /** Checks a password and starts a session, or says how many seconds to wait. */
    logIn(given: string): { token: string } | { wrong: true } | { wait: number } {
      attempts = Math.min(ATTEMPTS, attempts + Math.max(0, now() - counted) / RECOVERY);
      counted = now();
      // Also a right password has to wait, or else the limit could be recognised and ignored.
      if (attempts < 1) return { wait: Math.ceil(((1 - attempts) * RECOVERY) / 1000) };
      if (!timingSafeEqual(sha256(given), expected)) {
        attempts -= 1;
        return { wrong: true };
      }
      attempts = ATTEMPTS;
      const token = randomBytes(32).toString('base64url');
      database.prepare('DELETE FROM sessions WHERE expires <= ?').run(now());
      database
        .prepare('INSERT INTO sessions (token, expires) VALUES (?, ?)')
        .run(sha256(token).toString('hex'), now() + SESSION);
      return { token };
    },

    /** Whether a session is valid, and whether it was renewed just now, which happens once a day. */
    check(token: string): { valid: boolean; renewed: boolean } {
      const key = sha256(token).toString('hex');
      const row = database.prepare('SELECT expires FROM sessions WHERE token = ?').get(key) as
        { expires: number } | undefined;
      if (!row || row.expires <= now()) return { valid: false, renewed: false };
      const renewed = row.expires < now() + SESSION - DAY;
      if (renewed)
        database
          .prepare('UPDATE sessions SET expires = ? WHERE token = ?')
          .run(now() + SESSION, key);
      return { valid: true, renewed };
    },

    logOut(token: string): void {
      database.prepare('DELETE FROM sessions WHERE token = ?').run(sha256(token).toString('hex'));
    },
  };
}
export type Access = ReturnType<typeof createAccess>;

/** A new password ends all sessions. To notice it, a slow hash of the last one is kept. */
function logOutIfChanged(database: DatabaseSync, password: string) {
  const hash = (salt: string) => scryptSync(password, salt, 32).toString('hex');
  inTransaction(database, () => {
    const last = database.prepare('SELECT salt, hash FROM password').get() as
      { salt: string; hash: string } | undefined;
    if (last && last.hash === hash(last.salt)) return;
    const salt = randomBytes(16).toString('hex');
    database.exec('DELETE FROM sessions; DELETE FROM password');
    database.prepare('INSERT INTO password (salt, hash) VALUES (?, ?)').run(salt, hash(salt));
  });
}
