/**
 * What somebody is better or worse at than their attributes say. An attribute is a whole part of the game; here
 * are the things that people on court know each other by: a backhand you can lean on, hands that block anything,
 * always standing in the right place, a víbora that never comes off. They show in
 * where the ball goes. Together with the attributes they are the stats that everybody can see, see `src/data/stats.ts`.
 *
 * They are in attribute points, 0 is what the attributes say, and what somebody gains here they lose there, so a
 * rating means the same for everybody. A player who has none stored gets the ones that belong to their id, always
 * the same ones: that is how people from before there were qualities got theirs.
 */
import { NOW, Rules } from './craft.ts';
import { Rng, hash, hashText } from './rng.ts';
import { between, bumpsOf, type Trait } from './traits.ts';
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
  /** How hard they hit, and how much spin they get on a ball. Until there were traits both only followed from the level. */
  'power', 'spin',
  /** How seldom they miss a ball that they shouldn't, and how well they choose what to do with one. */
  'consistency', 'choice',
  /** How well they fit in with whoever stands next to them. */
  'teamwork',
  /** Getting a smash back. */
  'smashDefence',
] as const;
export type Quality = (typeof QUALITIES)[number];
export type Qualities = Readonly<Record<Quality, number>>;

/** The ones that were there before there were traits, in the order in which luck gives them out. */
const FIRST: readonly Quality[] = QUALITIES.slice(0, 19);

/** The most that anybody is better or worse at something, by luck and with what they are known for. */
const MOST = 24;
const KNOWN_FOR = 36;

/**
 * What 20 points of each are worth there, in points won out of a hundred, for a pair that has them both, for people from before there were traits. Measured with
 * `worth.ts`; what counts is how they compare. Quick legs decide most among the very best, and a soft serve or lob costs
 * a level 2 more than anybody.
 */
const WORTH: Readonly<Record<Quality, readonly [number, number, number, number]>> = {
  forehand: [2.2, 2.9, 2.4, 2.5], backhand: [3.9, 3.2, 2.4, 2.3], beforeGlass: [1.8, 1.4, 2.2, 1.7], offGlass: [2.5, 2.4, 2.2, 1.4],
  blocking: [5.2, 5.4, 3.4, 2.2], legs: [4.5, 2.4, 1, 0.8], position: [0.8, 0.5, 0.9, 1.4], serve: [3.7, 7.5, 4.9, 4],
  return: [1.6, 2.7, 1.2, 0.7], chiquita: [2.5, 3.5, 2.1, 1.2], lob: [1.9, 5, 2.9, 2.9], volley: [3, 5.2, 3.3, 3],
  bajada: [0.8, 0.1, 0.2, 0.1], bandeja: [0.9, 1, 0.1, 0.2], vibora: [0.6, 0.7, 0.1, 0.1], rulo: [0.5, 0.6, 0.1, 0.1],
  smash: [1.5, 4.8, 2.2, 3], kick: [0.1, 0.4, 0.1, 0.1], drop: [1, 2.2, 0.6, 0.3],
  power: [0, 0, 0, 0], spin: [0, 0, 0, 0], consistency: [0, 0, 0, 0], choice: [0, 0, 0, 0], teamwork: [0, 0, 0, 0], smashDefence: [0, 0, 0, 0],
};
/** And for whoever has traits: measured again, all of them at once, out of the 656,000 points that `tools/traits.ts` played. A good block decides most among the best, and choosing well among beginners. */
const WORTH_NOW: Readonly<Record<Quality, readonly [number, number, number, number]>> = {
  forehand: [2.4, 3.4, 3.3, 3.1], backhand: [2.6, 3.6, 3.1, 2.9], beforeGlass: [1.5, 1.9, 1.7, 2.1], offGlass: [4.2, 4.4, 2.7, 2.4],
  blocking: [8.4, 6.6, 3.7, 2.7], legs: [5.1, 4.7, 2.3, 1.9], position: [1.6, 1.6, 1.7, 2.1], serve: [0.7, 2.1, 1.3, 1.3],
  return: [0.8, 1.7, 1.3, 1], chiquita: [0.8, 1.6, 0.7, 0.4], lob: [1.3, 2.6, 1.7, 1.4], volley: [4.7, 6.4, 3.9, 2.9],
  bajada: [0.7, 0.7, 0.3, 0.4], bandeja: [0.6, 0.3, 0.6, 0.4], vibora: [0.1, 0.1, 0.1, 0.1], rulo: [0.1, 0.3, 0.4, 0.2],
  smash: [0.1, 1.4, 0.9, 1], kick: [0.8, 3, 0.1, 0.1], drop: [0.3, 0.7, 0.5, 0.8], power: [1.3, 1.7, 0.7, 1.6],
  spin: [1.4, 1.2, 0.4, 0.1], consistency: [2.4, 2.5, 1.8, 1.7], choice: [1.3, 2.9, 4.1, 5.4], teamwork: [0.1, 0.7, 0.3, 0.4],
  smashDefence: [2.3, 1.7, 0.6, 0.6],
};
/** The same for one level. */
export const worthAt = (rating: number, table = WORTH_NOW): Qualities => Object.fromEntries(QUALITIES.map((k) => [k, between(table[k], rating, 1)])) as Record<Quality, number>;
/** What one attribute point is worth at those levels when somebody has it on everything, in the same points won out of a hundred, for one of a pair. */
const PER_POINT = [0.92, 1.9, 1.26, 0.98] as const;
/** What these qualities are worth together at this level, in points on every attribute. For anybody who is drawn that is nothing, see `even`. */
export const pointsIn = (q: Qualities, rating: number): number => {
  const worth = worthAt(rating);
  return QUALITIES.reduce((s, k) => s + worth[k] * q[k], 0) / 40 / between(PER_POINT, rating);
};
/** What nobody had before there were traits. */
const NOT_YET = { power: 0, spin: 0, consistency: 0, choice: 0, teamwork: 0, smashDefence: 0 };
/** The same until `Rules.Press`, when a hard ball could still be lobbed at ease, so that points from then find the same people. */
const WORTH_THEN: Qualities = {
  forehand: 3.3, backhand: 3.5, beforeGlass: 1.5, offGlass: 2.8, blocking: 2, legs: 1.5, position: 0.9,
  serve: 3.4, return: 0.5, chiquita: 0.4, lob: 3.8, volley: 4.3, bajada: 0.2, bandeja: 0.3, vibora: 0.3, rulo: 0.2, smash: 1.2, kick: 0.3, drop: 0.3, ...NOT_YET,
};
/** And by the rules of `Rules.Craft`. */
const WORTH_FIRST: Qualities = {
  forehand: 3.5, backhand: 3.5, beforeGlass: 1.8, offGlass: 2.8, blocking: 0.8, legs: 1.8, position: 0.8,
  serve: 2.4, return: 0.5, chiquita: 0.4, lob: 1.8, volley: 4.6, bajada: 0.1, bandeja: 0.6, vibora: 0.3, rulo: 0.1, smash: 0.6, kick: 0.3, drop: 0.1, ...NOT_YET,
};

/** What goes with a way to play, for somebody from before there were traits. The rest is luck. */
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

/** Good at one thing is worse at another, so that a rating means the same for everybody. A few rounds, because nobody goes past `most`. */
function even(list: readonly Quality[], raw: number[], worth: Qualities, most: number): Qualities {
  const whole = list.reduce((s, k) => s + worth[k], 0);
  let q = raw;
  for (let round = 0; round < 4; round++) {
    const luck = list.reduce((s, k, i) => s + worth[k] * q[i]!, 0) / whole;
    q = q.map((v) => Math.max(-most, Math.min(most, v - luck)));
  }
  return { ...NONE, ...Object.fromEntries(list.map((k, i) => [k, Math.round(10 * q[i]!) / 10])) };
}

/** What somebody from before there were traits is better and worse at. */
export function qualitiesFor(id: string, style: Style, worth: Qualities): Qualities {
  const rng = new Rng(hash(hashText(id), 13));
  return even(FIRST, FIRST.map((k) => MOST * rng.tri() + (TENDS[style][k] ?? 0)), worth, MOST);
}

/** And what somebody is who is known for these traits. Without `luck` there is nothing else. */
export function qualitiesWith(id: string, traits: readonly Trait[], worth: Qualities, luck = 1): Qualities {
  const rng = new Rng(hash(hashText(id), 13));
  const more = bumpsOf(traits, 'qualities');
  return even(QUALITIES, QUALITIES.map((k) => luck * MOST * rng.tri() + (more[k] ?? 0)), worth, KNOWN_FOR);
}

/** Whoever is played by hand is what their training made of them, and what they are known for. */
const BY_HAND: readonly string[] = ['me', 'you'];
/** What everybody has, by the rules of `Rules.Craft`, by those until `Rules.Press`, and by those of today. */
const made = [0, 1, 2].map(() => new WeakMap<SimPlayer, Qualities>());

export function qualitiesOf(p: SimPlayer, rules: Rules = NOW): Qualities {
  const age = rules === Rules.Craft ? 0 : rules < Rules.Press ? 1 : 2;
  const known = made[age]!;
  let q = known.get(p);
  if (!q) {
    if (p.qualities) q = { ...NONE, ...p.qualities };
    else if (p.traits) q = qualitiesWith(p.id, p.traits, worthAt(p.level ?? p.rating), BY_HAND.includes(p.id) ? 0 : 1);
    else q = BY_HAND.includes(p.id) ? NONE : qualitiesFor(p.id, p.style, age === 0 ? WORTH_FIRST : age === 1 ? WORTH_THEN : worthAt(p.rating, WORTH));
    known.set(p, q);
  }
  return q;
}

/** What is known of them by somebody who has seen a share `known` of it. */
export const faded = (q: Qualities, known: number): Qualities =>
  Object.fromEntries(QUALITIES.map((k) => [k, q[k] * known])) as Record<Quality, number>;

const SHOTS_WITH: ReadonlySet<string> = new Set(QUALITIES);
export const qualityIn = (q: Qualities, shot: Shot): number => (SHOTS_WITH.has(shot) ? q[shot as Quality] : 0);
