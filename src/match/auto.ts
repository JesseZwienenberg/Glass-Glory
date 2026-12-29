/** A point that nobody plays by hand: the computer takes all four seats. */
import { decide } from '../sim/policy.ts';
import type { Match } from '../sim/match.ts';
import { newChoice } from '../sim/rally.ts';
import { comingUp, newFilm, shoot, type Film } from './film.ts';

/** Plays the next point of this match, books it, and gives back what there was to see. */
export function playPoint(m: Match): Film {
  const { rally } = m;
  rally.history = [];
  const plan = m.plan();
  plan.key = false;
  m.startPoint(plan);
  const film = newFilm(rally, m.turned);
  while (!rally.over) shoot(film, rally, decide(rally, newChoice()));
  m.finishPoint();
  film.next = comingUp(m, film, m.score);
  return film;
}
