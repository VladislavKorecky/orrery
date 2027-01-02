import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Each step runs once, in order. Steps that have been released must not change; add new ones instead. */
const MIGRATIONS = [
  `CREATE TABLE rocks (
     id TEXT PRIMARY KEY,
     date TEXT NOT NULL UNIQUE,
     slot INTEGER NOT NULL UNIQUE,
     outline TEXT NOT NULL,
     line TEXT,
     size REAL NOT NULL,
     colour INTEGER NOT NULL,
     note TEXT NOT NULL,
     undo_until INTEGER NOT NULL,
     version INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE undone (id TEXT PRIMARY KEY) STRICT;`,
  `CREATE TABLE sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL) STRICT;
   CREATE TABLE password (salt TEXT NOT NULL, hash TEXT NOT NULL) STRICT;`,
];

/** Opens the database, creating or updating it as needed. ":memory:" makes a temporary one. */
export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path, { timeout: 5000 });
  database.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  inTransaction(database, () => {
    const { user_version: done } = database.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    if (done > MIGRATIONS.length) throw new Error('The database was made by a newer Orrery');
    for (const step of MIGRATIONS.slice(done)) database.exec(step);
    database.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
  });
  return database;
}

/** Does everything or nothing. Other writers wait until it is over. */
export function inTransaction<T>(database: DatabaseSync, work: () => T): T {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    if (database.isTransaction) database.exec('ROLLBACK');
    throw error;
  }
}
