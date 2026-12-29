/**
 * How hard a ball is hit, as a body shows it. The strokes of `takes.ts` were chosen for where the ball is, and most volleys among them were soft ones:
 * for a hard volley the racket goes back a little, the shoulders turn, and then it goes through the ball and on after it. A block stays as quiet as it is.
 */
import type { Stroke } from '../match/film.ts';
import type { Key, N3, Swinging } from './motion.ts';
import { clamp, mix, smooth, type P2 } from './space.ts';

/** A ball keeps so much of its speed when it comes back off a racket that stands still, and a racket gives it so many times its own. */
const KEEPS = 0.35;
const GIVES = 1.35;
/** How fast the racket has to go for this ball, in metres per second. */
export function paceFor(s: Stroke): number {
  const { keys } = s.path;
  const dt = Math.max(1e-3, keys[4]! - keys[0]!);
  const [x, y, z] = [(keys[5]! - keys[1]!) / dt, (keys[6]! - keys[2]!) / dt, (keys[7]! - keys[3]!) / dt];
  const fast = Math.hypot(x, y, z);
  if (fast < 1e-3) return 0;
  const { vx, vy, vz } = s.contact;
  const against = Math.max(0, -(vx * x + vy * y + vz * z) / fast);
  return Math.max(0, (fast - KEEPS * against) / GIVES);
}

/** For a volley the racket needs a swing from this pace on, and all of it at that one, in metres per second. */
const PUNCH = { from: 6.5, to: 13 } as const;
/** From 0 to 1: how much of a punch a volley for this pace is, in a take that already has `has` of it, for a ball that is `since` seconds on its way. */
export const punchFor = (pace: number, has: number, since: number): number =>
  smooth((pace - PUNCH.from) / (PUNCH.to - PUNCH.from)) * (1 - 0.35 * clamp((has - 3) / 5, 0, 1)) * mix(0.45, 1, smooth((since - 0.3) / 0.35));

/** The same for a stroke with a full swing: how many times faster than in the take the arm goes through the ball. */
const HURRY = { from: 8, to: 18, most: 1.1 } as const;
export const hurryFor = (pace: number): number => 1 + HURRY.most * clamp((pace - HURRY.from) / (HURRY.to - HURRY.from), 0, 1);
/** Around the hit the arm is ahead of the take or behind it: `u` seconds from the ball it is where the take is at another moment. Never at the ball itself. */
const AROUND = 0.12;
export const hurried = (u: number, times: number): number => u + (times - 1) * u * Math.exp(-((u / AROUND) ** 2));

/** Seconds before the ball at which a punch begins at the earliest: a choice is made only just before that. And how long it takes to begin. */
const BEGINS = 0.36;
const COMES = 0.14;
export const punches = (u: number, since: number): number => smooth((u + Math.min(BEGINS, Math.max(0.2, since - 0.12))) / COMES);

/**
 * A punch at a ball that the hand meets at `contact`: `side` is 1 for a forehand and -1 for a backhand, `to` where the ball goes, seen from the body.
 * The racket goes back beside the shoulder with its head up, and after the ball the hand goes on to where it went, until the arm is long.
 */
export function punchOf(contact: Key, side: 1 | -1, to: P2): Swinging {
  const [x, y, z] = contact.r;
  const far = Math.hypot(to.x, to.z) || 1;
  const way = { x: to.x / far, z: to.z / far };
  const back: N3 = side > 0
    ? [Math.min(x * 0.55 - 0.2, -0.3) - 0.1 * way.x, mix(y, 1.3, 0.35) + 0.1, z - 0.46]
    : [Math.max(x * 0.6 + 0.16, 0.24) - 0.1 * way.x, mix(y, 1.24, 0.35) + 0.08, z - 0.36];
  const on: N3 = [x + 0.34 * way.x + side * 0.12, mix(y, 1.15, 0.2) - 0.03, z + 0.3 * way.z];
  const turn = -side;
  const hips = contact.hips ?? 0;
  const free: N3 = side > 0 ? [0.2, 1.28, 0.46] : [0.36, 1.3, 0.1];
  return {
    prep: [{
      ...contact, u: -0.16, r: back, d: [-0.28 * side, 0.82, -0.5], l: free, hold: side > 0 ? 0 : 1,
      twist: clamp(contact.twist + 0.75 * turn, -1.45, 1.45), hips: hips + 0.35 * turn, low: contact.low, pitch: contact.pitch * 0.6,
    }],
    hit: contact,
    after: [
      {
        ...contact, u: 0.1, r: on, d: [0.1 * side + 0.5 * way.x, 0.42, 0.85], l: side > 0 ? [0.38, 1.12, 0.12] : [0.58, 1.12, -0.24], hold: 0,
        twist: contact.twist - 0.4 * turn, hips: hips - 0.22 * turn, pitch: contact.pitch + 0.08,
      },
      {
        ...contact, u: 0.26, r: [side * 0.08 + 0.2 * way.x, mix(y, 1.15, 0.7), 0.52], d: [0.35 * side, 0.62, 0.62], l: side > 0 ? [0.36, 1.08, 0.1] : [0.5, 1.08, -0.1], hold: 0,
        twist: contact.twist - 0.6 * turn, hips: hips - 0.3 * turn, pitch: contact.pitch,
      },
    ],
  };
}
