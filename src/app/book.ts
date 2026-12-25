/** The puzzle book on the phone: the rating, what has been done, and mistakes waiting for another try. */
import { signal } from '@preact/signals';
import type { MatchSetup } from '../sim/match.ts';
import type { Judgement } from '../match/review.ts';
import type { PointLog } from '../match/session.ts';
import { collect, newBook } from '../puzzles/book.ts';
import { printOf, rallyAt } from '../puzzles/position.ts';
import type { Book } from '../puzzles/types.ts';
import { get, put } from './store.ts';

export const book = signal<Book>(newBook());

// One at a time: a book that is still being read must not undo what was written meanwhile.
let line: Promise<unknown> = Promise.resolve();
const queue = (job: () => Promise<void>): Promise<void> => {
  const turn = line.then(job);
  line = turn.catch(() => undefined);
  return turn;
};

const load = async (): Promise<void> => {
  book.value = { ...newBook(), ...(await get<Book>('puzzles')) };
};
export const loadBook = (): Promise<void> => queue(load);

/** Changes the book and saves it. When another window has written in it, the change is made again on top of that. */
export const change = (f: (b: Book) => Book): Promise<void> => queue(async () => {
  const next = f(book.value);
  if (next === book.value) return;
  book.value = next;
  if ((await put('puzzles', next)) !== 'elsewhere') return;
  await load();
  book.value = f(book.value);
  await put('puzzles', book.value);
});

/** Keeps a decision that went wrong, to be tried again some other day. */
export function remember(title: string, setup: MatchSetup, me: number, log: PointLog, j: Judgement): void {
  if (j.label !== 'Mistake' && j.label !== 'Blunder') return;
  // A serve is the same question every time.
  if (j.best.choice.shot === 'serve') return;
  const position = { setup, me, at: j.step, log: { ...log, steps: log.steps.slice(0, j.step), winner: null } };
  let print: number;
  try {
    print = printOf(rallyAt(position));
  } catch {
    return;
  }
  const m = { ...position, id: `${setup.seed}:${j.key}:${j.step}`, print, best: j.best.choice, mine: j.mine.choice, loss: j.loss, when: Date.now(), title, tries: 0 };
  void change((b) => collect(b, structuredClone(m)));
}
