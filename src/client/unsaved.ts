import { type NewRock, readNewRock } from '../shared/rock.ts';

/** A rock that waits to be placed or saved, and is kept on this device until the server has it. */
export type Unsaved = {
  rock: NewRock;
  /** Whether saving was tried, which fixes its date. */
  tried: boolean;
};

const KEY = 'orrery-unsaved';

export function keepUnsaved(unsaved: Unsaved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(unsaved));
  } catch {
    // Without storage the rock is still there until the page is closed.
  }
}

export function readUnsaved(): Unsaved | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return kept && { rock: readNewRock(kept.rock), tried: kept.tried === true };
  } catch {
    return null;
  }
}

export function forgetUnsaved(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
