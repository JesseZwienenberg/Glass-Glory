/** Plays what nobody watches: the other matches of the league and the cup, and the estimates. */
import { playOtherTies, type OtherTie } from '../career/day.ts';
import { playOthers, playOut, type CupScore } from '../career/tournament.ts';
import type { Career } from '../career/types.ts';
import { Estimator, type Estimate } from '../team/estimate.ts';
import type { LineUp, MatchDay } from '../team/types.ts';

export type Errand = { id: number; kind: 'ties' | 'others' | 'playOut'; career: Career };
/** Looks at these matches of the line-up, until the next question. `keys` tell them apart. */
export type Question = { kind: 'estimate'; day: MatchDay; lineUp: LineUp; matches: number[]; keys: string[] };
export type Done = { id: number; result: OtherTie[] | CupScore[] | Career };
export type Guess = { key: string; estimate: Estimate };

/** After this many matches in our head more thinking hardly helps. */
const ENOUGH = 40;
/** Estimates that are kept for when a pair is put back together. */
const KEPT = 30;

const known = new Map<string, Estimator>();
let current: string[] = [];
let busy = false;

function think(): void {
  busy = false;
  // The one we know least about goes first, so all three become useful together.
  const next = current.map((key) => ({ key, e: known.get(key)! })).filter(({ e }) => e.matches < ENOUGH).sort((a, b) => a.e.matches - b.e.matches)[0];
  if (!next) return;
  next.e.step();
  if (next.e.matches % 2 === 0) tell(next.key);
  go();
}

/** A new question has to be able to get in between two matches. */
function go(): void {
  if (busy) return;
  busy = true;
  setTimeout(think, 0);
}

const tell = (key: string): void => self.postMessage({ key, estimate: known.get(key)!.estimate } satisfies Guess);

function ask(q: Question): void {
  current = q.keys;
  q.matches.forEach((match, i) => {
    const key = q.keys[i]!;
    const e = known.get(key) ?? new Estimator(q.day, q.lineUp, match);
    // Last used, last forgotten.
    known.delete(key);
    known.set(key, e);
    tell(key);
  });
  for (const key of [...known.keys()].slice(0, Math.max(0, known.size - KEPT))) known.delete(key);
  go();
}

self.onmessage = (e: MessageEvent<Errand | Question>): void => {
  const m = e.data;
  if (m.kind === 'estimate') ask(m);
  else self.postMessage({ id: m.id, result: m.kind === 'ties' ? playOtherTies(m.career) : m.kind === 'others' ? playOthers(m.career) : playOut(m.career) } satisfies Done);
};
