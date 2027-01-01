/**
 * What somebody is known for. A stat says how good they are at something; a trait says how they play (Jesse: "These traits should all make players play a
 * certain way, and it goes beyond stats"). A trait is no bargain with an upside and a price: it can be good, bad or neither, and somebody can have several,
 * so a wall who is no threat in attack has both `wall` and `tame`, and one who can do both has only the first.
 *
 * Every trait has up to three layers: what it adds to the stats (`attributes` and `qualities`), what the body does differently (`body`, in the words of a
 * signature), and the `Manner`: what they want from a ball and where they go. `policy.ts` and `rally.ts` follow that one. What a trait is worth in the
 * end comes off everything they can do alike (`TRAIT_WORTH`), so a rating means the same for everybody.
 *
 * Somebody without `SimPlayer.traits` is from before there were any, and plays the way they always did.
 */
import type { Quality } from './qualities.ts';
import { Rng, hash, hashText } from './rng.ts';
import { ATTRIBUTES, type Attribute, type Attributes, type Shot, type Signature, type SimPlayer, type Style } from './types.ts';

export const TRAITS = [
  // What they win points with.
  'smasher', 'flatOverhead', 'hardHitter', 'aggressive', 'tapOutMerchant', 'dropshotKing', 'serviceMaster', 'tame',
  // What they do at the back.
  'wall', 'glassWhisperer', 'glassShy', 'blocker', 'counterpuncher', 'boaster', 'lobber', 'chiquitaArtist', 'slicer', 'tennisPlayer',
  // Legs, and where they stand.
  'quick', 'stationary', 'netRusher', 'backliner', 'poacher', 'escapeArtist', 'lobHunter',
  // Whom they pick, and what they are like.
  'bodyHunter', 'middleMan', 'targetFinder', 'flair', 'iceCold', 'choker', 'slowStarter', 'hothead',
] as const;
export type Trait = (typeof TRAITS)[number];

/**
 * How somebody goes about a ball and a point, all their traits together. Wishes are in chance to win the point, like `Mind.taste`: 0.05 is a clear
 * preference, and with 0.3 they do it whenever they can.
 */
export interface Manner {
  /** Overheads without any spin: a smash or a flat bandeja, never a víbora, a rulo or a kick. */
  flat: boolean;
  /** All the slice there is, on every ball. */
  cuts: boolean;
  /** Topspin on everything after the bounce, and never slice. */
  rolls: boolean;
  /** A ball that has been to the back glass, for one that they could also have had before it. */
  glass: number;
  /** A ball out of the air, for one that they could also have let bounce. */
  air: number;
  /** A ball outside the court. */
  outside: number;
  /** Every bit harder than usual that they hit it: from the back, and out of the air. */
  swing: number;
  punch: number;
  /** The same for a ball that comes hard itself. */
  feeds: number;
  /** A ball that nobody gets to. */
  winner: number;
  /** A ball that lands in, from the back. */
  steady: number;
  /** A ball right at one of the others, between the two of them, and at the weaker one. */
  atBody: number;
  between: number;
  weaker: number;
  /** How often they go up when the pair stays back, and stay back when the pair goes up. */
  up: number;
  stays: number;
  /** They stand where they stand: they don't go along with the ball or with their partner, and only walk up to the net. */
  still: boolean;
  /** How far that goes, 0 to 1: how little they run for a ball that a partner can get to as well, and how seldom they see a smash coming in time. */
  rooted: number;
  /** How much more of the middle is theirs. */
  claims: number;
  /** How often they run across to smash a lob that goes over their partner, when they can be there in time: see `HUNTS`. */
  hunts: number;
  /** How much of the doubt about a ball that may leave the court they don't have, and whether they also run out for a smash from right at the back. */
  eager: number;
  runsOut: boolean;
  /** How sure they are of a weak ball that hangs over the net, at any level. */
  taps: number;
  /** Small steps to every ball, at any level: how good their footwork is at the least, see `Legs.nimble`. */
  nimble: number;
  /** How much they like to show off, 0 to 1, whatever their hands say: see `flairIn`. */
  shows: number;
  /** How much wider everything goes at the start of a match, and how much less wide at the end of a long one. */
  cold: number;
  warm: number;
  /** How much more risk they take when they have just lost a few points in a row. */
  hot: number;
}

const CALM: Readonly<Manner> = {
  flat: false, cuts: false, rolls: false, glass: 0, air: 0, outside: 0, swing: 0, punch: 0, feeds: 0, winner: 0, steady: 0, atBody: 0, between: 0, weaker: 0,
  up: 0, stays: 0, still: false, rooted: 0, claims: 0, hunts: 0, eager: 0, runsOut: false, taps: 0, nimble: 0, shows: 0, cold: 0, warm: 0, hot: 0,
};

export interface TraitSpec {
  /** Points on top of the rest of their game. */
  attributes?: Partial<Attributes>;
  qualities?: Partial<Record<Quality, number>>;
  /** What the engine already knows how to do for a signature. */
  body?: Omit<Signature, 'id'>;
  /** Appetite per shot, in chance to win the point. */
  taste?: Partial<Record<Shot, number>>;
  /** See `Mind`. */
  bold?: number;
  rush?: number;
  /** Metres further from the net than usual that they like to stand there. */
  depth?: number;
  manner?: Partial<Manner>;
}

export const TRAIT_SPECS: Readonly<Record<Trait, TraitSpec>> = {
  smasher: { attributes: { smash: 18 }, qualities: { smash: 10, kick: 8, power: 4 }, taste: { smash: 0.13, kick: 0.12, bandeja: -0.03 }, manner: { punch: 0.03 } },
  flatOverhead: { attributes: { smash: 5, overhead: 3 }, qualities: { smash: 8 }, body: { shots: { smash: { spread: 0.88, pace: 1.03 } } }, taste: { smash: 0.1 }, manner: { flat: true } },
  hardHitter: { attributes: { ground: 5, smash: 4 }, qualities: { power: 20 }, taste: { ground: 0.03, chiquita: -0.05, lob: -0.03 }, manner: { swing: 0.065, punch: 0.06 } },
  aggressive: { qualities: { power: 4 }, taste: { lob: -0.04, smash: 0.03, vibora: 0.03 }, bold: 0.02, rush: 0.03, depth: -0.4, manner: { winner: 0.12, air: 0.05, swing: 0.015, punch: 0.02 } },
  tapOutMerchant: { attributes: { net: 8 }, qualities: { volley: 10 }, taste: { tapout: 0.1 }, depth: -0.5, manner: { taps: 0.7 } },
  dropshotKing: { attributes: { touch: 10 }, qualities: { drop: 20 }, body: { dropFrom: 8.6, shots: { drop: { spread: 0.7, read: 1.35 } } }, taste: { drop: 0.08 } },
  serviceMaster: { attributes: { serve: 20 }, qualities: { serve: 18 }, body: { shots: { serve: { spread: 0.8, pace: 1.08, spin: 1.35, read: 1.25, heavy: 0.4 } } } },
  tame: { attributes: { smash: -14, overhead: -6 }, qualities: { power: -14, smash: -8, kick: -8, vibora: -8, volley: -5 }, taste: { smash: -0.2, kick: -0.2, vibora: -0.1, rulo: -0.08, bandeja: 0.04, drop: -0.06 }, manner: { punch: -0.16, winner: -0.12 } },

  wall: { attributes: { glass: 12, stamina: 8, composure: 6, lob: 5 }, qualities: { consistency: 14, offGlass: 8, blocking: 6, position: 8, smashDefence: 8 }, body: { ball: { hurried: 0.8 } }, taste: { lob: 0.02 }, manner: { steady: 0.25 } },
  glassWhisperer: { attributes: { glass: 18 }, qualities: { offGlass: 18, bajada: 10, smashDefence: 5 }, body: { ball: { offGlass: 0.88, twoWalls: 0.8 } }, taste: { bajada: 0.04 }, manner: { glass: 0.1 } },
  glassShy: { attributes: { glass: -18 }, qualities: { offGlass: -16, bajada: -8 }, body: { ball: { offGlass: 1.2, twoWalls: 1.3 } }, rush: 0.05, manner: { glass: -0.12 } },
  blocker: { attributes: { net: 5 }, qualities: { blocking: 20, beforeGlass: 12 }, body: { ball: { beforeGlass: 0.85 } }, manner: { glass: -0.45, air: 0.04 } },
  counterpuncher: { attributes: { anticipation: 8 }, qualities: { blocking: 12, return: 8, beforeGlass: 6 }, body: { ball: { fast: 0.5 } }, taste: { lob: -0.01 }, manner: { feeds: 0.12 } },
  boaster: { attributes: { glass: 5, touch: 5 }, body: { shots: { boast: { spread: 0.7, read: 1.1 }, sidewall: { spread: 0.7, read: 1.1 } } }, taste: { boast: 0.16, sidewall: 0.1 } },
  lobber: { attributes: { lob: 18 }, qualities: { lob: 12 }, taste: { lob: 0.09 } },
  chiquitaArtist: { attributes: { touch: 9 }, qualities: { chiquita: 20 }, body: { shots: { chiquita: { spread: 0.85 } } }, taste: { chiquita: 0.085 } },
  slicer: { attributes: { touch: 5 }, qualities: { spin: 12, bandeja: 6 }, taste: { bandeja: 0.05, vibora: 0.02, smash: -0.06, kick: -0.12, rulo: -0.1 }, manner: { cuts: true } },
  tennisPlayer: { attributes: { ground: 15, serve: 7 }, qualities: { forehand: 8, backhand: 5, beforeGlass: 8 }, taste: { ground: 0.06, lob: -0.02, chiquita: -0.02 }, rush: 0.04, manner: { rolls: true, swing: 0.07, glass: -0.04 } },

  quick: { attributes: { speed: 18, anticipation: 8 }, qualities: { legs: 14, position: 8 }, body: { legs: { reaction: 0.85, speed: 1.07, reach: 0.08, tired: 0.85 } }, manner: { nimble: 0.8 } },
  stationary: { attributes: { speed: -14 }, qualities: { legs: -10 }, body: { spread: 0.93, legs: { speed: 0.86 } }, manner: { still: true, rooted: 1 } },
  netRusher: { attributes: { net: 6 }, qualities: { volley: 5 }, taste: { volley: 0.02, chiquita: 0.02 }, rush: 0.04, depth: -0.4, manner: { up: 0.85, air: 0.06 } },
  backliner: { attributes: { ground: 5, glass: 4, lob: 4 }, body: { ball: { beforeGlass: 0.92, offGlass: 0.92 }, shots: { lob: { spread: 0.88 }, ground: { spread: 0.9 } } }, manner: { stays: 0.45, air: -0.02 } },
  poacher: { attributes: { anticipation: 5, net: 5 }, qualities: { legs: 5 }, manner: { claims: 0.5, air: 0.04 } },
  escapeArtist: { attributes: { speed: 7, stamina: 5 }, qualities: { smashDefence: 20 }, body: { legs: { reach: 0.05 } }, manner: { eager: 0.8, runsOut: true, outside: 0.3 } },
  lobHunter: { attributes: { smash: 8, anticipation: 4 }, qualities: { smash: 5, kick: 5 }, taste: { smash: 0.05, kick: 0.05 }, manner: { hunts: 1 } },

  bodyHunter: { qualities: { power: 4 }, taste: { lob: -0.01 }, manner: { atBody: 0.09 } },
  middleMan: { manner: { between: 0.07 } },
  targetFinder: { attributes: { anticipation: 4 }, manner: { weaker: 0.1 } },
  flair: { attributes: { touch: 12 }, qualities: { vibora: 4, rulo: 8, drop: 6 }, taste: { rulo: 0.06, vibora: 0.04, drop: 0.05, sidewall: 0.05 }, manner: { shows: 1 } },
  iceCold: { attributes: { composure: 20 }, body: { nerves: { big: 0.72 } } },
  choker: { attributes: { composure: -18 }, body: { nerves: { big: 1.35 } } },
  slowStarter: { attributes: { stamina: 6 }, manner: { cold: 0.5, warm: 0.2 } },
  hothead: { attributes: { composure: -6 }, manner: { hot: 1 } },
};

/** Two that nobody has together, because the one is the other way around. */
const OPPOSITE: readonly (readonly [Trait, Trait])[] = [
  ['smasher', 'tame'], ['hardHitter', 'tame'], ['aggressive', 'tame'], ['tapOutMerchant', 'tame'], ['flatOverhead', 'slicer'], ['flatOverhead', 'tame'], ['tennisPlayer', 'slicer'],
  ['glassWhisperer', 'glassShy'], ['glassWhisperer', 'blocker'], ['wall', 'glassShy'], ['boaster', 'glassShy'], ['wall', 'aggressive'],
  ['quick', 'stationary'], ['netRusher', 'backliner'], ['netRusher', 'stationary'], ['poacher', 'stationary'], ['poacher', 'backliner'], ['escapeArtist', 'stationary'], ['lobHunter', 'stationary'], ['lobHunter', 'backliner'], ['lobHunter', 'tame'],
  ['tapOutMerchant', 'backliner'], ['iceCold', 'choker'], ['iceCold', 'hothead'], ['lobber', 'aggressive'], ['lobber', 'hardHitter'], ['lobber', 'tennisPlayer'], ['middleMan', 'bodyHunter'],
];
export const goTogether = (a: Trait, b: Trait): boolean => a !== b && !OPPOSITE.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
/** The same list with one more, without whatever is its opposite. */
export const withTrait = (list: readonly Trait[], t: Trait): Trait[] => [...list.filter((x) => goTogether(x, t)), t];

/** The most that anybody is known for (Jesse: "I want to allow more than 2 traits for the professional players and for any player at all"). Whoever is drawn has one or two, and now and then three. */
export const MOST_TRAITS = 6;

/** What goes with a kind of player, and how often: the first list is what they are, and the rest is what else they may be. */
const OFTEN: Readonly<Record<Style, { is: Partial<Record<Trait, number>>; also: Partial<Record<Trait, number>> }>> = {
  wall: { is: { wall: 7, glassWhisperer: 3 }, also: { tame: 6, glassWhisperer: 3, lobber: 2, backliner: 2, stationary: 1, boaster: 1, escapeArtist: 1, iceCold: 1 } },
  netHunter: { is: { netRusher: 4, tapOutMerchant: 3, poacher: 3, blocker: 3 }, also: { tapOutMerchant: 2, blocker: 2, poacher: 2, aggressive: 2, glassShy: 2, bodyHunter: 1, quick: 1 } },
  lobber: { is: { lobber: 8, backliner: 2 }, also: { stationary: 2, tame: 2, wall: 2, backliner: 2, iceCold: 1, slicer: 2, targetFinder: 1 } },
  bomber: { is: { smasher: 5, hardHitter: 3, aggressive: 2 }, also: { flatOverhead: 3, hardHitter: 2, bodyHunter: 2, hothead: 2, glassShy: 2, stationary: 1, serviceMaster: 1 } },
  exTennis: { is: { tennisPlayer: 8, serviceMaster: 2 }, also: { glassShy: 5, serviceMaster: 3, flatOverhead: 2, hardHitter: 1, backliner: 1, hothead: 1, blocker: 1 } },
  counterpuncher: { is: { counterpuncher: 4, quick: 4, escapeArtist: 2 }, also: { quick: 3, escapeArtist: 3, chiquitaArtist: 2, middleMan: 1, blocker: 1, wall: 1, tame: 1 } },
  magician: { is: { flair: 4, dropshotKing: 3, boaster: 2, slicer: 2 }, also: { dropshotKing: 2, slicer: 2, chiquitaArtist: 2, boaster: 2, stationary: 2, middleMan: 1, choker: 1 } },
  allRounder: {
    is: { middleMan: 2, targetFinder: 2, chiquitaArtist: 2, iceCold: 2, slicer: 1, quick: 1, serviceMaster: 1, aggressive: 1, poacher: 1, bodyHunter: 1, backliner: 1 },
    also: { choker: 1, slowStarter: 1, hothead: 1, serviceMaster: 1, lobber: 1, counterpuncher: 1, glassWhisperer: 1, tapOutMerchant: 1 },
  },
};
/** Some who like the net run across for the lobs of their partner as well, this often. It is drawn apart, so that everybody else is who they were before there was such a trait. */
const HUNTERS: Partial<Record<Style, number>> = { bomber: 0.15, netHunter: 0.12, counterpuncher: 0.05 };
/** What anybody can be on top of that. */
const NERVES: Partial<Record<Trait, number>> = { iceCold: 2, choker: 2, slowStarter: 2, hothead: 2, targetFinder: 1, middleMan: 1 };

function draw(rng: Rng, from: Partial<Record<Trait, number>>, has: readonly Trait[]): Trait | null {
  const list = (Object.entries(from) as [Trait, number][]).filter(([t]) => has.every((x) => goTogether(x, t)));
  let left = rng.next() * list.reduce((s, [, w]) => s + w, 0);
  for (const [t, w] of list) if ((left -= w) < 0) return t;
  return null;
}

/** How often somebody has a second one that goes with the first, and one more that says something about their nerves. */
const SECOND = 0.6;
const THIRD = 0.2;

/** What somebody made up is known for. The same person always gets the same ones: most people have one or two. */
export function traitsFor(id: string, style: Style): Trait[] {
  const rng = new Rng(hash(hashText(id), 29));
  const out: Trait[] = [];
  const add = (t: Trait | null): void => {
    if (t) out.push(t);
  };
  add(draw(rng, OFTEN[style].is, out));
  if (rng.next() < SECOND) add(draw(rng, OFTEN[style].also, out));
  if (rng.next() < THIRD) add(draw(rng, NERVES, out));
  const hunts = new Rng(hash(hashText(id), 31)).next() < (HUNTERS[style] ?? 0);
  if (hunts && out.length < 3 && out.every((t) => goTogether(t, 'lobHunter'))) out.push('lobHunter');
  return out;
}

/** What somebody is known for when only the kind of player was chosen, and nobody rolls the dice: for whoever plays by hand. */
export const PLAINLY: Readonly<Record<Style, readonly Trait[]>> = {
  wall: ['wall'], netHunter: ['tapOutMerchant'], lobber: ['lobber'], bomber: ['smasher'], exTennis: ['tennisPlayer'], counterpuncher: ['counterpuncher'], magician: ['flair'], allRounder: [],
};

/** The kind of player that is closest to these traits: for the few things that only ask for that, like which racket and which plan somebody likes. */
export function styleFrom(traits: readonly Trait[]): Style {
  let best: Style = 'allRounder';
  let most = 0;
  for (const style of Object.keys(OFTEN) as Style[]) {
    if (style === 'allRounder') continue;
    const { is, also } = OFTEN[style];
    const much = traits.reduce((s, t) => s + (is[t] ?? 0) * 2 + (also[t] ?? 0) * 0.3 + (t === 'lobHunter' ? (HUNTERS[style] ?? 0) : 0), 0);
    if (much > most) [best, most] = [style, much];
  }
  return best;
}

/** The levels at which it was measured what a trait is worth, and what an attribute. */
const RUNGS = [0, 2, 5, 7.2] as const;
type Rungs = readonly [number, number, number, number];
/** What a measured number is at a level in between, and up to `most` of the last step further than that. */
export function between(row: Rungs, rating: number, most = 1.2): number {
  let up = 1;
  while (up < RUNGS.length - 1 && RUNGS[up]! < rating) up++;
  const [low, high] = [RUNGS[up - 1]!, RUNGS[up]!];
  return row[up - 1]! + (row[up]! - row[up - 1]!) * Math.max(0, Math.min(most, (rating - low) / (high - low)));
}
/**
 * What everybody with this trait has less of everything there, in attribute points, so that a rating means the same for them. To a pair of which one has it, one of these is worth about 1 point won out of a hundred at levels 0 and 7, and 2 at levels 2 to 5. Below 0 they get
 * more. Measured with `tools/traits.ts` over people who have them in the combinations that there are.
 */
export const TRAIT_WORTH: Readonly<Record<Trait, Rungs>> = {
  smasher: [-1.3, 0, -0.9, -0.1], flatOverhead: [-0.8, -0.2, -0.5, 0.3], hardHitter: [-1.4, -0.6, -1.9, -1.7],
  aggressive: [-0.3, -0.3, -1.6, -1.6], tapOutMerchant: [-1.5, -0.2, -0.3, 0.8], dropshotKing: [-1.5, 0.4, 2.5, 3.9],
  serviceMaster: [-0.2, 0, -0.2, 0.9], tame: [-4, -4.2, -2.5, -0.8], wall: [-0.1, -0.1, 1.5, 2.8],
  glassWhisperer: [-0.7, -0.2, 0.7, 0.4], glassShy: [-1.4, 0.2, -0.4, -0.5], blocker: [-1.4, -0.8, -1, -0.4],
  counterpuncher: [-1.5, -1, -1.1, -0.5], boaster: [-0.8, -0.6, 0.4, 1], lobber: [-0.9, -1, -0.3, 0.6],
  chiquitaArtist: [-4.7, -0.9, -0.3, -0.1], slicer: [-6.7, -2, -1.8, -2.6], tennisPlayer: [-1.7, -0.1, -1.5, -1.1],
  quick: [1.7, 1.5, 2.1, 3.9], stationary: [-5.9, -4, -2.6, -1.1], netRusher: [-0.3, 0.6, -0.2, 0.5],
  backliner: [-5, -6.6, -4.1, -3], poacher: [-0.8, 0.3, -0.5, 0.2], escapeArtist: [2, 1.1, 0.6, 1.5], lobHunter: [-0.5, 0.1, -0.4, 0.3],
  bodyHunter: [-4.3, -1.5, -1.7, -1.3], middleMan: [-2.4, -0.6, -0.8, -0.1], targetFinder: [-2.3, -0.8, -0.9, -0.3],
  flair: [0.1, 0.6, 0, -0.1], iceCold: [0.4, 0, -0.6, 0.5], choker: [-0.5, 0.2, 0, 1],
  slowStarter: [0.2, -0.3, -0.2, 0.8], hothead: [0.1, -0.1, -0.5, 0.7],
};

/**
 * How much each attribute counts for how good somebody is, compared with the average one: quick legs decide twice as much as anything else at the top, and stamina hardly anything.
 * Measured at the same time as the traits.
 */
const COUNTS: Readonly<Record<Attribute, Rungs>> = {
  speed: [2, 1.3, 1.3, 1.5], anticipation: [1.3, 0.8, 1, 1.3], stamina: [0.5, 0.9, 0.7, 0.3], composure: [0.7, 0.8, 0.9, 0.9],
  net: [1.5, 1.2, 1.1, 0.8], lob: [0.4, 0.9, 0.8, 1], glass: [0.7, 1.1, 1, 1], ground: [1.7, 1.3, 1.4, 1.1],
  overhead: [0.6, 0.6, 0.8, 0.8], smash: [0.9, 1.2, 0.9, 0.9], serve: [0.7, 0.9, 1.3, 1.3], touch: [1, 1.1, 0.8, 1],
};
/** The average of somebody's attributes, in which each one counts for what it is worth on court at this level. */
export const strengthOf = (a: Attributes, rating: number): number => {
  let sum = 0;
  let whole = 0;
  for (const k of ATTRIBUTES) {
    const counts = between(COUNTS[k], rating);
    sum += counts * a[k];
    whole += counts;
  }
  return sum / whole;
};

/** What these traits are worth together at this level, in attribute points. */
export const worthOf = (traits: readonly Trait[], rating: number): number => traits.reduce((s, t) => s + between(TRAIT_WORTH[t], rating), 0);

/** What these traits add to the stats, all together. */
export function bumpsOf<K extends 'attributes' | 'qualities'>(traits: readonly Trait[], what: K): Partial<Record<keyof NonNullable<TraitSpec[K]>, number>> {
  const out: Record<string, number> = {};
  for (const t of traits) for (const [k, v] of Object.entries(TRAIT_SPECS[t][what] ?? {})) out[k] = (out[k] ?? 0) + v;
  return out as Partial<Record<keyof NonNullable<TraitSpec[K]>, number>>;
}

const manners = new WeakMap<readonly Trait[], Manner>();
/** How somebody plays, or null for somebody who has nothing that they are known for. */
export function mannerOf({ traits }: Pick<SimPlayer, 'traits'>): Manner | null {
  if (!traits?.length) return null;
  let m = manners.get(traits);
  if (!m) {
    m = { ...CALM };
    const all = m as unknown as Record<string, number | boolean>;
    for (const t of traits)
      for (const [k, v] of Object.entries(TRAIT_SPECS[t].manner ?? {})) all[k] = typeof v === 'boolean' ? (all[k] as boolean) || v : (all[k] as number) + v;
    manners.set(traits, m);
  }
  return m;
}

/**
 * At the very top somebody knows what such a habit costs, and gives in to it less: this share of it is left at level 0, and all of it from level 2 on. Hands that are as good as
 * perfect already can't make up for it any more, and a level has to mean the same for everybody. Below 0, where only the professionals are, the same goes for always going up, hitting
 * as hard as they can and trying a winner: all of it at level 0, and this share from level `best` on. They still do it more than others, only not when it throws a point away.
 */
const HABIT = { left: 0.35, from: 2, best: -1 };
/** How somebody of this level plays who is like that. */
export function mannerAt(m: Manner | null, level: number): Manner | null {
  if (!m || level >= HABIT.from) return m;
  const share = HABIT.left + (1 - HABIT.left) * Math.max(0, level / HABIT.from);
  const bold = HABIT.left + (1 - HABIT.left) * Math.min(1, Math.max(0, 1 - level / HABIT.best));
  const both = (k: number): number => k * (k < 0 ? share : bold);
  return { ...m, stays: m.stays * share, rooted: m.rooted * share, up: m.up * bold, swing: m.swing * bold, punch: both(m.punch), winner: both(m.winner) };
}

const bodies = new WeakMap<readonly Trait[], readonly Signature[]>();
const NOBODY: readonly Signature[] = [];
/** What the body of somebody does differently, in the words of a signature. The same list for the same traits. */
export function bodyIn({ traits }: Pick<SimPlayer, 'traits'>): readonly Signature[] {
  if (!traits?.length) return NOBODY;
  let list = bodies.get(traits);
  if (!list) bodies.set(traits, (list = traits.flatMap((id) => (TRAIT_SPECS[id].body ? [{ ...TRAIT_SPECS[id].body, id }] : []))));
  return list;
}

const OVERHEADS: ReadonlySet<Shot> = new Set<Shot>(['bandeja', 'vibora', 'rulo', 'smash', 'kick']);
const SPUN: ReadonlySet<Shot> = new Set<Shot>(['vibora', 'rulo', 'kick']);
/** Whether somebody never plays this shot, as long as there is another one. */
export const never = (m: Manner, shot: Shot): boolean => (m.flat ? SPUN.has(shot) : m.cuts && (shot === 'kick' || shot === 'rulo'));

/** The spin that somebody gives a ball that anybody else would give this much: on the dial of the shot, see `SPINS`. `both` is for a dial with topspin and slice. */
export function spinBy(m: Manner, shot: Shot, spin: number, both: boolean): number {
  if (OVERHEADS.has(shot)) return m.flat ? 0 : m.cuts && shot !== 'smash' ? Math.max(0.85, spin) : spin;
  if (m.cuts) return both ? Math.min(-0.6, spin) : Math.max(0.85, spin);
  return m.rolls && both ? Math.max(0.35, spin) : spin;
}
