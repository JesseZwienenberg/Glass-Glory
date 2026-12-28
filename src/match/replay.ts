/**
 * What is worth seeing again after a point: a ball that somebody played from outside the court, a shot between the legs or
 * behind the back, and a smash that flew back over the net and was tapped out or put in the net there. Also when the rally just went on after it. Nothing else, however good it was: every replay keeps the match waiting.
 * Whoever wants to see another point again asks for it: `rerunOf`.
 */
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import type { Shot } from '../sim/types.ts';
import type { Film } from './film.ts';
import { TRICK_TEXT, type Trick } from './tricks.ts';

export interface Moment {
  /** Which stroke of the film. */
  stroke: number;
  /** From outside the court, whatever else was special about it. */
  outside: boolean;
  /** Nothing out of the ordinary: the ball that decided a point which somebody asked to see again. */
  plain?: true;
}

/** The tricks that come back. A ball without looking and a full spin are nice as well, but not that rare a sight. */
const AGAIN: ReadonlySet<Trick> = new Set<Trick>(['under', 'tweener', 'back']);

/** The moments of a point that is over, in the order in which they happened. Two at the most: of all balls from outside only the best one. */
export function momentsOf(film: Film): Moment[] {
  const { strokes, over } = film;
  const outside = strokes.flatMap((s, i) => (s.contact.kind === Kind.Outside ? [i] : []));
  // One that came back rather than one that did not, and the last one of those.
  const best = outside.findLast((i) => i < strokes.length - 1 || over?.winner === teamOf(strokes[i]!.hitter)) ?? outside.at(-1);
  const trick = strokes.findLastIndex((s) => s.trick !== null && AGAIN.has(s.trick));
  // There can only be one of those: after it the point is over, or goes on as any other.
  const caught = strokes.findLastIndex((s, i) => CAUGHT[s.shot] !== undefined && (i < strokes.length - 1 || over?.winner === teamOf(s.hitter)));
  return [...new Set([caught < 0 ? best ?? -1 : -1, trick, caught])].filter((i) => i >= 0).sort((a, b) => a - b)
    .map((stroke) => ({ stroke, outside: strokes[stroke]!.contact.kind === Kind.Outside }));
}

/** Strokes that whoever asks for a point again gets to see at least: what was worth it is seldom longer ago. */
const LAST = 5;

/** A point that somebody asks to see again: from which stroke on, and what to show from close by. */
export interface Rerun {
  from: number;
  moments: Moment[];
}

/** `whole`: from the serve. Otherwise only the end of it, with everything special that was in it. */
export function rerunOf(film: Film, whole = false): Rerun {
  const { strokes, over } = film;
  const moments = momentsOf(film);
  // The last ball of whoever won it, also when the other side still got a racket on that one.
  const won = strokes.findLastIndex((s) => teamOf(s.hitter) === over?.winner);
  const stroke = won < 0 ? strokes.length - 1 : won;
  if (!moments.some((m) => m.stroke === stroke)) moments.push({ stroke, outside: strokes[stroke]!.contact.kind === Kind.Outside, plain: true });
  moments.sort((a, b) => a.stroke - b.stroke);
  const from = whole ? 0 : Math.min(strokes.length - LAST, moments[0]!.stroke - 1);
  // For one or two strokes more nobody has to ask again.
  return { from: from > 2 ? from : 0, moments };
}

/** What the screen calls it. */
export function momentName(film: Film, { stroke }: Moment): string {
  const { trick, shot } = film.strokes[stroke]!;
  return trick ? TRICK_TEXT[trick].name : CAUGHT[shot] ?? 'From outside!';
}
const CAUGHT: Partial<Record<Shot, string>> = { tapout: 'Tapped out!', hook: 'Over the net!' };
