/** Weighs the answer to a puzzle next to the game, so the point can go on meanwhile. */
import { withSpot } from '../match/options.ts';
import { compare, type Weighed } from '../match/review.ts';
import type { Choice } from '../sim/rally.ts';
import { rallyAt } from './position.ts';
import type { Position } from './types.ts';

export interface Ask {
  position: Position;
  mine: Choice;
  best: Choice;
  tempting: Choice | null;
}
export interface Weighing {
  mine: Weighed;
  best: Weighed;
  tempting: Weighed | null;
  /** What my choice gives away, and how sure that is. Below zero it is better than the answer. */
  loss: number;
  se: number;
}

const RUNS = 600;

/** The same answer to the same puzzle always gets the same verdict. */
export function weighAnswer({ position, mine, best, tempting }: Ask): Weighing {
  const r = rallyAt(position);
  const seed = position.log.number * 31 + position.at + position.setup.seed;
  // Without a place of its own, a choice comes with the usual run after it.
  const spotted = (c: Choice): Choice => (Number.isNaN(c.px) ? withSpot(r, c) : c);
  const right = spotted(best);
  const { a, b, gain, se } = compare(r, right, mine, seed, RUNS);
  return { mine: b, best: a, tempting: tempting && compare(r, spotted(tempting), right, seed, RUNS).a, loss: gain, se };
}

if (typeof self !== 'undefined' && typeof document === 'undefined')
  self.onmessage = (e: MessageEvent<Ask>): void => {
    let answer: Weighing | null = null;
    try {
      answer = weighAnswer(e.data);
    } catch (error) {
      console.warn(error);
    }
    self.postMessage(answer);
  };
