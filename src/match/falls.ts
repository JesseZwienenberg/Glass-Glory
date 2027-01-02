/**
 * Who goes down after a low ball that they only just got at full stretch: they hit it nearly sitting, and then there is no way to stay on their feet. As with the tricks for show (`tricks.ts`) the engine never
 * hears of it: after a last long step (`CRAFT.lunge` in craft.ts) it keeps somebody in place for longer than this takes. What it looks like is in `src/view/tumble.ts`.
 */
import { facing, HALF_LENGTH, HALF_WIDTH, teamOf } from '../sim/court.ts';
import { End, losesPoint, type EndKind } from '../sim/physics.ts';
import { hash } from '../sim/rng.ts';
import type { Shot } from '../sim/types.ts';

/** `sits`: on their backside, with their feet up in the air. `hand`: on one knee and the free hand. `side`: over that knee onto their hip, with the free hand on the floor beside them. */
export type Fall = 'sits' | 'hand' | 'side';
/** Seconds after the hit at which they stand again. */
export const FALLEN = 1.5;

/** Everything that matters for it. */
export interface Stretched {
  shot: Shot;
  hitter: number;
  trick: unknown;
  end: EndKind;
  contact: { lunge: number; dive: number; x: number; y: number; z: number; t: number };
  before: readonly { x: number; y: number }[];
}

/** Only for balls lower than this, and for a step that is this much of the longest one: from where on it happens, and where it happens most. In metres and from 0 to 1. */
const LOW = 0.62;
const LONG = [0.3, 0.75] as const;
/** How often it does then, for somebody who plays well. Whoever is as green as `GREEN` doesn't go that far for a ball. */
const OFTEN = 0.45;
const GREEN = [0.45, 0.8] as const;
/** From how far to how far to the side of the racket somebody can sit down behind that foot, in radians from the net. Further back than `BACK` they have their back to where they would fall, and do neither. */
const ASIDE = [0.55, 1.95] as const;
const BACK = 2.1;
/** Metres from the hips that stay free of the glass and the net: behind them for somebody who sits down and in front for the feet, ahead for somebody who goes down on a hand, and beside them for somebody who slides. */
const ROOM = { back: 1.45, feet: 0.95, ahead: 1.25, side: 0.75, slides: 1.1 } as const;
/** How many of those who could slide onto their hip do. */
const SLIDES = 0.5;
/** With their back to the net or with the ball between their legs they have their own way of doing it. */
const OTHERS: ReadonlySet<Shot> = new Set<Shot>(['boast', 'tweener', 'front', 'sidewall', 'serve']);

/** How somebody goes down after this stroke, or null for whoever stays on their feet. The same stroke always gets the same answer. `green` is how little they can, and `left` whether the racket is in their left hand. */
export function fallOf({ shot, hitter, trick, end, contact: c, before }: Stretched, green: number, left: boolean): Fall | null {
  // Whoever sees their own ball die on their own side runs on right away.
  if (losesPoint(end) && end !== End.Out) return null;
  if (!(c.lunge > LONG[0]) || c.dive > 0 || c.z > LOW || trick || OTHERS.has(shot) || green >= GREEN[1]) return null;
  const often = OFTEN * Math.min(1, (c.lunge - LONG[0]) / (LONG[1] - LONG[0])) * Math.min(1, (GREEN[1] - green) / (GREEN[1] - GREEN[0]));
  const seed = hash(hash(Math.round(c.x * 1e4), Math.round(c.y * 1e4), Math.round(c.t * 1e4)), 73);
  if ((seed >>> 0) / 2 ** 32 >= often) return null;
  const me = before[hitter]!;
  const net = facing(teamOf(hitter));
  const hand = left ? -1 : 1;
  const [dx, dy] = [c.x - me.x, c.y - me.y];
  const far = Math.max(0.01, Math.hypot(dx, dy));
  /** How far the ball is from straight ahead to the net, to the side of the racket. */
  const aside = Math.atan2(dx * net * hand, dy * net);
  /** Whether a place so many metres from them, that way from the net, is on their own side and away from the glass. */
  const free = (by: number, angle: number): boolean => {
    const [x, y] = [me.x + by * Math.sin(angle) * net * hand, me.y + by * Math.cos(angle) * net];
    return Math.abs(x) < HALF_WIDTH && Math.abs(y) < HALF_LENGTH && y * net < 0;
  };
  // `me` is where the engine has them, a little further from the ball than where they get down to it.
  if (Math.abs(aside) > BACK || far < 0.3) return null;
  if (far > 0.3 && Math.abs(aside) < BACK && ((Math.imul(seed, 0x9e3779b1) >>> 0) / 2 ** 32) < SLIDES && free(ROOM.slides, aside - Math.PI / 2) && free(ROOM.feet, aside)) return 'side';
  const faces = facesFor(aside);
  if (aside > ASIDE[0] && aside < ASIDE[1] && free(ROOM.back, faces + Math.PI) && free(ROOM.feet, faces) && free(ROOM.side, faces - Math.PI / 2)) return 'sits';
  return free(ROOM.ahead, aside) && free(ROOM.side, aside - Math.PI / 2) ? 'hand' : null;
}
/** Which way somebody faces who sits down for a ball that is so far to the side: mostly still to the net. */
export const facesFor = (aside: number): number => 0.35 * aside;
