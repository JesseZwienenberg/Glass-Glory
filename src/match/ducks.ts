/**
 * Whoever stands at the net in the way of an overhead of their own partner goes down for it, as professionals do (the last ball of the point at 3:00 in Jesse's video of
 * the best points of 2026). The engine knows only where somebody's middle is, and such a ball goes over it at about the height of the head. All of it is only looks.
 */
import type { Spot } from '../sim/movement.ts';

/** When somebody goes down for a ball of their partner, when they come up again, and how far down, from 0 to 1. */
export interface Duck { from: number; down: number; up: number; stands: number; deep: number }

/** Metres from the ball over the floor within which it is in their way, and how high it is when it goes over them: as far down as they get for a ball this low, and not at all for one that high. */
const WIDE = 0.95;
const HIGH = { all: 1.5, none: 2.7 } as const;
/** An overhead is hit this high or higher, and so many metres further from the net than where they stand. */
const OVERHEAD = 1.7;
const BEHIND = 1.2;
/** Closer to the net than this, in metres: whoever stands further back has time to see what comes. */
const AT_NET = 5;
/** Seconds: they begin so long before the hit and are down this long before it, come up again once the ball has been past for so long, and are up by then. But always so long before the next hit. */
const TIMES = { from: 0.8, down: 0.28, past: 0.12, up: 0.45, ready: 0.1 } as const;

const EVERY = 0.01;

/** A ball that is hit at `at` and is at `ball(u)` so many seconds later, past somebody who is at `me(u)`. `next` is when the other pair hits it. */
export function duckFor(at: number, ball: (u: number) => readonly [number, number, number, number], me: (u: number) => Spot, next: number): Duck | null {
  const [, , y0, z0] = ball(0);
  const stands = me(0).y;
  if (z0 < OVERHEAD || y0 * stands <= 0 || Math.abs(stands) > AT_NET || Math.abs(y0) - Math.abs(stands) < BEHIND) return null;
  let near = Infinity;
  let high = 0;
  let past = 0;
  for (let u = 0; u < 1; u += EVERY) {
    const [, x, y, z] = ball(u);
    if (y * y0 <= 0) break;
    const { x: mx, y: my } = me(u);
    const far = Math.hypot(x - mx, y - my);
    if (far < near) [near, high, past] = [far, z, u];
  }
  const deep = near > WIDE ? 0 : Math.min(1, Math.max(0, (HIGH.none - high) / (HIGH.none - HIGH.all)));
  if (deep < 0.2) return null;
  const up = at + past + TIMES.past;
  const by = Math.max(up + 0.15, Math.min(up + TIMES.up, next - TIMES.ready));
  return { from: at - TIMES.from, down: at - TIMES.down, up, stands: by, deep };
}
