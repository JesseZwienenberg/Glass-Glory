/**
 * My chances against the pair on the sheet. Ratings alone are off by up to 17 points, because
 * styles suit each other or don't, so the match is played a number of times in a worker.
 */
import { signal } from '@preact/signals';
import { MatchModel } from '../sim/markov.ts';
import type { MatchSetup } from '../sim/match.ts';
import { newScore } from '../sim/score.ts';
import { FIT, firstIdea, rangeFor, type Estimate } from '../team/estimate.ts';
import { lab } from './lab.ts';

export type Odds = Pick<Estimate, 'low' | 'high' | 'label'>;

/** With this many matches a range of ten points holds the real chance nine times out of ten. */
const ENOUGH = 200;
const AT_ONCE = 10;
/** Workers asked at the same time. The lab gives out no more than the phone can spare. */
const SIDE_BY_SIDE = 3;
/** Counting points and not won matches is steady, but off by this much: some pairs win the big points. */
const BLIND = 0.025;
/** Rather a wide range than a wrong one. */
const CAREFUL = 1.3;
/** What the ratings are worth, counted in simulated points. */
const HEAD_START = 0.25 / FIT ** 2;

interface Tally { won: number; played: number; asked: number }
const known = new Map<string, Tally>();
let asked = '';

export const odds = signal<Odds | null>(null);

/** The range for `won` of `played` points, starting from what the ratings say. */
export function chances(idea: number, won: number, points: number): Odds {
  const played = points + HEAD_START;
  const share = (won + idea * HEAD_START) / played;
  const chance = (p: number): number => new MatchModel(p).win(newScore());
  const slope = (chance(share + 0.01) - chance(share - 0.01)) / 0.02;
  return rangeFor(chance(share), CAREFUL * Math.hypot(slope * Math.sqrt(0.25 / played), BLIND));
}

/** Shows what is known so far and goes on until the range is narrow. A new question ends the old one. */
export async function workOut(key: string, setup: MatchSetup): Promise<void> {
  asked = key;
  const t = known.get(key) ?? { won: 0, played: 0, asked: 0 };
  known.set(key, t);
  const idea = firstIdea(setup.pairs);
  const show = (): void => {
    odds.value = chances(idea, t.won, t.played);
  };
  show();
  const hand = async (): Promise<void> => {
    while (asked === key && t.asked < ENOUGH) {
      const from = t.asked;
      t.asked += AT_ONCE;
      const more = await lab.tryOut(setup, from, AT_ONCE);
      if (!more) return;
      t.won += more.won;
      t.played += more.played;
      if (asked === key) show();
    }
  };
  await Promise.all(Array.from({ length: SIDE_BY_SIDE }, hand));
}

/** Nobody is looking at it any more. */
export const letGo = (): void => {
  asked = '';
};
