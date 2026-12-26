/**
 * The player's signatures: three to choose from at every new level, and up to four on court. Those
 * four are part of the player (`SimPlayer.signatures`), so every match and every estimate counts
 * with them. Nobody else has any: what is special about other people is already in what they can do.
 */
import { SIGNS, signLevels, signOf, signatureFrom, type Sign, type Way } from '../data/signatures.ts';
import type { Conditions } from '../sim/physics.ts';
import { Rng, hash } from '../sim/rng.ts';
import { meIn, withMe } from './clubs.ts';
import type { Career } from './types.ts';

/** How many come along on court. */
export const ON_COURT = 4;
const CHOICES = 3;
/** The first card is drawn from this many that suit how you play best. */
const SUITING = 6;
/** How often something you left on the table comes back, next to something new. */
const AGAIN = 0.15;
/** Something for a way you already chose counts as this much better, in levels: a style of your own has to be possible. */
const SAME_WAY = 0.12;

const known = (ids: readonly string[]): Sign[] => ids.map(signOf).filter((s) => s !== undefined);
export const signsOf = (c: Career): Sign[] => known(c.signatures.owned);
/** The ones for the next match. */
export const signsOnCourt = (c: Career): Sign[] => known(c.signatures.equipped).slice(0, ON_COURT);
export const isOnCourt = (c: Career, id: string): boolean => signsOnCourt(c).some((s) => s.id === id);

export interface SignOffer {
  /** The level that was reached. */
  level: number;
  signs: Sign[];
}

/**
 * The three for the first level that still waits for a choice: one that suits how you play, and two
 * that would take you somewhere else, each from another way to play. The same career always gets the
 * same three, so closing the game changes nothing.
 */
export function offerOf(c: Career): SignOffer | null {
  const [level] = c.signatures.toChoose;
  if (level === undefined) return null;
  const { owned, seen = [] } = c.signatures;
  const { style } = meIn(c).player;
  const ways = signsOf(c).map((s) => s.way);
  const rng = new Rng(hash(c.seed, level, 607));
  const chance = (s: Sign): number => (seen.includes(s.id) ? AGAIN : 1);
  const left = SIGNS.filter((s) => !owned.includes(s.id));
  const suits = (s: Sign): number => signLevels(s.id, style) + SAME_WAY * ways.filter((w) => w === s.way).length;
  const picked: Sign[] = [];
  const draw = (from: readonly Sign[]): void => {
    if (from.length === 0) return;
    let at = rng.next() * from.reduce((t, s) => t + chance(s), 0);
    picked.push(from.find((s) => (at -= chance(s)) < 0) ?? from.at(-1)!);
  };
  draw([...left].sort((a, b) => suits(b) - suits(a)).slice(0, SUITING));
  while (picked.length < Math.min(CHOICES, left.length)) {
    const taken = new Set<Way>(picked.map((s) => s.way));
    const other = left.filter((s) => !taken.has(s.way));
    draw(other.length ? other : left.filter((s) => !picked.includes(s)));
  }
  // Which one suits you is for you to find out.
  for (let i = picked.length - 1; i > 0; i--) {
    const k = rng.int(i + 1);
    [picked[i], picked[k]] = [picked[k]!, picked[i]!];
  }
  return { level, signs: picked };
}

const withSigns = (c: Career, o: Partial<Career['signatures']>): Career => signed({ ...c, signatures: { ...c.signatures, ...o } });

/** Puts the chosen four on the player. Also for a career from before a signature was changed. */
export function signed(c: Career): Career {
  const signatures = signsOnCourt(c).map(signatureFrom);
  if (JSON.stringify(signatures) === JSON.stringify(meIn(c).player.signatures ?? [])) return c;
  return withMe(c, (m) => {
    const { signatures: _, ...player } = m.player;
    return { ...m, player: signatures.length ? { ...player, signatures } : player };
  });
}

/** Makes one of the three yours, for good. It comes along on court at once if there is room. */
export function learn(c: Career, id: string): Career {
  const offer = offerOf(c);
  if (!offer?.signs.some((s) => s.id === id)) throw new Error(`There is no ${id} to choose now`);
  const { owned, equipped, seen = [], toChoose } = c.signatures;
  return withSigns(c, {
    owned: [...owned, id],
    equipped: signsOnCourt(c).length < ON_COURT ? [...equipped, id] : equipped,
    toChoose: toChoose.slice(1),
    seen: [...new Set([...seen, ...offer.signs.map((s) => s.id)])].filter((x) => x !== id),
  });
}

/** Takes one along to the next match, or leaves it at home. */
export function wear(c: Career, id: string, on: boolean): Career {
  if (!c.signatures.owned.includes(id)) throw new Error(`${id} is not yours`);
  const rest = signsOnCourt(c).map((s) => s.id).filter((x) => x !== id);
  if (on && rest.length >= ON_COURT) throw new Error(`No more than ${ON_COURT} at a time`);
  return withSigns(c, { equipped: on ? [...rest, id] : rest });
}

/** The four that are worth most on this evening, for the bots. */
export function wearBest(c: Career, evening: Conditions): Career {
  const { style } = meIn(c).player;
  const worth = (s: Sign): number => signLevels(s.id, style, evening);
  return withSigns(c, { equipped: signsOf(c).sort((a, b) => worth(b) - worth(a)).slice(0, ON_COURT).map((s) => s.id) });
}
