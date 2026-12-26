/** Runs the analysis next to the game, so the screen never waits for it. */
import type { ContactKind } from '../sim/contact.ts';
import type { MatchSetup } from '../sim/match.ts';
import { advise, judge, type Judgement, type Weighed } from './review.ts';
import type { PointLog } from './session.ts';
import { tryOut, type Tryout } from './tryout.ts';

export type Ask =
  | { kind: 'judge'; setup: MatchSetup; me: number; log: PointLog; key: number; step: number }
  | { kind: 'advise'; setup: MatchSetup; me: number; log: PointLog; gone: ContactKind[] }
  | { kind: 'tryOut'; setup: MatchSetup; from: number; matches: number };
/** Null when a point cannot be replayed, because the engine has changed since. */
export type Answer = Judgement | Weighed | Tryout | null;

self.onmessage = (e: MessageEvent<Ask>): void => {
  const a = e.data;
  let answer: Answer = null;
  try {
    if (a.kind === 'judge') answer = judge(a.setup, a.me, a.log, a.key, a.step);
    else if (a.kind === 'advise') answer = advise(a.setup, a.me, a.log, a.gone);
    else answer = tryOut(a.setup, a.from, a.matches);
  } catch (error) {
    console.warn(error);
  }
  self.postMessage(answer);
};
