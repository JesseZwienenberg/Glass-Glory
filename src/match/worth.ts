/**
 * Which of the points that the game plays by itself are worth watching. Looks at what happened in the point and
 * never at how hard anything was hit. What is special depends on who plays: among beginners a ball that a master
 * fetches with their eyes closed is a great save, and most points end with a mistake.
 */
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import type { Spot } from '../sim/movement.ts';
import { finishOf, place, type Film, type Finish } from './film.ts';

export interface Worth {
  /** From `WATCH` on somebody wants to see it. */
  value: number;
  /** Where to come in: the stroke with which the best of it starts. */
  from: number;
  /** What it is mostly about, for the line that goes with it. */
  about: 'rally' | 'save' | 'trick' | 'finish';
  saves: number;
  /** The part of the value that doesn't come from how it ended: a long rally, saves, a trick. */
  rally: number;
}

export const WATCH = 3;

/** For a master, and for somebody of level 8. In between it goes from one to the other. */
type Range = readonly [number, number];
const among = ([master, novice]: Range, green: number): number => master + (novice - master) * green;

/** Comfort of a ball under which it is a small wonder that it comes back at all, and metres to run for it. Nearly one in five strokes is one or the other, and those go wrong three times as often as the rest. */
const HARD: Range = [0.2, 0.28];
const FAR: Range = [4.8, 4];
/** Strokes from which a rally counts as long, and what every one after that adds. */
const LONG: Range = [8, 6];
const EACH = 0.3;
/** One save, and one from outside the court: whoever has never seen that wants to see it. */
const SAVE = 1.1;
const FROM_OUTSIDE = 2.6;
/** A ball that nobody gets to. Masters end more than half of their points that way, a level 8 one in four. */
const WINNER: Range = [1.5, 2.2];
/** Not more than this from the length alone, and from the saves together: a point needs a bit of everything. */
const MOST = 3.2;
/** A point that somebody just gives away is only worth it for what came before: a long rally with one save after the other. */
const GIVEN = 0.55;
const FINISH: Partial<Record<Finish, number>> = { porTres: 3.5, porCuatro: 4, overSide: 3.5, byGate: 3.5, cameBack: 3.5, dropped: 3, theirNet: 4, confusion: 1 };
/** Strokes that are shown at the least and at the most, and seconds: nobody waits half a minute for a point that isn't theirs. */
const LEAST = 4;
const LAST = 8;
const SECONDS = 7;

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };

/** Whether somebody only just gets to this ball, and still brings it back. */
export function isSave(film: Film, i: number): boolean {
  const s = film.strokes[i]!;
  const was = film.strokes[i - 1];
  // Everybody expects a return and a first volley to come back.
  if (i < 2 || !was) return false;
  if (i === film.strokes.length - 1 && film.over?.winner !== teamOf(s.hitter)) return false;
  if (s.contact.kind === Kind.Outside) return true;
  const green = film.green[s.hitter]!;
  if (s.contact.comfort < among(HARD, green)) return true;
  place(film, s.hitter, was.at, spot);
  return Math.hypot(s.contact.x - spot.x, s.contact.y - spot.y) > among(FAR, green);
}

/** `tricks`: whether a trick in it is going to be seen. */
export function worthOf(film: Film, tricks: boolean): Worth {
  const { strokes, over } = film;
  const n = strokes.length;
  // Only what is going to be shown counts, except that a rally is long because of everything before it.
  const first = Math.max(0, n - LAST);
  const saves = strokes.flatMap((_, i) => (i > first && isSave(film, i) ? [i] : []));
  const trick = tricks ? strokes.findLastIndex((s) => s.trick) : -1;
  const green = film.green.reduce((a, b) => a + b, 0) / film.green.length;
  const end = finishOf(film);
  const parts = {
    rally: Math.min(MOST, Math.max(0, n - among(LONG, green)) * EACH),
    save: Math.min(MOST, saves.reduce((sum, i) => sum + (strokes[i]!.contact.kind === Kind.Outside ? FROM_OUTSIDE : SAVE), 0)),
    trick: trick > first ? 2.5 : 0,
    finish: end === 'winner' ? among(WINNER, green) : FINISH[end] ?? 0,
  };
  const total = parts.rally + parts.save + parts.trick + parts.finish;
  const about = (['finish', 'save', 'rally', 'trick'] as const).reduce((a, b) => (parts[b] > parts[a] ? b : a));

  const best = [...saves, ...(trick > first ? [trick] : [])];
  let from = Math.max(first, Math.min(n - LEAST, ...best.map((i) => i - 1)));
  while (from < n - LEAST && over!.at - strokes[from]!.at > SECONDS) from++;
  return { value: parts.finish ? total : total * GIVEN, from: Math.max(0, from), about, saves: saves.length, rally: parts.rally + parts.save + parts.trick };
}
