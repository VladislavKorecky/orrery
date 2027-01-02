export const TAU = Math.PI * 2;

export const clamp = (x: number, from = 0, to = 1) => Math.min(to, Math.max(from, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Rises from 0 to 1 between two values, slowly at both ends. */
export function smooth(x: number, from = 0, to = 1): number {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** A repeatable generator of numbers from 0 to 1. The layout depends on it, so it must never change. */
export function random(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
