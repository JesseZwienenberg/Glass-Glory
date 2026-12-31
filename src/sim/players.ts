import type { Mind } from './context.ts';
import { NOW, Rules } from './craft.ts';
import { LEVELS } from './levels.ts';
import { Rng, hash, hashText } from './rng.ts';
import { flairOf } from './signature.ts';
import { TRAIT_SPECS, bumpsOf, mannerOf, strengthOf, traitsFor, worthOf, type Trait } from './traits.ts';
import { qualitiesOf } from './qualities.ts';
import { ATTRIBUTES, STYLES, type Attribute, type Attributes, type Plays, type Shot, type SimPlayer, type Side, type Style } from './types.ts';

interface StyleSpec {
  /** Strengths and weaknesses around the level's average. */
  attributes: Partial<Attributes>;
  /**
   * Added to every attribute. Some profiles fit together better than others, so the same rating
   * takes a little more or less talent. Set from `npm run calibrate -- --only=styles`.
   */
  talent: readonly [number, number];
  taste: Partial<Record<Shot, number>>;
  bold: number;
  rush: number;
  netDepth: number;
}

/**
 * The kinds of players there are. For everybody since there are traits it only says which of those they are likely to have, and which racket and which plan they like. Whoever is from
 * before that plays by it.
 */
export const STYLE_SPECS: Record<Style, StyleSpec> = {
  allRounder: { attributes: {}, talent: [1.62, 0.011], taste: {}, bold: 0, rush: 0, netDepth: 3.2 },
  wall: {
    attributes: { glass: 16, stamina: 10, composure: 7, lob: 6, smash: -16, overhead: -9, net: -10, speed: -6 },
    talent: [1.06, -0.253],
    taste: { lob: 0.03, smash: -0.04, kick: -0.04, drop: -0.03 },
    bold: -0.01,
    rush: -0.015,
    netDepth: 3.4,
  },
  netHunter: {
    attributes: { net: 16, overhead: 8, anticipation: 5, speed: 3, glass: -16, lob: -6, ground: -6 },
    talent: [2.14, 0.064],
    taste: { volley: 0.03, chiquita: 0.03, bandeja: 0.02 },
    bold: 0.01,
    rush: 0.04,
    netDepth: 2.8,
  },
  lobber: {
    attributes: { lob: 18, touch: 6, composure: 6, glass: 4, smash: -14, ground: -10, speed: -4 },
    talent: [1.39, -0.355],
    taste: { lob: 0.045, smash: -0.03 },
    bold: -0.01,
    rush: -0.02,
    netDepth: 3.3,
  },
  bomber: {
    attributes: { smash: 22, ground: 8, serve: 4, glass: -12, touch: -10, composure: -6, speed: -4 },
    talent: [1.77, 0.148],
    taste: { smash: 0.06, kick: 0.05, ground: 0.02, chiquita: -0.03 },
    bold: 0.03,
    rush: 0.02,
    netDepth: 3.2,
  },
  exTennis: {
    attributes: { ground: 18, serve: 10, speed: 4, smash: 4, glass: -22, lob: -6, touch: -6 },
    talent: [0.88, 0.043],
    taste: { ground: 0.05, bajada: 0.02, lob: -0.04, bandeja: -0.02 },
    bold: 0.01,
    rush: 0.06,
    netDepth: 3.3,
  },
  counterpuncher: {
    attributes: { speed: 14, anticipation: 10, glass: 5, smash: -14, net: -8, serve: -8, overhead: -6 },
    talent: [1.27, -0.022],
    taste: { block: 0.02, chiquita: 0.03, smash: -0.02 },
    bold: -0.01,
    rush: -0.01,
    netDepth: 3.5,
  },
  magician: {
    attributes: { touch: 20, overhead: 10, lob: 5, net: 3, stamina: -12, composure: -6, speed: -5, ground: -5 },
    talent: [2.67, -0.035],
    taste: { drop: 0.035, vibora: 0.03, rulo: 0.03, chiquita: 0.025 },
    bold: 0.01,
    rush: 0,
    netDepth: 3,
  },
};

/** What somebody without any traits has more than the average attribute, for level 5 and per level: what they are good at counts for more than what they are bad at costs them. */
const ANYBODY = [1.62, 0.011] as const;
/** How much less of everything goes with one level. */
const PER_LEVEL = 3.95;
/** The average attribute of somebody with this rating. */
export const attributeLevel = (rating: number): number => 72.6 - PER_LEVEL * rating;

/** The `talent` of every style before `Rules.Reflex`, from when they had time for everything. The puzzles need the same people as when they were made. */
const TALENT_BEFORE: Record<Style, readonly [number, number]> = {
  allRounder: [1.77, -0.045], wall: [1.87, -0.3], netHunter: [1.58, 0.07], lobber: [1.98, -0.435],
  bomber: [1.94, 0.19], exTennis: [0.27, 0.07], counterpuncher: [1.1, -0.035], magician: [2.28, 0.08],
};
/** And from then until `Rules.Together`, when a pair at the net left more room between them. */
const TALENT_APART: Record<Style, readonly [number, number]> = {
  allRounder: [1.8, -0.049], wall: [1.89, -0.3], netHunter: [1.73, 0.064], lobber: [2.1, -0.506],
  bomber: [1.85, 0.155], exTennis: [-0.09, 0.219], counterpuncher: [1.12, 0.037], magician: [2.42, -0.017],
};
/** And in between, until `Rules.Force`, when a hard ball from the back still went past a pair at the net. */
const TALENT_PASSED: Record<Style, readonly [number, number]> = {
  allRounder: [1.86, -0.026], wall: [1.63, -0.306], netHunter: [1.7, 0.139], lobber: [1.76, -0.445],
  bomber: [2.01, 0.043], exTennis: [0.06, 0.142], counterpuncher: [1.51, 0.068], magician: [2.27, -0.015],
};
/** And until `Rules.Home`, when a smash hung in the air behind the glass. */
const TALENT_HUNG: Record<Style, readonly [number, number]> = {
  allRounder: [1.75, -0.031], wall: [1.6, -0.221], netHunter: [1.42, 0.081], lobber: [1.54, -0.343],
  bomber: [2.36, 0.07], exTennis: [0.61, 0.105], counterpuncher: [1.17, -0.03], magician: [2.34, -0.032],
};
/** And until `Rules.Steps`, when everybody ran flat out to a place a metre further. */
const TALENT_RAN: Record<Style, readonly [number, number]> = {
  allRounder: [1.75, -0.031], wall: [1.4, -0.221], netHunter: [1.6, 0.081], lobber: [1.3, -0.343],
  bomber: [2.2, 0.13], exTennis: [0.75, 0.105], counterpuncher: [1.17, -0.03], magician: [2.34, -0.08],
};
/** And until `Rules.Sharp`, when good players judged a ball hardly better than beginners. */
const TALENT_DULL: Record<Style, readonly [number, number]> = {
  allRounder: [1.72, -0.002], wall: [1.17, -0.381], netHunter: [2.19, 0.195], lobber: [1.19, -0.5],
  bomber: [1.91, 0.248], exTennis: [0.9, 0.207], counterpuncher: [0.93, -0.1], magician: [2.52, -0.055],
};

/** What whoever plays like this gets on top of the average attribute, so that a rating means the same for everybody. */
export function talentOf({ style, traits }: Plays, rating: number, rules: Rules = NOW): number {
  if (traits) return ANYBODY[0] + ANYBODY[1] * (rating - 5) - worthOf(traits, rating);
  const [middle, perLevel] = rules < Rules.Reflex ? TALENT_BEFORE[style] : rules < Rules.Together ? TALENT_APART[style] : rules < Rules.Force ? TALENT_PASSED[style] : rules < Rules.Home ? TALENT_HUNG[style] : rules < Rules.Steps ? TALENT_RAN[style] : rules < Rules.Sharp ? TALENT_DULL[style] : STYLE_SPECS[style].talent;
  return middle + perLevel * (rating - 5);
}

/** The other way around: the level that belongs to these attributes, whatever the rating says. */
export function levelOf(attributes: Attributes, plays: Plays, rules: Rules = NOW): number {
  if (plays.traits) {
    // What a trait and an attribute are worth changes a little with the level: a few rounds and it is right.
    let level = 5;
    for (let round = 0; round < 16; round++) level += (0.8 * (attributeLevel(level) + talentOf(plays, level) - strengthOf(attributes, level))) / PER_LEVEL;
    return level;
  }
  const mean = ATTRIBUTES.reduce((s, k) => s + attributes[k], 0) / ATTRIBUTES.length;
  // The average is a straight line in the level, so two points are enough to read it backwards.
  const at = (level: number): number => attributeLevel(level) + talentOf(plays, level, rules);
  return (at(0) - mean) / (at(0) - at(1));
}

/**
 * How much somebody likes to show off, 0 to 1. Somebody known for it does, and so does anybody whose touch is far
 * better than the rest of their game. Whoever is plain solid never does.
 */
export function flairIn(p: Pick<SimPlayer, 'attributes'> & Plays): number {
  const mean = ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length;
  const hands = (p.attributes.touch - mean - 7) / 16;
  return Math.max(0, Math.min(1, (p.traits ? (mannerOf(p)?.shows ?? 0) > 0 : p.style === 'magician') ? 0.75 + hands * 0.25 : hands * 0.7));
}

/** 0 for a beginner, 1 for a level 1, and a little more for the few above that. */
export const wisdomOf = (rating: number): number => Math.max(0, (8.6 - Math.max(LEVELS.best, rating)) / 7.6);

/** How much of a master's eye somebody of this level has: all of it at level 0, a bit less with every level after it, and nothing at level 8. */
export const sharpnessOf = (rating: number): number => Math.max(0, 1 - Math.max(LEVELS.best, rating) / LEVELS.bottom);

const clamp = (v: number): number => Math.max(1, Math.min(99, v));

/** The same with this much more of everything. */
export const raised = (a: Attributes, by: number): Attributes =>
  Object.fromEntries(ATTRIBUTES.map((k) => [k, Math.round(clamp(a[k] + by) * 10) / 10])) as Attributes;

const asAttributes = (list: readonly number[]): Attributes => Object.fromEntries(ATTRIBUTES.map((k, i) => [k, list[i]!])) as Attributes;

export function attributesFor(rating: number, plays: Plays, seed: number, rules: Rules = NOW): Attributes {
  const rng = new Rng(hash(seed, 11));
  const more = plays.traits ? bumpsOf(plays.traits, 'attributes') : STYLE_SPECS[plays.style].attributes;
  const base = attributeLevel(rating) + talentOf(plays, rating, rules);
  const raw = ATTRIBUTES.map((k) => (more[k] ?? 0) + rng.tri() * 9);
  // Luck moves talent from one place to another, but never makes the player better overall.
  const mean = plays.traits ? strengthOf(asAttributes(raw), rating) : raw.reduce((s, v) => s + v, 0) / raw.length;
  const out = {} as Attributes;
  ATTRIBUTES.forEach((k, i) => {
    out[k] = Math.round(clamp(base + raw[i]! - mean) * 10) / 10;
  });
  return out;
}

export interface PlayerSeed {
  id: string;
  name?: string;
  rating: number;
  style?: Style;
  side?: Side;
  /** What they are known for, when that is not left to who they are, or null for somebody from before there were traits. */
  traits?: readonly Trait[] | null;
  /** The rules that they are for. People from before have the talent of then, and no traits. */
  rules?: Rules;
}

/** Builds a player from an id and a rating. The same input always gives the same player. */
export function makePlayer(from: PlayerSeed): SimPlayer {
  const seed = hashText(from.id);
  const rng = new Rng(seed);
  const style = from.style ?? rng.pick(STYLES);
  const side = from.side ?? (rng.next() < 0.5 ? 'left' : 'right');
  const wisdom = wisdomOf(from.rating);
  const traits = from.traits === null || from.rules !== undefined ? undefined : (from.traits ?? traitsFor(from.id, style));
  return {
    id: from.id,
    name: from.name ?? from.id,
    rating: from.rating,
    attributes: attributesFor(from.rating, { style, ...(traits ? { traits } : {}) }, seed, from.rules),
    style,
    ...(traits ? { traits } : {}),
    side,
    leftHanded: rng.next() < 0.11,
    backhandGap: Math.round((0.12 + 0.3 * rng.next() * (1.2 - 0.5 * wisdom)) * 100) / 100,
  };
}

/** Somebody from before there were traits, exactly as good as they were, but now known for something. `reshaped`: what their style gave them makes place for what the traits give. */
export function knownAs(p: SimPlayer, traits: readonly Trait[], reshaped = true): SimPlayer {
  const level = levelOf(p.attributes, { style: p.style });
  const less = STYLE_SPECS[p.style].attributes;
  const more = bumpsOf(traits, 'attributes');
  const shape = asAttributes(ATTRIBUTES.map((k) => p.attributes[k] + (reshaped ? (more[k] ?? 0) - (less[k] ?? 0) : 0)));
  const off = attributeLevel(level) + talentOf({ style: p.style, traits }, level) - strengthOf(shape, level);
  return { ...p, traits, attributes: raised(shape, off) };
}

/** Somebody without any profile: every attribute at the level's average. */
export function plainPlayer(id: string, rating: number, side: Side = 'left'): SimPlayer {
  const v = attributeLevel(rating);
  const attributes = Object.fromEntries(ATTRIBUTES.map((k) => [k, v])) as Record<Attribute, number>;
  return { id, name: id, rating, attributes, style: 'allRounder', side, leftHanded: false, backhandGap: 0.25 };
}

/** What somebody likes and doesn't like, with all their traits together. */
function likingsOf(traits: readonly Trait[]): Pick<StyleSpec, 'taste' | 'bold' | 'rush' | 'netDepth'> {
  const taste: Partial<Record<Shot, number>> = {};
  const all = { taste, bold: 0, rush: 0, netDepth: STYLE_SPECS.allRounder.netDepth };
  for (const t of traits) {
    const spec = TRAIT_SPECS[t];
    for (const [shot, v] of Object.entries(spec.taste ?? {}) as [Shot, number][]) taste[shot] = (taste[shot] ?? 0) + v;
    all.bold += spec.bold ?? 0;
    all.rush += spec.rush ?? 0;
    all.netDepth += spec.depth ?? 0;
  }
  return all;
}

/** What 20 points of choosing well are: this much less misjudgement, more of the shots there are that they think of, and of the eye of a master. */
const CHOOSES = { noise: 0.25, sight: 0.08, sharp: 0.16 };

/** The way a player thinks follows from their level and from what they are known for. */
export function mindOf(p: SimPlayer): Mind {
  const w = wisdomOf(p.level ?? p.rating);
  const spec = p.traits ? likingsOf(p.traits) : STYLE_SPECS[p.style];
  const good = qualitiesOf(p).choice / 20;
  const raw = 1 - w;
  const taste: Partial<Record<Shot, number>> = { ...spec.taste };
  // An 8 smashes balls he shouldn't.
  taste.smash = (taste.smash ?? 0) + 0.07 * raw;
  taste.kick = (taste.kick ?? 0) + 0.05 * raw;
  const flair = flairOf(p);
  return {
    noise: (0.116 + 0.033 * raw) * (flair ? flair.noise : 1) * Math.exp(-CHOOSES.noise * good),
    sight: 0.59 - 0.13 * raw + CHOOSES.sight * good,
    sharp: Math.max(0, Math.min(1, sharpnessOf(p.level ?? p.rating) + CHOOSES.sharp * good)),
    taste,
    bold: spec.bold + 0.015 * raw,
    rush: Math.max(-0.04, spec.rush + 0.05 * raw),
    lost: 0.03 + 0.13 * Math.max(0, raw),
    netDepth: spec.netDepth,
  };
}
