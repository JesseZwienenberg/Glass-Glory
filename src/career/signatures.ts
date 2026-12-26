/**
 * The player's signatures: three to choose from at every new level, and up to four on court. Those
 * four are part of the player (`SimPlayer.signatures`), so every match and every estimate counts
 * with them. Nobody else has any: what is special about other people is already in what they can do.
 */
import { signLevels, signatureFrom } from '../data/kit.ts';
import { SIGNS, signOf, type Sign } from '../data/signatures.ts';
import type { Conditions } from '../sim/physics.ts';
import { Rng, hash } from '../sim/rng.ts';
import { meIn, withMe } from './clubs.ts';
import type { Career } from './types.ts';

/** How many come along on court. */
export const ON_COURT = 4;
const CARDS = 3;
/** The cards come from this many that suit you best, so none of them is a dud. */
const SUITING = 12;
/** The second and the third are drawn from this many that are worth about as much to you as the first: how you want to play decides. */
const ALIKE = 5;
/** How often something you left on the table comes back, next to something new. */
const AGAIN = 0.15;
/** Something for a way you already chose counts as this much better, in levels: a style of your own has to be possible. */
const SAME_WAY = 0.06;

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
 * The three for the first level that still waits for a choice, each from another way to play. Once
 * they are on the table they stay the same (`signed`), so waiting changes nothing.
 */
export function offerOf(c: Career): SignOffer | null {
  const [level] = c.signatures.toChoose;
  if (level === undefined) return null;
  const { owned, seen = [], offer = [] } = c.signatures;
  const waiting = known(offer).filter((s) => !owned.includes(s.id));
  if (waiting.length === CARDS) return { level, signs: waiting };
  const { player } = meIn(c);
  const ways = signsOf(c).map((s) => s.way);
  const rng = new Rng(hash(c.seed, level, 607));
  const chance = (s: Sign): number => (seen.includes(s.id) ? AGAIN : 1);
  const suits = new Map(SIGNS.map((s) => [s, signLevels(s, player) + SAME_WAY * ways.filter((w) => w === s.way).length]));
  const draw = (from: readonly Sign[]): Sign => {
    let at = rng.next() * from.reduce((t, s) => t + chance(s), 0);
    return from.find((s) => (at -= chance(s)) < 0) ?? from.at(-1)!;
  };
  const good = SIGNS.filter((s) => !owned.includes(s.id)).sort((a, b) => suits.get(b)! - suits.get(a)!).slice(0, SUITING);
  const first = draw(good);
  const apart = (s: Sign): number => Math.abs(suits.get(s)! - suits.get(first)!);
  const alike = good.filter((s) => s !== first).sort((a, b) => apart(a) - apart(b));
  const picked = [first];
  while (picked.length < CARDS) picked.push(draw(alike.filter((s) => !picked.some((p) => p.way === s.way)).slice(0, ALIKE)));
  return { level, signs: picked.sort((a, b) => SIGNS.indexOf(a) - SIGNS.indexOf(b)) };
}

const withSigns = (c: Career, o: Partial<Career['signatures']>): Career => signed({ ...c, signatures: { ...c.signatures, ...o } });

/** The three for a new level go on the table, once. */
function dealt(c: Career): Career {
  const signs = offerOf(c)?.signs.map((s) => s.id);
  return signs && signs.join() !== c.signatures.offer?.join() ? { ...c, signatures: { ...c.signatures, offer: signs } } : c;
}

/**
 * Puts the chosen four on the player, as strong as they are now: after training, or in a career from
 * before a signature was changed. And deals the cards for a new level.
 */
export function signed(career: Career): Career {
  const c = dealt(career);
  const { player: me } = meIn(c);
  const signatures = signsOnCourt(c).map((s) => signatureFrom(s, me));
  if (JSON.stringify(signatures) === JSON.stringify(me.signatures ?? [])) return c;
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
    offer: undefined,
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
  const { player } = meIn(c);
  const worth = (s: Sign): number => signLevels(s, player, evening);
  return withSigns(c, { equipped: signsOf(c).filter((s) => worth(s) > 0).sort((a, b) => worth(b) - worth(a)).slice(0, ON_COURT).map((s) => s.id) });
}
