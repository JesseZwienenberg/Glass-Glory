/** Two helpers next to the game: one plays the matches of others, one thinks about our line-up. */
import { signal } from '@preact/signals';
import { playOtherTies, type OtherTie } from '../career/day.ts';
import { playOthers, playOut, type CupScore } from '../career/tournament.ts';
import type { Career } from '../career/types.ts';
import type { Estimate } from '../team/estimate.ts';
import { memberOf } from '../team/squad.ts';
import type { LineUp, MatchDay } from '../team/types.ts';
import type { Racket } from '../sim/types.ts';
import type { Done, Errand, Guess, Question } from './backstage.worker.ts';

const hire = (): Worker => new Worker(new URL('./backstage.worker.ts', import.meta.url), { type: 'module' });

let runner: Worker | null = null;
let count = 0;
const waiting = new Map<number, { done: (r: Done['result']) => void; here: () => Done['result'] }>();

function run<T extends Done['result']>(kind: Errand['kind'], career: Career, here: () => T): Promise<T> {
  if (!runner) {
    runner = hire();
    runner.onmessage = (e: MessageEvent<Done>) => {
      waiting.get(e.data.id)?.done(e.data.result);
      waiting.delete(e.data.id);
    };
    runner.onerror = () => {
      // Then it is done here, which only takes the picture a moment.
      runner?.terminate();
      runner = null;
      const left = [...waiting.values()];
      waiting.clear();
      for (const w of left) w.done(w.here());
    };
  }
  const id = ++count;
  return new Promise((done) => {
    waiting.set(id, { done: (r) => done(r as T), here });
    // The screens keep notes in `desk` that nobody needs there.
    runner!.postMessage({ id, kind, career: { ...career, desk: undefined } } satisfies Errand);
  });
}

/** One answer is kept, so it can be asked for early and used later. */
function remembered<T>(work: (c: Career) => Promise<T>, keyOf: (c: Career) => string): (c: Career) => Promise<T> {
  let last: { key: string; answer: Promise<T> } | null = null;
  return (c) => {
    const key = keyOf(c);
    if (last?.key !== key) last = { key, answer: work(c) };
    return last.answer;
  };
}

/** The other ties of this match day. Ask as soon as the line-up is confirmed. */
export const otherTies = remembered((c): Promise<OtherTie[]> => run('ties', c, () => playOtherTies(c)), (c) => `${c.seed}.${c.calendar.count}`);
/** The other matches of this round. */
export const otherMatches = remembered(
  (c): Promise<CupScore[]> => run('others', c, () => playOthers(c)),
  (c) => `${c.seed}.${c.calendar.count}.${c.tournament?.rounds.length}.${JSON.stringify(c.tournament?.legs)}`,
);
/** The rest of the draw, once the player is out. */
export const restOfDraw = (c: Career): Promise<Career> => run('playOut', c, () => playOut(c)).then((r) => ({ ...r, desk: c.desk }));

// ---- Estimates -----------------------------------------------------------------------------

let thinker: Worker | null = null;
/** What we expect of each match, by key. Grows more certain while you look at it. */
export const estimates = signal<Readonly<Record<string, Estimate>>>({});

/** Two line-ups with the same pair in the same match are the same match, whatever racket I bring. */
const tieFor = (day: MatchDay, lineUp: LineUp, match: number): string =>
  [day.seed, match, JSON.stringify(lineUp[match]), JSON.stringify(day.theirLineUp[match]), JSON.stringify(day.fatigue ?? null), JSON.stringify(day.theirLineUp[match] && [day.theirLineUp[match]!.left, day.theirLineUp[match]!.right].map((id) => day.knowledge[id] ?? 0))].join('/');

const racketIn = (day: MatchDay, { left, right }: LineUp[number]): Racket | undefined =>
  [left, right].includes(day.me) ? memberOf(day.us, day.me).player.racket : undefined;

/** The estimate does depend on my racket. */
export const keyFor = (day: MatchDay, lineUp: LineUp, match: number): string =>
  `${tieFor(day, lineUp, match)}/${JSON.stringify(racketIn(day, lineUp[match]!) ?? null)}`;

export function estimate(day: MatchDay, lineUp: LineUp, matches: number[]): void {
  if (!thinker) {
    thinker = hire();
    thinker.onmessage = (e: MessageEvent<Guess>) => {
      estimates.value = { ...estimates.value, [e.data.key]: e.data.estimate };
    };
    thinker.onerror = () => {
      thinker?.terminate();
      thinker = null;
    };
  }
  const keys = matches.map((m) => keyFor(day, lineUp, m));
  // What nobody looks at any more is forgotten, except for what was seen a moment ago.
  if (Object.keys(estimates.peek()).length > 60) estimates.value = Object.fromEntries(Object.entries(estimates.peek()).filter(([k]) => keys.includes(k)));
  const looks = matches.map((match, i) => ({ match, key: keys[i]!, tie: tieFor(day, lineUp, match), racket: racketIn(day, lineUp[match]!) }));
  thinker.postMessage({ kind: 'estimate', day, lineUp, looks } satisfies Question);
}

/** Nobody is looking at the line-up any more. */
export const stopEstimating = (): void => {
  thinker?.postMessage({ kind: 'estimate', looks: [], day: null!, lineUp: null! } satisfies Question);
};
