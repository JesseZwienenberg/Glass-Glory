/**
 * Balls that have decided a point long before they are dead, so that whoever wins it can be glad already (Jesse, 31 December: "when a ball is very clearly
 * out or very clearly a smash is not reached by the opponent, players should celebrate early. But only when it is really obvious"). The engine knows at
 * the hit who wins. This says when somebody on court can be sure of it, and stays on the safe side: with any doubt they wait until the ball is dead.
 */
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { STRETCH, type Spot } from '../sim/movement.ts';

type Ball = (u: number) => readonly [number, number, number, number];

/** Seconds after the hit in which nobody can tell yet where a ball goes. */
const SEES = 0.35;
/**
 * So many metres past the line a ball has to come down, and so much further for every metre and every second that it still has to go there: nobody sees that
 * exactly. In matches that makes at least 2 metres, or 3 to 4 for a ball that has only just been hit.
 */
const PAST = 1;
const DOUBT = { metre: 0.15, second: 0.6 } as const;
/** A flat ball that gets to the glass lower than this was nearly on the floor before it: that one is never obvious, however far it would have flown on. */
const LOW = 1;
/** So many metres the other pair has to be short of it, when they run as fast as they can. */
const SHORT = 2;
/** This high up they still get to a ball in a jump, and so far over the net it is still theirs. */
const TOP = 3.3;
const OVER = 0.5;
/** When a ball is dead sooner than this after it was obvious, they simply wait for that. */
const SOONER = 0.25;
const EVERY = 0.03;
/** Seconds before a ball is over the fence in which everybody sees that it goes there. Whoever needs as long to be glad, or to give it up, does that when it leaves. */
export const COMES = 0.2;
/** Seconds before it is dead in which it is measured where a ball goes. */
const LAST = 0.03;
const G = 9.81;

/**
 * Seconds after the hit from which everybody sees that a ball flies out, or null when that is close or late. `from`: when it touched something on its way
 * for the last time, like their own glass, or 0. `dead`: when it gets to the glass or the fence, or flies over it.
 */
export function clearlyOut(ball: Ball, from: number, dead: number): number | null {
  // As if there were no walls: that is how people see how far out it is.
  const [, x0, y0, z0] = ball(dead - LAST);
  const [, x1, y1, z1] = ball(dead - LAST / 10);
  const [vx, vy, vz] = [x1 - x0, y1 - y0, z1 - z0].map((d) => d / (0.9 * LAST)) as [number, number, number];
  const falls = (vz + Math.sqrt(vz * vz + 2 * G * Math.max(0, z1))) / G;
  const [x, y] = [x1 + vx * falls, y1 + vy * falls];
  if (z1 < LOW) return null;
  const past = Math.max(Math.abs(x) - HALF_WIDTH, Math.abs(y) - HALF_LENGTH);
  for (let u = from + SEES; u <= dead - SOONER; u += EVERY) {
    const [, bx, by] = ball(u);
    if (past >= PAST + DOUBT.metre * Math.hypot(x - bx, y - by) + DOUBT.second * (dead + falls - u)) return u;
  }
  return null;
}

/** Somebody who would have to get to it: where they are, and how fast they can run. */
export interface Chaser { at: (u: number) => Spot; speed: number }

/**
 * Seconds after the hit from which everybody sees that nobody gets to a ball any more, or null. Never before it has bounced, at `bounce`: until then it can
 * still be out. `side`: the sign of y on the side of whoever has to play it. `not`: they still try for it until then.
 */
export function clearlyGone(ball: Ball, bounce: number, dead: number, side: number, foes: readonly Chaser[], not = 0): number | null {
  const theirs: [number, number, number][] = [];
  for (let u = bounce; u < dead; u += EVERY) {
    const [, x, y, z] = ball(u);
    if (z < TOP && y * side > -OVER) theirs.push([u, x, y]);
  }
  for (let t = Math.max(SEES, bounce, not); t <= dead - SOONER; t += EVERY) {
    const short = (foe: Chaser): boolean => {
      const { x, y } = foe.at(t);
      const [fx, fy] = [x, y];
      return theirs.every(([u, bx, by]) => u < t || Math.hypot(bx - fx, by - fy) - STRETCH - foe.speed * (u - t) >= SHORT);
    };
    if (foes.every(short)) return t;
  }
  return null;
}

/**
 * Seconds after the hit from which everybody sees that a ball which has bounced leaves the court, at `leaves`, or null when it is dead right after that. Only for one
 * that nobody runs out for. `not`: they still try for it until then.
 */
export function clearlyLeft(leaves: number, dead: number, not = 0): number | null {
  const t = Math.max(SEES, leaves - COMES, not);
  return t <= dead - SOONER ? t : null;
}
