/** Turns a point of a team-mate's match into something the director can show. */
import { comingUp, newFilm, shoot, type Film } from '../match/film.ts';
import { stakesOf } from '../match/story.ts';
import { currentServer } from '../sim/score.ts';
import { decide } from '../sim/policy.ts';
import { newChoice } from '../sim/rally.ts';
import { Match } from '../sim/match.ts';
import { apply } from '../team/watch.ts';
import type { PreparedMatch } from '../team/day.ts';
import type { Highlight } from '../team/types.ts';

/** What this point was about, said from the bench. */
export function stakesFor({ setup }: PreparedMatch, h: Pick<Highlight, 'state'>): string {
  const m = new Match(setup, h.state);
  const { title } = stakesOf(m.plan(), m.score, currentServer(m.score), 0);
  return title.replace('against you', 'against us').replace('your serve', 'our serve').replace('Your service', 'Our service');
}

/** The same point as `replayPoint` plays, stroke by stroke. */
export function filmOf({ setup }: PreparedMatch, h: Pick<Highlight, 'state' | 'call'>): Film {
  const m = new Match(setup, h.state);
  apply(m, h.call);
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
