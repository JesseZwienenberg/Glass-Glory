/**
 * The coolest moments of matches between the real pairs of the tour, for the front page: what counts as one, and how the point is seen again. `tools/clips.ts`
 * looks for them, somebody picks the good ones by eye, and those are in `src/data/clips.json`. Every stroke is in there with the rules it was played by, so a
 * change to the engine leaves them as they are.
 */
import type { CourtId } from '../data/courts.ts';
import { Kind } from '../sim/contact.ts';
import { HALF_LENGTH, teamOf } from '../sim/court.ts';
import type { MatchSetup } from '../sim/match.ts';
import { ballOn, finishOf, type Film, type Stroke } from './film.ts';
import { rewind, type PointLog } from './session.ts';
import type { Trick } from './tricks.ts';

/** What somebody does in it. Whoever plays without looking does nothing that a camera could show. */
export type Feat = 'smash' | 'tap' | 'drop' | 'outside' | Exclude<Trick, 'blind'>;

/** One moment: everything that is needed to see that point again, and which stroke of it counts. */
export interface Clip {
  setup: MatchSetup;
  log: Pick<PointLog, 'before' | 'plan' | 'steps'>;
  stroke: number;
  feat: Feat;
  /** Where they play. */
  court: CourtId;
}

/** How fast a smash has to be, in metres per second, and from how far from the net: closer to it a camera in front of somebody would stand on the other side of it. */
const FAST = 42;
const ROOM = 1.9;
/** Seconds that the ball has to stay in the air beside the court, or there is nothing to see there. */
const FLIES = 0.45;
/** A clean drop shot is dead this many metres from the net. */
const DIES = 5;
/** Whoever wins a point with it, or at least gets it back: a mistake isn't cool. */
const works = (film: Film, i: number): boolean => i < film.strokes.length - 1 || film.over!.winner === teamOf(film.strokes[i]!.hitter);

function featOf(film: Film, s: Stroke, i: number): Feat | null {
  if (!works(film, i)) return null;
  if (s.trick) return s.trick === 'blind' ? null : s.trick;
  if (s.contact.kind === Kind.Outside) return 'outside';
  if (i < film.strokes.length - 1) return null;
  const { out, dead } = s.path;
  const finish = finishOf(film);
  if (s.shot === 'drop') return finish === 'winner' && Math.abs(ballOn(s.path, dead)[2]) < DIES ? 'drop' : null;
  if (!out || out.gate || Math.abs(out.y) >= HALF_LENGTH || dead - out.t <= FLIES) return null;
  if (s.contact.kind === Kind.Tap) return finish === 'overSide' && !s.contact.forehand ? 'tap' : null;
  return finish === 'porTres' && (s.shot === 'smash' || s.shot === 'kick') && s.contact.kind === Kind.Overhead && s.speed >= FAST && Math.abs(s.contact.y) >= ROOM ? 'smash' : null;
}

/** Every stroke of this point that is worth a film. */
export const featsOf = (film: Film): { stroke: number; feat: Feat }[] =>
  film.strokes.flatMap((s, stroke) => {
    const feat = featOf(film, s, stroke);
    return feat ? [{ stroke, feat }] : [];
  });

/** What is said about it: who, what, and for a smash how hard. */
const SAYS: Record<Exclude<Feat, 'smash'>, string> = {
  tap: 'backhand tap out', drop: 'drop shot', outside: 'from outside the court', back: 'behind the back', under: 'under the leg', tweener: 'between the legs', front: 'front tweener', dive: 'at full stretch',
};
export const saysOf = (feat: Feat, speed: number): string => (feat === 'smash' ? `smash, ${Math.round(speed * 3.6)} km/h` : SAYS[feat]);

/** What goes with a stroke only for show, and isn't in the steps of a point. */
const FOR_SHOW: ReadonlySet<Feat> = new Set<Feat>(['back', 'under']);

/** The point of a clip. Throws when the engine can't play it any more. */
export function filmOf({ setup, log, stroke, feat }: Pick<Clip, 'setup' | 'log' | 'stroke' | 'feat'>): Film {
  const film = rewind(setup, -1, { ...log, number: log.plan.number, winner: null }, log.steps.length, true).film!;
  film.strokes.forEach((s, i) => {
    if (i === stroke && FOR_SHOW.has(feat)) s.trick = feat as Trick;
    // When somebody shows off depends on dials that may change, and here it is one moment that counts.
    else if (s.trick && (FOR_SHOW.has(s.trick as Feat) || s.trick === 'blind')) s.trick = null;
  });
  return film;
}

/** So many clips are picked each time that somebody comes to the front page. */
export const PICKS = 3;

/** Some numbers below `all`, each of them once. `random` gives 0 to 1. */
export function pickOf(all: number, random: () => number, picks = PICKS): number[] {
  const left = Array.from({ length: all }, (_, i) => i);
  return Array.from({ length: Math.min(picks, all) }, () => left.splice(Math.floor(random() * left.length), 1)[0]!);
}
