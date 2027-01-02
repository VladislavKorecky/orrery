import { COLOURS, type Point, type RockContent } from '../../shared/rock.ts';
import { toUnit } from './shape.ts';

/** The sizes of ready-made rocks: small, and not all the same. */
const SIZES: [number, number] = [0.05, 0.17];

/** A finished rock that asks for no decisions: small, with a random shape and colour, and no note. */
export function readyMade(random: () => number = Math.random): Omit<RockContent, 'date'> {
  const between = (a: number, b: number) => a + random() * (b - a);
  const corners = Math.floor(between(7, 11));
  const turn = random() * Math.PI;
  const flatness = between(0.68, 1);
  const outline = Array.from({ length: corners }, (_, i): Point => {
    const angle = ((i + between(-0.28, 0.28)) / corners) * 2 * Math.PI;
    const reach = between(0.8, 1);
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach * flatness;
    return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  });
  return {
    outline: toUnit(outline)(outline),
    line: null,
    size: between(...SIZES),
    colour: Math.floor(random() * COLOURS),
    note: '',
  };
}
