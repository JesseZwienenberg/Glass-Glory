import { USUAL_SLICE, riskAt } from '../sim/shots.ts';
import type { ContactKind } from '../sim/contact.ts';
import type { Choice } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import type { Puzzle } from './types.ts';

type PackedChoice = readonly [contact: number, shot: Shot, power: number, tx: number, ty: number, slice?: number];
/** One line of the set. */
export type Packed = readonly [seed: number, at: number, print: number, best: PackedChoice, tempting: PackedChoice, room: number, rating: number];

/** Where I run to is the usual spot, so it is not stored: see `withSpot`. */
const choice = ([contact, shot, power, tx, ty, slice = USUAL_SLICE]: PackedChoice): Choice => ({
  contact: contact as ContactKind, shot, risk: riskAt(power), power, ...(shot === 'volley' ? { slice } : {}), tx, ty, px: NaN, py: NaN,
});

export const unpack = ([seed, at, print, best, tempting, room, rating]: Packed): Puzzle => ({ seed, at, print, best: choice(best), tempting: choice(tempting), room, rating });
