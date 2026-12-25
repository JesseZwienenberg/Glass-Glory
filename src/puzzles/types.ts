import type { MatchSetup } from '../sim/match.ts';
import type { Choice } from '../sim/rally.ts';
import type { PointLog } from '../match/session.ts';

/** A moment in a match: enough to rebuild the rally before step `at` of the log. */
export interface Position {
  setup: MatchSetup;
  me: number;
  log: PointLog;
  at: number;
}

/** A puzzle of the set. The position follows from `seed` and `at`, see `positionOf`. */
export interface Puzzle {
  seed: number;
  at: number;
  /** Fingerprint of the position. Another engine plays another rally, and then the answer means nothing. */
  print: number;
  best: Choice;
  /** The wrong answer that is chosen most. */
  tempting: Choice;
  /** See `roomFor`. */
  room: number;
  /** How hard it is, on the same scale as the player's puzzle rating. */
  rating: number;
}

/** A moment from one of my own matches that I got wrong. */
export interface Mistake extends Position {
  /** The same moment always has the same id. */
  id: string;
  print: number;
  best: Choice;
  mine: Choice;
  /** Chance to win the point that I gave away. */
  loss: number;
  /** When it was played, in milliseconds. */
  when: number;
  /** Against whom, in words. */
  title: string;
  /** How often I tried it since. */
  tries: number;
}

export const MARKS = ['solved', 'close', 'missed'] as const;
export type Mark = (typeof MARKS)[number];

/**
 * How much chance to win the point an answer may give away and still be right. The further the idea
 * is ahead of every other idea, the less it matters where exactly the ball goes.
 */
export const roomFor = (gap: number): number => Math.max(0.04, Math.min(0.1, 0.4 * gap));

/** `loss` is what the answer gives away, `se` how sure that is. */
export function markOf(loss: number, se: number, room: number): Mark {
  const l = loss - 0.5 * se;
  return l < room ? 'solved' : l < 2 * room ? 'close' : 'missed';
}

/** Everything the phone remembers about puzzles. Saved under the key `puzzles`. */
export interface Book {
  /** Higher is better, as in chess. It has nothing to do with the padel rating. */
  rating: number;
  /** Puzzles that counted for the rating. */
  counted: number;
  /** By local date, "2026-12-25". */
  days: Record<string, Mark>;
  /** Puzzles of the set that I have seen, by `idOf`. */
  done: Record<string, Mark>;
  mistakes: Mistake[];
  /** Mistakes I have put right. */
  repaired: number;
}
