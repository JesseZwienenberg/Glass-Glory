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

const ENOUGH = 60;
const AT_ONCE = 10;
/** What the ratings are worth, counted in simulated points. */
const HEAD_START = 0.25 / FIT ** 2;

interface Tally { won: number; played: number; matches: number }
const known = new Map<string, Tally>();
let asked = '';

export const odds = signal<Odds | null>(null);

function show(setup: MatchSetup, t: Tally): void {
  const played = t.played + HEAD_START;
  const share = (t.won + firstIdea(setup.pairs) * HEAD_START) / played;
  const chance = (p: number): number => new MatchModel(p).win(newScore());
  const slope = (chance(share + 0.01) - chance(share - 0.01)) / 0.02;
  odds.value = rangeFor(chance(share), slope * Math.sqrt(0.25 / played));
}

/** Shows what is known so far and goes on until the range is narrow. A new question ends the old one. */
export async function workOut(key: string, setup: MatchSetup): Promise<void> {
  asked = key;
  const t = known.get(key) ?? { won: 0, played: 0, matches: 0 };
  known.set(key, t);
  show(setup, t);
  while (asked === key && t.matches < ENOUGH) {
    const more = await lab.tryOut(setup, t.matches, AT_ONCE);
    if (!more) return;
    t.won += more.won;
    t.played += more.played;
    t.matches += AT_ONCE;
    if (asked === key) show(setup, t);
  }
}

/** Nobody is looking at it any more. */
export const letGo = (): void => {
  asked = '';
};
