/** Where to stand for a ball that comes down from high above: the hardest one to get right from behind a phone. */
import { ARM, Kind, MAX_HEIGHT } from '../sim/contact.ts';
import { facing, teamOf } from '../sim/court.ts';
import { ballOn, type Stroke } from './film.ts';
import type { Rally } from '../sim/rally.ts';

export interface Under {
  x: number;
  y: number;
  /** Anywhere within this many metres will do. */
  r: number;
  /** Seconds after their hit that the ball is there. */
  t: number;
}

/** A ball that comes down from here is one to run under. */
const LOB = MAX_HEIGHT + 0.25;
/** The height at which it is hit best, and how far around it that works. */
const BEST = ARM.best - 0.1;
const ROOM = 1;
/** Metres from the net and from the glass between which there is room for it. */
const NEAREST = 0.6;
const FURTHEST = 9;

/** Where to stand for a ball that flies back over the net by itself: right in its way, at arm's length from the net. */
export function inTheWay({ x, y, t }: { x: number; y: number; t: number }, seat: number): Under {
  const own = -facing(teamOf(seat));
  return { x, y: own * Math.max(AT_NET, y * own), r: ROOM, t };
}
const AT_NET = 0.8;

/** The place under `s`, which is on its way to `seat`, from `now` seconds after the hit on. Null when there is no overhead in it. */
export function under(r: Rally, s: Stroke, seat: number, now: number): Under | null {
  const { path } = s;
  const own = -facing(teamOf(seat));
  const down = path.marks[0]?.t ?? path.dead;
  let top = 0;
  for (let t = 0; t < down; t += 0.02) {
    const [, x, y, z] = ballOn(path, t);
    top = Math.max(top, z);
    if (top < LOB || z > BEST || y * own < NEAREST) continue;
    if (t < now || y * own > FURTHEST) break;
    return { x, y, r: ROOM, t };
  }
  // After the bounce it can come up high enough once more. Off the glass there is no overhead.
  const c = r.contacts[Kind.High]!;
  return r.hitter === seat && c.ok && !c.walls && c.t > now && top >= LOB ? { x: c.x, y: c.y, r: ROOM, t: c.t } : null;
}
