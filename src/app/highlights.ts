/** Turns a point of a team-mate's match into something the director can show. */
import { newFilm, shoot, type Film } from '../match/film.ts';
import { decide } from '../sim/policy.ts';
import { newChoice } from '../sim/rally.ts';
import { Match } from '../sim/match.ts';
import { apply } from '../team/watch.ts';
import type { PreparedMatch } from '../team/day.ts';
import type { Highlight } from '../team/types.ts';

/** The same point as `replayPoint` plays, stroke by stroke. */
export function filmOf({ setup }: PreparedMatch, h: Pick<Highlight, 'state' | 'call'>): Film {
  const m = new Match(setup, h.state);
  apply(m, h.call);
  const { rally } = m;
  rally.history = [];
  const plan = m.plan();
  plan.key = false;
  m.startPoint(plan);
  const film = newFilm(rally);
  while (!rally.over) shoot(film, rally, decide(rally, newChoice()));
  return film;
}
