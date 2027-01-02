/**
 * What a last long step to a ball looks like that is out of reach otherwise (`Contact.lunge`). The foot on the side of the racket goes out to the ball as far
 * as the leg lets it and comes down just before the hit, the other one stays behind on its toes. The hips go down between the two, the body leans over the front
 * knee, and arm and racket are one long line to the ball. After it they have to push themselves back up.
 */
import type { Dancing } from './feet.ts';
import type { Key, N3, Swinging } from './motion.ts';
import { clamp, mix, smooth, type P2, type P3 } from './space.ts';

export interface Lunge {
  /** From 0 to 1: how much of their last long step they need, see `Contact.lunge`. */
  much: number;
  /** Which way the ball is from where they come, along the floor of the scene: as long as 1. */
  to: P2;
  /** They don't get it, so there is no ball to go along with. */
  missed?: boolean;
  /** From 0 to 1: how much of the time they had that somebody needs to get all the way down. */
  ready?: number;
  /** From 0 to 1: how close to a wall they reach. There the racket comes up with its head up, or that goes through the fence. */
  tight?: number;
  /** From 0 to 1: how soon they push themselves back up, because their partner still plays that ball. */
  soon?: number;
}

/** Metres from the hips to the ball: for one they only just miss without it, how many more for the furthest, and how many less for every metre that it is higher than `level`. */
const FAR = { least: 1.12, more: 0.24, high: 0.32, level: 1.1 };
export const farTo = (l: Lunge, y: number): number => FAR.least + FAR.more * l.much - FAR.high * clamp(y - FAR.level, 0, 0.8);

/** Where the body is when it gets there. */
export const lungesFrom = (l: Lunge, at: P2 & { y: number }): P2 => ({ x: at.x - l.to.x * farTo(l, at.y), z: at.z - l.to.z * farTo(l, at.y) });

/** How far a body turns away from the net to a ball that is so far aside, in radians: a part of the way, and all of what is behind the shoulder. */
export const lungeYaw = (aside: number): number => aside - clamp(aside, -BEHIND, BEHIND) + 0.3 * clamp(aside, -BEHIND, BEHIND);
const BEHIND = 1.9;

/**
 * The way to the ball, seen from the body: to the left and to the front. `u` seconds from the hit they are turned to `yaw`, and `meant` is how they turn for it. At the hit it is where the ball
 * really is. Long before and after it the arm goes along with the body, or it would jump to the other side as soon as the place of the hit is right behind them.
 */
export function lungeWay(l: Lunge, u: number, yaw: number, meant: number, hand: number): [number, number] {
  const off = Math.atan2(Math.sin(meant - yaw), Math.cos(meant - yaw)) * smooth(1.5 - Math.abs(u) / 0.2);
  const angle = (Math.atan2(l.to.x, l.to.z) - meant + off) * hand;
  return [Math.sin(angle), Math.cos(angle)];
}

/**
 * The stroke, seen from the body: `x` to the left and `z` to the front is the way to the ball, that is `y` metres high. `hs` and `s` are the size of the body, and `sweet` how far the middle of
 * the racket is from the hand.
 */
export function lungeSwing(l: Lunge, { x, z }: P2, y: number, sweet: number, hs: number, s: number): Swinging {
  const angle = Math.atan2(x, z);
  /** From 0 to 1: on the side of the free hand. */
  const over = smooth((angle + 0.35) / 0.7);
  const low = clamp((y - 0.5) / 1.2, 0, 1);
  const twist = mix(clamp(angle + 1.1, -0.35, 0.65), clamp(angle + 0.2, 0.55, 1.5), over);
  const leans = mix(0.62, 0.26, low) + 0.16 * l.much * (1 - low);
  const way = angle - twist;
  const down = (mix(0.36, 0.14, low) + 0.05 * l.much) * mix(SHALLOW, 1, l.ready ?? 1);
  const body = (k: number): Pick<Key, 'twist' | 'pitch' | 'tilt' | 'low' | 'side'> =>
    ({ twist: twist * mix(0.7, 1, k), pitch: 0.12 + leans * Math.cos(way) * k, tilt: leans * Math.sin(way) * k, low: mix(0.18, down, k), side: 0.5 });
  const up = clamp((y - 1.05) * 0.8, -0.5, 0.75);
  const long = Math.hypot(1, up);
  const d: N3 = [x / long, up / long, z / long];
  const far = farTo(l, y);
  /** Where the hand is at the ball. */
  const hand: N3 = [(x * far - d[0] * sweet) / s, (y - d[1] * sweet) / hs, (z * far - d[2] * sweet) / s];
  // The free arm goes out to the other side, or they would fall over. The lower they are, the further their shoulder is on its way there.
  const free = (k: number): N3 => [mix(mix(0.3, 0.66, k), 0.42, over), mix(1.12, 1.18 - down * 0.5, k), mix(0.22, mix(-0.12 - 0.3 * Math.max(0, z), -0.46 - 0.28 * (1 - low), over), k)];
  const part = (k: number, lift: number): N3 => [mix(mix(-0.3, 0.12, over), hand[0], k), mix(1.08, hand[1], k) + lift, mix(0.38, hand[2], k)];
  const later = 1 - SOONER * (l.soon ?? 0);
  const tight = l.tight ?? 0;
  const open = 1 - 0.8 * tight;
  return {
    prep: [
      { u: -0.26, r: part(0.35, 0.05), d: [mix(-0.4, 0.45, over), 0.75, 0.35], l: free(0.2), ...body(0.35) },
      { u: -0.09, r: part(0.82, -0.02), d: [d[0], d[1] + 0.12, d[2]], l: free(0.8), ...body(0.85) },
    ],
    hit: { d, l: free(1), ...body(1) },
    after: [
      // Up along the ball: that is all there is in it. An arm that got nothing hangs out there for a moment.
      l.missed ? { u: 0.2 * later, r: part(0.97, -0.05), d: [d[0], d[1] - 0.12, d[2]], l: free(1), ...body(1) } : { u: 0.12, r: part(0.93, 0.22), d: [d[0] * 0.8, d[1] + 0.55, d[2] * 0.8], l: free(1), ...body(1) },
      { u: 0.42 * later, r: part(0.6 - 0.15 * tight, 0.02), d: [mix(-0.5, 0.5, over) * open, 0.6 + 0.3 * tight, 0.45 * open], l: free(0.6), ...body(0.8) },
      // From here it takes half a second until they stand ready, and 1.2 after the hit nobody remembers it (`strokesNear` in troupe.ts).
      { u: 0.68 * later, r: part(0.1, -0.1), d: [mix(-0.2, 0.42, over) * open, 0.8, 0.5 * open], l: free(0.1), ...body(0.25) },
    ],
  };
}

/** Seconds from the hit at which the foot behind comes down, the one in front goes and comes down, and both are free again. */
const STEPS = { plants: -0.27, goes: -0.3, lands: -0.03, ends: 0.62 } as const;
/** How much sooner all of that is over for somebody who has to go on. */
const SOONER = 0.5;
/** How much of the way down somebody gets who had no time at all. */
const SHALLOW = 0.4;
/** How far the ankles are from the hips along the way to the ball: in front and behind, for the furthest one, and how much less for one that is near. And how far they are out of line. */
const APART = { front: 0.66, back: 0.62, near: 0.18, wide: 0.1 };

/** Where the feet go, or nothing when there is no lunge at this moment, `u` seconds from the hit. `free` is the way to the side of the free hand, and `yaw` how the body is turned. The foot on that side first. */
export function lungeSteps(l: Lunge, at: P3, u: number, s: number, yaw: number, free: P2): [Dancing, Dancing] | null {
  const later = 1 - SOONER * (l.soon ?? 0);
  if (u < STEPS.plants - 0.2 || u > STEPS.ends * later) return null;
  const hips = lungesFrom(l, at);
  const less = (1 - APART.near * (1 - l.much)) * mix(0.8, 1, l.ready ?? 1);
  const foot = (along: number, side: number): P2 => ({ x: hips.x + (l.to.x * along * less + free.x * side) * s, z: hips.z + (l.to.z * along * less + free.z * side) * s });
  const [front, back] = [foot(APART.front, -APART.wide * 0.4), foot(-APART.back, APART.wide)];
  const way = Math.atan2(l.to.x, l.to.z);
  const turned = yaw + 0.75 * Math.atan2(Math.sin(way - yaw), Math.cos(way - yaw));
  const goes = (from: number, to: number): { k: number; left: number } => (u < to ? { k: clamp((u - from) / (to - from), 0, 0.99), left: to - u } : { k: -1, left: Infinity });
  const [f, b] = [goes(STEPS.goes, STEPS.lands), goes(STEPS.plants - 0.2, STEPS.plants)];
  return [
    // On the toes, and more so the longer they hang on it.
    { ...back, yaw: yaw + 0.35 * (turned - yaw), up: b.k < 0 ? 0 : 0.05 * s * Math.sin(Math.PI * b.k), lift: 0.75 * smooth((u - STEPS.plants) / 0.25) * (1 - smooth((u / later - 0.4) / 0.2)), ...b, down: () => back },
    // The heel comes down first.
    { ...front, yaw: turned, up: f.k < 0 ? 0 : 0.09 * s * Math.sin(Math.PI * f.k), lift: f.k < 0 ? 0 : -0.25 * smooth((f.k - 0.5) / 0.4), ...f, down: () => front },
  ];
}
