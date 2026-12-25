/** Runs the analysis next to the game, so the screen never waits for it. */
import type { MatchSetup } from '../sim/match.ts';
import { advise, judge, type Judgement, type Weighed } from './review.ts';
import type { PointLog } from './session.ts';

export type Ask =
  | { id: number; kind: 'judge'; setup: MatchSetup; me: number; log: PointLog; key: number; step: number }
  | { id: number; kind: 'advise'; setup: MatchSetup; me: number; log: PointLog };
export type Answer = { id: number; kind: 'judge'; result: Judgement } | { id: number; kind: 'advise'; result: Weighed };

self.onmessage = (e: MessageEvent<Ask>): void => {
  const a = e.data;
  const answer: Answer =
    a.kind === 'judge'
      ? { id: a.id, kind: 'judge', result: judge(a.setup, a.me, a.log, a.key, a.step) }
      : { id: a.id, kind: 'advise', result: advise(a.setup, a.me, a.log) };
  self.postMessage(answer);
};
