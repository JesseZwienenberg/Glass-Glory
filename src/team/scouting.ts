/** What we know about somebody, and what we have to guess. */
import { attributeLevel, talentOf } from '../sim/players.ts';
import type { Trait } from '../sim/traits.ts';
import { ATTRIBUTES, type Attribute, type Attributes, type SimPair } from '../sim/types.ts';
import { clamp, round3 } from './squad.ts';
import type { Knowledge, SimPlayer } from './types.ts';

/** From this much knowledge on, you have seen somebody play often enough to know what they are known for. */
export const KNOWS_STYLE = 0.25;
const KNOWS_NOTES = [0.4, 0.55, 0.7, 0.85] as const;

/** Knowledge after watching somebody. A week of scouting is `amount` 0.5, a match against them 0.35. */
export const learned = (k: Knowledge, id: string, amount: number): Knowledge => ({
  ...k,
  [id]: round3(clamp((k[id] ?? 0) + (1 - (k[id] ?? 0)) * amount, 0, 1)),
});

export interface ScoutNote {
  attribute: Attribute;
  strong: boolean;
}

/** Strengths and weaknesses found so far, the clearest first. Unknown ones stay unknown. */
export function notesOn(p: SimPlayer, known: number): ScoutNote[] {
  const mean = ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length;
  const seen = KNOWS_NOTES.filter((k) => known >= k).length;
  return ATTRIBUTES.map((attribute) => ({ attribute, off: p.attributes[attribute] - mean }))
    .sort((a, b) => Math.abs(b.off) - Math.abs(a.off))
    .slice(0, seen)
    .map(({ attribute, off }) => ({ attribute, strong: off > 0 }));
}

/**
 * Attribute points that somebody on court typically gains from side and partner, because captains
 * put people where they feel at home. Measured over eight competitions in 24 careers.
 */
export const AT_HOME = 0.9;

const NONE: readonly Trait[] = [];
/**
 * The player as we picture them: average for the rating where we have not looked yet.
 * Estimates are made with this picture, so they never give away a secret.
 */
export function pictured(p: SimPlayer, known: number): SimPlayer {
  const style = known >= KNOWS_STYLE ? p.style : 'allRounder';
  // Until then nobody is known for anything.
  const traits = p.traits && (known >= KNOWS_STYLE ? p.traits : NONE);
  const base = attributeLevel(p.rating) + talentOf({ style, ...(traits ? { traits } : {}) }, p.rating) + AT_HOME;
  const attributes = {} as Attributes;
  for (const k of ATTRIBUTES) attributes[k] = base + (p.attributes[k] - base) * known;
  return {
    ...p,
    attributes,
    style,
    ...(traits ? { traits } : {}),
    level: p.rating + ((p.level ?? p.rating) - p.rating) * known,
    leftHanded: known > 0 && p.leftHanded,
    backhandGap: 0.25 + (p.backhandGap - 0.25) * known,
  };
}

export const picturedPair = (pair: SimPair, known: readonly [number, number]): SimPair => ({
  ...pair,
  players: [pictured(pair.players[0], known[0]), pictured(pair.players[1], known[1])],
  // How well they know each other is a guess as well, until you have seen them together.
  chemistry: 0.4 + (pair.chemistry - 0.4) * Math.min(...known),
});
