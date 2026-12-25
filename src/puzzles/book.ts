/** Which puzzle comes next, what an answer does to the rating, and which mistakes come back. */
import { hash } from '../sim/rng.ts';
import type { Book, Mark, Mistake, Puzzle } from './types.ts';

export const START_RATING = 1000;
/** More than this and going through them becomes homework. */
const MOST = 30;
const PER_MATCH = 3;
/** Days that are remembered. */
const MEMORY = 60;
/** Puzzles that are puzzle of the day this soon are kept back. */
const SOON = 45;

export const newBook = (): Book => ({ rating: START_RATING, counted: 0, days: {}, done: {}, mistakes: [], repaired: 0 });

export const idOf = (p: Puzzle): string => `${p.seed}.${p.at}`;

const two = (n: number): string => String(n).padStart(2, '0');
/** The date where the player is: a new puzzle comes at their midnight. */
export const dayOf = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
/** Days since 1970 of such a date. Does not mind clocks that jump an hour. */
const numberOf = (day: string): number => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
export const dayBefore = (day: string, back: number): string => new Date((numberOf(day) - back) * 86_400_000).toISOString().slice(0, 10);

/** Everybody gets the same puzzle on the same day. */
export const puzzleOn = (set: readonly Puzzle[], day: string): Puzzle => set[((numberOf(day) % set.length) + set.length) % set.length]!;

/** Chance that somebody with this rating solves a puzzle with that one. */
export const chanceFor = (mine: number, theirs: number): number => 1 / (1 + 10 ** ((theirs - mine) / 400));

const WORTH: Record<Mark, number> = { solved: 1, close: 0.5, missed: 0 };

/** The rating after an answer. It moves fast at first and slowly once it knows me. */
export function rate(b: Book, puzzle: number, mark: Mark): number {
  const step = Math.max(16, 56 - 3 * b.counted);
  return Math.max(100, Math.round(b.rating + step * (WORTH[mark] - chanceFor(b.rating, puzzle))));
}

/** Books an answer. Only the first one to a puzzle counts for the rating. */
export function answered(b: Book, p: Puzzle, mark: Mark, today: string | null): Book {
  const id = idOf(p);
  const first = !(id in b.done);
  const next: Book = first ? { ...b, rating: rate(b, p.rating, mark), counted: b.counted + 1, done: { ...b.done, [id]: mark } } : { ...b };
  if (today && !(today in b.days)) {
    const oldest = dayBefore(today, MEMORY);
    next.days = { ...Object.fromEntries(Object.entries(b.days).filter(([d]) => d >= oldest)), [today]: mark };
  }
  return next;
}

/**
 * The next puzzle to practise with: new, about as hard as I am good, and not one that is soon the
 * puzzle of the day. When everything has been done, the ones I got wrong come back first.
 */
export function nextPuzzle(b: Book, set: readonly Puzzle[], today: string, not: string | null = null): Puzzle {
  const soon = new Set(Array.from({ length: Math.min(SOON, set.length >> 2) }, (_, i) => puzzleOn(set, dayBefore(today, -i))));
  const free = set.filter((p) => !soon.has(p) && idOf(p) !== not);
  const fresh = free.filter((p) => !(idOf(p) in b.done));
  const wrong = free.filter((p) => b.done[idOf(p)] !== 'solved');
  const list = fresh.length ? fresh : wrong.length ? wrong : free;
  // Not always the closest one, or two people with the same rating would walk the same path.
  const far = (p: Puzzle): number => Math.abs(p.rating - b.rating) + ((hash(p.seed, p.at, b.counted) >>> 0) % 120);
  return list.reduce((a, p) => (far(p) < far(a) ? p : a));
}

const matchOf = (m: Mistake): string => m.id.split(':')[0]!;

/** Adds a mistake from a match. Of one match only the most expensive ones are kept. */
export function collect(b: Book, m: Mistake): Book {
  if (b.mistakes.some((x) => x.id === m.id)) return b;
  const same = [...b.mistakes.filter((x) => matchOf(x) === matchOf(m)), m].sort((x, y) => y.loss - x.loss).slice(0, PER_MATCH);
  const rest = b.mistakes.filter((x) => matchOf(x) !== matchOf(m));
  return { ...b, mistakes: [...rest, ...same].slice(-MOST) };
}

/** A mistake that is put right disappears. The others go to the back of the line. */
export function tried(b: Book, id: string, mark: Mark): Book {
  const m = b.mistakes.find((x) => x.id === id);
  if (!m) return b;
  const rest = b.mistakes.filter((x) => x !== m);
  return mark === 'solved' ? { ...b, mistakes: rest, repaired: b.repaired + 1 } : { ...b, mistakes: [...rest, { ...m, tries: m.tries + 1 }] };
}

/** Throws a mistake away that can no longer be shown. */
export const forgetMistake = (b: Book, id: string): Book => ({ ...b, mistakes: b.mistakes.filter((m) => m.id !== id) });

/** Days in a row with an answer, today or yesterday included. */
export function streak(b: Book, today: string): number {
  let n = 0;
  for (let i = today in b.days ? 0 : 1; dayBefore(today, i) in b.days; i++) n++;
  return n;
}
