import type { Mind } from './context.ts';
import { NOW, Rules } from './craft.ts';
import { LEVELS } from './levels.ts';
import { Rng, hash, hashText } from './rng.ts';
import { flairOf } from './signature.ts';
import { ATTRIBUTES, STYLES, type Attribute, type Attributes, type Shot, type SimPlayer, type Side, type Style } from './types.ts';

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

/** The characters you meet on court. Each one is strong somewhere and beatable somewhere else. */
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

/** The average attribute of somebody with this rating. */
export const attributeLevel = (rating: number): number => 72.6 - 3.95 * rating;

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

/** What this style gets on top of the average attribute, so that a rating means the same for everybody. */
export function talentOf(style: Style, rating: number, rules: Rules = NOW): number {
  const [middle, perLevel] = rules < Rules.Reflex ? TALENT_BEFORE[style] : rules < Rules.Together ? TALENT_APART[style] : rules < Rules.Force ? TALENT_PASSED[style] : rules < Rules.Home ? TALENT_HUNG[style] : rules < Rules.Steps ? TALENT_RAN[style] : rules < Rules.Sharp ? TALENT_DULL[style] : STYLE_SPECS[style].talent;
  return middle + perLevel * (rating - 5);
}

/** The other way around: the level that belongs to these attributes, whatever the rating says. */
export function levelOf(attributes: Attributes, style: Style, rules: Rules = NOW): number {
  const mean = ATTRIBUTES.reduce((s, k) => s + attributes[k], 0) / ATTRIBUTES.length;
  // The average is a straight line in the level, so two points are enough to read it backwards.
  const at = (level: number): number => attributeLevel(level) + talentOf(style, level, rules);
  return (at(0) - mean) / (at(0) - at(1));
}

/**
 * How much somebody likes to show off, 0 to 1. Magicians do, and so does anybody whose touch is far
 * better than the rest of their game. Whoever is plain solid never does.
 */
export function flairIn(p: Pick<SimPlayer, 'attributes' | 'style'>): number {
  const mean = ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length;
  const hands = (p.attributes.touch - mean - 7) / 16;
  return Math.max(0, Math.min(1, p.style === 'magician' ? 0.75 + hands * 0.25 : hands * 0.7));
}

/** 0 for a beginner, 1 for a level 1, and a little more for the few above that. */
export const wisdomOf = (rating: number): number => Math.max(0, (8.6 - Math.max(LEVELS.best, rating)) / 7.6);

/** How much of a master's eye somebody of this level has: all of it at level 0, a bit less with every level after it, and nothing at level 8. */
export const sharpnessOf = (rating: number): number => Math.max(0, 1 - Math.max(LEVELS.best, rating) / LEVELS.bottom);

const clamp = (v: number): number => Math.max(1, Math.min(99, v));

/** The same with this much more of everything. */
export const raised = (a: Attributes, by: number): Attributes =>
  Object.fromEntries(ATTRIBUTES.map((k) => [k, Math.round(clamp(a[k] + by) * 10) / 10])) as Attributes;

export function attributesFor(rating: number, style: Style, seed: number, rules: Rules = NOW): Attributes {
  const rng = new Rng(hash(seed, 11));
  const spec = STYLE_SPECS[style];
  const base = attributeLevel(rating) + talentOf(style, rating, rules);
  const raw = ATTRIBUTES.map((k) => (spec.attributes[k] ?? 0) + rng.tri() * 9);
  // Luck moves talent from one place to another, but never makes the player better overall.
  const mean = raw.reduce((s, v) => s + v, 0) / raw.length;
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
  /** The rules that they are for. People from before have the talent of then. */
  rules?: Rules;
}

/** Builds a player from an id and a rating. The same input always gives the same player. */
export function makePlayer(from: PlayerSeed): SimPlayer {
  const seed = hashText(from.id);
  const rng = new Rng(seed);
  const style = from.style ?? rng.pick(STYLES);
  const side = from.side ?? (rng.next() < 0.5 ? 'left' : 'right');
  const wisdom = wisdomOf(from.rating);
  return {
    id: from.id,
    name: from.name ?? from.id,
    rating: from.rating,
    attributes: attributesFor(from.rating, style, seed, from.rules),
    style,
    side,
    leftHanded: rng.next() < 0.11,
    backhandGap: Math.round((0.12 + 0.3 * rng.next() * (1.2 - 0.5 * wisdom)) * 100) / 100,
  };
}

/** Somebody without any profile: every attribute at the level's average. */
export function plainPlayer(id: string, rating: number, side: Side = 'left'): SimPlayer {
  const v = attributeLevel(rating);
  const attributes = Object.fromEntries(ATTRIBUTES.map((k) => [k, v])) as Record<Attribute, number>;
  return { id, name: id, rating, attributes, style: 'allRounder', side, leftHanded: false, backhandGap: 0.25 };
}

/** The way a player thinks follows from level and style. */
export function mindOf(p: SimPlayer): Mind {
  const w = wisdomOf(p.level ?? p.rating);
  const spec = STYLE_SPECS[p.style];
  const raw = 1 - w;
  const taste: Partial<Record<Shot, number>> = { ...spec.taste };
  // An 8 smashes balls he shouldn't.
  taste.smash = (taste.smash ?? 0) + 0.07 * raw;
  taste.kick = (taste.kick ?? 0) + 0.05 * raw;
  const flair = flairOf(p);
  return {
    noise: (0.116 + 0.033 * raw) * (flair ? flair.noise : 1),
    sight: 0.59 - 0.13 * raw,
    sharp: sharpnessOf(p.level ?? p.rating),
    taste,
    bold: spec.bold + 0.015 * raw,
    rush: Math.max(-0.04, spec.rush + 0.05 * raw),
    lost: 0.03 + 0.13 * Math.max(0, raw),
    netDepth: spec.netDepth,
  };
}
