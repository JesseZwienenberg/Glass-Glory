/** What a player takes on court besides themselves: a racket and signatures. */
import type { Conditions } from '../sim/physics.ts';
import { strayOn } from '../sim/racket.ts';
import type { Trait } from '../sim/traits.ts';
import { ATTRIBUTES, type Attributes, type Racket, type Signature, type SimPlayer } from '../sim/types.ts';
import { levelsOf } from './rackets.ts';
import { IN_THE_WIND, WORTH } from './signatureWorth.ts';
import { signOf, type Does, type Sign } from './signatures.ts';

export interface Kit {
  racket?: Racket | undefined;
  signatures?: readonly Signature[] | undefined;
}

export const kitOf = ({ racket, signatures }: SimPlayer): Kit => ({ racket, signatures });

/** The same player with other things, or with nothing. */
export function withKit(p: SimPlayer, { racket, signatures }: Kit = {}): SimPlayer {
  const { racket: _, signatures: __, ...plain } = p;
  return { ...plain, ...(racket ? { racket } : {}), ...(signatures ? { signatures } : {}) };
}

// ---- Signatures ------------------------------------------------------------------------------

/** This much better at something than at the rest is worth a whole signature more. */
const STRONG_BY = 25;
/**
 * What a career makes of most people, next to the rest of their game: nearly every training is good
 * for the legs too, and nearly nobody works on touch. Without this everybody would have the same
 * strong points after a few years. Averages over 192 careers with three ways to train.
 */
export const MOST: Readonly<Attributes> = {
  speed: 4, anticipation: 1, stamina: 6, composure: -2, net: 1, lob: 1, glass: -4, ground: 2, overhead: -1, smash: -5, serve: 0, touch: -3,
};
/**
 * How strong a signature is with this player: 1 when what it leans on stands out no more than with
 * most people, up to 1.7 for a real strength, down to 0.3 for a weak spot.
 */
export function fitOf(s: Sign, { attributes }: Pick<SimPlayer, 'attributes'>): number {
  const mean = ATTRIBUTES.reduce((t, k) => t + attributes[k], 0) / ATTRIBUTES.length;
  return round(Math.max(0.3, Math.min(1.7, 1 + (attributes[s.leansOn] - mean - MOST[s.leansOn]) / STRONG_BY)), 2);
}
const round = (v: number, digits: number): number => Number(v.toFixed(digits));

/** Factors move away from 1: twice as strong takes them there twice. */
const powered = <T extends object>(factors: T | undefined, k: number): T | undefined =>
  factors && (Object.fromEntries(Object.entries(factors).map(([name, v]) => [name, typeof v === 'number' ? round(v ** k, 4) : v])) as T);
/** A drop shot is for this close to the net, without a signature. */
const DROP_FROM = 6;

/** The same upside, `k` times as strong. */
function grown({ shots, legs, eye, dropFrom, bond, voice, weather, ball, net, rally, nerves, groove, ...factors }: Does, k: number): Does {
  const all: { [P in keyof Does]: Does[P] | undefined } = {
    ...powered(factors, k),
    shots: shots && Object.fromEntries(Object.entries(shots).map(([shot, t]) => [shot, powered(t, k)])),
    ball: powered(ball, k), net: powered(net, k), rally: powered(rally, k), nerves: powered(nerves, k), groove: powered(groove, k),
    legs: legs && { ...powered(legs, k), ...(legs.reach ? { reach: round(legs.reach * k, 3) } : {}) },
    eye: eye && { ...powered(eye, k), ...(eye.scout ? { scout: Math.min(1, round(eye.scout * k, 3)) } : {}) },
    dropFrom: dropFrom && round(DROP_FROM + (dropFrom - DROP_FROM) * k, 2),
    bond: bond && Math.min(1, round(bond * k, 3)),
    voice: voice && Math.min(1, round(voice * k, 3)),
    weather: weather && round(weather * k, 3),
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as Does;
}

/** Two halves of a signature as one. They may both have something to say about the same shot. */
const joined = <T extends object>(a: T, b: T): T =>
  Object.entries(b).reduce((t, [k, v]) => {
    const own = t[k as keyof T];
    return { ...t, [k]: own && typeof own === 'object' ? joined(own, v as typeof own) : v };
  }, a);

/** The signature as the engine wants it, with its upside and its price this many times as strong. */
export const signatureWith = (s: Sign, upside: number, price = 1): Signature => ({ id: s.id, ...joined(grown(s.gains, upside), price === 1 ? s.costs : grown(s.costs, price)) });
/**
 * Somebody who is known for a shot has most of what a signature about the same shot adds already, and plays that shot all the time, so it would count many times over: a Dropshot King won up to 5 points
 * more in 100 with Vanishing Act, and anybody else half a point. This share of what it does is left for them, and then it is worth about as much as to others.
 */
const TWINS: Readonly<Record<string, readonly [Trait, number]>> = { vanish: ['dropshotKing', 0.4], low: ['chiquitaArtist', 0.25], fence: ['smasher', 0.5] };
/** How much of this signature is new to somebody: 1 for nearly everybody. */
export function newIn(s: Sign, { traits }: Pick<SimPlayer, 'traits'>): number {
  const [trait, left] = TWINS[s.id] ?? [];
  return trait && traits?.includes(trait) ? left! : 1;
}
/** The same in the hands of this player. */
export const signatureFrom = (s: Sign, p: Pick<SimPlayer, 'attributes' | 'traits'>): Signature => signatureWith(s, round(fitOf(s, p) * newIn(s, p), 3));

/** `strayOn` on an average evening. */
const USUAL = 1;
/** What one level is worth in points out of a hundred, when one of a pair has it. */
const LEVEL = 2.4;

/**
 * What a signature is worth to this player, in levels. Measured with thousands of matches by the
 * standard AI, so it is a rule of thumb: how you play decides the rest.
 */
export function signLevels(s: Sign, p: Pick<SimPlayer, 'attributes'>, conditions?: Conditions): number {
  const fit = fitOf(s, p);
  const { upside, price } = WORTH[s.id] ?? { upside: 0, price: 0 };
  const wind = conditions && IN_THE_WIND[s.id] ? IN_THE_WIND[s.id]! * fit * (strayOn(conditions) - USUAL) : 0;
  return (upside * fit - price + wind) / LEVEL;
}
/** All signatures somebody takes on court together. */
export const signaturesWorth = (p: SimPlayer, conditions?: Conditions): number =>
  (p.signatures ?? []).reduce((t, { id }) => {
    const s = signOf(id);
    return s ? t + signLevels(s, p, conditions) : t;
  }, 0);

/** What everything together is worth in levels on this evening. */
export const kitLevels = (p: SimPlayer, conditions?: Conditions): number => levelsOf(p, conditions) + signaturesWorth(p, conditions);
