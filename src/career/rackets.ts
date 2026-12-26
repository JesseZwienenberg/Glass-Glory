/**
 * The player's rackets: earning vouchers, buying, the workshop, and which one to play with. The
 * racket in hand is part of the player (`SimPlayer.racket`), so every match and every estimate
 * counts with it. The other people on court have no racket of their own: what they play with is
 * already in what they can do.
 */
import {
  LOANER, MODELS, STEP, TRAITS, WEIGHT_SPECS, modelOf, type Model, type Shelf, type Steps, type Trait, type Weight,
} from '../data/rackets.ts';
import type { Conditions } from '../sim/physics.ts';
import type { Racket } from '../sim/types.ts';
import { clamp } from '../team/squad.ts';
import { meIn, withMe } from './clubs.ts';
import type { Bag, Career, CupResult, Owned } from './types.ts';

/** What you get vouchers for. Losing with a racket in your hand is worth something too. */
export const VOUCHERS = {
  match: 1,
  won: 1,
  cup: { quarter: 0, semi: 2, final: 4, won: 8 } satisfies Record<CupResult, number>,
  promoted: 6,
} as const;

/** A better level opens a better shelf. Every job in the workshop costs more than the one before. */
export const SHELVES: Record<Exclude<Shelf, 0>, { level: number; price: number; jobs: readonly number[] }> = {
  1: { level: 8, price: 10, jobs: [4, 6, 8] },
  2: { level: 6, price: 30, jobs: [10, 14, 18] },
  3: { level: 4, price: 70, jobs: [18, 24, 30] },
};

/** The same job a third time does nothing any more. */
export const SAME_JOB = 2;
export const NAME_LENGTH = 16;

const EMPTY: Bag = { rackets: [], inHand: LOANER, spent: 0, given: 0 };
const NOTHING: Steps = { power: 0, control: 0, sweet: 0 };

export const bagOf = (c: Career): Bag => c.bag ?? EMPTY;

/** What the career has earned so far, also in the years before there were rackets. */
export function earned(c: Career): number {
  const matches = c.matches.reduce((t, m) => t + VOUCHERS.match + (m.won ? VOUCHERS.won : 0), 0);
  return c.seasons.reduce((t, s) => t + (s.outcome === 'promoted' ? VOUCHERS.promoted : 0) + (s.cup ? VOUCHERS.cup[s.cup.reached] : 0), matches);
}

export const vouchersOf = (c: Career): number => earned(c) + bagOf(c).given - bagOf(c).spent;

/** Everything in the bag, the loaner first. */
export const racketsOf = (c: Career): Owned[] => [{ model: LOANER, jobs: [], weight: 'even' }, ...bagOf(c).rackets];
export const ownedOf = (c: Career, model: string): Owned | undefined => racketsOf(c).find((r) => r.model === model);
/** The one the player plays with. */
export const inHand = (c: Career): Owned => ownedOf(c, bagOf(c).inHand) ?? racketsOf(c)[0]!;

export const nameOf = (r: Owned): string => r.name ?? modelOf(r.model).name;
export const paintOf = (r: Owned): string => r.paint ?? modelOf(r.model).face;

/** What a racket is like with the jobs that were done to it, and with the weights where they are. */
export function stepsOf(r: Owned, weight: Weight = r.weight): Steps {
  const base = modelOf(r.model).steps;
  const extra = r.model === LOANER ? NOTHING : WEIGHT_SPECS[weight].steps;
  const step = (t: Trait): number => base[t] + extra[t] + r.jobs.filter((j) => j === t).length;
  return { power: step('power'), control: step('control'), sweet: step('sweet') };
}

/** The racket as the engine wants it. The loaner is the ordinary club racket that everything is compared with. */
export function racketFrom(r: Owned): Racket | undefined {
  if (r.model === LOANER) return undefined;
  const s = stepsOf(r);
  const share = (t: Trait): number => Math.round(s[t] * STEP[t] * 1e4) / 1e4;
  return { id: r.model, power: share('power'), control: share('control'), sweet: share('sweet') };
}

/** Puts the racket of the bag in the player's hand. Also for a career from before a racket was changed. */
export function rearmed(c: Career): Career {
  const racket = racketFrom(inHand(c));
  if (JSON.stringify(racket) === JSON.stringify(meIn(c).player.racket)) return c;
  return withMe(c, (m) => {
    const { racket: _, ...player } = m.player;
    return { ...m, player: racket ? { ...player, racket } : player };
  });
}

const withBag = (c: Career, o: Partial<Bag>): Career => rearmed({ ...c, bag: { ...bagOf(c), ...o } });

function changed(c: Career, model: string, change: (r: Owned) => Owned): Career {
  if (!bagOf(c).rackets.some((r) => r.model === model)) throw new Error(`There is no ${model} in the bag`);
  return withBag(c, { rackets: bagOf(c).rackets.map((r) => (r.model === model ? change(r) : r)) });
}

/** The next match is played with this one. */
export function take(c: Career, model: string): Career {
  if (!ownedOf(c, model)) throw new Error(`There is no ${model} in the bag`);
  return withBag(c, { inHand: model });
}

export const weigh = (c: Career, model: string, weight: Weight): Career => changed(c, model, (r) => ({ ...r, weight }));

/** An empty name brings back the one from the shop, and so does its own colour. */
export function personalise(c: Career, model: string, o: { name?: string; paint?: string }): Career {
  return changed(c, model, (r) => {
    const { name = r.name, paint = r.paint, ...rest } = { ...r, ...o };
    const called = name?.trim().slice(0, NAME_LENGTH);
    return {
      ...rest,
      ...(called && called !== modelOf(model).name ? { name: called } : {}),
      ...(paint && paint !== modelOf(model).face ? { paint } : {}),
    };
  });
}

/**
 * What power is worth on an evening like this, next to 1 for control and a sweet spot: a dead ball
 * takes the smash away, a lively one makes it. Follows the measurements in the balance report.
 */
export const powerTonight = (o: Conditions): number =>
  clamp(1 + 0.025 * (o.temperature - 19) - 0.6 * o.damp - 0.2 * (o.ballWear - 0.3), 0.15, 1.3);

/** What the evening means for the choice of a racket. Null when it does not matter much. */
export function racketNote(o: Conditions): string | null {
  const power = powerTonight(o);
  if (power < 0.6) return 'The ball is dead tonight. A power racket hardly helps.';
  if (power > 1.15) return 'Lively balls tonight. Power pays.';
  return !o.indoor && Math.hypot(o.windX, o.windY) >= 4 ? 'With this wind you want control, and a big sweet spot.' : null;
}

export interface Offer {
  model: Model;
  price: number;
  /** Why it cannot be had yet, or null. */
  locked: string | null;
  affordable: boolean;
}

export const cupsWon = (c: Career): number => c.seasons.filter((s) => s.cup?.reached === 'won').length;

/** What the club shop has that is not in the bag yet: first what can be had, the best last. */
export function shopOf(c: Career): Offer[] {
  const has = vouchersOf(c);
  return MODELS.filter((m) => m.shelf > 0 && !ownedOf(c, m.id)).map((model) => {
    const { level, price } = SHELVES[model.shelf as Exclude<Shelf, 0>];
    if (model.prize) return { model, price: 0, locked: cupsWon(c) > 0 ? null : 'Win a tournament', affordable: true };
    return { model, price, locked: c.bestLevel <= level ? null : `From level ${level}`, affordable: has >= price };
  }).sort((a, b) => Number(!!a.locked) - Number(!!b.locked) || a.model.shelf - b.model.shelf || Number(!!a.model.prize) - Number(!!b.model.prize));
}

/** Buys a racket and takes it in hand: nobody leaves a new racket in the bag. */
export function buy(c: Career, model: string): Career {
  const offer = shopOf(c).find((o) => o.model.id === model);
  if (!offer || offer.locked || !offer.affordable) throw new Error(`The ${model} cannot be bought now`);
  const { rackets, spent } = bagOf(c);
  return withBag(c, { rackets: [...rackets, { model, jobs: [], weight: 'even' }], spent: spent + offer.price, inHand: model });
}

export interface Workshop {
  /** Null when everything has been done. */
  price: number | null;
  affordable: boolean;
  /** Jobs that can still be done. */
  open: Trait[];
}

export function workshopFor(c: Career, r: Owned): Workshop {
  const { shelf } = modelOf(r.model);
  const price = shelf === 0 ? null : (SHELVES[shelf].jobs[r.jobs.length] ?? null);
  const open = price === null ? [] : TRAITS.filter((t) => r.jobs.filter((j) => j === t).length < SAME_JOB);
  return { price, affordable: price !== null && vouchersOf(c) >= price, open };
}

/** Lets the workshop improve one thing about a racket, for good. */
export function improve(c: Career, model: string, job: Trait): Career {
  const r = ownedOf(c, model);
  const shop = r && workshopFor(c, r);
  if (!shop?.affordable || !shop.open.includes(job)) throw new Error(`The workshop cannot do that to the ${model}`);
  return withBag(changed(c, model, (x) => ({ ...x, jobs: [...x.jobs, job] })), { spent: bagOf(c).spent + shop.price! });
}
