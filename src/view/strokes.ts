/**
 * How professionals play. `motion.ts` has the strokes of people who play for fun; whoever is better moves towards these.
 *
 * Every overhead starts in the same way, so nobody can tell which one it is going to be: side-on, the elbow up at the height of the
 * shoulder, the racket behind the head and the free hand pointing at the ball. What makes the difference is where the ball is met:
 *
 * - bandeja: beside the shoulder and a little in front, across the ball, and the racket goes on around the body like a scarf;
 * - víbora: further from the body and more in front, the elbow leads, over the side of the ball and down to the other hip;
 * - flat smash: as high as possible and just in front, the shoulder of the racket above the other one, down to the other hip;
 * - kick smash: above the head and a little behind it, with a bent back, up along the ball;
 * - rulo: behind the head above the other shoulder, side-on until after the hit, and the racket rolls over the ball to its own side.
 *
 * The other strokes have three things in common: the hips and the feet turn along with the shoulders, the free hand holds the racket
 * at its throat until it goes forward, and the ball is met further in front. After a backhand the free arm goes back, which keeps the
 * chest from turning along.
 */
import type { Key, N3, READY, Swinging, SwingKind } from './motion.ts';
import { clamp, mix, type P2 } from './space.ts';

export interface Stroke extends Swinging {
  /** Where the ball is met, seen from the body (x = left, z = forward): at `LOW` metres and below, and at `HIGH` and above. */
  at: readonly [P2, P2];
}
/** Heights of the ball. Far out to the side nobody reaches a high one. */
export const LOW = 2.05;
export const HIGH = 2.9;

/** `green` is 0 for a master and 1 for a level 8. Up to level 6.5 nobody has any of this, and from level 1.5 all of it. */
export const techniqueOf = (green: number): number => clamp((0.82 - green) / 0.64, 0, 1);

/** The ball goes up: they turn, and the racket goes back over the shoulder. */
const TURN: Key = { u: -0.72, r: [-0.3, 1.42, -0.04], d: [0.02, 0.96, 0.02], l: [0.12, 1.5, 0.42], twist: -1.2, pitch: 0.04, low: 0.14, aim: 0.75, side: 0.9, elbow: [-0.9, -0.3, -0.3], wide: 0.04 };
/** Waiting for it to come down. */
const loaded = (o: Partial<Key> = {}): Key => ({
  u: -0.36, r: [-0.2, 1.64, -0.36], d: [0.16, 0.92, 0.28], l: [0.14, 1.9, 0.4], twist: -1.5, pitch: 0, low: 0.18, aim: 1, side: 1, arch: 0.1, tilt: -0.16, elbow: [-1, 0.1, -0.25], wide: 0.08, ...o,
});

/** Waiting for the ball, as measured: low, with the feet wide apart, both hands in front of the belly and the racket up and to the front. */
export const ALERT: typeof READY = { r: [-0.09, 0.93, 0.36], d: [0.42, 0.66, 0.58], l: [0.09, 1, 0.32], twist: 0, pitch: 0.2, low: 0.16, hold: 1, wide: 0.08 };

/** About to serve: side on, with the ball in the free hand. */
export const SERVER: typeof READY = { r: [-0.42, 1, 0.12], d: [-0.12, 0.6, 0.8], l: [-0.04, 1.08, 0.42], twist: -0.75, pitch: 0.15, low: 0.07, side: 0.9 };

/** Where the elbow of the racket arm points in a forehand. */
const LOWER: N3 = [-0.25, -0.9, -0.5];
/** For a low ball the head of the racket goes down before the knees do: all the way at 0.2 metres, and from 0.7 on not at all. With both hands on it sooner: neither arm reaches far down. */
export const dip = (d: N3, y: number, both = false): N3 => [d[0], mix(d[1], Math.min(d[1], both ? -0.75 : -0.55), clamp(((both ? 1.05 : 0.7) - y) / (both ? 0.8 : 0.5), 0, 1)), d[2]];

/** A place that is the same for every height. */
const always = (x: number, z: number): readonly [P2, P2] => [{ x, z }, { x, z }];

export const PRO: Partial<Record<SwingKind, Stroke>> = {
  fh: {
    at: always(-0.84, 0.48),
    prep: [
      { u: -0.62, r: [-0.34, 1.22, 0.02], d: [-0.1, 0.95, -0.15], l: [-0.1, 1.24, 0.36], twist: -0.95, pitch: 0.12, low: 0.18, hold: 0.8, side: 0.7 },
      { u: -0.24, r: [-0.66, 1.05, -0.34], d: [-0.45, 0.35, -0.85], l: [-0.02, 1.12, 0.5], twist: -1.3, pitch: 0.14, low: 0.24, side: 0.9 },
    ],
    hit: { d: [-0.82, 0.02, 0.5], l: [0.26, 1.1, 0.32], twist: -0.2, pitch: 0.2, low: 0.2, side: 0.6, elbow: LOWER },
    after: [
      { u: 0.16, r: [-0.1, 1.2, 0.72], d: [0, 0.45, 0.9], l: [0.3, 1.15, 0.2], twist: 0.35, pitch: 0.16, low: 0.2, side: 0.5 },
      { u: 0.36, r: [0.3, 1.34, 0.34], d: [0.7, 0.6, -0.4], l: [0.26, 1.2, 0.3], twist: 0.8, pitch: 0.1, low: 0.14, side: 0.4 },
    ],
  },
  bh: {
    at: always(0.66, 0.5),
    prep: [
      { u: -0.62, r: [0.26, 1.22, 0.1], d: [0.1, 0.95, -0.15], l: [0.3, 1.4, 0.08], twist: 0.95, pitch: 0.12, low: 0.18, hold: 1, side: 0.7 },
      { u: -0.24, r: [0.42, 1.18, -0.28], d: [0.35, 0.65, -0.7], l: [0.5, 1.35, -0.4], twist: 1.45, pitch: 0.14, low: 0.24, hold: 1, side: 0.9 },
    ],
    hit: { d: [0.82, 0.04, 0.5], l: [0.5, 1.08, -0.12], twist: 0.95, pitch: 0.2, low: 0.2, side: 0.8 },
    after: [
      { u: 0.16, r: [-0.25, 1.2, 0.7], d: [-0.3, 0.35, 0.85], l: [0.58, 1.12, -0.42], twist: 0.4, pitch: 0.14, low: 0.2, side: 0.5 },
      { u: 0.36, r: [-0.62, 1.38, 0.35], d: [-0.75, 0.6, 0.1], l: [0.55, 1.15, -0.55], twist: -0.1, pitch: 0.08, low: 0.14, side: 0.3 },
    ],
  },
  lob: {
    at: always(-0.8, 0.5),
    prep: [
      { u: -0.6, r: [-0.36, 1.12, 0], d: [-0.15, 0.9, -0.3], l: [-0.08, 1.15, 0.38], twist: -0.95, pitch: 0.16, low: 0.22, hold: 0.7, side: 0.6 },
      { u: -0.24, r: [-0.54, 0.92, -0.26], d: [-0.35, -0.15, -0.9], l: [0, 1.08, 0.5], twist: -1.15, pitch: 0.2, low: 0.26, side: 0.8 },
    ],
    hit: { d: [-0.78, -0.32, 0.5], l: [0.26, 1.08, 0.34], twist: -0.25, pitch: 0.3, low: 0.26, side: 0.6, elbow: LOWER },
    after: [
      { u: 0.22, r: [-0.14, 1.72, 0.58], d: [0, 1, 0.25], l: [0.3, 1.14, 0.26], twist: 0.2, pitch: 0.04, low: 0.06, side: 0.4 },
      { u: 0.42, r: [-0.04, 1.8, 0.42], d: [0.25, 0.95, -0.1], l: [0.3, 1.14, 0.26], twist: 0.35, pitch: 0, low: 0.03, side: 0.3 },
    ],
  },
  bhlob: {
    at: always(0.66, 0.52),
    prep: [
      { u: -0.6, r: [0.28, 1.12, 0.08], d: [0.15, 0.9, -0.3], l: [0.32, 1.3, 0.05], twist: 0.95, pitch: 0.16, low: 0.22, hold: 1, side: 0.6 },
      { u: -0.24, r: [0.44, 0.96, -0.24], d: [0.4, -0.05, -0.85], l: [0.52, 1, -0.4], twist: 1.3, pitch: 0.2, low: 0.32, hold: 1, side: 0.8 },
    ],
    hit: { d: [0.8, -0.32, 0.5], l: [0.5, 1.04, -0.14], twist: 0.9, pitch: 0.28, low: 0.24, side: 0.6 },
    after: [
      { u: 0.22, r: [-0.2, 1.7, 0.58], d: [-0.05, 1, 0.25], l: [0.56, 1.08, -0.4], twist: 0.35, pitch: 0.04, low: 0.06, side: 0.4 },
      { u: 0.42, r: [-0.34, 1.76, 0.42], d: [-0.3, 0.95, 0], l: [0.54, 1.1, -0.45], twist: -0.2, pitch: 0, low: 0.03, side: 0.3 },
    ],
  },
  dig: {
    at: always(-0.88, 0.52),
    prep: [{ u: -0.38, r: [-0.52, 1, -0.12], d: [-0.35, 0.55, -0.7], l: [0.1, 1.12, 0.46], twist: -1, pitch: 0.3, low: 0.3, side: 0.8, wide: 0.08 }],
    hit: { d: [-0.82, -0.3, 0.45], l: [0.5, 1.15, 0], twist: -0.35, pitch: 0.42, low: 0.34, side: 0.6, wide: 0.12, elbow: LOWER },
    after: [{ u: 0.2, r: [-0.12, 1.15, 0.7], d: [0.05, 0.7, 0.7], l: [0.48, 1.12, 0.06], twist: 0.15, pitch: 0.28, low: 0.3, side: 0.5, wide: 0.08 }],
  },
  bhdig: {
    at: always(0.72, 0.5),
    prep: [{ u: -0.38, r: [0.4, 1.02, -0.1], d: [0.35, 0.55, -0.7], l: [0.44, 1.12, -0.2], twist: 1.15, pitch: 0.3, low: 0.3, hold: 1, side: 0.8, wide: 0.08 }],
    hit: { d: [0.82, -0.3, 0.45], l: [0.4, 1.06, -0.36], twist: 1, pitch: 0.36, low: 0.32, side: 0.6, wide: 0.12 },
    after: [{ u: 0.2, r: [-0.22, 1.18, 0.68], d: [-0.1, 0.7, 0.7], l: [0.54, 1.08, -0.42], twist: 0.4, pitch: 0.28, low: 0.3, side: 0.5, wide: 0.08 }],
  },
  // With the back to the net, up into their own glass.
  boast: {
    at: always(-0.8, 0.5),
    prep: [{ u: -0.38, r: [-0.52, 1, -0.12], d: [-0.35, 0.5, -0.75], l: [0.1, 1.12, 0.46], twist: -0.95, pitch: 0.24, low: 0.2, side: 0.7 }],
    hit: { d: [-0.8, -0.35, 0.45], l: [0.46, 1.14, 0.08], twist: -0.3, pitch: 0.36, low: 0.26, side: 0.6, wide: 0.08, elbow: LOWER },
    after: [
      { u: 0.2, r: [-0.2, 1.42, 0.66], d: [0, 0.9, 0.4], l: [0.42, 1.12, 0.1], twist: 0.15, pitch: 0.2, low: 0.2, side: 0.5 },
      { u: 0.4, r: [0, 1.56, 0.44], d: [0.25, 0.95, -0.05], l: [0.32, 1.12, 0.2], twist: 0.4, pitch: 0.08, low: 0.12, side: 0.4 },
    ],
  },
  bhboast: {
    at: always(0.7, 0.5),
    // A hand further back has the forearm in the belly.
    prep: [{ u: -0.38, r: [0.43, 1.02, 0.04], d: [0.35, 0.5, -0.75], l: [0.47, 1.12, -0.06], twist: 1.1, pitch: 0.24, low: 0.2, hold: 1, side: 0.7 }],
    hit: { d: [0.82, -0.35, 0.45], l: [0.42, 1.06, -0.3], twist: 0.9, pitch: 0.34, low: 0.26, side: 0.6, wide: 0.08 },
    after: [
      { u: 0.2, r: [-0.2, 1.42, 0.64], d: [-0.05, 0.9, 0.4], l: [0.56, 1.08, -0.4], twist: 0.35, pitch: 0.2, low: 0.2, side: 0.5 },
      { u: 0.4, r: [-0.34, 1.54, 0.42], d: [-0.3, 0.95, 0], l: [0.52, 1.1, -0.42], twist: -0.1, pitch: 0.08, low: 0.12, side: 0.3 },
    ],
  },
  vol: {
    at: always(-0.55, 0.6),
    prep: [{ u: -0.32, r: [-0.42, 1.36, 0.16], d: [-0.2, 0.95, -0.1], l: [0.02, 1.3, 0.42], twist: -0.85, pitch: 0.12, low: 0.2, side: 0.6 }],
    hit: { d: [-0.6, 0.6, 0.45], l: [0.3, 1.25, 0.3], twist: -0.3, pitch: 0.2, low: 0.2, side: 0.5 },
    after: [{ u: 0.14, r: [-0.22, 1.12, 0.72], d: [-0.3, 0.6, 0.7], l: [0.36, 1.2, 0.2], twist: 0.05, pitch: 0.2, low: 0.2, side: 0.4 }],
  },
  bhvol: {
    at: always(0.5, 0.6),
    prep: [{ u: -0.32, r: [0.32, 1.28, 0.32], d: [0.22, 0.95, -0.06], l: [0.4, 1.46, 0.26], twist: 0.95, pitch: 0.12, low: 0.2, hold: 1, side: 0.6 }],
    hit: { d: [0.6, 0.6, 0.45], l: [0.5, 1.18, -0.2], twist: 0.6, pitch: 0.18, low: 0.2, side: 0.5 },
    after: [{ u: 0.14, r: [-0.1, 1.12, 0.7], d: [-0.05, 0.6, 0.75], l: [0.6, 1.2, -0.42], twist: 0.1, pitch: 0.18, low: 0.2, side: 0.4 }],
  },
  serve: {
    at: always(-0.72, 0.42),
    prep: [{ u: -0.35, r: [-0.4, 1.28, -0.36], d: [-0.15, 0.8, -0.6], l: [-0.2, 1.05, 0.42], twist: -1.1, pitch: 0.1, low: 0.1, side: 0.9 }],
    hit: { d: [-0.82, -0.02, 0.5], l: [0.24, 1.12, 0.24], twist: -0.35, pitch: 0.14, low: 0.2, side: 0.8, elbow: LOWER },
    after: [
      { u: 0.2, r: [0.1, 1.15, 0.68], d: [0.4, 0.5, 0.75], l: [0.3, 1.1, 0.14], twist: 0.25, pitch: 0.12, low: 0.12, side: 0.6 },
      { u: 0.42, r: [0.36, 1.25, 0.25], d: [0.85, 0.3, -0.3], l: [0.24, 1.14, 0.24], twist: 0.6, pitch: 0.08, low: 0.08, side: 0.4 },
    ],
  },
  bandeja: {
    at: [{ x: -0.68, z: 0.3 }, { x: -0.38, z: 0.24 }],
    prep: [TURN, loaded(), { u: -0.14, r: [-0.4, 1.68, -0.3], d: [-0.25, 0.76, -0.6], l: [0.2, 1.75, 0.42], twist: -1.15, pitch: 0, low: 0.1, aim: 0.6, side: 0.95, arch: 0.08, elbow: [-0.9, 0.25, -0.2], wide: 0.06 }],
    hit: { d: [-0.5, 0.8, 0.22], l: [0.24, 1.34, 0.2], twist: -0.6, pitch: 0.04, low: 0, side: 0.8, tilt: 0.16, elbow: [-0.8, -0.2, -0.3] },
    after: [
      { u: 0.12, r: [-0.04, 1.62, 0.52], d: [0.35, 0.75, 0.55], l: [0.2, 1.16, 0.2], twist: -0.1, pitch: 0.08, low: 0.04, side: 0.6, tilt: 0.1 },
      { u: 0.34, r: [0.36, 1.34, 0.22], d: [0.85, 0.25, -0.35], l: [0.16, 1.1, 0.22], twist: 0.5, pitch: 0.12, low: 0.14, side: 0.4 },
    ],
  },
  vibora: {
    at: [{ x: -0.72, z: 0.36 }, { x: -0.42, z: 0.3 }],
    prep: [TURN, loaded({ twist: -1.6 }), { u: -0.13, r: [-0.48, 1.6, -0.32], d: [-0.5, 0.42, -0.75], l: [0.24, 1.6, 0.4], twist: -1.05, pitch: 0, low: 0.1, aim: 0.4, side: 0.9, arch: 0.14, elbow: [-0.8, 0.6, 0.3], wide: 0.08 }],
    hit: { d: [-0.62, 0.72, 0.3], l: [0.24, 1.2, 0.16], twist: -0.25, pitch: 0.12, low: 0, side: 0.5, tilt: 0.2, elbow: [-0.7, 0.2, 0] },
    after: [
      { u: 0.1, r: [0.02, 1.42, 0.6], d: [0.55, 0.3, 0.78], l: [0.2, 1.08, 0.14], twist: 0.3, pitch: 0.22, low: 0.06, side: 0.35, tilt: 0.14 },
      { u: 0.3, r: [0.36, 0.94, 0.16], d: [0.5, -0.5, -0.7], l: [0.3, 1.02, -0.06], twist: 0.95, pitch: 0.26, low: 0.16, side: 0.3 },
    ],
  },
  overhead: {
    at: [{ x: -0.24, z: 0.28 }, { x: -0.18, z: 0.22 }],
    prep: [TURN, loaded({ low: 0.24, arch: 0.24, tilt: -0.3 }), { u: -0.13, r: [-0.24, 1.64, -0.26], d: [0.15, -0.72, -0.68], l: [0.24, 1.6, 0.36], twist: -0.9, pitch: 0, low: 0.02, aim: 0.5, side: 0.7, arch: 0.3, tilt: -0.05, elbow: [-0.55, 0.75, 0.3], heel: 0.15 }],
    hit: { d: [-0.1, 0.97, 0.22], l: [0.16, 1.14, 0.22], twist: -0.1, pitch: 0.1, low: 0, side: 0.2, arch: 0.05, tilt: 0.38, elbow: [-0.6, 0.3, 0], heel: 0.45 },
    after: [
      { u: 0.1, r: [0.02, 1.55, 0.66], d: [0.1, 0.05, 1], l: [0.14, 1.08, 0.2], twist: 0.35, pitch: 0.34, low: 0, side: 0.2, tilt: 0.24, heel: 1 },
      { u: 0.3, r: [0.34, 0.92, 0.3], d: [0.55, -0.75, -0.25], l: [0.24, 1.02, 0.02], twist: 0.8, pitch: 0.42, low: 0.14, side: 0.2, heel: 0.7 },
    ],
  },
  kick: {
    at: [{ x: -0.06, z: -0.12 }, { x: -0.03, z: -0.14 }],
    prep: [TURN, loaded({ low: 0.27, arch: 0.36, tilt: -0.28 }), { u: -0.14, r: [-0.2, 1.6, -0.3], d: [0.25, -0.75, -0.62], l: [0.22, 1.7, 0.3], twist: -1.1, pitch: 0, low: 0.04, aim: 0.6, side: 0.9, arch: 0.44, tilt: -0.04, elbow: [-0.6, 0.7, 0.15], heel: 0.1 }],
    hit: { d: [0.28, 0.94, -0.1], l: [0.2, 1.24, 0.22], twist: -0.5, pitch: 0, low: 0, side: 0.6, arch: 0.32, tilt: 0.34, elbow: [-0.7, 0.25, -0.1], heel: 0.35 },
    after: [
      { u: 0.09, r: [-0.32, 1.92, 0.24], d: [-0.35, 0.72, 0.6], l: [0.18, 1.12, 0.2], twist: 0, pitch: 0.08, low: 0, side: 0.4, arch: 0.1, tilt: 0.24, heel: 0.9 },
      { u: 0.22, r: [-0.1, 1.38, 0.62], d: [0.1, -0.15, 1], l: [0.2, 1.06, 0.14], twist: 0.35, pitch: 0.28, low: 0.04, side: 0.3, tilt: 0.1, heel: 0.9 },
      { u: 0.36, r: [0.3, 0.95, 0.32], d: [0.5, -0.75, -0.2], l: [0.26, 1.02, 0], twist: 0.7, pitch: 0.34, low: 0.15, side: 0.2, heel: 0.4 },
    ],
  },
  rulo: {
    at: [{ x: 0.2, z: -0.18 }, { x: 0.16, z: -0.17 }],
    prep: [TURN, loaded({ twist: -1.6, arch: 0.28, tilt: -0.2, low: 0.2 }), { u: -0.16, r: [-0.12, 1.58, -0.36], d: [0.4, -0.3, -0.87], l: [0.24, 1.75, 0.3], twist: -1.3, pitch: 0, low: 0.08, aim: 0.7, side: 1, arch: 0.38, tilt: 0.05, elbow: [-0.7, 0.55, 0] }],
    hit: { d: [0.5, 0.85, -0.14], l: [0.3, 1.4, 0.24], twist: -0.85, pitch: 0, low: 0, side: 0.9, arch: 0.34, tilt: 0.4, elbow: [-0.8, 0.2, -0.1] },
    after: [
      { u: 0.11, r: [-0.36, 1.84, 0.12], d: [-0.4, 0.7, 0.58], l: [0.26, 1.22, 0.24], twist: -0.45, pitch: 0.04, low: 0.02, side: 0.8, arch: 0.12, tilt: 0.24 },
      { u: 0.34, r: [-0.44, 1.32, 0.42], d: [-0.5, -0.05, 0.86], l: [0.24, 1.1, 0.24], twist: 0.05, pitch: 0.12, low: 0.12, side: 0.5 },
    ],
  },
};

/**
 * A backhand with both hands on the racket, for whoever plays it like that. Nobody in the measured match does, so these are made by hand. The other arm has to get to the
 * handle as well: the ball is closer to them and further in front, the chest is turned open further at the hit, and it goes on turning with the racket, which ends over the
 * other shoulder. Both hands stay on it until then.
 */
export const BOTH: Partial<Record<SwingKind, Stroke>> = {
  bh: {
    at: always(0.46, 0.57),
    prep: [
      { u: -0.62, r: [0.2, 1.14, 0.16], d: [0.34, 0.88, -0.2], l: [0.3, 1.2, 0.14], twist: 0.95, pitch: 0.12, low: 0.16, hold: 1, grips: 0.6, side: 0.7 },
      { u: -0.24, r: [0.4, 1.02, -0.14], d: [0.5, 0.3, -0.8], l: [0.42, 1, -0.2], twist: 1.4, pitch: 0.16, low: 0.22, hold: 1, grips: 1, side: 0.9 },
    ],
    hit: { d: [0.9, -0.02, 0.36], l: [0.3, 1, 0.4], twist: 0.5, pitch: 0.28, low: 0.14, hold: 1, grips: 1, side: 0.7 },
    after: [
      { u: 0.16, r: [-0.12, 1.16, 0.5], d: [-0.1, 0.4, 0.9], l: [0, 1.16, 0.5], twist: -0.1, pitch: 0.14, low: 0.16, hold: 1, grips: 1, side: 0.5 },
      { u: 0.36, r: [-0.24, 1.4, 0.3], d: [-0.6, 0.5, -0.5], l: [-0.16, 1.4, 0.34], twist: -0.55, pitch: 0.08, low: 0.12, hold: 1, grips: 1, side: 0.4 },
    ],
  },
  bhlob: {
    at: always(0.46, 0.57),
    prep: [
      { u: -0.6, r: [0.22, 1.08, 0.14], d: [0.34, 0.85, -0.3], l: [0.32, 1.16, 0.12], twist: 0.95, pitch: 0.16, low: 0.2, hold: 1, grips: 0.6, side: 0.6 },
      { u: -0.24, r: [0.38, 0.88, -0.1], d: [0.5, -0.3, -0.8], l: [0.4, 0.88, -0.2], twist: 1.25, pitch: 0.22, low: 0.28, hold: 1, grips: 1, side: 0.8 },
    ],
    hit: { d: [0.86, -0.32, 0.38], l: [0.3, 1, 0.4], twist: 0.5, pitch: 0.32, low: 0.16, hold: 1, grips: 1, side: 0.6 },
    after: [
      { u: 0.22, r: [-0.06, 1.46, 0.46], d: [0, 0.9, 0.42], l: [0.02, 1.5, 0.46], twist: 0.05, pitch: 0.06, low: 0.08, hold: 1, grips: 1, side: 0.4 },
      { u: 0.42, r: [-0.16, 1.56, 0.34], d: [-0.3, 0.95, 0], l: [-0.08, 1.56, 0.36], twist: -0.25, pitch: 0.02, low: 0.05, hold: 1, grips: 1, side: 0.3 },
    ],
  },
  bhdig: {
    at: always(0.5, 0.56),
    prep: [{ u: -0.38, r: [0.36, 0.94, 0], d: [0.5, 0.3, -0.75], l: [0.4, 0.94, -0.06], twist: 1.1, pitch: 0.3, low: 0.28, hold: 1, grips: 1, side: 0.8, wide: 0.08 }],
    hit: { d: [0.86, -0.34, 0.36], l: [0.3, 1, 0.4], twist: 0.5, pitch: 0.5, low: 0.34, hold: 1, grips: 1, side: 0.6, wide: 0.12 },
    after: [{ u: 0.2, r: [-0.1, 1.14, 0.5], d: [-0.05, 0.65, 0.75], l: [-0.02, 1.16, 0.5], twist: 0, pitch: 0.24, low: 0.24, hold: 1, grips: 1, side: 0.5, wide: 0.08 }],
  },
};
