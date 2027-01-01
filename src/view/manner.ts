/**
 * Four different people: how somebody waits, walks and carries the racket, and what they do between two points. The strokes are everybody's own already
 * (`strokes.ts`), and none of this touches them: it is there while nothing is being played, and in how somebody stands ready.
 * How the kinds of walks differ comes from recordings (`manners.ts`), and everybody waits like a few of the tennis players in `moves.ts`.
 */
import { hashText } from '../sim/rng.ts';
import { faceInfo } from '../data/faces.ts';
import { seedOf, type Look } from './figure.ts';
import { WAYS, type Walks } from './manners.ts';
import type { N3 } from './motion.ts';
import { clamp, mix, smooth } from './space.ts';
import type { Moment } from './take.ts';

type Row = readonly number[];
/**
 * What somebody does otherwise than most people: standing still, and at every moment of a left and a right step, from when the left foot comes down.
 * How high the hips are, how they and the chest are turned, how far the back leans forward and to the side, and which way the left upper arm and forearm
 * point. The right arm does the same half a round later.
 */
export interface Way { stand: Row; walk: readonly Row[] }

export type Carries = 'hangs' | 'shoulder' | 'across';
export type Habit = 'brush' | 'twirl' | 'wipe' | 'hip' | 'taps' | 'swish' | 'loosens';

export interface Manner {
  /** How much of which walk is in theirs. */
  walks: Partial<Record<Walks, number>>;
  carries: Carries;
  /** How far the toes point out more than other people's, in radians, and how much wider they walk. */
  toes: number; wide: number;
  /** The people in the recordings that they wait like. */
  whose: readonly string[];
  /** How they stand ready: hips higher, back further forward, feet further apart, and where the racket is, next to other people. */
  waits: { hip: number; pitch: number; wide: number; racket: N3 };
  /** How much they move while they wait: 1 is usual. */
  lively: number;
  /** What they do between points, what they do most first. */
  does: readonly Habit[];
}

const some = (o: Partial<Manner>): Manner => ({ walks: {}, carries: 'hangs', toes: 0, wide: 1, whose: ['vp1', 'vp5', 'vp6'], waits: { hip: 0, pitch: 0, wide: 0, racket: [0, 0, 0] }, lively: 1, does: ['twirl', 'wipe', 'brush'], ...o });

/** Seven kinds of people. */
export const KINDS = {
  easy: some({}),
  proud: some({ walks: { proud: 0.9 }, whose: ['vp0', 'vp8'], waits: { hip: 0.03, pitch: -0.08, wide: 0.05, racket: [0, 0.07, 0.03] }, does: ['brush', 'swish', 'loosens'] }),
  swagger: some({ walks: { swagger: 0.5, wide: 0.4 }, carries: 'shoulder', toes: 0.1, wide: 1.12, whose: ['vp10', 'vp11', 'vp4'], waits: { hip: 0.01, pitch: 0, wide: 0.08, racket: [-0.05, -0.07, 0] }, does: ['twirl', 'hip', 'taps'] }),
  cool: some({ walks: { cool: 0.9 }, carries: 'shoulder', wide: 0.95, whose: ['vp4', 'vp2'], waits: { hip: 0.02, pitch: -0.04, wide: -0.04, racket: [0.03, -0.09, -0.02] }, lively: 0.7, does: ['twirl', 'hip', 'loosens'] }),
  heavy: some({ walks: { heavy: 0.8, wide: 0.5 }, toes: 0.16, wide: 1.2, whose: ['vp1', 'vp5'], waits: { hip: 0.03, pitch: 0.03, wide: 0.08, racket: [0, -0.1, 0] }, lively: 0.6, does: ['wipe', 'hip', 'brush'] }),
  stiff: some({ walks: { stiff: 0.9 }, carries: 'across', toes: 0.05, wide: 0.95, whose: ['vp6', 'vp12', 'vp1'], waits: { hip: 0.04, pitch: 0, wide: -0.06, racket: [0.02, 0, -0.04] }, lively: 0.6, does: ['brush', 'taps', 'wipe'] }),
  lively: some({ walks: { proud: 0.35 }, carries: 'across', wide: 0.95, whose: ['vp13', 'vp3', 'vp9', 'vp7'], waits: { hip: -0.02, pitch: 0.06, wide: 0.02, racket: [0, 0.03, 0.03] }, lively: 1.5, does: ['twirl', 'loosens', 'swish'] }),
} as const satisfies Record<string, Manner>;
export type Sort = keyof typeof KINDS;

/** What fits somebody, the best first: a belly walks otherwise than a boy of seventeen. */
function fitting(l: Look): Sort[] {
  const old = faceInfo(l.face)?.old ?? false;
  const rest: Sort[] = ['easy', 'proud', 'swagger', 'cool', 'lively'];
  const from = Math.abs(seedOf(l)) % rest.length;
  const any = [...rest.slice(from), ...rest.slice(0, from)];
  const first: Sort[] = [...(l.manner ? [l.manner] : []), ...(l.belly > 0.55 ? ['heavy' as const] : []), ...(old ? ['stiff' as const] : [])];
  return [...new Set([...first, ...any, 'heavy', 'stiff'] as Sort[])];
}

/** How each of the four does things. No two on one court are of the same kind. */
export function mannersOf(looks: readonly Look[]): Sort[] {
  const out: Sort[] = [];
  // Whoever has a manner of their own chooses first.
  const order = looks.map((_, i) => i).sort((a, b) => Number(!looks[a]!.manner) - Number(!looks[b]!.manner) || a - b);
  for (const i of order) out[i] = fitting(looks[i]!).find((k) => !out.includes(k))!;
  return out;
}

const PARTS = WAYS.proud.stand.length;
/** The left arm in a row, and how a row looks from the other side: hips and back turn and lean the other way. */
const ARM = 5;
const MIRROR = [1, -1, 1, 1, -1, 1] as const;

/** How much more tired somebody can walk than whoever played it in the recording. */
const WEARY = 1.4;

/** What `manner` makes of a moment between two points: `round` of the way through a left and a right step, `goes` from 0 (standing) to 1 (walking). */
export function wayOf(walks: Partial<Record<Walks, number>>, weary: number, round: number, goes: number, out: Float32Array): Float32Array {
  out.fill(0);
  const add = (way: Way, much: number): void => {
    const n = way.walk.length;
    const at = (phase: number, k: number): number => {
      const x = (phase - Math.floor(phase)) * n;
      const i = Math.floor(x) % n;
      return mix(way.walk[i]![k]!, way.walk[(i + 1) % n]![k]!, x - Math.floor(x));
    };
    for (let k = 0; k < PARTS; k++) out[k]! += much * mix(way.stand[k]!, at(round, k), goes);
    for (let k = ARM; k < PARTS; k++) out[k + PARTS - ARM]! += much * MIRROR[k - ARM]! * mix(way.stand[k]!, at(round + 0.5, k), goes);
  };
  for (const [k, much] of Object.entries(walks) as [Walks, number][]) add(WAYS[k], much * (1 - 0.6 * weary));
  if (weary > 0) add(WAYS.weary, WEARY * weary);
  return out;
}
/** How many numbers that are: both arms are in it. */
export const WAY = 2 * PARTS - ARM;

/** The same moment, as somebody does it whose way of walking is `by`. */
export function walksLike(m: Moment, by: Float32Array, much: number): Moment {
  const way = (v: N3, k: number): N3 => {
    const [x, y, z] = [v[0] + much * by[k]!, v[1] + much * by[k + 1]!, v[2] + much * by[k + 2]!];
    const long = Math.hypot(x, y, z) || 1;
    return [x / long, y / long, z / long];
  };
  return {
    ...m, hip: m.hip + much * by[0]!, yaw: m.yaw + much * by[1]!, twist: m.twist + much * by[2]!, pitch: m.pitch + much * by[3]!, lean: m.lean + much * by[4]!,
    upL: way(m.upL, 5), foreL: way(m.foreL, 8), upR: way(m.upR, 11), foreR: way(m.foreR, 14),
  };
}

/** What somebody does with their hands and head for a moment. Places and directions as in a `Key`, for somebody who stands up straight. */
export interface Act {
  /** The hand with the racket and where that points, the free hand and which way its elbow goes. What is not there stays as it was. */
  r?: N3; d?: N3; l?: N3; bow?: N3;
  /** The free hand is on the forehead: how far that is to the side, up and forward from the head, in metres. */
  brow?: N3;
  /** Which way the free hand goes from its fingers to its wrist, and where its thumb points. */
  palm?: readonly [N3, N3];
  /** Which way the face of the racket looks, and how far it has turned around its handle. */
  face?: N3; roll?: number;
  /** How far the head goes down, turns and leans over, and the chest turns. */
  nod?: number; look?: number; tilt?: number; twist?: number;
}
const wave = (u: number, times: number): number => Math.sin(u * times * 2 * Math.PI);
const between = (a: N3, b: N3, k: number): N3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

/** A practice stroke without a ball: back, where the ball would be, and out. */
const SWISH = [
  { r: [-0.5, 1.02, -0.1], d: [-0.55, 0.45, -0.7], twist: -0.55 },
  { r: [-0.45, 0.98, 0.36], d: [-0.8, -0.05, 0.55], twist: 0 },
  { r: [0.08, 1.33, 0.38], d: [0.5, 0.78, 0.1], twist: 0.45 },
] as const satisfies readonly { r: N3; d: N3; twist: number }[];

/** What each of them looks like, `u` from 0 to 1, and how many seconds it takes. */
export const ACTS: Record<Habit, { long: number; at: (u: number) => Act }> = {
  // There is always some sand on the racket, above all after a mistake.
  brush: {
    long: 2.2,
    at: (u) => ({
      r: [-0.17, 1.02, 0.31], d: [0.8, 0.28, 0.36], face: [-0.2, 0.78, -0.55], l: [0.16 + 0.06 * wave(u, 2.5), 1.2, 0.36 - 0.03 * wave(u, 2.5)], bow: [0.85, -0.45, -0.1],
      palm: [[0.75, 0.25, -0.55], [-0.35, 0.3, -0.85]], nod: 0.42, look: 0.1,
    }),
  },
  // Two turns around the handle, and it is caught again.
  twirl: { long: 1.3, at: (u) => ({ r: [-0.18, 1.02, 0.31], d: [0.08, 0.8, 0.56], roll: 4 * Math.PI * smooth((u - 0.15) / 0.7), nod: 0.14 }) },
  // The back of the wrist goes along the forehead.
  wipe: { long: 1.7, at: (u) => ({ brow: [mix(0.03, 0.1, smooth((u - 0.3) / 0.45)), 0.15, 0.135], bow: [0.9, 0.1, 0.45], palm: [[0.94, -0.2, 0.05], [0, -1, 0.1]], nod: 0.16, look: -0.12 }) },
  hip: { long: 3.4, at: () => ({ l: [0.25, 1.09, -0.06], bow: [0.95, -0.1, -0.4], palm: [[0.35, 0.4, -0.85], [-0.1, 0.9, 0.35]] }) },
  // Applause of somebody with a racket in the other hand.
  taps: {
    long: 1.6,
    at: (u) => ({
      r: [-0.15, 1.04, 0.32], d: [0.18, 0.93, 0.22], face: [1, -0.12, 0.1], l: [0.07 + 0.09 * wave(u, 2) ** 2, 1.27, 0.33], bow: [0.8, -0.6, -0.1],
      palm: [[0.1, -0.75, -0.6], [0, 0.6, -0.8]],
    }),
  },
  // That is how it should have been.
  swish: {
    long: 1.7,
    at: (u) => {
      // One movement, fastest where the ball would have been.
      const k = 2 * smooth((u - 0.29) / 0.42);
      const [a, b] = k < 1 ? [SWISH[0], SWISH[1]] : [SWISH[1], SWISH[2]];
      const s = k < 1 ? k : k - 1;
      return { r: between(a.r, b.r, s), d: between(a.d, b.d, s), twist: mix(a.twist, b.twist, s), l: [0.24, 1.08, 0.28] };
    },
  },
  loosens: { long: 2.1, at: (u) => ({ tilt: 0.32 * wave(u, 1), nod: 0.14, twist: 0.16 * wave(u, 1) }) },
};
/** Seconds in which the hands go there and back. */
export const HANDS = 0.38;

/** What somebody does next, when nothing is being played: mostly what they always do, now and then what the moment asks for. `room`: nothing beside them that a racket could go through when they swing it. `at` from 0 to 1. */
export function habitFor(manner: Manner, lost: boolean, tired: number, room: boolean, at: number): Habit {
  const [a, b, c] = manner.does;
  const some: readonly (readonly [Habit, number])[] = [
    [a!, 4], [b!, 2.5], [c!, 1.5], ...(lost ? [['swish', 1.5], ['brush', 1.5]] as const : [['taps', 2]] as const), ['wipe', 5 * tired], ['hip', 7 * tired],
  ];
  const all = some.filter(([what]) => room || what !== 'swish');
  let left = at * all.reduce((n, [, w]) => n + w, 0);
  for (const [what, w] of all) if ((left -= w) < 0) return what;
  return all[0]![0];
}
/** How often somebody does something in a pause at all, and the seconds between two of them. */
export const OFTEN = 0.8;
export const PAUSE = [1.8, 5] as const;

/**
 * How tired somebody looks, from how tired they are in the engine and how much they have just run, both from 0 to 1. Halfway through a match most people are at
 * 0.1 in the engine, and at the end of a long one between 0.2 and 0.35.
 */
export const looksTired = (fatigue: number, winded: number): number => clamp(0.8 * smooth((fatigue - 0.07) / 0.26) + 0.6 * winded, 0, 1);
/** Metres of running that take somebody's breath away, and seconds in which they get it back. */
export const BREATH = { metres: 70, seconds: 16 } as const;
/** A number from 0 to 1 that is always the same for the same words. */
export const chanceOf = (...of: (string | number)[]): number => (hashText(of.join()) >>> 0) / 2 ** 32;
