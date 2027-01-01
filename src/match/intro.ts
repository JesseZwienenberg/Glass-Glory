/**
 * What there is to see before a match: a short clip that is put together anew every time. At an arena of the tour it goes as on television, and at a club it is a
 * friendly match without anybody around. This decides what comes, in which order and how long; `src/view/opening` films it and `src/ui/Intro.tsx` writes over it.
 */
import { Rng } from '../sim/rng.ts';

/** In seconds. Every take lasts a whole number of units of two beats, so that each cut falls on a beat of the music, see `src/audio/score.ts`. */
export const beatOf = (tour: boolean): number => (tour ? 0.4 : 0.42);

/**
 * The gold sign of the tour · where it is played · who plays · a pair walks in, through a lit gate at the tour and straight onto the court at a club · the people who
 * watch · all four together at the net · the toss · the face of one of them · somebody warms up · two pairs say hello over the net.
 */
export type Sight = 'sign' | 'place' | 'board' | 'walk' | 'fans' | 'photo' | 'toss' | 'face' | 'warms' | 'hello';

export interface Take {
  sight: Sight;
  /** In seconds. */
  long: number;
  /** Which of the ways to film this, from 0. */
  way: number;
  /** Seen from the other side. */
  flip: boolean;
  /** From 0 to 1: what somebody does, and how. */
  mood: number;
  pair?: 0 | 1;
  seat?: number;
}

/** How many ways there are to film each of them. */
export const WAYS: Record<Sight, number> = { sign: 3, place: 4, board: 2, walk: 3, fans: 3, photo: 3, toss: 2, face: 3, warms: 3, hello: 2 };

export interface Asks {
  /** An arena of the tour, or a club. */
  tour: boolean;
  seed: number;
  /** What came last time, see `nameOf`: it is never the same twice in a row. */
  last?: string;
}

/** What makes one different from another. */
export const nameOf = (takes: readonly Take[]): string => takes.map((t) => `${t.sight}${t.pair ?? ''}${t.seat ?? ''}${t.way}${t.flip ? 'x' : ''}`).join(' ');
/** Which sights it has, in order. */
const courseOf = (takes: readonly Take[] | string): string => (typeof takes === 'string' ? takes : nameOf(takes)).replace(/(\D)\d+x?(?= |$)/g, '$1');

export function introFor({ tour, seed, last }: Asks): Take[] {
  for (let i = 0; ; i++) {
    const takes = draw(tour, seed + i * 7919);
    // Another order of things, or after a few tries at least something else to see.
    if (!last || (i < 12 ? courseOf(takes) !== courseOf(last) : nameOf(takes) !== last)) return takes;
  }
}

function draw(tour: boolean, seed: number): Take[] {
  const dice = new Rng(seed);
  const rnd = (): number => dice.next();
  const one = <T>(from: readonly T[]): T => from[Math.floor(rnd() * from.length)]!;
  const take = (sight: Sight, units: number, o: Partial<Take> = {}): Take =>
    ({ sight, long: Math.round(200 * units * beatOf(tour)) / 100, way: Math.floor(rnd() * WAYS[sight]), flip: rnd() < 0.5, mood: rnd(), ...o });
  const first = one([0, 1] as const);
  const other = first ? 0 : 1;
  const face = (): Take => take('face', 2, { seat: Math.floor(rnd() * 4) });
  if (tour) {
    const board = take('board', one([4, 5]));
    // The people come before, in between or after: as on television there is always something else between two walks, or a hard cut.
    const walks = [take('walk', 3, { pair: first }), take('walk', one([3, 3, 4]), { pair: other })];
    const fans = take('fans', 2);
    const at = one([0, 1, 1, 2]);
    walks.splice(at, 0, fans);
    const ends = one([
      [take('photo', 4)], [take('photo', 5)], [take('toss', 3), take('photo', 4)],
      [take('toss', 3), face()], [face(), take('toss', 3)], twoFaces(face),
    ]);
    return [take('sign', 4), take('place', 4), ...(rnd() < 0.7 ? [board, ...walks] : [...walks, board]), ...ends];
  }
  const middle = one([
    [take('walk', 3, { pair: first }), take('walk', 3, { pair: other })], [take('walk', 3, { pair: first }), take('warms', 3, { seat: 2 * other + Math.floor(rnd() * 2) })],
    [take('warms', 3, { seat: Math.floor(rnd() * 2) }), take('warms', 3, { seat: 2 + Math.floor(rnd() * 2) })],
  ]);
  return [take('place', 4), ...middle, take('board', 4), one([take('photo', 4), take('hello', 3), take('photo', 4), take('hello', 3), face()])];
}

/** One of each pair. */
function twoFaces(face: () => Take): Take[] {
  const [a, b] = [face(), face()];
  return [a, { ...b, seat: ((a.seat! ^ 2) & 2) | (b.seat! & 1) }];
}

/** What a friendly at the tour is worth on the board, so that it looks like one: nothing depends on it. */
export const ROUNDS = ['Round of 16', 'Quarter final', 'Semi final', 'Final'] as const;
export const roundFor = (seed: number): string => ROUNDS[Math.floor(new Rng(seed ^ 0x5bd1).next() * ROUNDS.length)]!;

export const lastsFor = (takes: readonly Take[]): number => takes.reduce((n, t) => n + t.long, 0);
