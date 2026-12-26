/**
 * Which of the points that the game plays by itself are worth watching. Looks at what happened in the point and
 * never at how it was hit: beginners have rallies and saves as well, but hardly any smashes that leave the court.
 */
import { teamOf } from '../sim/court.ts';
import type { Spot } from '../sim/movement.ts';
import { finishOf, place, type Film, type Finish } from './film.ts';

export interface Worth {
  /** From `WATCH` on somebody wants to see it. */
  value: number;
  /** Where to come in: the stroke with which the best of it starts. */
  from: number;
  /** What it is mostly about, for the line that goes with it, and whose doing that is. */
  about: 'rally' | 'save' | 'trick' | 'finish';
  seat: number;
  saves: number;
}

export const WATCH = 3;

/** Comfort of a ball under which it is a small wonder that it comes back at all, and metres to run for it. One in eight strokes is one or the other. */
const HARD = 0.2;
const FAR = 4.8;
/** Strokes from which a rally counts as long, and what every one after that adds. */
const LONG = 8;
const EACH = 0.3;
/** Not more than this from the length alone, and from the saves together: a point needs a bit of everything. */
const MOST = 3.2;
/** A point that somebody just gives away is only worth it for what came before. */
const GIVEN = 0.7;
const FINISH: Partial<Record<Finish, number>> = { porTres: 3.5, porCuatro: 4, cameBack: 3.5, dropped: 3, winner: 1.5, confusion: 1 };
/** Strokes that are shown at the least and at the most, and seconds: nobody waits half a minute for a point that isn't theirs. */
const LEAST = 4;
const LAST = 8;
const SECONDS = 9;

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };

/** Whether somebody only just gets to this ball, and still brings it back. */
export function isSave(film: Film, i: number): boolean {
  const s = film.strokes[i]!;
  const was = film.strokes[i - 1];
  // Everybody expects a return and a first volley to come back.
  if (i < 2 || !was) return false;
  if (i === film.strokes.length - 1 && film.over?.winner !== teamOf(s.hitter)) return false;
  if (s.contact.comfort < HARD) return true;
  place(film, s.hitter, was.at, spot);
  return Math.hypot(s.contact.x - spot.x, s.contact.y - spot.y) > FAR;
}

/** `tricks`: whether a trick in it is going to be seen. */
export function worthOf(film: Film, tricks: boolean): Worth {
  const { strokes, over } = film;
  const n = strokes.length;
  const last = strokes[n - 1]!;
  const saves = strokes.flatMap((_, i) => (isSave(film, i) ? [i] : []));
  const trick = tricks ? strokes.findIndex((s) => s.trick) : -1;
  const parts = {
    rally: Math.min(MOST, Math.max(0, n - LONG) * EACH),
    save: Math.min(MOST, saves.length * 1.1),
    trick: trick < 0 ? 0 : 2.5,
    finish: FINISH[finishOf(film)] ?? 0,
  };
  const total = parts.rally + parts.save + parts.trick + parts.finish;
  const about = (['finish', 'save', 'rally', 'trick'] as const).reduce((a, b) => (parts[b] > parts[a] ? b : a));

  const first = Math.max(0, n - LAST);
  const best = [...saves, ...(trick < 0 ? [] : [trick])].filter((i) => i > first);
  let from = Math.max(first, Math.min(n - LEAST, ...best.map((i) => i - 1)));
  while (from < n - LEAST && over!.at - strokes[from]!.at > SECONDS) from++;
  return {
    value: parts.finish ? total : total * GIVEN, from: Math.max(0, from), about, saves: saves.length,
    seat: about === 'save' ? strokes[saves.at(-1)!]!.hitter : about === 'trick' ? strokes[trick]!.hitter : last.hitter,
  };
}
