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
/** How a ball leaves, in metres per second. */
function leaves({ path: { keys } }: Stroke): N3 {
  const dt = Math.max(1e-3, keys[4]! - keys[0]!);
  return [(keys[5]! - keys[1]!) / dt, (keys[6]! - keys[2]!) / dt, (keys[7]! - keys[3]!) / dt];
}
/** How fast the racket has to go for this ball, in metres per second. */
export function paceFor(s: Stroke): number {
  const [x, y, z] = leaves(s);
  const fast = Math.hypot(x, y, z);
  if (fast < 1e-3) return 0;
  const { vx, vy, vz } = s.contact;
  const against = Math.max(0, -(vx * x + vy * y + vz * z) / fast);
  return Math.max(0, (fast - KEEPS * against) / GIVES);
}

/** For every rad/s of spin: how fast the cover of a ball goes around, and how much speed along the racket the ball gets with it, in metres per second. It is 3.3 centimetres to its middle, and hollow. */
const ROLLS = 0.033;
const DRAGS = 0.55 * ROLLS;
/**
 * How fast the racket has to go down along the ball for the slice it gets, in metres per second. The rough face of the racket grips the ball:
 * at the end of the hit the cover of the ball goes along with it. So for all the slice there is, a racket comes down through the ball as fast as it goes forward.
 */
export function cutFor(s: Stroke): number {
  const spin = Math.max(0, -(s.top ?? 0));
  const [x, y, z] = leaves(s);
  const { vx, vy, vz } = s.contact;
  const push = Math.hypot(x - vx, y - vy, z - vz);
  if (spin === 0 || push < 1e-3) return 0;
  /** How far the face looks up. */
  const open = Math.asin(clamp((z - vz) / push, -1, 1)) + Math.asin(Math.min(1, (DRAGS * spin) / push));
  const [sin, cos] = [Math.sin(open), Math.cos(open)];
  return Math.max(0, (Math.hypot(x, y) * sin - z * cos + ROLLS * spin) * cos - paceFor(s) * sin);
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

/** A racket that comes down at `from` metres per second does that in any volley, and at `to` it is a chop with everything in it. */
const CHOPS = { from: 1.2, to: 6.5 } as const;
/** From 0 to 1: how much of a chop a volley is, for a racket that has to come down at `cut` metres per second. Just above the floor there is no room for one, and neither right in front of the `net`, where it would end in it. */
export const chopFor = (cut: number, y: number, net: number): number =>
  smooth((cut - CHOPS.from) / (CHOPS.to - CHOPS.from)) * mix(0.35, 1, smooth((y - 0.35) / 0.45)) * smooth((net - 0.7) / 0.6);

/**
 * A volley at a ball that the hand meets at `contact`: `side` is 1 for a forehand and -1 for a backhand, `to` where the ball goes, seen from the body. The racket goes
 * back beside the shoulder with its head up, and after the ball the hand goes on to where it went, until the arm is long. That is how much of a `punch` it is.
 * And for a `chop` the racket starts well above the ball, comes down through it with its face open, and ends low in front of them with the face up.
 */
export function volleyOf(contact: Key, side: 1 | -1, to: P2, punch: number, chop: number): Swinging {
  const [x, y, z] = contact.r;
  const far = Math.hypot(to.x, to.z) || 1;
  const way = { x: to.x / far, z: to.z / far };
  const turn = -side;
  const hips = contact.hips ?? 0;
  /** A soft volley with slice is a shorter one. */
  const full = Math.max(punch, mix(0.55, 1, punch) * chop);
  const above = clamp(y + RISES, 1.18, Math.max(side > 0 ? 1.62 : 1.58, y + 0.1, Math.min(y + 0.3, 2.1)));
  const back: N3 = side > 0
    ? [Math.min(x * 0.55 - mix(0.2, 0.04, chop), -0.3) - 0.1 * way.x, mix(mix(y, 1.3, 0.35) + 0.1, above, chop), z - 0.46 * mix(1, 0.8, chop) * full]
    : [Math.max(x * 0.6 + 0.16, 0.24) - 0.1 * way.x, mix(mix(y, 1.24, 0.35) + 0.08, above, chop), z - 0.36 * mix(1, 0.85, chop) * full];
  /** How far the hand can go down after the ball. */
  const down = clamp(y - 0.42, 0.05, FALLS + 0.6 * Math.max(0, y - 1.2));
  const on: N3 = [x + 0.34 * way.x * mix(1, 0.7, chop) + side * 0.12, mix(mix(y, 1.15, 0.2) - 0.03, y - down, chop), z + 0.3 * way.z * mix(1, 0.75, chop)];
  const ends: N3 = [side * mix(0.08, -0.1, chop) + 0.2 * way.x, mix(mix(y, 1.15, 0.7), clamp(y - down - 0.04, 0.62, 1), chop), 0.52];
  const free: N3 = side > 0 ? [0.2, 1.28, 0.46] : [0.36, 1.3, 0.1];
  /** And where the free one is by then. In a chop it has hardly any time to get there, so at the ball it is halfway. */
  const away: N3 = side > 0 ? [0.38, 1.12, 0.12] : [0.58, 1.12, -0.24];
  const between = (a: N3, b: N3, k: number): N3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const lets = between(contact.l, side > 0 ? [0.28, 1.22, 0.32] : [0.46, 1.22, 0.05], chop);
  const aside = between(lets, away, mix(1, 0.35, chop));
  const low = contact.low + 0.05 * chop;
  return {
    prep: [{
      ...contact, u: mix(-0.16, -0.14, chop), r: back, d: [mix(-0.28, -0.2, chop) * side, mix(0.82, 0.95, chop), mix(-0.5, -0.24, chop)], l: free, hold: side > 0 ? 0 : 1 - smooth((y - LETS.from) / LETS.over),
      twist: clamp(contact.twist + 0.75 * turn * full, -1.45, 1.45), hips: hips + 0.35 * turn * full, low: contact.low, pitch: contact.pitch * 0.6, flat: OPENS.before * chop,
    }],
    hit: { ...contact, l: lets, flat: OPENS.at * chop },
    after: [
      {
        ...contact, u: mix(0.1, 0.09 * Math.max(1, down / FALLS) ** 0.6, chop), r: on, d: [mix(0.1 * side + 0.5 * way.x, -0.5 * side + 0.3 * way.x, chop), mix(0.42, -0.12, chop), 0.85], l: aside, hold: 0,
        twist: contact.twist - 0.4 * turn * full, hips: hips - 0.22 * turn * full, pitch: contact.pitch + 0.08, low, flat: OPENS.after * chop,
      },
      {
        ...contact, u: mix(0.26, CHOPPED, chop), r: ends, d: [mix(0.35, -0.12, chop) * side, mix(0.62, 0.22, chop), mix(0.62, 0.9, chop)], l: side > 0 ? [0.36, 1.08, 0.1] : [0.5, 1.08, -0.1], hold: 0,
        twist: contact.twist - 0.6 * turn * full, hips: hips - 0.3 * turn * full, pitch: contact.pitch, low, flat: OPENS.after * chop,
      },
    ],
  };
}
/** Metres that the hand is above where it meets the ball before a chop, and how far it goes down after it: further for a high ball, or the racket ends in front of the face. */
const RISES = 0.28;
const FALLS = 0.32;
/** How high the hand with the racket is when the other one lets go of it before a backhand, in metres, and over how many more: one that helps to hold it up there has to come down past the head at the hit. */
const LETS = { from: 1.7, over: 0.25 } as const;
/** Seconds after the ball at which a chop has ended. */
export const CHOPPED = 0.3;
/** How far the face of the racket opens up to the sky in a chop: 1 is flat. */
const OPENS = { before: 0.2, at: 0.26, after: 0.42 } as const;
