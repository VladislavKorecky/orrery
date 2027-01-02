import type { DatabaseSync } from 'node:sqlite';
import { InvalidRock, type NewRock, type Rock, type RockContent } from '../shared/rock.ts';
import { inTransaction } from './database.ts';

const HOUR = 60 * 60 * 1000;
/** The longest day, the one on which clocks go back, has 25 hours. */
const LONGEST_DAY = 25 * HOUR;

/** A request that does not fit the stored rocks. Carries the rock that is in the way, if there is one. */
export class Conflict extends Error {
  rock: Rock | undefined;
  constructor(reason: ConflictReason, rock?: Rock) {
    super(reason);
    this.rock = rock;
  }
}
export type ConflictReason =
  'date taken' | 'outdated' | 'undone' | 'unknown rock' | 'not the newest' | 'too late';

type Row = Omit<Rock, 'outline' | 'line' | 'undoUntil'> & {
  outline: string;
  line: string | null;
  undo_until: number;
};

const toRock = ({ undo_until: undoUntil, outline, line, ...row }: Row): Rock => ({
  ...row,
  outline: JSON.parse(outline),
  line: line === null ? null : JSON.parse(line),
  undoUntil,
});

/** The stored rocks. Every change is a transaction, so simultaneous requests cannot mix. */
export function createRocks(database: DatabaseSync, now: () => number = Date.now) {
  const find = (column: 'id' | 'date', value: string): Rock | undefined => {
    const row = database.prepare(`SELECT * FROM rocks WHERE ${column} = ?`).get(value);
    return row && toRock(row as Row);
  };
  const wasUndone = (id: string) =>
    database.prepare('SELECT 1 FROM undone WHERE id = ?').get(id) !== undefined;

  /** The rock with this ID at this version. */
  const findCurrent = (id: string, version: number): Rock => {
    const rock = find('id', id);
    if (!rock) throw new Conflict(wasUndone(id) ? 'undone' : 'unknown rock');
    if (rock.version !== version) throw new Conflict('outdated', rock);
    return rock;
  };

  /** Refuses days that have not begun anywhere on Earth. The first time zone is 14 hours ahead of UTC. */
  const refuseFuture = (date: string) => {
    const latest = new Date(now() + 14 * HOUR).toISOString().slice(0, 10);
    if (date > latest) throw new InvalidRock('date');
  };

  return {
    /** All rocks in the order they were added. */
    list(): Rock[] {
      return (database.prepare('SELECT * FROM rocks ORDER BY slot').all() as Row[]).map(toRock);
    },

    /** Adds a rock in the next free slot. Repeating the request returns the rock as it is now. */
    add(rock: NewRock): { rock: Rock; added: boolean } {
      return inTransaction(database, () => {
        const same = find('id', rock.id);
        if (same) return { rock: same, added: false };
        if (wasUndone(rock.id)) throw new Conflict('undone');
        refuseFuture(rock.date);
        const sameDate = find('date', rock.date);
        if (sameDate) throw new Conflict('date taken', sameDate);
        database
          .prepare(
            `INSERT INTO rocks (id, date, slot, outline, line, size, colour, note, undo_until, version)
             VALUES (?, ?, (SELECT COALESCE(MAX(slot) + 1, 0) FROM rocks), ?, ?, ?, ?, ?, ?, 1)`,
          )
          .run(
            rock.id,
            rock.date,
            JSON.stringify(rock.outline),
            rock.line && JSON.stringify(rock.line),
            rock.size,
            rock.colour,
            rock.note,
            Math.min(rock.undoUntil, now() + LONGEST_DAY),
          );
        return { rock: find('id', rock.id)!, added: true };
      });
    },

    /** Replaces the content of a rock. Repeating the latest edit changes nothing. */
    edit(id: string, version: number, content: RockContent): Rock {
      return inTransaction(database, () => {
        const stored = find('id', id);
        if (stored?.version === version + 1 && hasContent(stored, content)) return stored;
        findCurrent(id, version);
        refuseFuture(content.date);
        const sameDate = find('date', content.date);
        if (sameDate && sameDate.id !== id) throw new Conflict('date taken', sameDate);
        database
          .prepare(
            `UPDATE rocks SET date = ?, outline = ?, line = ?, size = ?, colour = ?, note = ?,
             version = version + 1 WHERE id = ?`,
          )
          .run(
            content.date,
            JSON.stringify(content.outline),
            content.line && JSON.stringify(content.line),
            content.size,
            content.colour,
            content.note,
            id,
          );
        return find('id', id)!;
      });
    },

    /** Takes back the newest rock until its day is over. Repeating the request changes nothing. */
    undo(id: string, version: number): void {
      inTransaction(database, () => {
        if (wasUndone(id)) return;
        const rock = findCurrent(id, version);
        const { newest } = database.prepare('SELECT MAX(slot) AS newest FROM rocks').get() as {
          newest: number;
        };
        if (rock.slot !== newest) throw new Conflict('not the newest', rock);
        if (now() >= rock.undoUntil) throw new Conflict('too late', rock);
        database.prepare('DELETE FROM rocks WHERE id = ?').run(id);
        database.prepare('INSERT INTO undone (id) VALUES (?)').run(id);
      });
    },
  };
}
export type Rocks = ReturnType<typeof createRocks>;

const hasContent = (rock: Rock, { date, outline, line, size, colour, note }: RockContent) =>
  rock.date === date &&
  rock.size === size &&
  rock.colour === colour &&
  rock.note === note &&
  JSON.stringify([rock.outline, rock.line]) === JSON.stringify([outline, line]);
