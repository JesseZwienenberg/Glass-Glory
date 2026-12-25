/** Making a line-up by hand: where it starts, and moving people around. Pure. */
import { idsOf, matchOf, naiveLineUp } from '../team/lineup.ts';
import type { LineUp, MatchDay, PairPlan, Side } from '../team/types.ts';
import { ME } from './types.ts';

/**
 * The line-up to start from: the last one, with others in the places of whoever is not there. The
 * first time it is simply sorted by rating. It is a start, never advice.
 */
export function firstDraft(day: MatchDay, last?: LineUp): LineUp {
  const free = day.us.members.filter((m) => !day.absent.includes(m.player.id)).sort((a, b) => a.player.rating - b.player.rating).map((m) => m.player.id);
  if (!last || !idsOf(last).includes(ME) || idsOf(last).filter((id) => free.includes(id)).length < 4) return naiveLineUp(day.us, ME, day.absent);
  const spare = free.filter((id) => !idsOf(last).includes(id));
  const place = (id: string): string => (free.includes(id) ? id : spare.shift()!);
  return last.map((p): PairPlan => {
    const left = place(p.left);
    const right = place(p.right);
    // Whom to target was about other opponents.
    return { left, right, tactic: p.tactic === 'targetOne' ? 'balanced' : p.tactic };
  }) as LineUp;
}

/** Two people change places. Somebody from the bench takes the place of the other. You never sit out. */
export function swapped(l: LineUp, a: string, b: string): LineUp {
  if (a === b || ((a === ME || b === ME) && (matchOf(l, a) < 0 || matchOf(l, b) < 0))) return l;
  const other = (id: string): string => (id === a ? b : id === b ? a : id);
  return l.map((p) => ({ ...p, left: other(p.left), right: other(p.right) })) as LineUp;
}

export const withPlan = (l: LineUp, match: number, change: Partial<PairPlan>): LineUp =>
  l.map((p, i) => {
    if (i !== match) return p;
    const { target, ...rest } = { ...p, ...change };
    return rest.tactic === 'targetOne' ? { ...rest, target: target ?? 0 } : rest;
  }) as LineUp;

/** Two whole pairs meet each other's opponents. */
export const exchanged = (l: LineUp, a: number, b: number): LineUp => {
  const out = [...l] as LineUp;
  [out[a], out[b]] = [out[b]!, out[a]!];
  return out;
};

export const sideOf = (p: PairPlan, id: string): Side => (p.left === id ? 'left' : 'right');
export const mateOf = (p: PairPlan, id: string): string => (p.left === id ? p.right : p.left);
