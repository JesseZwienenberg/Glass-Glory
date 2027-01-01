/** The rating system. A lower rating means a stronger player. */
import { gamesOf } from './score.ts';

export type Pair = readonly [number, number];

export interface RatingChange {
  /** What each winner's rating changes by. Zero or negative. */
  winners: number;
  /** What each loser's rating changes by. Zero or positive. */
  losers: number;
  /** Expected score of the winners (not a chance to win). */
  expected: number;
  /** Games won minus games lost, never below zero. */
  margin: number;
  /** The margin the winners had to beat to earn anything. */
  marginNeeded: number;
}

/** Sets from the winners' side. A super tiebreak instead of a third set counts as one game. */
export function gameMargin(sets: readonly (readonly [number, number])[]): number {
  const margin = sets.map(gamesOf).reduce((n, [won, lost]) => n + won - lost, 0);
  return Math.max(0, margin);
}

export function ratingChange(winners: Pair, losers: Pair, sets: readonly (readonly [number, number])[]): RatingChange {
  const d = (losers[0] + losers[1]) / 2 - (winners[0] + winners[1]) / 2;
  const f = 1 / (1 + Math.exp(-0.9 * d));
  const margin = gameMargin(sets);
  const raw = 0.5 * (f - 0.5 - margin / 24);
  const change = Math.min(0, raw);
  return {
    winners: change,
    losers: change === 0 ? 0 : -change,
    expected: f,
    margin,
    marginNeeded: Math.max(0, 24 * (f - 0.5)),
  };
}
