/**
 * What somebody is better or worse at than their attributes say. An attribute is a whole part of the game; here
 * are the things that people on court know each other by: a backhand you can lean on, hands that block anything,
 * always standing in the right place, a víbora that never comes off. Nobody sees them as numbers: they show in
 * where the ball goes.
 *
 * They are in attribute points, 0 is what the attributes say, and what somebody gains here they lose there, so a
 * rating means the same for everybody. A player who has none stored gets the ones that belong to their id, always
 * the same ones: that is how people from before there were qualities got theirs.
 */
import { NOW, Rules } from './craft.ts';
import { Rng, hash, hashText } from './rng.ts';
import type { Shot, SimPlayer, Style } from './types.ts';

export const QUALITIES = [
  /** The two sides of the racket. */
  'forehand', 'backhand',
  /** A ball that is taken after the bounce, before and after the glass. */
  'beforeGlass', 'offGlass',
  /** A ball that comes hard at somebody at the net. */
  'blocking',
  /** Quick legs, and being in the right place without them. */
  'legs', 'position',
  /** One shot. */
  'serve', 'return', 'chiquita', 'lob', 'volley', 'bajada', 'bandeja', 'vibora', 'rulo', 'smash', 'kick', 'drop',
] as const;
export type Quality = (typeof QUALITIES)[number];
export type Qualities = Readonly<Record<Quality, number>>;

/** The most that anybody is better or worse at something. */
const MOST = 24;

/**
 * What 20 points of each are worth, in points won out of a hundred, for a pair that has them both. Measured with
 * `worth.ts`; what counts is how they compare.
 */
export const WORTH: Qualities = {
  forehand: 3.3, backhand: 3.5, beforeGlass: 1.5, offGlass: 2.8, blocking: 2, legs: 1.5, position: 0.9,
  serve: 3.4, return: 0.5, chiquita: 0.4, lob: 3.8, volley: 4.3, bajada: 0.2, bandeja: 0.3, vibora: 0.3, rulo: 0.2, smash: 1.2, kick: 0.3, drop: 0.3,
};
/** The same by the rules of `Rules.Craft`, so that points from then find the same people. */
const WORTH_BEFORE: Qualities = {
  forehand: 3.5, backhand: 3.5, beforeGlass: 1.8, offGlass: 2.8, blocking: 0.8, legs: 1.8, position: 0.8,
  serve: 2.4, return: 0.5, chiquita: 0.4, lob: 1.8, volley: 4.6, bajada: 0.1, bandeja: 0.6, vibora: 0.3, rulo: 0.1, smash: 0.6, kick: 0.3, drop: 0.1,
};

/** What goes with a way to play. The rest is luck. */
const TENDS: Readonly<Record<Style, Partial<Record<Quality, number>>>> = {
  allRounder: {},
  wall: { offGlass: 8, position: 6, legs: -4, vibora: -5, kick: -5 },
  netHunter: { blocking: 9, volley: 6, bandeja: 4, offGlass: -7 },
  lobber: { lob: 5, position: 5, chiquita: 3, legs: -5, smash: -5 },
  bomber: { smash: 9, kick: 7, vibora: 3, chiquita: -6, drop: -6, position: -5 },
  exTennis: { forehand: 6, backhand: 4, beforeGlass: 8, serve: 4, offGlass: -10, position: -6 },
  counterpuncher: { legs: 10, blocking: 5, chiquita: 4, smash: -7, rulo: -4 },
  magician: { vibora: 7, rulo: 7, drop: 7, chiquita: 4, position: -4, legs: -4 },
};

export const NONE: Qualities = Object.fromEntries(QUALITIES.map((k) => [k, 0])) as Record<Quality, number>;

export function qualitiesFor(id: string, style: Style, worth: Qualities = WORTH): Qualities {
  const rng = new Rng(hash(hashText(id), 13));
  const whole = QUALITIES.reduce((s, k) => s + worth[k], 0);
  let q = QUALITIES.map((k) => MOST * rng.tri() + (TENDS[style][k] ?? 0));
  // Good at one thing is worse at another, so that a rating means the same for everybody. A few rounds, because nobody goes past `MOST`.
  for (let round = 0; round < 4; round++) {
    const luck = QUALITIES.reduce((s, k, i) => s + worth[k] * q[i]!, 0) / whole;
    q = q.map((v) => Math.max(-MOST, Math.min(MOST, v - luck)));
  }
  return Object.fromEntries(QUALITIES.map((k, i) => [k, Math.round(10 * q[i]!) / 10])) as Record<Quality, number>;
}

/** Whoever is played by hand is what their training made of them. */
const BY_HAND: readonly string[] = ['me', 'you'];
const made = new WeakMap<SimPlayer, Qualities>();
const madeBefore = new WeakMap<SimPlayer, Qualities>();

export function qualitiesOf(p: SimPlayer, rules: Rules = NOW): Qualities {
  const before = rules === Rules.Craft;
  const known = before ? madeBefore : made;
  let q = known.get(p);
  if (!q) {
    q = p.qualities ? { ...NONE, ...p.qualities } : BY_HAND.includes(p.id) ? NONE : qualitiesFor(p.id, p.style, before ? WORTH_BEFORE : WORTH);
    known.set(p, q);
  }
  return q;
}

/** What is known of them by somebody who has seen a share `known` of it. */
export const faded = (q: Qualities, known: number): Qualities =>
  Object.fromEntries(QUALITIES.map((k) => [k, q[k] * known])) as Record<Quality, number>;

const SHOTS_WITH: ReadonlySet<string> = new Set(QUALITIES);
export const qualityIn = (q: Qualities, shot: Shot): number => (SHOTS_WITH.has(shot) ? q[shot as Quality] : 0);
