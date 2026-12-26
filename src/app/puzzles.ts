/** Leads the puzzles: which one is on court, what I answered, and what it is worth. */
import { batch, signal } from '@preact/signals';
import type { Choice } from '../sim/rally.ts';
import { asPlayedNow, withSpot } from '../match/options.ts';
import { Session, packChoice, rewind, unpackChoice, type SessionSave } from '../match/session.ts';
import { answered, dayOf, forgetMistake, idOf, nextPuzzle, puzzleOn, tried } from '../puzzles/book.ts';
import { positionOf, printOf, rallyAt } from '../puzzles/position.ts';
import { SET } from '../puzzles/set.ts';
import { markOf, roomFor, type Mark, type Mistake, type Position, type Puzzle } from '../puzzles/types.ts';
import { aboutMe } from '../puzzles/words.ts';
import type { Ask, Weighing } from '../puzzles/worker.ts';
import { book, change, loadBook } from './book.ts';
import { Play } from './play.ts';
import { attract, castFor, endMatch, namesOf, play, screen, theDirector } from './state.ts';

/** The puzzle on court. */
export interface Task {
  kind: 'day' | 'more' | 'own';
  title: string;
  position: Position;
  best: Choice;
  tempting: Choice | null;
  room: number;
  puzzle: Puzzle | null;
  mistake: Mistake | null;
  /** The date it belongs to, for the puzzle of the day. */
  day: string | null;
  /** How often I have answered since it was opened. */
  tries: number;
  /** The right answer has been on court, so finding it proves nothing any more. */
  shown: boolean;
}

export interface Answer {
  mark: Mark;
  weighed: Weighing;
  mine: Choice;
  /** Who won the point on court. */
  won: boolean;
  /** What it did to my rating, or null when it did not count. */
  rating: { before: number; after: number } | null;
}

export const task = signal<Task | null>(null);
export const answer = signal<Answer | null>(null);
/** The point is over, but the answer has not been weighed yet. */
export const weighing = signal(false);
/** The answer may be seen: I found it, or I asked for it. */
export const revealed = signal(false);
/** The answer could not be weighed. */
export const failed = signal(false);

export const today = (): string => dayOf(new Date());

let worker: Worker | null = null;
let last: Promise<unknown> = Promise.resolve();

/** One after the other, because an answer goes on being weighed when its puzzle is closed. */
function weigh(ask: Ask): Promise<Weighing | null> {
  const turn = last.then(() => askWorker(ask));
  last = turn;
  return turn;
}

function askWorker(ask: Ask): Promise<Weighing | null> {
  worker ??= new Worker(new URL('../puzzles/worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  return new Promise((done) => {
    w.onmessage = (e: MessageEvent<Weighing | null>) => done(e.data);
    w.onerror = () => {
      w.terminate();
      worker = null;
      done(null);
    };
    w.postMessage(ask);
  });
}

/** To the list of puzzles, from the front page or from a puzzle. */
export function goPuzzles(): void {
  endMatch();
  theDirector().on.end = undefined;
  batch(() => {
    task.value = null;
    answer.value = null;
    screen.value = 'puzzles';
  });
  void loadBook();
}

export function leavePuzzles(): void {
  endMatch();
  task.value = null;
  answer.value = null;
  theDirector().covered = false;
  screen.value = 'home';
  attract();
}

/** The position of a puzzle of the set, or null when the engine has changed since the set was made. */
function placeOf(p: Puzzle): Position | null {
  try {
    const position = positionOf(p.seed, p.at);
    return printOf(rallyAt(position)) === p.print ? position : null;
  } catch {
    return null;
  }
}

/** Behind the list stands the puzzle of today, frozen just before the question. */
export function showToday(): void {
  const position = placeOf(puzzleOn(SET, today()));
  const d = theDirector();
  if (!position) return;
  const { setup, me, log, at } = position;
  castFor(setup, me);
  const { rally, film } = rewind(setup, me, log, at, true);
  const last = film!.strokes.at(-1)!;
  const contact = rally.contacts.filter((c) => c.ok).reduce((a, c) => (c.t < a.t ? c : a));
  film!.pending = { hitter: me, contact };
  d.on = { ...d.on, freeze: undefined, over: undefined, end: undefined, drag: undefined };
  d.target = null;
  d.view = 'behind';
  const freezeAt = last.at + Math.max(0.1, contact.t - 0.45);
  d.roll(film!, { from: freezeAt - 0.02, freezeAt });
  d.setTags([{ seat: me, text: 'You', tone: 'us' }]);
}

function open(p: Puzzle, kind: 'day' | 'more', day: string | null): boolean {
  const position = placeOf(p);
  if (!position) return false;
  begin({ kind, title: kind === 'day' ? 'Puzzle of the day' : 'Find the best shot', position, best: p.best, tempting: p.tempting, room: p.room, puzzle: p, mistake: null, day, tries: 0, shown: false });
  return true;
}

export function playDay(): void {
  const day = today();
  if (!open(puzzleOn(SET, day), 'day', day)) playMore();
}

export function playMore(): void {
  let not: string | null = task.value?.puzzle ? idOf(task.value.puzzle) : null;
  for (let i = 0; i < 20; i++) {
    const p = nextPuzzle(book.value, SET, today(), not);
    if (open(p, 'more', null)) return;
    not = idOf(p);
  }
  goPuzzles();
}

/** The mistake that has waited longest. */
export function playOwn(): void {
  for (const m of book.value.mistakes) {
    let same = false;
    try {
      same = printOf(rallyAt(m)) === m.print;
    } catch {
      // Played with an older engine: there is nothing left to try again.
    }
    if (same) {
      begin({
        kind: 'own', title: 'Your own mistake', position: { setup: m.setup, me: m.me, log: m.log, at: m.at }, best: asPlayedNow(unpackChoice(m.best)), tempting: unpackChoice(m.mine),
        room: roomFor(m.loss), puzzle: null, mistake: m, day: null, tries: 0, shown: false,
      });
      return;
    }
    void change((b) => forgetMistake(b, m.id));
  }
  goPuzzles();
}

function begin(t: Task): void {
  castFor(t.position.setup, t.position.me);
  start(t);
}

export const again = (): void => start(task.value!);

function start(t: Task): void {
  play.value?.stop();
  const { setup, me, log } = t.position;
  const save: SessionSave = {
    setup, me, state: log.before, open: structuredClone(log), keys: [], curve: [], swings: [],
    tally: { points: [0, 0], winners: [0, 0, 0, 0], errors: [0, 0, 0, 0], metres: [0, 0, 0, 0], longest: 0 }, hintUsed: true,
  };
  let mine: Choice;
  let verdict: Promise<Verdict | null>;
  const here = (): boolean => task.value !== null && play.value === p;
  const p: Play = new Play(new Session(save), namesOf(setup, me), theDirector(), {
    changed: () => {}, played: () => {},
    answered: (choice) => {
      mine = choice;
      // Booked as soon as it is known: whoever closes the puzzle after seeing the point has answered.
      verdict = weigh({ position: t.position, mine: choice, best: t.best, tempting: t.tempting }).then((w) => w && enter(t, w));
    },
    done: (won) => {
      weighing.value = true;
      void verdict.then((v) => {
        weighing.value = false;
        if (here()) close(v, mine, won);
      });
    },
  }, null, { title: t.title, about: aboutMe(rallyAt(t.position), me, setup.conditions) });
  batch(() => {
    task.value = t;
    answer.value = null;
    revealed.value = false;
    failed.value = false;
    weighing.value = false;
    play.value = p;
    screen.value = 'puzzles';
  });
  theDirector().covered = false;
  p.start();
}

type Verdict = Pick<Answer, 'mark' | 'weighed' | 'rating'>;

/**
 * Puts an answer in the book. For a puzzle of the set only the first one counts. A mistake of my own
 * may take as many tries as I like, as long as I find it myself.
 */
async function enter(t: Task, weighed: Weighing): Promise<Verdict> {
  const mark = markOf(weighed.loss, weighed.se, t.room);
  const { puzzle, mistake } = t;
  let rating: Answer['rating'] = null;
  if (puzzle && t.tries === 0)
    await change((b) => {
      const next = answered(b, puzzle, mark, t.day);
      rating = next.rating === b.rating ? null : { before: b.rating, after: next.rating };
      return next;
    });
  else if (mistake && (t.tries === 0 || (mark === 'solved' && !t.shown))) await change((b) => tried(b, mistake.id, mark));
  return { mark, weighed, rating };
}

function close(v: Verdict | null, mine: Choice, won: boolean): void {
  const t = task.value!;
  play.value?.stop();
  batch(() => {
    play.value = null;
    if (!v) {
      failed.value = true;
      return;
    }
    task.value = { ...t, tries: t.tries + 1 };
    answer.value = { ...v, mine: packChoice(mine), won };
    revealed.value = v.mark === 'solved';
  });
}

/** Shows the right answer to somebody who gives up. */
export function showMe(): void {
  task.value = { ...task.value!, shown: true };
  revealed.value = true;
}

/** The answer as it is drawn, with the usual run after it. */
export const answerOf = (t: Task): Choice => (Number.isNaN(t.best.px) ? withSpot(rallyAt(t.position), t.best) : t.best);
