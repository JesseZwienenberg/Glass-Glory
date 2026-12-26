/**
 * What preferences, form and mood do to somebody's tennis elbow. All of it goes through the
 * attributes that the engine plays with, and every part can be shown on screen.
 */
import type { SimPair } from '../sim/types.ts';
import { chemistryOf, clamp, memberOf, round3, shifted, trueLevel } from './squad.ts';
import type { Member, PairPlan, Side, SimPlayer, Squad } from './types.ts';

export interface Comfort {
  what: 'side' | 'partner' | 'form' | 'mood';
  /** Attribute points. One level is about 4 points, so these are small. */
  points: number;
  line: string;
}

export const FAVOURITE_SIDE = 0.8;
export const WRONG_SIDE = 1.6;
export const FAVOURITE_PARTNER = 1;
export const SORE_PARTNER = 2;
const FORM = 2;
const MOOD = 1;
/** Nerves are where a mood shows first. */
const MOOD_COMPOSURE = 5;

/** Why this person will play a little better or worse than usual in this place. */
export function comfortOf(m: Member, side: Side, partner: string): Comfort[] {
  const out: Comfort[] = [];
  const add = (what: Comfort['what'], points: number, line: string): void => {
    const p = Math.round(points * 10) / 10;
    if (p !== 0) out.push({ what, points: p, line });
  };
  if (m.player.side === side) add('side', FAVOURITE_SIDE, `Likes the ${side} side`);
  else add('side', -WRONG_SIDE * m.oneSided, m.oneSided > 0.6 ? `Lost on the ${side} side` : `Prefers the ${m.player.side} side`);
  if (m.favourite === partner) add('partner', FAVOURITE_PARTNER, 'Playing with their favourite partner');
  if (m.sore === partner) add('partner', -SORE_PARTNER, 'Still sore about the blame after the last defeat together');
  add('form', FORM * m.form, m.form > 0 ? 'In good form' : 'Out of form');
  add('mood', MOOD * m.mood, m.mood > 0 ? 'In a good mood' : 'In a bad mood');
  return out;
}

/**
 * The player the engine gets for this match. Legs do not care about sides or moods. Judgement goes
 * with true strength on a normal day, so neither a rating that lags behind nor a mood changes it.
 */
export function fieldedPlayer(m: Member, side: Side, partner: string): SimPlayer {
  const total = comfortOf(m, side, partner).reduce((s, c) => s + c.points, 0);
  const p = shifted(m.player, total, (k) => k !== 'speed' && k !== 'stamina');
  p.attributes.composure = Math.round(clamp(p.attributes.composure + MOOD_COMPOSURE * m.mood, 1, 99) * 10) / 10;
  p.level = round3(trueLevel(m.player));
  return p;
}

export function fieldedPair(squad: Squad, plan: PairPlan): SimPair {
  return {
    players: [
      fieldedPlayer(memberOf(squad, plan.left), 'left', plan.right),
      fieldedPlayer(memberOf(squad, plan.right), 'right', plan.left),
    ],
    chemistry: chemistryOf(squad, plan.left, plan.right),
    tactic: plan.tactic,
    ...(plan.target === undefined ? {} : { target: plan.target }),
  };
}
