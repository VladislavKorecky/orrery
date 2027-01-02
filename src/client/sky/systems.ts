import type { Group } from './layout.ts';

/** What makes a solar system different from the others. Distances are in world units, angles in radians. */
export type System = {
  orbitSeed: number;
  slotSeed: number;
  /** Semi-major axis of the innermost orbit. */
  first: number;
  groups: Group[];
  sun: { radius: number; surface: string; core: string; halo: string; haze: string };
  light: { edge: [inner: string, outer: string]; distance: string; orbit: string };
  background: string;
  nebula: {
    seed: number;
    colours: [string, string, string];
    angle: number;
    width: number;
    strength: number;
  };
};

const group = (
  orbits: number,
  stretch: number,
  turn: number,
  gap: number,
  lean: number,
): Group => ({ orbits, stretch, turn, gap, lean });

// The seeds, groups and first orbit decide where rocks are. See the growth rule in docs/sky.md.
export const YELLOW_SUN: System = {
  orbitSeed: 12,
  slotSeed: 290,
  first: 190,
  groups: [
    group(3, 0.08, 0.6, 0, 0.012),
    group(4, 0.2, 1.8, 190, -0.012),
    group(6, 0.14, 2.5, 250, 0.012),
    group(8, 0.18, 1.5, 330, -0.012),
  ],
  sun: {
    radius: 62,
    surface: '#fff0d6',
    core: '#ffe9c4',
    halo: '#ffc27a',
    haze: '#ff9b4a',
  },
  light: { edge: ['#ffcf8a', '#ffe2b4'], distance: '#3a2a20', orbit: '#e8b878' },
  background: '#050507',
  nebula: {
    seed: 4,
    colours: ['#6b4428', '#4a5238', '#38404a'],
    angle: -0.9,
    width: 0.34,
    strength: 0.84,
  },
};

export const ROCK_COLOURS = [
  '#8a6a50',
  '#b58a55',
  '#7b8260',
  '#c0a47e',
  '#736a5f',
  '#979d74',
  '#9c6142',
  '#d0bf9e',
];
export const SHADOW = '#0d0c10';

/** A colour as red, green and blue from 0 to 1. */
export const toRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];
