/**
 * What is worth seeing again after a point: a ball that somebody played from outside the court, a shot between the legs or
 * behind the back, and a smash that flew back over the net and was tapped out or put in the net there. Also when the rally just went on after it. Nothing else, however good it was: every replay keeps the match waiting.
 */
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import type { Film, Stroke } from './film.ts';
import { TRICK_TEXT, type Trick } from './tricks.ts';

export interface Moment {
  /** Which stroke of the film. */
  stroke: number;
  /** From outside the court, whatever else was special about it. */
  outside: boolean;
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
  // There can only be one of those: after it the point is over, or goes on as any other. A tap that they got back was not worth much.
  const caught = strokes.findLastIndex((s, i) => {
    const won = i === strokes.length - 1 && over?.winner === teamOf(s.hitter);
    return s.shot === 'tapout' ? won || leaves(s) : s.shot === 'hook' && (won || i < strokes.length - 1);
  });
  return [...new Set([caught < 0 ? best ?? -1 : -1, trick, caught])].filter((i) => i >= 0).sort((a, b) => a - b)
    .map((stroke) => ({ stroke, outside: strokes[stroke]!.contact.kind === Kind.Outside }));
}

/** What the screen calls it. */
export function momentName(film: Film, { stroke }: Moment): string {
  const s = film.strokes[stroke]!;
  if (s.trick) return TRICK_TEXT[s.trick].name;
  if (s.shot === 'tapout') return leaves(s) ? 'Tapped out!' : 'Tapped down!';
  return s.shot === 'hook' ? 'Over the net!' : 'From outside!';
}

/** Whether it left the court over the side after its bounce, also when somebody ran out and fetched it. */
const leaves = (s: Stroke): boolean => s.path.out !== null;
