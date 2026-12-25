/** Runs the analysis next to the game, so the screen never waits for it. */
import type { MatchSetup } from '../sim/match.ts';
import { advise, judge, type Judgement, type Weighed } from './review.ts';
import type { PointLog } from './session.ts';

export type Ask =
  | { kind: 'judge'; setup: MatchSetup; me: number; log: PointLog; key: number; step: number }
  | { kind: 'advise'; setup: MatchSetup; me: number; log: PointLog };
/** Null when a point cannot be replayed, because the engine has changed since. */
export type Answer = Judgement | Weighed | null;

self.onmessage = (e: MessageEvent<Ask>): void => {
  const a = e.data;
  let answer: Answer = null;
  try {
    answer = a.kind === 'judge' ? judge(a.setup, a.me, a.log, a.key, a.step) : advise(a.setup, a.me, a.log);
  } catch (error) {
    console.warn(error);
  }
  self.postMessage(answer);
};
