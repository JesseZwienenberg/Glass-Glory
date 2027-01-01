/**
 * Somebody who belongs to a group: a professional, somebody I know, or one of the random players. What is said about them here is theirs for good; everything that is
 * left out is drawn from their id and level, always the same. Pure, and without any people in it: the professionals are in `src/data/professionals.ts`, the random ones in
 * `crowd.ts`, and the people I know are only on the phone, never in this repository (`docs/REAL_PLAYERS.md`).
 */
import type { Body } from '../data/cast.ts';
import type { OutfitId } from '../data/outfits.ts';
import { attributesFor, makePlayer } from '../sim/players.ts';
import { qualitiesWith, worthAt, type Quality } from '../sim/qualities.ts';
import { hash, hashText } from '../sim/rng.ts';
import { bumpsOf, strengthOf, styleFrom, type Trait } from '../sim/traits.ts';
import { ATTRIBUTES, type Attributes, type Side, type SimPlayer } from '../sim/types.ts';
import { withStats, type StatsByHand } from './byHand.ts';
import type { Said } from './describe.ts';
import { plainLook } from './plain.ts';

export const GROUPS = ['pros', 'own', 'random'] as const;
export type Group = (typeof GROUPS)[number];

/** Somebody to play with, and how many matches it has been. */
export interface Mate { id: string; times: number }

export interface Known {
  /** Never changes, and is never used for somebody else. Everything that is drawn follows from it. */
  id: string;
  group: Group;
  first: string;
  /** Of people I know perhaps only a letter, when whoever is logged in may not see more. */
  last: string;
  /** What the scoreboard and the tags on court say, when that is not what is usual for the group: see `calledOf`. */
  called?: string;
  woman?: boolean;
  /** What everybody sees, from 9 to 0. Lower is stronger. */
  rating: number;
  /** How good they really are, when that is something else. It may go below 0. */
  level?: number;
  /** How good they turn out to be with these traits and stats, when `level` had to be something else for that: see `fit` in `src/data/professionals.ts`. Only for guesses beforehand. */
  strength?: number;
  side?: Side;
  /** How much they want that side: 2 is always, 1 is strongly. Of two partners who want the same one, whoever wants it most gets it. */
  insists?: number;
  leftHanded?: boolean;
  /** Place in the ranking. Two people can share one. */
  rank?: number;
  /** The flag they play under. */
  nation?: Nation;
  /** The id of who they play with. */
  partner?: string;
  /** Who they have played matches with, and how many: whoever comes first here is suggested when they are chosen for a friendly. Without it that is `partner`. */
  mates?: readonly Mate[];
  club?: string;
  /** One short sentence for the match sheet. */
  line?: string;
  traits?: readonly Trait[];
  /** Only what stands out, from 0 to 100 as on the screens. The rest moves a little, so that all of it together still fits the level. */
  stats?: StatsByHand;
  body?: Partial<Body>;
  /** Plays the backhand with both hands on the racket. */
  twoHanded?: boolean;
  /** 'normal': when they serve, their partner always starts on the other half, so never in the Australian formation. */
  formation?: 'normal';
  /** What they always wear, whatever the others on their side have on. */
  outfit?: OutfitId;
  /** What was written about them in plain words. All of the above that it says something about follows from it: see `describe.ts`. Never shown. */
  said?: Said;
}

/** As in the address of a website. */
export type Nation = 'es' | 'ar' | 'br' | 'pt';

export const levelIn = (k: Known): number => k.level ?? k.rating;
export const strengthIn = (k: Known): number => k.strength ?? levelIn(k);

/** Words between a first and a last name, which don't count for the letter. */
const BETWEEN = new Set(['de', 'den', 'der', 'het', 'van', 'te', 'ten', 'ter', 'in', 'op', 'von', 'la', 'el', 'al', 'da', 'di', 'du', 'dos', 'del', 'le', 'bin', 'ben']);
/** "van der Lob" becomes "L.". */
export function letterOf(last: string): string {
  const words = last.trim().split(/\s+/).filter(Boolean);
  // "'t Hof" as well: the letter is the first real one of the name itself.
  const name = words.find((w, i) => i === words.length - 1 || !(BETWEEN.has(w.toLowerCase()) || w.startsWith("'") || w.startsWith('’'))) ?? '';
  const letter = Array.from(name).find((c) => /\p{L}/u.test(c));
  return letter ? `${letter.toUpperCase()}.` : '';
}
const joined = (...parts: string[]): string => parts.filter(Boolean).join(' ');

/** Of people I know only the letter, unless `whole`: this is the name that careers and matches keep. */
export const nameIn = (k: Known, whole = false): string => joined(k.first, k.group === 'own' && !whole ? letterOf(k.last) : k.last);
/** On court: a professional by the last name, people I know with their letter, and the others by their first name (then there is nothing to say here). */
export const calledOf = (k: Known, whole = false): string | undefined => k.called ?? (k.group === 'pros' ? k.last || k.first : k.group === 'own' ? nameIn(k, whole) : undefined);
/** There is more of the last name than the letter. */
export const hasWholeName = (k: Known): boolean => k.group === 'own' && k.last !== '' && letterOf(k.last) !== k.last;

/**
 * How far people differ from an all-round player of their level, as a share of what is usual for somebody who is made up for a career. Jesse: "make them pretty balanced, but
 * still randomize the stats. Just not with a huge variance."
 */
const EVEN = { attributes: 0.7, qualities: 0.3 };
/** How much of what a trait adds to the stats is there when nobody has said that they have it. */
const MILD = 0.45;
/** How many of those who aren't described are known for something. */
const KNOWN_FOR = 0.75;

/** The attributes of `attributesFor` with less luck in them and `share` of what the traits give, exactly as strong. */
function evened(rating: number, traits: readonly Trait[], share: number, id: string): Attributes {
  const all = attributesFor(rating, { style: styleFrom(traits), traits }, hashText(id));
  const more = bumpsOf(traits, 'attributes');
  const bumps = Object.fromEntries(ATTRIBUTES.map((k) => [k, more[k] ?? 0])) as Attributes;
  const [middle, known] = [strengthOf(all, rating), strengthOf(bumps, rating)];
  return Object.fromEntries(ATTRIBUTES.map((k) => {
    const theirs = bumps[k] - known;
    const luck = all[k] - middle - theirs;
    return [k, Math.round(10 * Math.max(1, Math.min(99, middle + share * theirs + EVEN.attributes * luck))) / 10];
  })) as Attributes;
}

/** Somebody of a group as a player. The same person always plays the same way. */
export function personFrom(k: Known): SimPlayer {
  const level = levelIn(k);
  const drawn = makePlayer({ id: k.id, name: nameIn(k), rating: level, ...(k.side ? { side: k.side } : {}), ...(k.traits ? { traits: k.traits, style: styleFrom(k.traits) } : {}) });
  const traits = k.traits ?? ((hash(hashText(k.id), 41) >>> 0) / 2 ** 32 < KNOWN_FOR ? drawn.traits!.slice(0, 1) : []);
  const share = k.traits ? 1 : MILD;
  const qualities = qualitiesWith(k.id, traits, worthAt(level), EVEN.qualities / share);
  const made: SimPlayer = {
    ...drawn, traits, style: styleFrom(traits),
    attributes: evened(level, traits, share, k.id),
    qualities: Object.fromEntries(Object.entries(qualities).map(([q, v]) => [q, Math.round(10 * share * v) / 10])) as Record<Quality, number>,
    ...(k.leftHanded === undefined ? {} : { leftHanded: k.leftHanded }),
    ...(k.twoHanded ? { twoHanded: true } : {}),
    ...(k.formation ? { formation: k.formation } : {}),
  };
  return { ...withStats(made, k.stats ?? {}), rating: k.rating, ...(level === k.rating ? {} : { level }), ...(k.strength === undefined ? {} : { strength: k.strength }) };
}

/** How somebody looks, as far as that was said. Whoever comes out of the database looks plain in everything else. */
export const looksOf = (k: Known): Partial<Body> => ({ ...(k.group === 'own' ? plainLook(k.id, k.woman === true, k.body) : {}), ...(k.woman === undefined ? {} : { woman: k.woman }), ...k.body });
