/**
 * Showing off: a stroke that is played from under a leg or behind the back because its owner feels
 * like it. It is only what the stroke looks like. The engine never hears of it, so it changes
 * nothing about the ball, and the same stroke always gets the same answer. A ball between the legs
 * and a dive are the exceptions: those come from the engine, and the film says that they are one of
 * these too. See `realTrick`.
 */
import { Kind, type Contact } from '../sim/contact.ts';
import { hash } from '../sim/rng.ts';
import type { Shot } from '../sim/types.ts';

export const TRICKS = ['under', 'tweener', 'front', 'back', 'dive', 'blind'] as const;
export type Trick = (typeof TRICKS)[number];

/** What it is called, and how the end of a point tells it. */
export const TRICK_TEXT: Record<Trick, { name: string; how: string }> = {
  under: { name: 'Under the leg!', how: 'from under a leg' },
  tweener: { name: 'Between the legs!', how: 'between the legs' },
  front: { name: 'Front tweener!', how: 'between the legs' },
  dive: { name: 'What a dive!', how: 'in a dive' },
  back: { name: 'Behind the back!', how: 'from behind the back' },
  blind: { name: 'No look!', how: 'without looking' },
};

/** The trick that a stroke is in the engine as well, or null: nobody takes those away. */
export const realTrick = (shot: Shot, c: Pick<Contact, 'dive'>): Trick | null => (shot === 'tweener' || shot === 'front' ? shot : c.dive > 0 ? 'dive' : null);

const REAL: ReadonlySet<Trick> = new Set<Trick>(['tweener', 'front', 'dive']);

/** The ball a trick is wanted for. */
export interface Occasion {
  contact: Pick<Contact, 'kind' | 't' | 'x' | 'y' | 'z' | 'forehand' | 'slack' | 'speed'>;
  shot: Shot;
  /** Metres the hitter ran back for it. */
  back: number;
  /** Metres that the path of the ball passes beside where they stood when it was hit. */
  aside?: number;
  /** Metres from there to the ball. */
  away?: number;
  /** How much more often they feel like it than usual, see `FLOW` in `src/sim/rally.ts`. */
  daring?: number;
}

const HANDS: ReadonlySet<Shot> = new Set<Shot>(['ground', 'chiquita', 'lob', 'volley', 'block', 'drop', 'bajada']);

/** How often each one is tried, for somebody with all the flair in the world, on a ball that suits it. */
const DARE = { under: 0.15, back: 0.13, blind: 0.05 } as const;
type Dare = keyof typeof DARE;
/** Under a leg is for a ball that comes to them, at most so many metres beside where they stood, and so many away from it: nobody runs for a ball and then lifts a leg (Jesse, 1 January). */
const COMES = { beside: 1, away: 2 };

/** The tricks that go with this ball. Between the legs is not one of them: those are shots of their own, see `Kind.Legs` and `Kind.Front`. */
export function tricksFor({ contact: c, shot, back, aside = 0, away = 0 }: Occasion): Dare[] {
  if (!HANDS.has(shot) || c.kind === Kind.Overhead || c.kind === Kind.High || c.kind === Kind.Serve || c.speed > 19) return [];
  const deep = Math.abs(c.y);
  // Whoever has to run back for it has other things to think of.
  if (c.slack < 0.25 || (back > 2 && deep > 5.5 && c.kind !== Kind.Volley)) return [];
  const out: Dare[] = [];
  if (c.z > 0.3 && c.z < 0.62 && aside < COMES.beside && away < COMES.away) out.push('under');
  if (!c.forehand && c.z > 0.72 && c.z < 1.25) out.push('back');
  if (c.kind === Kind.Volley && c.z > 0.8 && c.z < 1.6 && deep < 5) out.push('blind');
  return out;
}

/** What this stroke is played with, or null for an ordinary one. `lucky` is for the ball that wins the point. */
export function trickFor(flair: number, o: Occasion, lucky: boolean): Trick | null {
  if (flair <= 0) return null;
  const { contact: c } = o;
  let seed = hash(Math.round(c.x * 1e4), Math.round(c.y * 1e4), Math.round(c.t * 1e4));
  for (const trick of tricksFor(o)) {
    seed = hash(seed, 41);
    if ((seed >>> 0) / 2 ** 32 < flair * DARE[trick] * (lucky ? 2.5 : 1) * (o.daring ?? 1)) return trick;
  }
  return null;
}

/** Tricks are only special when they are rare: at most a few in a match, and never right after each other. */
const MOST = 3;
/** Points that matter between two of them. */
const REST = 3;

/** Remembers what has been on screen in this match, and turns a trick too many into an ordinary stroke. */
export class Restraint {
  private shown = 0;
  private since = REST;
  private film: unknown = null;
  private seen = 0;

  /** There is room for one in a point that comes now. */
  get room(): boolean {
    return this.shown < MOST && this.since >= REST;
  }

  /** Another match. */
  reset(): void {
    this.shown = 0;
    this.since = REST;
    this.film = null;
  }

  /** To be asked about every film that goes on screen, each time it has grown. Only a point that `matters` gets a trick. */
  hold(film: { strokes: readonly { trick: Trick | null; shot: Shot }[] }, matters: boolean): void {
    if (film !== this.film) {
      this.film = film;
      this.seen = 0;
      if (matters) this.since++;
    }
    for (; this.seen < film.strokes.length; this.seen++) {
      const s = film.strokes[this.seen]!;
      // A dive isn't for show, so it doesn't take the turn of something that is.
      if (!s.trick || s.trick === 'dive') continue;
      // That one is not only for show.
      const real = REAL.has(s.trick);
      if (!real && (!matters || this.shown >= MOST || this.since <= REST)) s.trick = null;
      else if (matters) {
        this.shown++;
        this.since = 0;
      }
    }
  }
}
