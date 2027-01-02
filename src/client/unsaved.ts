import { type NewRock, readNewRock } from '../shared/rock.ts';

/** A rock that waits to be placed or saved, and is kept on this device until the server has it. */
export type Unsaved = {
  rock: NewRock;
  /** Whether it holds something of the owner's, and not only what was made up for them. */
  own: boolean;
  /** Whether saving was tried, which fixes its date. */
  tried: boolean;
};
type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'orrery-unsaved';

/** Keeps one unsaved rock in the browser. Without storage it is only there until the page is closed. */
export function createKeeper(shelf: () => Shelf = () => localStorage) {
  const attempt = <T>(work: () => T): T | null => {
    try {
      return work();
    } catch {
      return null;
    }
  };
  return {
    read: (): Unsaved | null =>
      attempt(() => {
        const kept = JSON.parse(shelf().getItem(KEY) ?? 'null');
        if (!kept) return null;
        return { rock: readNewRock(kept.rock), own: kept.own === true, tried: kept.tried === true };
      }),
    write(unsaved: Unsaved | null): void {
      attempt(() => {
        if (unsaved) shelf().setItem(KEY, JSON.stringify(unsaved));
        else shelf().removeItem(KEY);
      });
    },
  };
}
export type Keeper = ReturnType<typeof createKeeper>;
