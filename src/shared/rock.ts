import { isDate } from './day.ts';

export type Point = [x: number, y: number];

/** What the owner can change about a rock. */
export type RockContent = {
  /** The day it stands for, as YYYY-MM-DD. */
  date: string;
  /** The corners of the cleaned-up shape. The centre is at 0, 0 and the farthest corner at a distance of 1. */
  outline: Point[];
  /** The line as it was drawn, in the same coordinates. A ready-made rock has none. */
  line: Point[] | null;
  /** From 0, tiny, to 1, big. */
  size: number;
  /** Position in the palette. */
  colour: number;
  note: string;
};

export type NewRock = RockContent & {
  /** Made on the device, so that a repeated request is recognised. */
  id: string;
  /** When undoing ends, in milliseconds since 1970. */
  undoUntil: number;
};

export type Rock = NewRock & {
  slot: number;
  /** Grows with every edit, starting from 1. */
  version: number;
};

export const COLOURS = 8;
const MOST_CORNERS = 200;
const MOST_LINE_POINTS = 5000;
const LONGEST_NOTE = 10_000;

type Fields = Record<string, unknown>;

const isNumber = (value: unknown, from: number, to: number): value is number =>
  typeof value === 'number' && value >= from && value <= to;

const isPath = (value: unknown, least: number, most: number, reach: number): value is Point[] =>
  Array.isArray(value) &&
  value.length >= least &&
  value.length <= most &&
  value.every(
    (point) =>
      Array.isArray(point) && point.length === 2 && point.every((n) => isNumber(n, -reach, reach)),
  );

/** Whether the farthest corner is at a distance of 1, apart from rounding. Rocks keep their distance because of this. */
const reachesOne = (outline: Point[]) =>
  Math.abs(Math.max(...outline.map(([x, y]) => Math.hypot(x, y))) - 1) < 0.001;

/** Reads the content of a rock from a request, or says which field is wrong. */
export function readContent(body: Fields): RockContent {
  const { date, outline, line, size, colour, note } = body;
  if (typeof date !== 'string' || !isDate(date)) throw new InvalidRock('date');
  if (!isPath(outline, 3, MOST_CORNERS, 2) || !reachesOne(outline))
    throw new InvalidRock('outline');
  if (line !== null && !isPath(line, 2, MOST_LINE_POINTS, 100)) throw new InvalidRock('line');
  if (!isNumber(size, 0, 1)) throw new InvalidRock('size');
  if (!isNumber(colour, 0, COLOURS - 1) || !Number.isInteger(colour))
    throw new InvalidRock('colour');
  if (typeof note !== 'string' || note.length > LONGEST_NOTE) throw new InvalidRock('note');
  return { date, outline, line, size, colour, note: note.toWellFormed() };
}

/** Reads a whole new rock from a request, or says which field is wrong. */
export function readNewRock(body: Fields): NewRock {
  const { id, undoUntil } = body;
  if (typeof id !== 'string' || !/^[\w-]{16,64}$/.test(id)) throw new InvalidRock('id');
  if (!Number.isSafeInteger(undoUntil)) throw new InvalidRock('undoUntil');
  return { ...readContent(body), id, undoUntil: undoUntil as number };
}

export class InvalidRock extends Error {
  constructor(field: string) {
    super(`invalid ${field}`);
  }
}
