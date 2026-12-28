/**
 * Showing off: a stroke that is played through the legs or behind the back because its owner feels
 * like it. It is only what the stroke looks like. The engine never hears of it, so it changes
 * nothing about the ball, and the same stroke always gets the same answer.
 */
import { Kind, type Contact } from '../sim/contact.ts';
import { hash } from '../sim/rng.ts';
import { ATTRIBUTES, type Shot, type SimPlayer } from '../sim/types.ts';

export const TRICKS = ['under', 'tweener', 'back', 'blind', 'spin'] as const;
export type Trick = (typeof TRICKS)[number];

/** What it is called, and how the end of a point tells it. */
export const TRICK_TEXT: Record<Trick, { name: string; how: string }> = {
  under: { name: 'Under the leg!', how: 'from under a leg' },
  tweener: { name: 'Through the legs!', how: 'through the legs' },
  back: { name: 'Behind the back!', how: 'from behind the back' },
  blind: { name: 'No look!', how: 'without looking' },
  spin: { name: 'Full spin!', how: 'after a full spin' },
};

/**
 * How much somebody likes to show off, 0 to 1. Magicians do, and so does anybody whose touch is far
 * better than the rest of their game. Whoever is plain solid never does.
 */
export function flairIn(p: Pick<SimPlayer, 'attributes' | 'style'>): number {
  const mean = ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length;
  const hands = (p.attributes.touch - mean - 7) / 16;
  return Math.max(0, Math.min(1, p.style === 'magician' ? 0.75 + hands * 0.25 : hands * 0.7));
}

/** The ball a trick is wanted for. */
export interface Occasion {
  contact: Pick<Contact, 'kind' | 't' | 'x' | 'y' | 'z' | 'forehand' | 'slack' | 'speed'>;
  shot: Shot;
  /** Metres the hitter ran back for it. */
  back: number;
}

const HANDS: ReadonlySet<Shot> = new Set<Shot>(['ground', 'chiquita', 'lob', 'volley', 'block', 'drop', 'bajada']);

/** How often each one is tried, for somebody with all the flair in the world, on a ball that suits it. */
const DARE: Record<Trick, number> = { under: 0.06, tweener: 0.6, back: 0.13, blind: 0.05, spin: 0.08 };

/** The tricks that go with this ball. */
export function tricksFor({ contact: c, shot, back }: Occasion): Trick[] {
  if (!HANDS.has(shot) || c.kind === Kind.Overhead || c.kind === Kind.High || c.kind === Kind.Serve || c.speed > 19) return [];
  const deep = Math.abs(c.y);
  // Any higher and it is no longer between the legs.
  if (back > 2 && deep > 5.5 && c.kind !== Kind.Volley) return c.z < 0.55 ? ['tweener'] : [];
  if (c.slack < 0.25) return [];
  const out: Trick[] = [];
  if (c.z > 0.3 && c.z < 0.62) out.push('under');
  if (!c.forehand && c.z > 0.72 && c.z < 1.25) out.push('back');
  if (c.kind === Kind.Volley && c.z > 0.8 && c.z < 1.6 && deep < 5) out.push('blind');
  if (c.kind === Kind.Glass && c.z > 0.45 && c.t > 1.3 && c.slack > 0.5) out.push('spin');
  return out;
}

/** What this stroke is played with, or null for an ordinary one. `lucky` is for the ball that wins the point. */
export function trickFor(flair: number, o: Occasion, lucky: boolean): Trick | null {
  if (flair <= 0) return null;
  const { contact: c } = o;
  let seed = hash(Math.round(c.x * 1e4), Math.round(c.y * 1e4), Math.round(c.t * 1e4));
  for (const trick of tricksFor(o)) {
    seed = hash(seed, 41);
    if ((seed >>> 0) / 2 ** 32 < flair * DARE[trick] * (lucky ? 2.5 : 1)) return trick;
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

  /** There has not been one in this match. */
  get none(): boolean {
    return this.shown === 0;
  }

  /** Another match. */
  reset(): void {
    this.shown = 0;
    this.since = REST;
    this.film = null;
  }

  /** To be asked about every film that goes on screen, each time it has grown. Only a point that `matters` gets a trick. */
  hold(film: { strokes: readonly { trick: Trick | null }[] }, matters: boolean): void {
    if (film !== this.film) {
      this.film = film;
      this.seen = 0;
      if (matters) this.since++;
    }
    for (; this.seen < film.strokes.length; this.seen++) {
      const s = film.strokes[this.seen]!;
      if (!s.trick) continue;
      if (!matters || this.shown >= MOST || this.since <= REST) s.trick = null;
      else {
        this.shown++;
        this.since = 0;
      }
    }
  }
}
