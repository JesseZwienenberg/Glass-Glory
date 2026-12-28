/** The points of a match that I played myself, to look at again afterwards. Of the others the save only keeps who won. */
import { teamOf } from '../sim/court.ts';
import { currentServer } from '../sim/score.ts';
import type { Film } from './film.ts';
import { rewind, type SessionSave } from './session.ts';
import { endingOf, whenOf, type Names } from './story.ts';
import { worthOf } from './worth.ts';

export interface Played {
  /** Which one of `SessionSave.keys`. */
  key: number;
  film: Film;
  when: string;
  /** How it ended. */
  line: string;
  won: boolean;
}

/** All of them, as they were. A point that this version of the game would play in another way is left out. */
export function playedIn({ setup, me, keys }: SessionSave, names: Names): Played[] {
  return keys.flatMap((log, key) => {
    let film: Film;
    try {
      film = rewind(setup, me, log, log.steps.length, true).film!;
    } catch {
      return [];
    }
    if (!film.over) return [];
    const s = log.before.score;
    return [{ key, film, when: whenOf(log.plan, s, currentServer(s), me), line: endingOf(film, names).line, won: film.over.winner === teamOf(me) }];
  });
}

/** The ones that are nicest to watch, so many of them, in the order in which they were played. */
export function nicest(all: readonly Played[], many: number): Played[] {
  const worth = new Map(all.map((p) => [p, worthOf(p.film, true).value]));
  const best = new Set([...all].sort((a, b) => worth.get(b)! - worth.get(a)!).slice(0, many));
  return all.filter((p) => best.has(p));
}
