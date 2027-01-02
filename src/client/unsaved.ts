import { type NewRock, readNewRock } from '../shared/rock.ts';

/** A rock that waits to be placed or saved, and is kept on this device until the server has it. */
export type Unsaved = {
  rock: NewRock;
  /** Whether it holds something of the owner's, and not only what was made up for them. */
  own: boolean;
  /** Whether saving was tried, which fixes its date. */
  tried: boolean;
  /** Whether it stays when its day is over, because the server lasting it or has undone it already. */
  lasting?: boolean;
  /** If it is a change to the stored rock with the same ID, the version of that rock which was changed. */
  edits?: number;
  /** The stored rock that it came loose from, as long as it is not certain that this one was undone. */
  from?: string;
};
type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'orrery-unsaved';

/**
 * Keeps unsaved rocks in the browser. Every change looks up what is there first, because the app can be
 * open more than once. Without storage, rocks are kept until the page is closed.
 */
export function createKeeper(shelf: () => Shelf = () => localStorage) {
  let memory: Unsaved[] = [];
  let works = true;

  function read(): Unsaved[] {
    if (!works) return memory;
    try {
      const text = shelf().getItem(KEY);
      const kept: unknown = text ? JSON.parse(text) : [];
      return Array.isArray(kept) ? kept.flatMap(check) : [];
    } catch (error) {
      if (!(error instanceof SyntaxError)) works = false;
      return memory;
    }
  }

  function write(next: Unsaved[]) {
    memory = next;
    try {
      if (next.length) shelf().setItem(KEY, JSON.stringify(next));
      else shelf().removeItem(KEY);
      works = true;
    } catch {
      works = false;
    }
  }

  const without = (id: string) => read().filter(({ rock }) => rock.id !== id);
  return {
    read,
    put: (unsaved: Unsaved) => write([...without(unsaved.rock.id), unsaved]),
    remove: (id: string) => write(without(id)),
    clear: () => write([]),
  };
}
export type Keeper = ReturnType<typeof createKeeper>;

/** What was kept by an older version, or damaged, is left out instead of breaking the app. */
function check(kept: Unsaved): Unsaved[] {
  try {
    const { own, tried, lasting, edits, from } = kept;
    return [{ rock: readNewRock(kept.rock), own, tried, lasting, edits, from }];
  } catch {
    return [];
  }
}
