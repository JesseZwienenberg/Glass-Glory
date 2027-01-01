import type { Conditions } from './physics.ts';
import { strayOn } from './racket.ts';
import { bodyIn } from './traits.ts';
import { SHOTS, type BallMoment, type Signature, type SimPlayer, type Twist } from './types.ts';

/** From this stroke of the rally on, the start counts for less and less, and from `LATE` on it is over. */
const EARLY = 3;
const LATE = 9;

/**
 * All signatures of one player rolled into one, with what the body does because of their traits, ready for the engine. Factors are multiplied: 1
 * changes nothing. Whoever has none has no `Flair` at all, and then the engine does not
 * change by a single bit.
 */
export interface Flair {
  /** Per shot id. */
  spread: Float64Array;
  pace: Float64Array;
  spin: Float64Array;
  read: Float64Array;
  recovery: Float64Array;
  /** Added per shot: how far the average miss is too low, in standard deviations. */
  dip: Float64Array;
  /** Added per shot: how much harder it is for the others to control. */
  heavy: Float64Array;
  loft: number;
  dropFrom: number;
  ball: Record<BallMoment, number>;
  net: { pace: number; spread: number };
  legs: { reaction: number; speed: number; reach: number; retreat: number; tired: number };
  guess: number;
  early: number;
  late: number;
  quiet: number;
  big: number;
  same: number;
  other: number;
  habits: number;
  voice: number;
  bond: number;
  noise: number;
  blur: number;
  scout: number;
  path: boolean;
}

const ones = (): Float64Array => new Float64Array(SHOTS.length).fill(1);

const plain = (): Flair => ({
  spread: ones(), pace: ones(), spin: ones(), read: ones(), recovery: ones(), dip: new Float64Array(SHOTS.length), heavy: new Float64Array(SHOTS.length),
  loft: 1, dropFrom: 0,
  ball: { beforeGlass: 1, offGlass: 1, twoWalls: 1, fast: 1, hurried: 1, easy: 1 },
  net: { pace: 1, spread: 1 },
  legs: { reaction: 1, speed: 1, reach: 0, retreat: 1, tired: 1 },
  guess: 1, early: 1, late: 1, quiet: 1, big: 1, same: 1, other: 1, habits: 1, voice: 0, bond: 0, noise: 1, blur: 1, scout: 0, path: false,
});

function roll(list: readonly Signature[]): Flair {
  const f = plain();
  for (const s of list) {
    SHOTS.forEach((shot, id) => {
      const t: Twist = s.shots?.[shot] ?? {};
      f.spread[id]! *= (s.spread ?? 1) * (t.spread ?? 1);
      f.pace[id]! *= t.pace ?? 1;
      f.spin[id]! *= t.spin ?? 1;
      f.read[id]! *= (s.read ?? 1) * (t.read ?? 1);
      f.recovery[id]! *= (s.recovery ?? 1) * (t.recovery ?? 1);
      f.dip[id]! += t.dip ?? 0;
      f.heavy[id]! += t.heavy ?? 0;
    });
    f.loft *= s.loft ?? 1;
    f.dropFrom = Math.max(f.dropFrom, s.dropFrom ?? 0);
    for (const k of Object.keys(f.ball) as BallMoment[]) f.ball[k] *= s.ball?.[k] ?? 1;
    f.net.pace *= s.net?.pace ?? 1;
    f.net.spread *= s.net?.spread ?? 1;
    f.legs.reaction *= s.legs?.reaction ?? 1;
    f.legs.speed *= s.legs?.speed ?? 1;
    f.legs.reach += s.legs?.reach ?? 0;
    f.legs.retreat *= s.legs?.retreat ?? 1;
    f.legs.tired *= s.legs?.tired ?? 1;
    f.guess *= s.guess ?? 1;
    f.early *= s.rally?.early ?? 1;
    f.late *= s.rally?.late ?? 1;
    f.quiet *= s.nerves?.quiet ?? 1;
    f.big *= s.nerves?.big ?? 1;
    f.same *= s.groove?.same ?? 1;
    f.other *= s.groove?.other ?? 1;
    f.habits *= s.habits ?? 1;
    f.voice = Math.max(f.voice, s.voice ?? 0);
    f.bond = Math.max(f.bond, s.bond ?? 0);
    f.noise *= s.eye?.noise ?? 1;
    f.blur *= s.eye?.blur ?? 1;
    f.scout = Math.max(f.scout, s.eye?.scout ?? 0);
    f.path ||= s.eye?.path ?? false;
  }
  return f;
}

const rolled = new WeakMap<readonly Signature[], WeakMap<readonly Signature[], Flair>>();
const NONE: readonly Signature[] = [];

/** What this player's signatures and traits do together, or null for somebody without any. */
export function flairOf(p: Pick<SimPlayer, 'signatures' | 'traits'>): Flair | null {
  const list = p.signatures ?? NONE;
  const body = bodyIn(p);
  if (list.length === 0 && body.length === 0) return null;
  let both = rolled.get(list);
  if (!both) rolled.set(list, (both = new WeakMap()));
  let f = both.get(body);
  if (!f) both.set(body, (f = roll([...list, ...body])));
  return f;
}

/** On a quiet evening the ball strays this much (`strayOn`). */
const QUIET = 0.5;

/** Signatures on this evening: `weather` becomes a steadier hand. */
export const signaturesOn = (list: readonly Signature[], c: Conditions): Signature[] =>
  list.map(({ weather, ...s }) => (weather ? { ...s, spread: (s.spread ?? 1) * Math.exp(-weather * Math.max(0, strayOn(c) - QUIET)) } : s));

/** What the course of a rally does to the spread: how long it is, and whether the ball goes where the last one went. */
export const rhythmOf = (f: Flair, shots: number, last: number, side: number): number =>
  (f.early + (f.late - f.early) * lengthOf(shots)) * (last < 0 ? 1 : last === side ? f.same : f.other);

/** How far the rally is from its start to being a long one, 0 to 1. */
const lengthOf = (shots: number): number => Math.max(0, Math.min(1, (shots - EARLY) / (LATE - EARLY)));
