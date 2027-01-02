/** What a body is doing: its swings as a few poses each, and where it turns and looks. `pose.ts` makes a body of it. */
import { Balance } from './balance.ts';
import { yieldsNot, type Passes, type Yields } from './skull.ts';
import type * as THREE from 'three';
import type { Bent, Near } from './knees.ts';
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { Kind, type Contact } from '../sim/contact.ts';
import { tapAim } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import type { Trick } from '../match/tricks.ts';
import { Detour } from './detour.ts';
import { Aways, astride, type Legs } from './dodge.ts';
import type { Foot, Place } from './feet.ts';
import type { Handling } from './handing.ts';
import { Mover, whoIs, type Flow, type Habit } from './flow.ts';
import { DOWN_FOR, divesFrom, type Dive } from './dive.ts';
import { lungesFrom, type Lunge } from './lunge.ts';
import { ACTS, BREATH, HANDS, KINDS, OFTEN, PAUSE, WAY, chanceOf, habitFor, looksTired, walksLike, wayOf, type Carries, type Habit as Does, type Manner, type Act } from './manner.ts';
import { baseYaw, clamp, looks, mix, smooth, wrap, type P2, type P3 } from './space.ts';
import { BOTH, HIGH, LOW, PRO } from './strokes.ts';
import { Mien } from './mien.ts';
import { LASTS, muchOf, raises, startOf, type Landing } from './take.ts';
import { TAKES } from './takes.ts';
import type { Tumble } from './tumble.ts';
import type { Flying } from './landing.ts';
import { MEETS, TURNS_BACK, type Between } from './tweener.ts';

export type SwingKind = 'fh' | 'bh' | 'lob' | 'bhlob' | 'dig' | 'bhdig' | 'vol' | 'bhvol' | 'bandeja' | 'vibora' | 'rulo' | 'overhead' | 'kick' | 'serve' | 'boast' | 'bhboast' | 'under' | 'tweener' | 'front' | 'back' | 'tapout' | 'fhtap' | 'touch' | 'hook' | 'bhhook' | 'block' | 'bhblock' | 'feed' | 'tap';
export type N3 = [number, number, number];
/** Hands in metres for a 1.8 m player (x = left, y = up, z = forward). */
export interface Key {
  u: number; r: N3; d: N3; l: N3; twist: number; pitch: number; low: number;
  /** For tricks: how much wider the feet are, in metres. */
  wide?: number;
  /** How much the free hand holds the racket at its throat, from 0 to 1. */
  hold?: number;
  /** How far that hand has gone down from there to the handle, next to the other one, from 0 to 1. */
  grips?: number;
  /** How much the free hand points at the ball, wherever that is, from 0 to 1. */
  aim?: number;
  /** How much more the hips and the feet turn along with the shoulders than they do by themselves, from 0 to 1. */
  side?: number;
  /** How far the back is bent backwards, and how much higher the shoulder of the racket is than the other one, in radians. */
  arch?: number; tilt?: number;
  /** How far the foot on the racket side swings up behind the body, from 0 to 1. */
  heel?: number;
  /** Where the elbow of the racket arm points, seen from the chest, and the one of the free arm. */
  elbow?: N3; bow?: N3;
  /** From 0 to 1: how much the racket lies flat, with its face to the sky. */
  flat?: number;
  /** From 0 to 1: how much of this comes from a take (`take.ts`), and how far the hips are turned in it, times that. */
  taken?: number; hips?: number;
}
/** A stroke: on the way to the ball, at the ball and after it. Where the hand is at the ball follows from the ball. */
export interface Swinging { prep: Key[]; hit: Omit<Key, 'u' | 'r'>; after: Key[] }

export const READY: Omit<Key, 'u'> = { r: [-0.13, 1.08, 0.4], d: [0.42, 0.8, 0.42], l: [0.12, 1.12, 0.43], twist: 0, pitch: 0.2, low: 0.12, hold: 1 };

/** What somebody has the racket ready for while the ball is still on its way: a high one, or one that they let bounce and then play with the forehand or the backhand. */
export type Waits = 'high' | 'fh' | 'bh';
export const WAITS: readonly Waits[] = ['high', 'fh', 'bh'];
/**
 * How they do that, seen from the chest. For a high ball the racket is up beside the head with the elbow out, and the free hand points at the ball. For any other
 * the racket is back on the side where they are going to hit it, with its head up: for a low ball and for a high one.
 */
export const SET: Record<Waits, readonly [low: typeof READY, high: typeof READY]> = (() => {
  const up: typeof READY = { r: [-0.4, 1.54, 0.08], d: [-0.06, 0.96, -0.26], l: [0.15, 1.46, 0.4], twist: 0, pitch: 0.08, low: 0.1, aim: 0.9, elbow: [-1, -0.1, -0.1] };
  const fh: typeof READY = { r: [-0.47, 1.06, 0.1], d: [-0.3, 0.88, -0.22], l: [0.06, 1.14, 0.42], twist: 0, pitch: 0.17, low: 0.15, elbow: [-0.75, -0.5, -0.55] };
  const bh: typeof READY = { r: [0.17, 1.12, 0.35], d: [0.62, 0.72, -0.3], l: [0.3, 1.26, 0.25], twist: 0, pitch: 0.17, low: 0.15, hold: 1, elbow: [-0.7, -0.55, 0.45] };
  return { high: [up, up], fh: [fh, { ...fh, r: [-0.45, 1.4, 0.06], d: [-0.12, 0.94, -0.3], elbow: [-0.95, -0.25, -0.3] }], bh: [bh, { ...bh, r: [0.17, 1.32, 0.33], l: [0.31, 1.44, 0.23] }] };
})();
/** How far the shoulders are turned for it, further than the hips. */
export const COILED: Record<Waits, number> = { high: 0, fh: -0.6, bh: 0.8 };
/** Which of these goes with a stroke. */
export const waitsFor = (kind: SwingKind): Waits | null => (ABOVE.has(kind) ? 'high' : kind === 'fh' || kind === 'lob' || kind === 'dig' ? 'fh' : kind === 'bh' || kind === 'bhlob' || kind === 'bhdig' ? 'bh' : null);

export const RELAXED: typeof READY = { r: [-0.3, 0.92, 0.3], d: [-0.42, 0.8, 0.3], l: [0.24, 0.9, 0.2], twist: 0, pitch: 0.06, low: 0.04 };
/** Between two points: the racket hangs beside the leg. */
export const CARRY: typeof READY = { r: [-0.31, 0.88, 0.1], d: [-0.16, -0.8, 0.55], l: [0.3, 0.88, 0.08], twist: 0, pitch: 0.04, low: 0.02 };
/** Or it lies on the shoulder, or in both hands in front of them; and how it gets there from beside the leg. */
export const CARRIED: Record<Exclude<Carries, 'hangs'>, readonly [typeof READY, typeof READY]> = {
  shoulder: [{ ...CARRY, r: [-0.24, 1.02, 0.34], d: [-0.12, 0.35, 0.93] }, { ...CARRY, r: [-0.19, 1.28, 0.25], d: [-0.14, 0.67, -0.72] }],
  across: [{ ...CARRY, r: [-0.2, 0.9, 0.24], d: [0.2, -0.1, 0.97] }, { ...CARRY, r: [-0.07, 0.93, 0.28], d: [0.72, 0.48, 0.3], l: [0.12, 1, 0.3], hold: 1 }],
};
/** The racket goes up to the people. */
export const RAISED: typeof READY = { r: [-0.36, 1.78, 0.14], d: [-0.12, 1, 0.12], l: [0.28, 0.9, 0.1], twist: 0, pitch: -0.05, low: 0.01 };
/** Sorry, that was luck: both hands up beside the head, for the other pair to see, and the racket straight up. */
export const SORRY: typeof READY = { r: [-0.4, 1.36, 0.26], d: [-0.2, 0.97, 0.08], l: [0.38, 1.47, 0.27], twist: 0, pitch: 0.03, low: 0.02, elbow: [-0.55, -0.8, -0.2], bow: [0.55, -0.8, -0.2] };
/** Beaten. */
export const SLUMP: typeof READY = { r: [-0.26, 0.82, 0.16], d: [-0.1, -0.9, 0.35], l: [0.2, 0.95, 0.06], twist: 0, pitch: 0.34, low: 0.03 };

/** How people swing who play for fun. The better somebody is, the more of `strokes.ts` is in it. */
const FUN: Record<Exclude<SwingKind, 'kick' | 'rulo' | Between>, Swinging> = {
  fh: {
    prep: [{ u: -0.42, r: [-0.55, 1.2, -0.28], d: [-0.35, 0.75, -0.55], l: [0.02, 1.15, 0.5], twist: -1.0, pitch: 0.12, low: 0.14 }],
    hit: { d: [-0.8, -0.05, 0.55], l: [0.3, 1.1, 0.25], twist: -0.1, pitch: 0.16, low: 0.16 },
    after: [{ u: 0.22, r: [0.24, 1.4, 0.34], d: [0.75, 0.6, -0.2], l: [0.34, 1.3, 0.22], twist: 0.75, pitch: 0.1, low: 0.08 }],
  },
  bh: {
    prep: [{ u: -0.42, r: [0.42, 1.15, -0.1], d: [0.5, 0.7, -0.5], l: [0.45, 1.25, -0.05], twist: 1.1, pitch: 0.14, low: 0.14, hold: 1}],
    hit: { d: [0.8, -0.02, 0.55], l: [0.35, 1.0, -0.2], twist: 0.35, pitch: 0.16, low: 0.16 },
    after: [{ u: 0.2, r: [-0.6, 1.4, 0.35], d: [-0.7, 0.7, 0.1], l: [0.45, 1.05, -0.3], twist: -0.35, pitch: 0.08, low: 0.08 }],
  },
  lob: {
    prep: [{ u: -0.42, r: [-0.5, 0.95, -0.3], d: [-0.3, -0.1, -0.8], l: [0.1, 1.1, 0.45], twist: -0.9, pitch: 0.22, low: 0.22 }],
    hit: { d: [-0.75, -0.35, 0.55], l: [0.3, 1.0, 0.25], twist: -0.1, pitch: 0.22, low: 0.24 },
    after: [{ u: 0.26, r: [-0.05, 1.75, 0.45], d: [0.15, 1, 0.05], l: [0.35, 1.05, 0.2], twist: 0.45, pitch: 0.02, low: 0.04 }],
  },
  bhlob: {
    prep: [{ u: -0.42, r: [0.42, 0.95, -0.15], d: [0.4, -0.05, -0.75], l: [0.48, 1.1, -0.1], twist: 1.1, pitch: 0.24, low: 0.24, hold: 1}],
    hit: { d: [0.78, -0.35, 0.5], l: [0.42, 0.95, -0.2], twist: 0.35, pitch: 0.24, low: 0.26 },
    after: [{ u: 0.28, r: [-0.3, 1.72, 0.45], d: [-0.2, 1, 0.1], l: [0.45, 1.0, -0.25], twist: -0.3, pitch: 0.02, low: 0.05 }],
  },
  dig: {
    prep: [{ u: -0.36, r: [-0.55, 0.85, -0.1], d: [-0.6, -0.2, -0.5], l: [0.25, 1.1, 0.35], twist: -0.7, pitch: 0.35, low: 0.26 }],
    hit: { d: [-0.8, -0.35, 0.45], l: [0.5, 1.1, -0.1], twist: -0.35, pitch: 0.42, low: 0.32 },
    after: [{ u: 0.24, r: [-0.15, 1.45, 0.5], d: [0.1, 0.95, 0.2], l: [0.45, 1.0, 0.1], twist: 0.3, pitch: 0.2, low: 0.16 }],
  },
  bhdig: {
    prep: [{ u: -0.36, r: [0.4, 0.9, 0.0], d: [0.7, -0.2, -0.4], l: [0.4, 1.1, -0.2], twist: 0.9, pitch: 0.35, low: 0.26, hold: 1}],
    hit: { d: [0.82, -0.3, 0.4], l: [0.1, 1.05, -0.45], twist: 0.6, pitch: 0.42, low: 0.32 },
    after: [{ u: 0.24, r: [-0.2, 1.5, 0.5], d: [-0.1, 0.95, 0.2], l: [0.4, 0.95, -0.3], twist: -0.1, pitch: 0.2, low: 0.16 }],
  },
  overhead: {
    prep: [
      { u: -0.62, r: [-0.34, 1.52, -0.2], d: [-0.05, 0.92, -0.35], l: [0.12, 1.7, 0.4], twist: -1.15, pitch: -0.04, low: 0.12 },
      { u: -0.27, r: [-0.4, 1.68, -0.22], d: [0.3, 0.35, -0.85], l: [0.16, 2.02, 0.36], twist: -1.25, pitch: -0.14, low: 0.1 },
    ],
    hit: { d: [-0.16, 0.95, 0.22], l: [0.3, 1.25, 0.25], twist: -0.1, pitch: 0.1, low: 0 },
    after: [{ u: 0.26, r: [0.28, 1.0, 0.45], d: [0.5, -0.55, 0.35], l: [0.38, 1.0, 0.0], twist: 0.75, pitch: 0.32, low: 0.1 }],
  },
  vol: {
    prep: [{ u: -0.28, r: [-0.44, 1.34, 0.18], d: [-0.35, 0.9, 0.0], l: [0.08, 1.25, 0.45], twist: -0.6, pitch: 0.12, low: 0.14 }],
    hit: { d: [-0.62, 0.55, 0.4], l: [0.26, 1.15, 0.35], twist: -0.12, pitch: 0.18, low: 0.16 },
    after: [{ u: 0.16, r: [-0.12, 1.12, 0.6], d: [-0.15, 0.7, 0.6], l: [0.3, 1.1, 0.3], twist: 0.2, pitch: 0.18, low: 0.14 }],
  },
  bhvol: {
    prep: [{ u: -0.28, r: [0.34, 1.28, 0.32], d: [0.4, 0.9, 0.0], l: [0.4, 1.32, 0.24], twist: 0.65, pitch: 0.12, low: 0.14, hold: 1}],
    hit: { d: [0.62, 0.55, 0.4], l: [0.44, 1.1, -0.12], twist: 0.25, pitch: 0.18, low: 0.16 },
    after: [{ u: 0.16, r: [0.02, 1.1, 0.6], d: [0.1, 0.7, 0.6], l: [0.46, 1.05, -0.18], twist: -0.05, pitch: 0.18, low: 0.14 }],
  },
  // No time to swing: the racket goes from in front of the body to where the ball is, and the ball knocks it back a little.
  block: {
    prep: [{ u: -0.16, r: [-0.38, 1.16, 0.44], d: [-0.5, 0.75, 0.3], l: [0.24, 1.2, 0.4], twist: -0.12, pitch: 0.14, low: 0.16 }],
    hit: { d: [-0.62, 0.6, 0.32], l: [0.3, 1.15, 0.32], twist: -0.08, pitch: 0.14, low: 0.18 },
    after: [{ u: 0.09, r: [-0.46, 1.14, 0.38], d: [-0.62, 0.72, 0.08], l: [0.34, 1.12, 0.3], twist: -0.16, pitch: 0.1, low: 0.2 }],
  },
  bhblock: {
    prep: [{ u: -0.16, r: [0.16, 1.14, 0.46], d: [0.5, 0.75, 0.3], l: [0.4, 1.18, 0.3], twist: 0.14, pitch: 0.14, low: 0.16 }],
    hit: { d: [0.62, 0.6, 0.32], l: [0.42, 1.1, 0.1], twist: 0.12, pitch: 0.14, low: 0.18 },
    after: [{ u: 0.09, r: [0.24, 1.12, 0.38], d: [0.62, 0.72, 0.08], l: [0.44, 1.1, 0.12], twist: 0.18, pitch: 0.1, low: 0.2 }],
  },
  bandeja: {
    prep: [
      { u: -0.6, r: [-0.34, 1.5, -0.2], d: [-0.05, 0.92, -0.4], l: [0.12, 1.68, 0.4], twist: -1.1, pitch: -0.02, low: 0.12 },
      { u: -0.24, r: [-0.42, 1.64, -0.26], d: [0.0, 0.82, -0.6], l: [0.16, 1.95, 0.36], twist: -1.2, pitch: -0.08, low: 0.12 },
    ],
    hit: { d: [-0.42, 0.85, 0.28], l: [0.32, 1.3, 0.2], twist: -0.35, pitch: 0.06, low: 0.06 },
    after: [{ u: 0.26, r: [0.34, 1.3, 0.42], d: [0.8, 0.25, 0.3], l: [0.4, 1.0, 0.0], twist: 0.55, pitch: 0.14, low: 0.1 }],
  },
  vibora: {
    prep: [
      { u: -0.62, r: [-0.36, 1.48, -0.24], d: [-0.1, 0.92, -0.4], l: [0.1, 1.66, 0.42], twist: -1.3, pitch: -0.02, low: 0.14 },
      { u: -0.24, r: [-0.5, 1.58, -0.32], d: [-0.2, 0.62, -0.75], l: [0.14, 1.9, 0.38], twist: -1.45, pitch: -0.08, low: 0.14 },
    ],
    hit: { d: [-0.68, 0.62, 0.25], l: [0.34, 1.2, 0.15], twist: -0.45, pitch: 0.12, low: 0.08 },
    after: [{ u: 0.27, r: [0.38, 1.0, 0.3], d: [0.7, -0.3, -0.2], l: [0.4, 0.95, -0.1], twist: 0.95, pitch: 0.24, low: 0.12 }],
  },
  boast: {
    prep: [{ u: -0.36, r: [-0.55, 0.9, -0.1], d: [-0.5, -0.1, -0.6], l: [0.25, 1.1, 0.35], twist: -0.7, pitch: 0.28, low: 0.24 }],
    hit: { d: [-0.8, -0.3, 0.45], l: [0.5, 1.1, -0.1], twist: -0.3, pitch: 0.32, low: 0.28 },
    after: [{ u: 0.26, r: [-0.1, 1.6, 0.5], d: [0.1, 0.95, 0.2], l: [0.45, 1.0, 0.1], twist: 0.35, pitch: 0.1, low: 0.12 }],
  },
  bhboast: {
    prep: [{ u: -0.36, r: [0.4, 0.9, 0], d: [0.6, -0.1, -0.5], l: [0.4, 1.1, -0.2], twist: 0.9, pitch: 0.28, low: 0.24, hold: 1 }],
    hit: { d: [0.82, -0.3, 0.4], l: [0.1, 1.05, -0.45], twist: 0.55, pitch: 0.32, low: 0.28 },
    after: [{ u: 0.26, r: [-0.25, 1.6, 0.5], d: [-0.15, 0.95, 0.2], l: [0.4, 0.95, -0.3], twist: -0.15, pitch: 0.1, low: 0.12 }],
  },
  // Right behind the net, with the back of the hand: from behind the head over the ball, and down. For a ball that goes out on the side of the racket: see `across`.
  tapout: {
    prep: [
      { u: -0.46, r: [0.2, 1.42, 0.24], d: [0.45, 0.75, -0.3], l: [0.36, 1.35, 0.26], twist: 0.7, pitch: 0.04, low: 0.2 },
      { u: -0.15, r: [0.24, 1.72, 0.06], d: [0.35, 0.45, -0.8], l: [0.5, 1.5, 0.3], twist: 0.85, pitch: -0.12, low: 0.02 },
    ],
    hit: { d: [0.12, 0.86, 0.42], l: [0.62, 1.25, -0.05], twist: 0.3, pitch: 0.06, low: 0 },
    after: [
      { u: 0.13, r: [-0.14, 1.6, 0.6], d: [-0.2, -0.2, 0.95], l: [0.6, 1.15, -0.1], twist: -0.05, pitch: 0.2, low: 0 },
      { u: 0.36, r: [-0.34, 1.12, 0.42], d: [-0.4, 0.15, 0.8], l: [0.42, 1.1, 0.12], twist: -0.2, pitch: 0.24, low: 0.18 },
    ],
  },
  // The same with the forehand, for a ball that goes out on the side of the free hand: the racket comes over the ball and down across the body.
  fhtap: {
    prep: [
      { u: -0.46, r: [-0.34, 1.46, 0.1], d: [-0.12, 0.92, -0.3], l: [0.14, 1.5, 0.4], twist: -0.7, pitch: 0.02, low: 0.2 },
      { u: -0.15, r: [-0.34, 1.74, -0.08], d: [0.1, 0.35, -0.9], l: [0.24, 1.72, 0.34], twist: -0.85, pitch: -0.12, low: 0.02 },
    ],
    hit: { d: [-0.12, 0.88, 0.42], l: [0.36, 1.25, 0.2], twist: -0.15, pitch: 0.06, low: 0 },
    after: [
      { u: 0.13, r: [0.06, 1.6, 0.6], d: [0.25, -0.2, 0.95], l: [0.38, 1.1, 0.15], twist: 0.25, pitch: 0.2, low: 0 },
      { u: 0.36, r: [0.3, 1.1, 0.42], d: [0.45, 0.1, 0.8], l: [0.36, 1.05, 0.08], twist: 0.45, pitch: 0.24, low: 0.18 },
    ],
  },
  // A jump, and just too late: the racket only gets in the way of it, as far up as the arm goes.
  touch: {
    prep: [
      { u: -0.42, r: [0.05, 1.45, 0.3], d: [0.2, 0.9, 0.1], l: [0.36, 1.3, 0.24], twist: 0.45, pitch: 0.06, low: 0.18 },
      { u: -0.14, r: [0.02, 1.85, 0.3], d: [0.1, 0.95, -0.05], l: [0.5, 1.35, 0.1], twist: 0.3, pitch: -0.05, low: 0.02 },
    ],
    hit: { d: [0.02, 0.88, 0.45], l: [0.6, 1.2, -0.1], twist: 0.05, pitch: 0.12, low: 0 },
    after: [{ u: 0.2, r: [-0.16, 1.78, 0.55], d: [-0.05, 0.55, 0.82], l: [0.55, 1.15, -0.05], twist: -0.05, pitch: 0.18, low: 0.04 }],
  },
  // Over the net: the arm goes over the tape, the racket hangs down behind it, and pulls the ball back into the net.
  hook: {
    prep: [
      { u: -0.44, r: [-0.38, 1.4, 0.3], d: [-0.2, 0.85, 0.4], l: [0.26, 1.2, 0.36], twist: -0.35, pitch: 0.12, low: 0.12 },
      { u: -0.13, r: [-0.3, 1.52, 0.62], d: [-0.05, 0.05, 1], l: [0.34, 1.2, 0.18], twist: 0.1, pitch: 0.3, low: 0.02 },
    ],
    hit: { d: [0.02, -0.9, 0.42], l: [0.42, 1.2, -0.12], twist: 0.3, pitch: 0.42, low: 0 },
    after: [
      { u: 0.1, r: [-0.24, 1.36, 0.56], d: [0, -0.85, 0.5], l: [0.42, 1.2, -0.12], twist: 0.25, pitch: 0.38, low: 0 },
      { u: 0.3, r: [-0.3, 1.52, 0.52], d: [-0.05, 0.25, 0.95], l: [0.36, 1.18, 0.08], twist: 0.05, pitch: 0.2, low: 0.02 },
    ],
  },
  bhhook: {
    prep: [
      { u: -0.44, r: [0.12, 1.38, 0.38], d: [0.2, 0.85, 0.35], l: [0.36, 1.25, 0.2], twist: 0.5, pitch: 0.12, low: 0.12 },
      { u: -0.13, r: [0.16, 1.52, 0.6], d: [0.1, 0.05, 1], l: [0.46, 1.2, -0.05], twist: 0.6, pitch: 0.3, low: 0.02 },
    ],
    hit: { d: [0.05, -0.9, 0.42], l: [0.46, 1.15, -0.22], twist: 0.65, pitch: 0.42, low: 0 },
    after: [
      { u: 0.1, r: [0.14, 1.36, 0.56], d: [0.02, -0.85, 0.5], l: [0.46, 1.15, -0.22], twist: 0.6, pitch: 0.38, low: 0 },
      { u: 0.3, r: [0.04, 1.52, 0.52], d: [0.02, 0.25, 0.95], l: [0.4, 1.15, -0.1], twist: 0.35, pitch: 0.2, low: 0.02 },
    ],
  },
  // No stroke at all: the ball is too good. How they stand beside the net decides what it looks like: `tapSwing`.
  tap: { prep: [], hit: { d: [0, -1, 0], l: [0, 1, 0], twist: 0, pitch: 0, low: 0 }, after: [] },
  // On the wrong side, so the arm goes around the back instead of across the body.
  back: {
    prep: [
      { u: -0.42, r: [-0.52, 1.15, -0.05], d: [-0.6, 0.3, -0.5], l: [0.3, 1.25, 0.4], twist: -0.5, pitch: 0.08, low: 0.1 },
      { u: -0.13, r: [-0.36, 0.95, -0.36], d: [0.1, -0.35, -0.9], l: [0.35, 1.3, 0.42], twist: -0.75, pitch: 0.06, low: 0.12 },
    ],
    hit: { d: [0.94, 0.06, 0.3], l: [0.2, 1.4, 0.5], twist: -0.7, pitch: 0.08, low: 0.12 },
    after: [{ u: 0.15, r: [0.12, 0.98, -0.3], d: [0.7, 0.2, 0.7], l: [0.25, 1.35, 0.45], twist: -0.35, pitch: 0.1, low: 0.1 }],
  },
  // A ball for whoever serves next, between two points: from below, and without any effort.
  feed: {
    prep: [{ u: -0.34, r: [-0.5, 0.92, -0.16], d: [-0.42, -0.3, -0.75], l: [-0.05, 1.08, 0.44], twist: -0.5, pitch: 0.12, low: 0.05 }],
    hit: { d: [-0.8, -0.24, 0.5], l: [0.16, 1.02, 0.34], twist: -0.12, pitch: 0.12, low: 0.06 },
    after: [{ u: 0.24, r: [-0.16, 1.2, 0.5], d: [-0.05, 0.6, 0.75], l: [0.26, 0.98, 0.22], twist: 0.2, pitch: 0.07, low: 0.04 }],
  },
  serve: {
    prep: [{ u: -0.5, r: [-0.45, 0.98, -0.42], d: [-0.2, -0.2, -0.9], l: [-0.25, 1.05, 0.42], twist: -0.85, pitch: 0.16, low: 0.08 }],
    hit: { d: [-0.82, -0.1, 0.5], l: [0.2, 1.05, 0.3], twist: -0.1, pitch: 0.16, low: 0.12 },
    after: [{ u: 0.24, r: [0.12, 1.45, 0.45], d: [0.5, 0.8, 0.1], l: [0.4, 1.1, 0.1], twist: 0.6, pitch: 0.08, low: 0.06 }],
  },
};
/** For them a kick smash is one like any other, and a rulo a kind of víbora. */
/** Between their own legs they do something else altogether: see `tweener.ts`. */
export const SWINGS: Record<SwingKind, Swinging> = { ...FUN, kick: FUN.overhead, rulo: FUN.vibora, tweener: FUN.dig, front: FUN.dig, under: FUN.dig };

/**
 * A block of a ball above the head: there is no time to get under it for an overhead, so arm and racket go straight up to it. `at` is where the ball is then, as in `OFFSET`,
 * between `from` metres high (nothing of this) and `full` (all of it), and `lifts` is how much higher the shoulder gets, in metres.
 *
 * The same for a tap out (Jesse, 2 January: "when the ball was low enough for a tap out without jumping, I want players to do it without jumping"). With the ball half a metre
 * in front of them, as in `OFFSET`, the racket only got to 2.1 metres from the floor, so nearly everybody jumped for nearly every one. Standing almost under it, with the arm
 * stretched and the shoulder up, somebody of 1.8 metres has it at 2.5 metres on their toes: as high as in a smash. Only what is higher than that takes a jump, and a lower one.
 */
export const UP: Partial<Record<SwingKind, Swinging & { at: P2; from: number; full: number; lifts: number }>> = {
  block: {
    at: { x: -0.24, z: 0.24 }, from: 1.5, full: 2.2, lifts: 0.06,
    prep: [{ u: -0.16, r: [-0.34, 1.62, 0.32], d: [-0.2, 0.95, 0.12], l: [0.24, 1.22, 0.4], twist: -0.15, pitch: 0.06, low: 0.1 }],
    hit: { d: [-0.05, 0.98, 0.2], l: [0.3, 1.14, 0.32], twist: -0.12, pitch: 0.03, low: 0, tilt: 0.26 },
    after: [{ u: 0.16, r: [-0.32, 1.62, 0.26], d: [-0.16, 0.96, 0.0], l: [0.34, 1.14, 0.3], twist: -0.16, pitch: 0.06, low: 0.1 }],
  },
  bhblock: {
    at: { x: -0.06, z: 0.27 }, from: 1.5, full: 2.2, lifts: 0.06,
    prep: [{ u: -0.16, r: [0.02, 1.58, 0.4], d: [0.2, 0.95, 0.12], l: [0.4, 1.2, 0.3], twist: 0.3, pitch: 0.06, low: 0.1 }],
    hit: { d: [0.05, 0.98, 0.2], l: [0.42, 1.08, 0.05], twist: 0.3, pitch: 0.03, low: 0, tilt: 0.24 },
    after: [{ u: 0.16, r: [0.0, 1.58, 0.34], d: [0.16, 0.96, 0.0], l: [0.44, 1.12, 0.08], twist: 0.3, pitch: 0.06, low: 0.1 }],
  },
  tapout: {
    at: { x: -0.08, z: 0.26 }, from: 1.9, full: 2.25, lifts: 0.1,
    prep: [FUN.tapout.prep[0]!, { ...FUN.tapout.prep[1]!, r: [0.2, 1.86, 0.06] }],
    hit: { ...FUN.tapout.hit, d: [0.08, 0.95, 0.3], pitch: 0.02, tilt: 0.34 },
    after: [{ ...FUN.tapout.after[0]!, r: [-0.16, 1.74, 0.54] }, FUN.tapout.after[1]!],
  },
  fhtap: {
    at: { x: -0.25, z: 0.26 }, from: 1.9, full: 2.25, lifts: 0.1,
    prep: [FUN.fhtap.prep[0]!, { ...FUN.fhtap.prep[1]!, r: [-0.34, 1.86, -0.04] }],
    hit: { ...FUN.fhtap.hit, d: [-0.08, 0.95, 0.3], pitch: 0.02, tilt: 0.34 },
    after: [{ ...FUN.fhtap.after[0]!, r: [0.0, 1.74, 0.54] }, FUN.fhtap.after[1]!],
  },
};
/** From 0 to 1: how much of that a stroke at a ball at this height is. */
export const upTo = (kind: SwingKind, y: number): number => {
  const up = UP[kind];
  return up ? smooth((y - up.from) / (up.full - up.from)) : 0;
};

/** A block of a ball at the knees: the racket is already down there, with the hand above it. From the chest it would have to go down and up again in no time. */
export const DOWN: Partial<Record<SwingKind, Swinging>> = {
  block: {
    prep: [{ u: -0.16, r: [-0.4, 0.8, 0.46], d: [-0.68, 0.02, 0.42], l: [0.28, 1.02, 0.42], twist: -0.12, pitch: 0.28, low: 0.28 }],
    hit: { d: [-0.72, -0.3, 0.42], l: [0.34, 0.98, 0.34], twist: -0.08, pitch: 0.3, low: 0.32 },
    after: [{ u: 0.09, r: [-0.46, 0.72, 0.42], d: [-0.74, -0.1, 0.24], l: [0.36, 0.98, 0.32], twist: -0.14, pitch: 0.28, low: 0.32 }],
  },
  bhblock: {
    prep: [{ u: -0.16, r: [0.18, 0.8, 0.48], d: [0.68, 0.02, 0.42], l: [0.42, 1.0, 0.32], twist: 0.16, pitch: 0.28, low: 0.28 }],
    hit: { d: [0.72, -0.3, 0.42], l: [0.46, 0.96, 0.12], twist: 0.14, pitch: 0.3, low: 0.32 },
    after: [{ u: 0.09, r: [0.24, 0.72, 0.42], d: [0.74, -0.1, 0.24], l: [0.46, 0.96, 0.14], twist: 0.2, pitch: 0.28, low: 0.32 }],
  },
};
/** From 0 to 1: how much of that a block of a ball at this height is. */
export const downTo = (kind: SwingKind, y: number): number => (DOWN[kind] ? 1 - smooth((y - 0.5) / 0.5) : 0);

/** What a body does at a hit because the arm doesn't reach the ball: the way the hips go, and the back around an axis as long as the angle. `high` is how high the hips are then, in metres for somebody of 1.8 m. */
export interface Reaching { t: number; for: string; hips: P3; back: P3; to: { hips: P3; back: P3; high: number } }

export interface Swing {
  /** Film time of contact. */
  t: number;
  kind: SwingKind;
  at: P3;
  trick?: Trick | null;
  /** Where the body is at that moment, when it is close. */
  stands?: P2;
  /** Which way along the scene's x axis the ball goes: a player who plays without looking looks the other way. */
  goes?: number;
  /** How far they turn from the net to hit it, when that is not straight ahead: into the glass beside them. */
  yaw?: number;
  /** How much further from the ball they stand than usual, in metres, because it comes past them from the glass: see `dodge.ts`. */
  far?: number;
  /** How high they jump for it at the least, in metres: a smash outside the court, on the run. */
  flies?: number;
  /** The take that goes with it, for people who play well, and how many seconds the ball is on its way. */
  take?: number | undefined;
  since?: number;
  /** With both hands on the racket: see `BOTH` in `strokes.ts`. */
  both?: boolean;
  /** They come out through the gate for it, and turn around there. */
  calmly?: boolean;
  /** How fast the racket has to go for the ball to go as fast as it does, in metres per second, and which way it goes in the scene. Not known yet for a stroke that still has to be chosen. */
  pace?: number;
  to?: P2;
  /** How fast it has to come down along the ball for the slice that this one gets. */
  cut?: number;
  /** They only get to it with a last long step: see `lunge.ts`. */
  lunge?: Lunge | undefined;
  /** And then they go down after it: see `tumble.ts`. */
  falls?: Tumble | undefined;
  /** And only when they throw themselves at it: see `dive.ts`. */
  dive?: Dive | undefined;
  /** From 0 to 1: how high the other leg goes when they come down from a full smash: see `landing.ts`. */
  swings?: number;
  /** They don't get it, and it starts at this moment at the earliest: until then nobody knew. `at` is where the racket gets. */
  from?: number;
}

/**
 * Whoever taps the net doesn't face it: they stand beside it, looking after the ball. `yaw` is how far they are turned to the left of it, for somebody who holds the racket in
 * the right hand. Turned to the left the net is beside the racket, and turned to the right the arm goes across in front of them, like a backhand.
 * This says where a place is for them: `along` the net to the left of somebody who faces it, and so far `off` in the direction of it.
 */
const besideNet = (yaw: number, along: number, off: number): P2 => ({ x: along * Math.cos(yaw) - off * Math.sin(yaw), z: along * Math.sin(yaw) + off * Math.cos(yaw) });
/** Where the middle of the racket is then when it hits the net, seen from the body. */
export const tapAt = (yaw: number): P2 => besideNet(yaw, -0.27 * Math.cos(yaw) + (yaw > 0 ? 0.1 : 0.22) * Math.sin(yaw), 0.51);
/** The racket beside the leg, where it hangs before and after it. */
const HANGS: Omit<Key, 'u'> = { r: [-0.3, 0.87, 0.08], d: [-0.1, -0.97, 0.16], l: [0.26, 0.9, 0.08], twist: 0, pitch: 0.04, low: 0.02 };
/** A flick of an arm that hangs down: back a little, and into the net with the face of the racket. */
export function tapSwing(yaw: number): Swinging {
  const way = besideNet(yaw, 0, yaw > 0 ? 0.47 : 0.6);
  const hit = { d: [way.x, -0.86, way.z] as N3, low: 0.02 };
  return yaw > 0
    ? { prep: [{ u: -0.42, ...HANGS }, { u: -0.2, ...HANGS, r: [-0.33, 0.9, -0.08], d: [-0.16, -0.92, -0.34], twist: -0.14 }], hit: { ...hit, l: [0.25, 0.93, 0.1], twist: -0.06, pitch: 0.09, tilt: -0.1 }, after: [] }
    : { prep: [{ u: -0.54, ...HANGS }, { u: -0.34, ...HANGS, r: [-0.26, 0.9, 0.18], d: [-0.16, -0.97, 0.16], twist: 0 }], hit: { ...hit, l: [0.3, 0.95, -0.06], twist: 0.42, pitch: 0.16 }, after: [] };
}
/** The net gives, so the racket goes on into it, comes along with it when it swings back (`giveAt`), and then falls back out of it to beside the leg. */
export function tapOn(contact: Key, yaw: number): Key[] {
  const into = (u: number, far: number, more: Partial<Key> = {}): Key => {
    const by = besideNet(yaw, 0, far);
    return { ...contact, u, r: [contact.r[0] + by.x, contact.r[1], contact.r[2] + by.z], ...more };
  };
  return [into(0.06, 0.085), into(0.14, 0.05), into(0.3, -0.16, { d: [-0.2, -0.96, 0.14], twist: contact.twist / 2, pitch: 0.06 }), { ...contact, u: 0.5, ...HANGS, tilt: 0 }];
}
/** Seconds after the tap until nothing of it is left: by then the arms swing along with their steps again. */
export const TAP_LASTS = 1;
/** Seconds after it from which on they turn away: the racket is in the net for that long. */
const TAP_HOLDS = 0.1;

/** What somebody does with a ball that flies back over the net. They often jump for it, half a metre and more. */
export const CAUGHT: ReadonlySet<SwingKind> = new Set<SwingKind>(['tapout', 'fhtap', 'touch', 'hook', 'bhhook']);
/** The same swing in a jump of so many metres: at every moment the hand is as much higher as the body is. Or it would stay where it is for somebody on the floor, and go up a metre in the last 0.07 s. */
export const leapsWith = (swing: Swinging, high: number): Swinging => {
  const up = (k: Key): Key => ({ ...k, r: [k.r[0], k.r[1] + Math.max(0, high - 4.9 * k.u ** 2), k.r[2]] });
  return { ...swing, prep: swing.prep.map(up), after: swing.after.map(up) };
};

/** Seconds from the top at which an arm goes up in a jump for a ball that they don't get. The arm is up before they are at the top, and still up there when they come down again. It is made of the block of a high ball. */
export const JUMPS_UP = -0.28;
export const jumpsOn = (contact: Key, { prep, after, hit }: Swinging): Swinging => {
  const lower = (u: number, by: number): Key => ({ ...contact, u, r: [contact.r[0], contact.r[1] - by, contact.r[2]] });
  return { prep: [{ ...prep.at(-1)!, u: JUMPS_UP, low: 0.24 }, lower(-0.11, 0.09)], hit, after: [lower(0.11, 0.08), lower(0.24, 0.34), { ...after.at(-1)!, u: 0.42, low: 0.22 }] };
};

/** From this much of a reflex on there is no swing in it any more. Down at their feet the racket needs the way of a usual volley to get there. */
const NO_SWING = 0.55;
const AT_FEET = 0.4;

/**
 * Whether a ball that is tapped out from here goes across the body, to the side of the free hand (`left`: they hold the racket in that one). It nearly always leaves
 * over the side that is nearest, so the place on the court says which hand it is and not where the ball comes: a forehand goes across, a backhand to the side
 * of the racket. The other way around the ball goes against the swing. By hand it can be aimed at the other side, and the computer does that when somebody waits
 * for it out there (`VENTURE`): `goes` says which way across the court it really went, when that is known.
 */
export const across = (c: Contact, left: boolean, goes = 0): boolean => (goes || tapAim(c)[0] - c.x) > 0 === c.y > 0 !== left;
/**
 * A ball that left the court comes off the back glass, so from behind somebody who looks at the net. Beside the court nobody stands like that: they face the ball
 * with a shoulder to the court, and then it is on their other side.
 */
export const facesBall = (c: Contact): boolean => Math.abs(c.x) > HALF_WIDTH;
/** The swing that goes with a shot, from the ball it is played on, for somebody with the racket in the right hand or in the `left` one. */
export function swingOf(shot: Shot, c: Contact, trick: Trick | null = null, left = false, goes = 0): SwingKind {
  if (trick === 'under' || trick === 'tweener' || trick === 'front' || trick === 'back') return trick;
  const forehand = c.forehand !== facesBall(c);
  switch (shot) {
    case 'serve': return 'serve';
    case 'smash': return 'overhead';
    case 'kick': case 'bandeja': case 'vibora': case 'rulo': return shot;
    // Turned around, a ball on the side of the racket is on the other one.
    case 'boast': return c.forehand ? 'bhboast' : 'boast';
    // No smash: that goes through the net from this close, and some of them brush the ball to the other side first.
    case 'tapout': return across(c, left, goes) ? 'fhtap' : shot;
    case 'tweener': case 'front': case 'touch': return shot;
    case 'hook': return c.forehand ? 'hook' : 'bhhook';
    case 'lob': return c.kind === Kind.Overhead || c.slam ? 'bandeja' : forehand ? 'lob' : 'bhlob';
    case 'volley': case 'block': case 'drop':
      if (c.kind === Kind.Volley && c.reflex >= NO_SWING && c.z > AT_FEET) return forehand ? 'block' : 'bhblock';
      return c.kind === Kind.Volley ? (forehand ? 'vol' : 'bhvol') : forehand ? 'fh' : 'bh';
    default: if (c.slam) return 'overhead';
      return c.z < 0.42 ? (forehand ? 'dig' : 'bhdig') : forehand ? 'fh' : 'bh';
  }
}

/** Where the ball sits relative to the body at contact, in body axes (x = left, z = forward), for people who play for fun. */
const OFFSET: Record<SwingKind, P2> = {
  fh: { x: -0.72, z: 0.32 },
  lob: { x: -0.68, z: 0.36 },
  feed: { x: -0.62, z: 0.38 },
  dig: { x: -0.85, z: 0.38 },
  bh: { x: 0.62, z: 0.36 },
  bhlob: { x: 0.62, z: 0.4 },
  bhdig: { x: 0.78, z: 0.4 },
  vol: { x: -0.58, z: 0.5 },
  bhvol: { x: 0.52, z: 0.52 },
  block: { x: -0.46, z: 0.5 },
  bhblock: { x: 0.4, z: 0.52 },
  bandeja: { x: -0.44, z: 0.28 },
  vibora: { x: -0.58, z: 0.2 },
  rulo: { x: -0.58, z: 0.2 },
  overhead: { x: -0.24, z: 0.24 },
  kick: { x: -0.24, z: 0.24 },
  serve: { x: -0.6, z: 0.36 },
  boast: { x: -0.72, z: 0.42 },
  bhboast: { x: 0.68, z: 0.42 },
  tweener: MEETS.tweener,
  front: MEETS.front,
  under: MEETS.under,
  back: { x: 0.44, z: -0.12 },
  tapout: { x: 0.14, z: 0.5 },
  fhtap: { x: -0.2, z: 0.46 },
  touch: { x: 0.02, z: 0.52 },
  hook: { x: -0.26, z: 0.84 },
  bhhook: { x: 0.2, z: 0.84 },
  tap: { x: -0.27, z: 0.51 },
};
/** Played with the back to the net. */
export const AWAY: ReadonlySet<SwingKind> = new Set<SwingKind>(['boast', 'bhboast', 'tweener']);
/** Which way along the court is ahead for somebody in this stroke: to the net, or to their own back glass. */
export const aheadIn = (seat: number, kind: SwingKind): number => looks(seat) * (AWAY.has(kind) ? -1 : 1);

/** Where somebody with this much technique likes to meet a ball at this height. */
export function meets(kind: SwingKind, y: number, skill: number, take?: number, both = false): P2 {
  if (both) return BOTH[kind]!.at[0];
  const fun = OFFSET[kind];
  if (take !== undefined) {
    const [x, , z] = TAKES[take]!.at;
    const up = raises(TAKES[take]!, y);
    return { x: mix(fun.x, x! + up.x, skill), z: mix(fun.z, z! + up.z, skill) };
  }
  const pro = PRO[kind];
  const up = upTo(kind, y);
  if (up > 0) return { x: mix(fun.x, UP[kind]!.at.x, up), z: mix(fun.z, UP[kind]!.at.z, up) };
  if (!pro || skill <= 0) return fun;
  const [low, high] = pro.at;
  const k = clamp((y - LOW) / (HIGH - LOW), 0, 1);
  return { x: mix(fun.x, mix(low.x, high.x, k), skill), z: mix(fun.z, mix(low.z, high.z, k), skill) };
}

/** Metres that somebody who taps out a ball right above the net stays away from it: they can't stand under that one. */
const NET_ROOM = 0.62;
/** Where this swing meets its ball: see `meets`. */
export function meetsAt(s: Pick<Swing, 'kind' | 'at' | 'both'>, skill: number, take?: number): P2 {
  const at = meets(s.kind, s.at.y, skill, take, s.both);
  return s.kind === 'tapout' || s.kind === 'fhtap' ? { x: at.x, z: Math.max(at.z, Math.min(OFFSET[s.kind].z, NET_ROOM - Math.abs(s.at.z))) } : at;
}

/** The same place, seen by somebody who stands so many metres further away from it. */
export function further({ x, z }: P2, far = 0): P2 {
  const k = 1 + far / Math.max(0.2, Math.hypot(x, z));
  return { x: x * k, z: z * k };
}

/** Where a body stands so that this swing meets the ball. */
export function stanceFor(seat: number, left: boolean, s: Swing, skill: number): P2 {
  if (s.dive) return divesFrom(s.dive, s.at);
  if (s.lunge) return lungesFrom(s.lunge, s.at);
  const o = s.kind === 'tap' ? tapAt((left ? -1 : 1) * (s.yaw ?? 0)) : further(meetsAt(s, skill, s.take), s.far);
  const x = o.x * (left ? -1 : 1);
  if (s.yaw) {
    const [sin, cos] = [Math.sin(baseYaw(seat) + s.yaw), Math.cos(baseYaw(seat) + s.yaw)];
    return { x: s.at.x - x * cos - o.z * sin, z: s.at.z + x * sin - o.z * cos };
  }
  const dir = aheadIn(seat, s.kind);
  return { x: s.at.x - dir * x, z: s.at.z - dir * o.z };
}

/** How far somebody turns to the glass beside them for a ball they play off it. */
const INTO_GLASS = 0.6;
/**
 * From beside the court every ball goes back in over the fence or through the gate: whoever plays one is turned to the middle of the other half, so many metres
 * behind the net, and not to the trees next to it. Further than `most` nobody turns for it, in radians.
 */
const BACK_IN = { deep: 2.5, most: 1.4 } as const;
/** How far somebody is turned from the net at the hit, for a ball at this place in the scene: to the glass beside them, or to the court when they stand outside it. */
export const yawFor = (shot: Shot | null, seat: number, { x, z }: P2): number => {
  if (shot === 'sidewall') return INTO_GLASS * Math.sign(x) * looks(seat);
  const out = Math.abs(x) > HALF_WIDTH ? smooth((Math.abs(x) - HALF_WIDTH) / 0.3) : 0;
  return out && out * clamp(wrap(Math.atan2(-x, looks(seat) * BACK_IN.deep - z) - baseYaw(seat)), -BACK_IN.most, BACK_IN.most);
};

/** Everything the body needs to know about this moment. */
export interface Cue {
  /** Film time. */
  t: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Swings close to this moment. */
  swings: readonly Swing[];
  /** From 0 to 1: how much of a professional is in the way they move. See `strokes.ts`. */
  skill: number;
  /** Moments when the other pair hits: time for a split step. */
  splits: readonly number[];
  /** From `endAt` on: +1 shows the racket to the people, -1 slumps. */
  mood: number;
  endAt: number;
  ball: P3;
  /** They may well hit the ball that is in the air, so they turn to it. Everybody else looks over at the other pair. */
  keen: boolean;
  /** The next ball that they hit themselves, from the moment it is on its way. */
  comes?: Incoming | null;
  /** They let a ball go between their legs, and so many seconds ago: less than 0 before it does. */
  astride?: { legs: Legs; u: number } | null;
  /** Where a ball that is on its way is so many seconds from now, as long as nobody has hit it by then: their arms and knees make room for it. */
  past?: ((u: number) => P3 | null) | null;
  /** The middle of the other pair. */
  them: P2;
  /**
   * The high five after a point that they won: from when, when and where the hands meet, which way they turn for it, and the eyes of their partner. `glad` is there
   * when they know it before that, with how much of a fist they make then. `sorry`: first they hold up their hands to the other pair, between these moments. `first` holds up a hand and the other one slaps it, and `same`: both use their left hand, or both their right.
   */
  five?: { from: number; at: number; hands: P3; turn: number; mate: P3; first?: boolean; same?: boolean; glad?: number; fist?: number; sorry?: { from: number; to: number } | null } | null;
  /** A ball that comes by and that somebody else will play, or nobody: where it is nearest, and from 0 to 1 how much they try for it. */
  grab?: { at: P3; much: number } | null;
  /** From 0 to 1: they are down on their heels at the net, because a ball of their partner comes over. */
  ducks?: number;
  /** From 0 to 1: they stand up, because their partner plays an overhead. */
  tall?: number;
  /** They walk from one place to another between two points: then they look where they go. */
  strolls?: boolean;
  /** Between two points, for whoever serves next: over which shoulder they would rather turn around, 1 for the left one and -1 for the right one. */
  shoulder?: number;
  /** They are about to serve the first ball of a point. */
  starts?: boolean;
  /** From 0 to 1: they only put themselves right with a few small steps, and stay turned to where they were looking. */
  small?: number;
  /** From 0 to 1: they are on a run to a smash or through the gate (`dash.ts`), and turn all the way to where they go. */
  runs?: number;
  /** From 0 to 1: the racket hangs down along the leg. */
  carry?: number;
  /** They are beside the court, on the other side of the fence. */
  out?: boolean;
  /** Racket low and to the side, so the face shows. */
  relaxed: boolean;
  /** Which way the body is turned, whatever it looks at. */
  front?: number;
  /** Where the body is in so many seconds, from where it is now. Without it they move by the rules in `pose.ts` and not like people who were recorded. */
  path?: (u: number) => P2;
  /** From 0 to 1: how tired the match has made them. */
  fatigue?: number;
  /** They pass the time with small things, as people do who have nothing to do. */
  idle?: boolean;
  /** What they do with a ball that is brought to the server between two points. */
  does?: Handling | null;
  /** Somebody else has thought of what their hands do now, and how much of that there is to see, from 0 to 1. Instead of the small things above. */
  acts?: { act: Act; much: number } | null;
  /** The same for how glad they look: see `joy` in `mien.ts`. */
  joy?: number | undefined;
}

/** A ball on its way to whoever is going to hit it. */
export interface Incoming {
  /** When they hit it. */
  t: number;
  /** How far around from the net it is at a moment before that, without a jump on the way: one that still comes all the way around them is further than half a circle away. */
  around: (t: number) => number;
  /** When the other pair hit it. */
  from: number;
  /** They hit it above their head, before it gets to their own glass: then it is in front of them all the way. */
  high: boolean;
  /** What they have the racket ready for, how high the ball is then, and when it touches the glass or the fence on its way. */
  waits: Waits | null;
  y: number;
  wall: number;
}

/** The same landing, with the feet closer together or further apart. */
const wider = (l: Landing, by: number): Landing => ({ ...l, x: l.x * by, next: l.next && { ...l.next, x: l.next.x * by } });
/** And so many metres further to its own side. */
const aside = (l: Landing, x: number, z: number): Landing => ({ ...l, x: l.x + x, z: l.z + z, next: l.next && { ...l.next, x: l.next.x + x, z: l.next.z + z } });

/** Which way around the chest the racket hand and the free one go, and which way the racket turns, and how many radians that changes in this picture at the most. */
export interface Sides { r: N3 | null; d: N3 | null; l: N3 | null; most: number }
/** How many metres they need around them to swing a racket through the air, also when they walk on meanwhile. */
const SWISHES = 1.4;

/**
 * How much a foot goes the whole way of a take, and how far that is from where it would be without, `up` as well. `free`: how much of that is left so shortly before it comes down,
 * which takes `left` seconds. `cut`: that take gave way to another one before it did. `at`: where the take has the foot, and `rest`: what is left of the way of the one before.
 */
export interface Swaying { much: number; free: number; x: number; z: number; up: number; left: number; cut: boolean; at: { x: number; z: number } | null; rest: { x: number; z: number; up: number } }
const swaying = (): Swaying => ({ much: 0, free: 1, x: 0, z: 0, up: 0, left: 0, cut: false, at: null, rest: { x: 0, z: 0, up: 0 } });

/** What a body remembers from one frame to the next. */
export class Puppet {
  readonly seat: number;
  readonly left: boolean;
  phase = 0;
  /** The same for the body: it goes along with the feet, but takes a moment when they change their rhythm. */
  round = 0;
  turn = 0;
  /** What `turn` is when they face the net after the way they have turned: full circles, so it is known which way around they have to go back. */
  private net = 0;
  /** From 0 to 1: how much of that is left of how somebody stood who was about to serve, when the stroke begins to turn them. */
  private aside = 0;
  /** How much further the hips and the legs are turned than the rest: to where they run, while the chest looks at the ball. */
  legs = 0;
  /** How much further it turns than the stroke does by itself, after a ball that has gone past. */
  after = 0;
  /** The stroke for which they do that, and what `turn` is when they face the net at the hit: they may be a circle further by then. `most`: how far past that there is time for. */
  private follow: { t: number; front: number; most: number } | null = null;
  /**
   * A high ball that they are going to hit: when, when the other pair hit it, and how long before the hit the stroke begins to turn the shoulders. How far they
   * turn to the side of the racket to go back for it, and may at the most, how far they had to go, how much of that turn there is, from 0 to 1, and how far
   * they are turned until the stroke begins.
   */
  private back: { t: number; from: number; coils: number; side: number; most: number; far: number; much: number; is: number } | null = null;
  /** From 0 to 1: how much the racket is ready for a ball that is still far away, and how high that is going to be. */
  readonly sets: Record<Waits, number> = { high: 0, fh: 0, bh: 0 };
  meets = 1;
  /** Film time. */
  private at = 0;
  /** Where the body wants to turn to, and where the head looks, both seen from what is under it. */
  want = 0;
  gaze = 0;
  /** How far the chest opens up to what they look at, and how fast that changes. */
  open = 0;
  private opening = 0;
  /** How much less the shoulders turn away from the ball than their stroke has them, because the head could not see it any more, in radians from the left. */
  shoulders = 0;
  private shouldering = 0;
  /** How far the head is bent, down is more. */
  nod = 0;
  /** The head as it is on court, however the body turns under it, and how fast both of these change: it is heavy. */
  private faced = 0;
  private readonly heads = { yaw: 0, pitch: 0 };
  /** Where the elbows stick out, the free arm first, which way the face of the racket looks, on which side of the handle both wrists are, and on which side of its shoulder the hand with the racket is: none of that spins around in one picture. */
  readonly holds: (N3 | null)[] = [null, null, null, null, null, null, null];
  /** How far the elbow of the racket arm and of the other one is turned to stay out of the belly, in radians, and how far that hand gave way for it: each with how fast that changes. */
  readonly out: [is: number, speed: number][][] = [0, 1].map(() => [[0, 0], [0, 0], [0, 0], [0, 0]]);
  /** On which side of the racket the free hand is, 1 for behind its face and -1 for in front of it, and 0 when that is not known yet. */
  behind = 0;
  /** Where that hand is and how it is turned, seen from the racket, and how fast both change. */
  cradle: { way: 1 | -1; at: N3; by: N3; turn: [number, number, number, number]; spin: N3 } | null = null;
  /** How the free hand is turned in its wrist during a high five, as a quaternion. */
  palm: [number, number, number, number] | null = null;
  /** From 0 to 1: how far the racket is out of the way for a high five. */
  away = 0;
  /** On which side the hands and the racket go past the chest, for every movement from one pose to another that is going on: in the picture before and in this one. */
  sides: [was: Map<string, Sides>, is: Map<string, Sides>] = [new Map(), new Map()];
  /** How the racket arm and the free one go around the head (`skull.ts`). */
  readonly yields: [racket: Yields, free: Yields] = [yieldsNot(), yieldsNot()];
  /** Where the arm points that reaches for a ball that they don't get, as long as it is from the shoulder to the hand. */
  reaches: N3 | null = null;
  /** Where both feet stand when somebody goes down at the hit of `t`: they stay there until they get up. */
  holdsOn: { t: number; feet: Place[] } | null = null;
  /** To which side of that leg the knee goes that somebody is down on, 1 or -1, and 0 when they are not. */
  kneesTo = 0;
  /** How much the knee at the back is on the floor in a low volley. */
  kneeling = 0;
  /** And how well the feet have stood for that since it began, from 0 to 1. */
  kneelsSo = 0;
  /** The way that knee pointed a moment ago, as the body sees it. */
  knelt: THREE.Vector3 | null = null;
  /** The same for both knees of somebody who sits down, left and right. */
  kneesWere: [THREE.Vector3 | null, THREE.Vector3 | null] = [null, null];
  /** The last full smash, and how high the leg goes that swings out after it. `leaves`: from 0 to 1, how much that foot already goes to the next ball. */
  lands: { t: number; much: number; swings: boolean; foot: Flying | null; place: P2 | null; leaves: number } | null = null;
  /** How much further than usual they bend down for a ball on the floor, in metres that their hand was too high without it. */
  further = 0;
  /** How far the racket goes around the body and the legs, and how fast that changes. */
  readonly clear = { is: { x: 0, y: 0, z: 0 }, by: { x: 0, y: 0, z: 0 } };
  /** And how far the hand goes around the legs, now that those are known. */
  readonly detour = new Detour();
  /** How far the hand with the racket is held back from the net after a volley, in metres. */
  stopped = 0;
  /** Which way the racket pointed in the scene when they began with a ball between their legs, and when they hit it. */
  setsOff: { t: number; d: P3 } | null = null;
  /** How far that hand is held back from the net, the glass and the fence while they pick up a ball and bring it to the server, across the court and along it, and how fast that changes. */
  readonly kept = { is: { x: 0, z: 0 }, by: { x: 0, z: 0 } };
  /** How far they are outside, as far as it goes for their hands: 0 on the court and 1 behind the fence. On the way through the gate it takes a moment (`CROSSES`). */
  beyond = 0;
  /** From 0 to 1: how far they slump because they lost the point. They get over it bit by bit, also when the next film takes over. */
  slump = 0;
  /** Where the knees were in the picture before, seen from the body, and where they were on their way to: the left one first. */
  readonly kneed: [N3, N3] = [[0.1, 0.5, 0.05], [-0.1, 0.5, 0.05]];
  readonly knees: [N3, N3] = [[0.1, 0.5, 0.05], [-0.1, 0.5, 0.05]];
  /** How far a knee opens or closes to make room for a ball that they hit right there, in radians, and how fast that changes: the left one first. */
  readonly opens = [{ is: 0, by: 0 }, { is: 0, by: 0 }];
  /** Hip, knee and ankle of both legs in the picture before, without what a knee opened. */
  readonly limbs: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [];
  /**
   * At a stroke somebody like them goes a moment ahead: where both arms go past the head then (`skull.ts`), and at a low ball how much each knee is in the way of the arms, for every way that
   * it can turn (`knees.ts`). And so far the knees turn for it now.
   */
  scout: { hit: number; round: number; t: number; was: Puppet; arms: [racket: Passes[], free: Passes[]]; coming: { t: number; round: number; near: number[][] }[]; last: { things: Near[]; legs: Bent[] } | null } | null = null;
  bent: number[] = [0, 0];
  /** How far a foot goes aside to get past the other leg, in metres, and how fast that changes: the left one first. */
  readonly rounds = [0, 1].map(() => ({ x: 0, z: 0, vx: 0, vz: 0, up: 0, was: { x: 0, z: 0 } }));
  /** How far each ankle is lower than in a take because it goes by under the hip, how fast that goes, and where it was from the hip in the last picture. */
  readonly dips = [0, 1].map(() => ({ is: 0, by: 0, x: 0, z: 0, y: 0, up: 0, seen: false }));
  /** How far the arms and the trunk are out of the way of a ball that goes by. */
  readonly aways = new Aways();
  /** How far the eyes look past where the head points. */
  readonly eyes = { yaw: 0, pitch: 0 };
  /** What is on their face. */
  readonly mien: Mien;
  /** How far they still have to turn to where they want to be turned, in radians. */
  spare = 0;
  /** From 1 to -1: the legs go forward, sideways or backwards. */
  course = 1;
  /** They can see the ball without turning around. */
  private ahead = true;
  /** How far the racket is stretched out for a ball that comes by, and to where. */
  stretch = 0;
  /** The same, a moment ahead of it. */
  private tries = 0;
  /** How high that ball is, as far as the hips have followed it: they are heavier than an arm. */
  high = 0;
  private highs = 0;
  readonly to: P3 = { x: 0, y: 1, z: 0 };
  /** How far the hips are from the way of the body, on the floor of the court: they go from one foot over the other. */
  readonly sways: P2 = { x: 0, z: 0 };
  readonly balance = new Balance();
  /** From 0 on the ball to 1 between two strokes: how much the hips can go where the feet want them. And how much higher they are for feet that are close together, in metres. */
  free = 1;
  raised = 0;
  /** And how much that is going to be: it follows this, so that it never starts at full speed. */
  raising = 0;
  /** How far the shoulders turn for a ball that comes by just out of reach: -1 to 1. */
  grabs = 0;
  /** Where the middle of their weight is, from the middle of the body. */
  readonly weight: P2 = { x: 0, z: 0 };
  /** How much lower the hips are because the feet stand far apart, in metres. */
  sinks = 0;
  /** The same, but a moment ahead of them: they set off and stop softly. */
  sinking = 0;
  /** For every ball that is close: how much further than by themselves the hips go to it at the hit, and how the back bends. */
  goes: Reaching[] = [];
  /** How much further they went for the ball at the last hit than they had seen coming. */
  readonly short = { x: 0, y: 0, z: 0 };
  /** Swing the pose was heading for, so a change of plan blends instead of jumping. */
  heading = '';
  from: Key | null = null;
  settle = 0;
  last: Key | null = null;
  clock = 0;
  /** Film time since the last picture. */
  dt = 0;
  /** Where the feet are, or nothing right after a cut. */
  feet: [Foot, Foot] | null = null;
  /** The feet follow the rhythm of a run, instead of stepping one by one. */
  running = false;
  /** They make the steps of a take. */
  dancing = false;
  /** How much each foot goes the whole way of the take, and not only to where it comes down: see `SWINGS_OUT` in `pose.ts`. */
  swingsOut: [Swaying, Swaying] = [swaying(), swaying()];
  /** From 0 to 1: they are about to serve. */
  serves = 0;
  /** Seconds since the last small step. */
  rested = 0;
  /** Metres for a left and a right step, at this speed. */
  stride = 1;
  /** How hard it speeds up or brakes, in metres per second per second: that is what somebody leans into. */
  readonly push: P2 = { x: 0, z: 0 };
  /** How fast they go, in metres per second, as far as the arms have noticed: they don't change what they do in two pictures. */
  pace = 0;
  private readonly went: P2 = { x: 0, z: 0 };
  /** Between two strokes: the recording they move along with, how the body is in it, and how much of that is in this one, from 0 to 1. */
  readonly mover: Mover;
  flow: Flow | null = null;
  flowing = 0;
  /** They run as hard as they can, and how much of that there is to see, from 0 to 1. */
  private sprints = false;
  sprinting = 0;
  /** The hit of the other pair for which they make the split step of a recording. */
  leapt = -Infinity;
  /** How big they are, seen from somebody of 1.8 m. */
  size = 1;
  /** Their own way of waiting and walking. */
  manner: Manner = KINDS.easy;
  /** What that changes in a recording now: see `wayOf`. */
  private readonly way = new Float32Array(WAY);
  private readonly wayTo = new Float32Array(WAY);
  /** What they do with their hands between two points, how far they are with it, and how much of it is to be seen, from 0 to 1. */
  act: { what: Does; u: number } | null = null;
  acting = 0;
  /** Seconds until they do something again, how many times they had nothing to do, and whether they had just lost a point then. */
  private rests = 0;
  private breaks = 0;
  private lost = false;
  /** How they carry the racket this time, and how much of it is there already, from 0 to 1. */
  carries: Carries | null = null;
  held = 0;
  /** From 0 to 1: how much out of breath they are, and how tired they look. */
  winded = 0;
  tired = 0;
  /** How far they turned since the last picture. */
  private turned = 0;
  /** How far they are with breathing: whoever is tired does that faster. */
  breath: number;

  constructor(seat: number, left: boolean) {
    this.seat = seat;
    this.left = left;
    this.mover = new Mover(seat * 0.025);
    this.mien = new Mien(seat);
    this.breath = seat * 1.7;
  }

  /** Forgets everything: after a cut to another moment. */
  reset(): void {
    this.turn = 0;
    this.net = 0;
    this.aside = 0;
    this.follow = null;
    this.back = null;
    this.aways.clear();
    for (const k of WAITS) this.sets[k] = 0;
    this.legs = 0;
    this.heading = '';
    this.from = null;
    this.last = null;
    this.settle = 0;
    this.goes = [];
    Object.assign(this.short, { x: 0, y: 0, z: 0 });
    this.holds.fill(null);
    for (const o of this.out.flat()) o.fill(0);
    this.behind = 0;
    this.cradle = null;
    this.palm = null;
    this.away = 0;
    this.sinks = 0;
    this.sinking = 0;
    this.further = 0;
    this.lands = null;
    this.kneesTo = 0;
    this.kneeling = this.kneelsSo = 0;
    this.knelt = null;
    this.kneesWere = [null, null];
    this.holdsOn = null;
    this.want = 0;
    this.stretch = 0;
    this.tries = 0;
    this.feet = null;
    this.setsOff = null;
    this.detour.reset();
    this.mover.reset();
    this.flow = null;
    this.act = null;
    this.acting = 0;
    this.carries = null;
    this.held = 0;
    this.running = false;
    this.dancing = false;
    this.swingsOut = [swaying(), swaying()];
    this.rested = 0;
    this.fresh = true;
    this.mien.reset();
  }
  private fresh = true;

  /**
   * Somebody who is about to hit a ball that is behind them, on its way to the glass and back, turns along with it, further than the stroke does by itself:
   * the shoulders stay so close to it that the head can follow it all the way, and come around with it for the hit. Says where the body wants to be:
   * `yaw` from the net at the hit, and full circles more or less when they go all the way around with it.
   */
  private goesAlong(swing: Swing, comes: number, yaw: number): number {
    const left = Math.max(0, swing.t - this.at - SETTLED);
    const off = comes - yaw - (this.left ? -1 : 1) * (this.last?.twist ?? 0);
    if (this.follow?.t !== swing.t) {
      // On around with it when there is time for that before the hit, or else back over the other shoulder, to where it will come from. With a ball in front of them there is nothing to go around with.
      const now = wrap(this.turn - yaw);
      const beside = off + wrap(now - off);
      const turns = Math.abs(comes) > BESIDE_THEM && Math.abs(beside) < Math.max(IN_TIME * left, Math.min(AT_MOST * left, LONG_WAY)) ? beside : now;
      // Whoever has to come from the other side would go past the front and back again. Without the time for that they only turn to where they hit it.
      this.follow = { t: swing.t, front: this.turn - turns, most: turns * off < 0 ? Math.max(0, CALMLY * left - Math.abs(turns)) / 2 : Infinity };
    }
    const { front } = this.follow;
    const most = Math.min(Math.max(AROUND, Math.abs(this.turn - front)), COMES_BACK * left, this.follow.most);
    this.after = Math.sign(off) * clamp(Math.abs(off) - BESIDE, 0, most) * smooth((Math.abs(comes) - BESIDE_THEM) / 0.5);
    return front + this.after;
  }

  /**
   * Whoever goes back for a high ball turns to the side of the racket at once and goes back like that, with the ball in front of them all the way. The further
   * and the faster they have to go, the more they turn to where they run, but never over the other shoulder: from there they would have to turn all the way
   * around for the stroke. `front`: how far from the net they would be turned without that. Says how far they are now, or nothing when this is no such ball.
   */
  private goesBack(c: Cue, front: () => number, yaw: number): number | null {
    const { comes, path } = c;
    if (!comes?.high || !path || c.t >= comes.t) {
      this.back = null;
      return null;
    }
    const since = comes.t - comes.from;
    if (this.back?.from !== comes.from) this.back = { t: comes.t, from: comes.from, coils: startOf(since), side: 0, most: 0, far: 0, much: 0, is: 0 };
    const { back } = this;
    back.t = comes.t;
    const left = comes.t - c.t;
    const to = path(left);
    const far = Math.hypot(to.x, to.z);
    back.far = Math.max(back.far, far);
    // In the last few steps, and when the stroke has begun, they stay as they are.
    if (c.t > comes.from + SEES && far > THERE && -left < back.coils) {
      const run = wrap(Math.atan2(to.x, to.z) - baseYaw(this.seat));
      const racket = this.left ? 1 : -1;
      const over = racket * run < 0 ? 2 * Math.PI - Math.abs(run) : Math.abs(run);
      const least = mix(SIDE_ON.fun, SIDE_ON.pro, c.skill);
      if (!back.most) {
        // Whoever was running back over the other shoulder already comes around the front, but not all the way around.
        const other = -racket * wrap(this.turn);
        back.most = other > 0 && other < SIDE_ON.turned ? Math.max(least, SIDE_ON.all - other) : SIDE_ON.most;
      }
      back.side = racket * clamp(over, least, Math.max(least, Math.min(back.most, mix(least, SIDE_ON.most, smooth((far / left - SIDE_ON.slow) / SIDE_ON.faster)))));
      back.much = smooth((0.25 - Math.cos(run)) / 0.75) * smooth((back.far - THERE) / 0.5);
    }
    if (-left < back.coils) back.is = mix(front(), back.side, back.much);
    this.after = this.turnedAt(c.t + LAGS);
    return yaw + this.after;
  }

  /**
   * Between two points everybody turns around for the walk and back to the net after it. The short way would often be on around over the same shoulder both times, which
   * is a full circle, and the wind-up of a serve comes on top of that. So they count how far around they are already. Says what `turn` has to be to look to `yaw` from the net.
   */
  private unwinds(yaw: number, shoulder: number): number {
    const costs = (to: number): number => Math.abs(to - this.turn) + WOUND * Math.max(0, Math.abs(to - this.net) - Math.PI) + ((to - this.net) * shoulder < 0 ? RATHER : 0) + (Math.abs(to - this.turn) > AT_ONCE ? Infinity : 0);
    const first = this.net + wrap(yaw);
    return [first - 2 * Math.PI, first + 2 * Math.PI].reduce((best, to) => (costs(to) < costs(best) ? to : best), first);
  }

  /** How far around from the net they are turned: more than half a circle when they went on over the same shoulder. */
  get wound(): number {
    return this.turn - this.net;
  }

  /** How far they are turned in `u` seconds, if they go on turning like this. */
  soon(u: number): number {
    return this.turn + (this.dt > 1e-4 && this.flowing > 0 ? (this.turned / this.dt) * u * (1 - u) : 0);
  }

  /** The racket goes up or back as soon as they can see what they are going to do with the ball. When that takes long they first run there, but it is back before the ball gets to the glass. */
  private prepares(c: Cue, five: boolean, dt: number): void {
    const { comes } = c;
    const waits = comes && comes.t > c.t && !five && !c.strolls ? comes.waits : null;
    let from = Infinity;
    if (waits) {
      from = comes!.from + SEES + mix(NOTICES_LATER, 0, c.skill);
      if (!comes!.high) from = Math.max(from, Math.min(comes!.t - LONGEST, comes!.wall - BEFORE_GLASS));
      this.meets = comes!.y;
    }
    // After a cut to a moment on the way it is there already.
    for (const k of WAITS) this.sets[k] = clamp(this.fresh ? (k === waits ? c.t - from : 0) / SETS[k] : this.sets[k] + (k === waits && c.t > from ? dt : -dt) / SETS[k], 0, 1);
  }

  /** How much further than at their `hit` they are turned at this moment. */
  turnedAt(t: number, hit = t): number {
    // The stroke turns the shoulders away from the net by itself: as much as it does that, they turn back.
    return this.back ? this.back.is * (1 - smooth((t - this.back.t - this.back.coils) / COILS)) : comesBack(this.after, hit - t);
  }

  /** Goes along with somebody who was recorded. `around`: how far they still have to turn, when that needn't be the short way. Says how far they turn, or nothing when this is a moment for the rules. */
  private follows(c: Cue, dt: number, around: number | null): number | null {
    const may = c.path !== undefined && !c.relaxed && this.serves <= 0;
    this.flowing = this.fresh ? (may ? 1 : 0) : clamp(this.flowing + ((may ? dt : -dt) / JOINS), 0, 1);
    if (this.flowing <= 0 || !c.path) {
      this.mover.reset();
      this.flow = null;
      return null;
    }
    const { path } = c;
    const front = baseYaw(this.seat) + (this.fresh ? this.want : this.turn);
    const [sin, cos] = [Math.sin(front), Math.cos(front)];
    const hand = this.left ? -1 : 1;
    const seen = (x: number, z: number): P2 => ({ x: ((x * cos - z * sin) * hand) / this.size, z: (x * sin + z * cos) / this.size });
    const calm = c.strolls ? 1 : (c.carry ?? 0);
    // It has to begin before the rules would begin with theirs.
    const next = calm > 0 || c.skill < SPLITS ? undefined : c.splits.find((s) => c.t < s + SPLIT_FROM && c.t > s + SPLIT_FROM - 0.1);
    this.sprints = this.dashes(c);
    this.sprinting = this.fresh ? Number(this.sprints) : clamp(this.sprinting + (this.sprints ? dt : -dt) / SPRINT.takes, 0, 1);
    const by = this.mover.step(dt, {
      v: seen(c.vx, c.vz),
      at: (u) => {
        const { x, z } = path(u);
        return seen(x, z);
      },
      turn: (u) => {
        const s = c.swings.find((q) => c.t + u > q.t - SQUARE && c.t + u < q.t + 0.3 && !AWAY.has(q.kind));
        const all = (s || around === null ? wrap((s ? (s.yaw ?? 0) : this.want) - (this.fresh ? this.want : this.turn)) : this.fresh ? 0 : around) * hand;
        return calm > 0 ? clamp(all, -mix(Math.PI, STROLLS.turns * u, calm), mix(Math.PI, STROLLS.turns * u, calm)) : all;
      },
      feet: this.feet && this.feet.map((f) => {
        const [at, go] = [seen(f.x - c.x, f.z - c.z), seen(f.vx - c.vx, f.vz - c.vz)];
        return { ...at, vx: go.x, vz: go.z };
      }),
      habit: habitOf(c.skill, calm, this.manner, this.tired), whose: this.manner.whose.reduce((all, name) => all | whoIs(name), 0), calm, split: next === undefined || this.leapt === next ? null : next + SPLIT_TOP - c.t, sprints: this.sprints,
    });
    if (next !== undefined && this.mover.splits) this.leapt = next;
    this.flow = this.asThey(this.mover.flow(), calm, Math.hypot(c.vx, c.vz) / this.size, dt, c);
    return by * hand;
  }

  /** Whether they run as hard as they can: after a smash or through the gate, or anywhere when they go that fast, and in the direction that they look. */
  private dashes(c: Cue): boolean {
    if (c.strolls || (c.carry ?? 0) > 0 || !c.path) return false;
    const { x, z } = c.path(SPRINT.ahead);
    const [v, soon] = [Math.hypot(c.vx, c.vz), Math.hypot(x, z) / SPRINT.ahead];
    const way = Math.abs(wrap(Math.atan2(x, z) - baseYaw(this.seat) - this.turn));
    const { starts, stops } = SPRINT;
    if (this.sprints) return Math.max(v, soon) > stops.from && soon > stops.brakes && way < stops.most;
    const [from, reaches] = (c.runs ?? 0) > 0.5 ? starts.dash : starts.other;
    return v > from && soon > reaches && way < starts.most;
  }

  /** The recording, as they would do it: in a rally like professionals do, and on a walk everybody has their own way. */
  private asThey({ moment, going }: Flow, calm: number, v: number, dt: number, { skill, z, tall = 0 }: Cue): Flow {
    const sprints = smooth(this.sprinting);
    const up = tall * (1 - calm) * (1 - sprints);
    if (up > 0) {
      // Whoever doesn't have to do anything stands up, with their feet closer together when they stand still.
      const [a, b] = moment.feet;
      const still = 1 - smooth((v - RALLIES.slow) / (RALLIES.fast - RALLIES.slow));
      const by = -0.5 * up * still * Math.max(0, Math.abs(a.x - b.x) - STANDS_UP.apart) * Math.sign(a.x - b.x);
      moment = { ...moment, hip: mix(moment.hip, Math.max(moment.hip, STANDS_UP.hip), up), pitch: mix(moment.pitch, Math.min(moment.pitch, STANDS_UP.pitch), up), feet: [{ ...a, x: a.x + by }, { ...b, x: b.x - by }] };
      going = { ...going, feet: [aside(going.feet[0], by, 0), aside(going.feet[1], -by, 0)] };
    }
    if (skill > 0 && calm < 1) {
      const plays = skill * (1 - calm) * (1 - sprints) * (1 - up);
      const by = RALLIES.wide * plays * mix(1, RALLIES.deep, smooth((Math.abs(z) - RALLIES.net[0]) / RALLIES.net[1])) * (1 - smooth((v - RALLIES.slow) / (RALLIES.fast - RALLIES.slow)));
      const [a, b] = moment.feet;
      const more = RALLIES.leans * plays * (1 - smooth((moment.pitch - RALLIES.bent[0]) / RALLIES.bent[1]));
      // Whoever leans forward sits back, or they would fall over: the feet are further to the front of the hips.
      const back = RALLIES.back * more;
      moment = {
        ...moment, hip: mix(moment.hip, RALLIES.low + RALLIES.bobs * (moment.hip - RALLIES.low), plays),
        pitch: moment.pitch + more, feet: [{ ...a, x: a.x + by, z: a.z + back }, { ...b, x: b.x - by, z: b.z + back }],
      };
      going = { ...going, feet: [aside(going.feet[0], by, back), aside(going.feet[1], -by, back)] };
    }
    if (sprints > 0) moment = { ...moment, pitch: moment.pitch + SPRINT.leans * sprints };
    if (calm <= 0.01) return { moment, going };
    wayOf(this.manner.walks, this.tired, this.mover.round, smooth((v - 0.25) / 0.7), this.wayTo);
    const soon = this.fresh ? 1 : 1 - Math.exp(-12 * dt);
    for (let k = 0; k < WAY; k++) this.way[k]! += (this.wayTo[k]! - this.way[k]!) * soon;
    const wide = mix(1, this.manner.wide, calm);
    const toes = this.manner.toes * calm;
    const [[a, b], [p, q]] = [moment.feet, going.feet];
    const like = walksLike(moment, this.way, calm);
    return {
      // Nobody leans back on a walk, however slowly the people in the recordings went.
      moment: { ...like, pitch: Math.max(like.pitch, mix(like.pitch, 0.25 * like.pitch + 0.02, calm)), feet: [{ ...a, x: a.x * wide, yaw: a.yaw + toes }, { ...b, x: b.x * wide, yaw: b.yaw - toes }] },
      going: { ...going, feet: [wider(p, wide), wider(q, wide)] },
    };
  }

  /** Nothing is being played: how they carry the racket, and what they do with their hands meanwhile. `may`: there is nothing else to do. */
  private idles(c: Cue, may: boolean, real: number): void {
    const calm = c.relaxed ? 1 : (c.carry ?? 0);
    const chance = (what: string): number => chanceOf(this.seat, this.breaks, what);
    if (calm <= 0) {
      this.carries = null;
      this.held = 0;
    } else if (!this.carries && may) {
      this.breaks++;
      this.lost = c.mood < 0;
      // Not always the same, and whoever is tired or has just lost a point lets it hang.
      this.carries = c.relaxed || chance('carries') < (this.lost ? 0.45 : 0.85) * (1 - 0.7 * this.tired) ? this.manner.carries : 'hangs';
      this.rests = 0.4 + chance('first') + (chance('often') < OFTEN ? 0 : 20);
    }
    if (this.carries && this.carries !== 'hangs') this.held = c.relaxed ? 1 : Math.min(1, this.held + real / HOLDS);
    if (may) this.rests -= real;
    // With the net or a wall right beside them nobody swings a racket through the air.
    const room = Math.min(Math.abs(c.z), Math.abs(HALF_LENGTH - Math.abs(c.z)), Math.abs(HALF_WIDTH - Math.abs(c.x))) > SWISHES;
    if (this.rests <= 0 && !this.act && may) {
      this.act = { what: habitFor(this.manner, this.lost, this.tired, room, chance(`what${this.clock.toFixed(1)}`)), u: 0 };
      this.rests = ACTS[this.act.what].long + mix(...PAUSE, chance('next'));
    }
    if (this.act) this.act.u += real;
    // They stop as soon as there is something else to do.
    const goes = this.act !== null && this.act.u < ACTS[this.act.what].long - HANDS && may && (room || this.act.what !== 'swish');
    this.acting = clamp(this.acting + ((goes ? 1 : -1) * real) / HANDS, 0, 1);
    if (this.acting <= 0) this.act = null;
  }

  /** The sides for a movement with this name. One that wasn't there in the picture before may still choose them. */
  sidesOf(name: string): Sides {
    const sides = this.sides[0].get(name) ?? { r: null, d: null, l: null, most: 0 };
    this.sides[1].set(name, sides);
    sides.most = SWITCHES * this.dt;
    return sides;
  }

  /** Steps and turns follow from how the body moves. `dt` in film time, `real` on the clock. */
  advance(c: Cue, dt: number, real: number): void {
    const v = Math.hypot(c.vx, c.vz);
    this.dt = dt;
    this.at = c.t;
    this.sides = [this.fresh ? new Map() : this.sides[1], new Map()];
    this.winded = clamp((this.winded + (v > 2 ? (v * dt) / BREATH.metres : 0)) * Math.exp(-dt / BREATH.seconds), 0, 1);
    const tired = looksTired(c.fatigue ?? 0, this.winded);
    this.tired = this.fresh ? tired : this.tired + (tired - this.tired) * (1 - Math.exp(-1.5 * real));
    this.breath += real * mix(2.1, 4.6, this.tired);
    const serves = c.swings.some((s) => s.kind === 'serve' && c.t < s.t) ? 1 : 0;
    this.serves = this.fresh ? serves : this.serves + clamp(serves - this.serves, -4 * dt, 4 * dt);
    this.beyond = clamp((this.fresh ? (c.out ? 1 : 0) : this.beyond) + (c.out ? dt : -dt) / CROSSES, 0, 1);
    const slump = smooth((c.t - c.endAt) / 0.5) * Math.max(0, -c.mood);
    this.slump = this.fresh ? slump : Math.max(slump, this.slump - STRAIGHTENS * dt);
    this.pace = this.fresh ? v : this.pace + (v - this.pace) * (1 - Math.exp(-NOTICES * dt));
    if (dt > 1e-5) {
      const soon = 1 - Math.exp(-11 * dt);
      for (const k of ['x', 'z'] as const) {
        const now = k === 'x' ? c.vx : c.vz;
        this.push[k] += ((this.fresh ? 0 : clamp((now - this.went[k]) / dt, -HARD, HARD)) - this.push[k]) * (this.fresh ? 1 : soon);
        this.went[k] = now;
      }
    }
    const swing = c.swings.find((s) => c.t > (s.from ?? -Infinity) && (s.take === undefined || c.skill <= 0 ? c.t > s.t - (AWAY.has(s.kind) ? 0.75 : SQUARE) && c.t < s.t + (s.dive || s.falls ? DOWN_FOR : s.kind === 'tap' ? TAP_HOLDS : 0.35)
      : muchOf(c.t - s.t, s.since ?? 9, s.calmly) > 0 && c.t < s.t + LASTS - 0.2));
    const racket = this.left ? 1 : -1;
    const base = baseYaw(this.seat);
    const to = (p: P2): number => wrap(Math.atan2(p.x - c.x, p.z - c.z) - base);
    const far = Math.hypot(c.ball.x - c.x, c.ball.z - c.z);
    const ball = to(c.ball);
    this.ahead = far > CLOSE && Math.abs(ball) < (this.ahead ? 1.4 : 1.1);
    const five = c.five && c.t > (c.five.glad ?? c.five.from) && c.t < c.five.at + TOGETHER ? c.five : null;
    /** They face whoever they say sorry to. */
    const sorry = five?.sorry && c.t < five.sorry.to - TO_MATE ? five.sorry : null;
    /** Which way they run, and how fast. In a recording somebody turns before they are up to speed. */
    const soonTo = this.flowing > 0.5 && c.path ? c.path(SETS_OFF) : null;
    const [toX, toZ] = soonTo ? [(c.vx + soonTo.x / SETS_OFF) / 2, (c.vz + soonTo.z / SETS_OFF) / 2] : [c.vx, c.vz];
    const goes = Math.hypot(toX, toZ);
    /** Which way around they go, when it is not the short one. */
    let around = 0;
    /** On a run to where they had their back, over which shoulder: on the side where the run is going to take them, or they would be turned all the way around by the time they hit. */
    const on = (c.runs ?? 0) > 0.5 && c.path ? c.path(FURTHER) : null;
    const back = on && Math.hypot(on.x, on.z) > 1 ? Math.sign(wrap(Math.atan2(on.x, on.z) - base)) : 0;
    /** Whoever runs turns the hips that way, and looks over the shoulder. */
    const hips = (front: number): number => {
      const run = goes > 0.8 ? wrap(Math.atan2(toX, toZ) - base - front) : 0;
      const side = Math.abs(run) > 2.2 && around ? -around * Math.abs(run) : Math.abs(run) > 2.6 ? (Math.abs(this.turn) > 0.3 ? Math.sign(this.turn) : back || racket) * Math.abs(run) : run;
      // By the rules the legs turn further than the hips. In a recording everything turns, and nobody was recorded who ran fast sideways.
      const dashes = c.runs ?? 0;
      const most = mix(this.flowing > 0.5 ? mix(HIPS, ALONG, smooth((goes - 1.6) / 1.2)) : HIPS, Math.PI, dashes);
      return front + clamp(side, -most, most) * Math.max(dashes * smooth((goes - 0.5) / 0.7), clamp((goes - 0.8) / (this.flowing > 0.5 ? 1.8 : 2.4), 0, 1)) * (1 - SHUFFLES * (c.small ?? 0) * clamp((RUNNING - goes) / (RUNNING - STEPPING), 0, 1));
    };
    const away = swing !== undefined && AWAY.has(swing.kind);
    /** How far around from the net the ball is, counted from where it is at the hit. */
    const known = c.comes && c.comes.t >= c.t ? c.comes.around(c.t) : ball;
    const comes = known + wrap(ball - known);
    const high = away || five || c.strolls ? (this.back = null) : this.goesBack(c, () => hips(ball), swing?.yaw ?? 0);
    const along = high === null && swing && !away && !swing.trick && !swing.lunge && !swing.dive && swing.kind !== 'tap' ? this.goesAlong(swing, comes, swing.yaw ?? 0) : null;
    if (along === null && high === null) this.after = 0;
    this.aside = clamp(this.aside + (c.starts && !swing ? 1 : -dt / SERVES.goes), 0, 1);
    const serving = racket * SERVES.turned * smooth(this.aside);
    this.prepares(c, five !== null, dt);
    /** Around over the shoulder of the side where the ball is going to be. */
    const over = swing?.kind === 'bhboast' ? racket : -racket;
    if (away) this.want = over * Math.PI;
    else if (high !== null) this.want = high;
    else if (along !== null) this.want = along + serving;
    else if (swing) this.want = swing.yaw ?? 0;
    else if (sorry) this.want = clamp(to(c.them), -OPEN, OPEN);
    else if (five) {
      const way = v > 0.7 && c.t < five.at - 0.4 ? wrap(Math.atan2(c.vx, c.vz) - base) : five.turn;
      // Whoever still runs the other way when they know that they have won turns to their partner at once, and not all the way around.
      this.want = five.fist && Math.abs(wrap(way - five.turn)) > ELSEWHERE ? five.turn : way;
    }
    else if (c.does?.front !== undefined) this.want = c.does.front;
    else if (c.strolls) {
      // Nobody walks off before they have turned that way.
      const soon = this.flowing > 0.5 && c.path ? c.path(TURNS_FOR) : { x: c.vx * TURNS_FOR, z: c.vz * TURNS_FOR };
      if (Math.hypot(soon.x, soon.z) > 0.3 * TURNS_FOR) this.want = wrap(Math.atan2(soon.x, soon.z) - base);
    }
    else if (c.front !== undefined) this.want = c.front;
    // The wind-up of a serve turns them away from the net, so they don't face that first.
    else if (c.starts) this.want = serving;
    // They keep a ball that they may hit in front of them, also when it goes past them to the glass.
    else if (c.keen) {
      const now = wrap(this.turn);
      let by = wrap(ball - now);
      // One that is right behind them they look for on the side where it will come from.
      // In a sprint they turn to where they run, the short way: the long one took half a second in which they ran backwards.
      if (c.comes && Math.abs(ball) > BEHIND && Math.abs(comes) > BEHIND && Math.abs(now) < TURNED && !((c.runs ?? 0) > 0.5 && goes > SPRINTS)) {
        by = clamp(comes - now, -AROUND, AROUND);
        around = Math.sign(by);
      }
      if (far > CLOSE) this.want = hips(now + by);
    }
    // A ball that is for somebody else is no reason to turn away from the other pair.
    else this.want = hips(clamp(this.ahead ? ball : to(c.them), -OPEN, OPEN));
    const calm = c.strolls ? 1 : (c.carry ?? 0);
    if (Math.abs(wrap(this.turn)) < FACES_NET) this.net = this.turn - wrap(this.turn);
    /** Nothing is being played: they turn back the way they came. */
    const rests = !swing && along === null && high === null && !c.astride && (calm > 0 || c.starts || five !== null || c.does?.front !== undefined || this.serves > 0);
    // The short way around, or the way of the racket when both are as long.
    let turn = along !== null ? this.want - this.turn : wrap(this.want - this.turn);
    if (high !== null) {
      // In front of them along the net, and not around the back, or it would be half a turn for nothing.
      const far = high - wrap(this.turn);
      if (Math.abs(far) < AROUND_FRONT) turn = far;
    } else if (along === null && Math.abs(turn) > 2.9) turn = Math.abs(turn) * (away ? over : racket);
    if (back && along === null && high === null && Math.abs(turn) > 2.6 && Math.sign(turn) !== back) turn += back * 2 * Math.PI;
    if (around && Math.abs(turn) > 1.6 && Math.sign(turn) !== around) turn += around * 2 * Math.PI;
    if (rests) {
      if (c.starts && !c.strolls && c.does?.front === undefined) {
        // The wind-up goes on to the side of the racket after this.
        turn = wrap(this.want - this.turn);
        if (turn * racket > 0 && 2 * Math.PI - Math.abs(turn) < Math.min(AT_ONCE, Math.abs(turn) + WINDS_UP)) turn -= racket * 2 * Math.PI;
      } else turn = this.unwinds(this.want, c.shoulder ?? 0) - this.turn;
    }
    if (c.astride) {
      // It goes between their legs from the front to the back, or the other way around, and they don't turn until it has.
      const { way } = c.astride.legs;
      const square = wrap(Math.atan2(way.x, way.z) - base - this.turn);
      turn = mix(turn, Math.abs(square) > Math.PI / 2 ? wrap(square + Math.PI) : square, astride(c.astride.u));
    }
    const led = this.follows(c, dt, rests ? turn : null);
    // Whoever has just got up from the floor doesn't spin around, and neither does whoever stands wide after a ball between the legs.
    const spins = SPINS_AT * c.swings.reduce((k, s) => ((s.dive || s.falls) && c.t > s.t ? k * mix(RISES, 1, smooth((c.t - s.t - DOWN_FOR) / 0.6)) : s.kind === 'tweener' && c.t > s.t ? k * mix(TURNS_BACK.much, 1, smooth((c.t - s.t - TURNS_BACK.until) / 0.6)) : k), 1);
    this.spare = 0;
    if (this.fresh) this.turn = rests ? this.turn + turn : this.want;
    else if (led !== null) {
      const coils = high !== null && c.t + LAGS > this.back!.t + this.back!.coils;
      const quick = swing || coils ? 13 : high !== null ? SIDE_ON.quick : mix(SWAYED, 9, smooth((goes - 1.5) / 1.5));
      const easy = (high !== null && !coils) || (swing?.calmly && Math.abs(turn) < SIDE_ON.turns * (swing.t - c.t - READIES));
      const [most, soon] = [mix(easy ? SIDE_ON.turns : spins, STROLLS.turns, calm) * dt, mix(TURNS_IN, STROLLS.starts, calm) * dt * dt];
      const by = clamp((swing || coils ? 0 : led) + turn * (1 - Math.exp(-quick * dt)), -most, most);
      const was = clamp(this.turned, -most, most);
      this.turned = clamp(by, was - soon, was + soon);
      this.turn += this.turned;
      this.spare = turn;
    }
    else {
      const by = clamp(turn * (1 - Math.exp(-(swing ? 13 : 9) * dt)), -spins * dt, spins * dt);
      this.turn += by;
      this.legs -= by;
    }
    // Legs run forward. Whoever goes sideways or back slowly keeps them to the front, and makes small steps.
    const way = v > 0.3 ? wrap(Math.atan2(c.vx, c.vz) - base - this.turn) : 0;
    const aside = Math.abs(way);
    const side = aside > 2.5 && Math.abs(this.legs) > 0.2 ? Math.sign(this.legs) : Math.sign(way);
    const least = mix(0.9, 1.9, clamp((aside - 1.6) / 1.1, 0, 1));
    const legs = side * Math.min(aside, LEGS) * clamp((v - least) / 0.9, 0, 1);
    this.legs = led !== null ? this.legs * Math.exp(-11 * dt) : this.fresh ? legs : clamp(this.legs + clamp((legs - this.legs) * (1 - Math.exp(-11 * dt)), -SPINS_AT * dt, SPINS_AT * dt), -1.6, 1.6);
    this.course = v > 0.05 ? Math.cos(way - this.legs) : 1;
    const across = Math.sqrt(1 - this.course ** 2);
    const shorter = mix(this.course < 0 ? mix(1, BACK, clamp(-3 * this.course, 0, 1)) : 1, SHUFFLE, clamp((across - 0.5) * 2, 0, 1));
    this.stride = strideFor(v, c.strolls ?? false) * shorter;
    // On court the feet are never slow: at a low speed the steps get smaller.
    if (!c.strolls) this.stride = Math.min(this.stride, Math.max(0.2, v / LIVELY));
    this.phase += (v * dt) / this.stride;
    this.round += (v * dt) / this.stride;
    const gap = this.phase - this.round;
    this.round += (gap - Math.round(gap)) * (this.fresh ? 1 : 1 - Math.exp(-10 * dt));
    const eyes = sorry ? { ...c.them, y: 1.6 } : five ? five.mate : c.does?.eyes ? c.does.eyes : c.strolls ? { x: c.x + c.vx * 9, y: 1.2, z: c.z + c.vz * 9 } : swing || c.keen || this.ahead ? c.ball : { ...c.them, y: 1.3 };
    const off = Math.hypot(eyes.x - c.x, eyes.z - c.z);
    const look = wrap(to(eyes) - this.turn);
    // A neck turns from where the shoulders are.
    let mid = (this.left ? -1 : 1) * (this.last?.twist ?? 0);
    let past = wrap(look - mid);
    /** For a ball right behind them, over which shoulder they look: on the side where it will come from when they are going to hit it, and else the one they were looking over. */
    let shoulder = 0;
    if (Math.abs(past) > SIDES) {
      const way = eyes === c.ball && c.comes && c.comes.t > c.t ? comes - (along !== null && this.follow ? this.turn - this.follow.front : wrap(this.turn)) - mid : 0;
      shoulder = Math.abs(way) > SIDES ? Math.sign(way) : (Math.abs(look) > 2.9 && Math.sign(this.gaze - mid)) || Math.sign(look);
    }
    // Whoever turns around to serve looks over the shoulder that comes around first.
    if (c.starts && !c.strolls && !c.does?.eyes && Math.abs(past) > NECK && Math.abs(turn) > NECK / 2) shoulder = Math.sign(turn);
    // Nobody turns away from a ball so far that they can't see it: until the racket goes to it, the shoulders wait for it.
    const strained = swing && !away && eyes === c.ball && off >= 0.3 ? (shoulder ? shoulder * Math.PI : past) : 0;
    const waits = Math.sign(strained) * clamp(Math.abs(strained) - STRAINS.from, 0, STRAINS.most) * (1 - smooth((c.t - (swing?.t ?? 0) + STRAINS.until) / STRAINS.time));
    [this.shoulders, this.shouldering] = this.fresh ? [waits, 0] : springs(this.shoulders, this.shouldering, waits, 16, dt);
    mid += this.shoulders;
    past = wrap(look - mid);
    const seen = off < 0.3 ? 0 : mid + (shoulder ? shoulder * NECK : clamp(past, -NECK, NECK));
    const down = -Math.atan2(eyes.y - 1.5, Math.max(0.6, off));
    if (this.fresh) {
      [this.gaze, this.nod] = [seen, clamp(down, -0.75, 0.45)];
      this.heads.yaw = this.heads.pitch = 0;
    } else {
      const quick = eyes === c.ball ? 24 : 14;
      // The way the head has to go doesn't go around the back.
      const was = clamp(this.faced - this.turn - mid, -NECK, NECK) + mid + this.turn;
      [this.faced, this.heads.yaw] = springs(was, this.heads.yaw, this.turn + seen, quick, real);
      this.gaze = this.faced - this.turn;
      [this.nod, this.heads.pitch] = springs(this.nod, this.heads.pitch, clamp(down, -0.75, 0.45), quick, real);
    }
    this.faced = this.turn + this.gaze;
    const opened = opens(off < 0.3 ? 0 : shoulder ? shoulder * Math.PI : look);
    [this.open, this.opening] = this.fresh ? [opened, 0] : springs(this.open, this.opening, opened, 18, dt);
    // The eyes are where they want to be before the head is, and go on where the neck stops.
    const dart = this.fresh ? 1 : 1 - Math.exp(-40 * real);
    this.eyes.yaw += ((off < 0.3 ? 0 : clamp(look - this.gaze, -0.42, 0.42)) - this.eyes.yaw) * dart;
    this.eyes.pitch += (clamp(down - this.nod, -0.3, 0.3) - this.eyes.pitch) * dart;
    this.fresh = false;
    const much = c.grab?.much ?? 0;
    if (c.grab) {
      // A ball that comes by twice, before and after the glass: the arm goes from one place to the other.
      const k = this.stretch < 0.05 ? 1 : 1 - Math.exp(-14 * dt);
      const { at } = c.grab;
      this.to.x += (at.x - this.to.x) * k;
      this.to.y += (at.y - this.to.y) * k;
      this.to.z += (at.z - this.to.z) * k;
      if (this.stretch < 0.05) this.high = at.y;
      const y = HEAVY * dt;
      const e = Math.exp(-y);
      const [off, by] = [this.high - at.y, this.stretch < 0.05 ? 0 : this.highs];
      this.high = at.y + e * (off + (by + HEAVY * off) * dt);
      this.highs = e * (by - (by + HEAVY * off) * y);
    }
    // Not at once: the body goes up and down with it, and that takes a push.
    const reacts = 1 - Math.exp(-(much > this.stretch ? 24 : 9) * dt);
    this.tries += (much - this.tries) * reacts;
    this.stretch += (this.tries - this.stretch) * reacts;
    this.settle = Math.max(0, this.settle - real / 0.22);
    this.clock += real;
    this.idles(c, (c.idle ?? false) && !swing && !five, real);
    this.mien.advance(c, real, swing !== undefined);
  }
}

/** Radians a second: no head turns faster. */
const TWISTS = 12;
/** One picture of a spring that never goes too far, from `is` with speed `by` to `to`: where it is then, and how fast it goes. */
export function springs(is: number, by: number, to: number, quick: number, dt: number): [number, number] {
  if (dt <= 0) return [is, by];
  const [y, off] = [quick * dt, is - to];
  const e = Math.exp(-y);
  const next = to + e * (off + (by + quick * off) * dt);
  const most = TWISTS * dt;
  return Math.abs(next - is) > most ? [is + Math.sign(next - is) * most, Math.sign(next - is) * TWISTS] : [next, e * (by - (by + quick * off) * y)];
}

/** Seconds before the hit that a body starts to turn to the net. Until then it follows the ball, also around the back. */
const SQUARE = 0.42;
/** How far the shoulders are turned away from a ball behind them at the most, how far they turn after it, how fast they come back from there, and how many seconds before the hit they are. */
const BESIDE = 0.6;
const AROUND = 2.6;
const COMES_BACK = 6;
const SETTLED = 0.12;
/** How much further they are still turned `left` seconds before the hit. */
const comesBack = (after: number, left: number): number => Math.sign(after) * Math.min(Math.abs(after), COMES_BACK * Math.max(0, left - SETTLED));
/** From how far around from the net a ball is beside them, or further. */
const BESIDE_THEM = 1.5;
/** Seconds in which a stroke turns the shoulders away from the net for a high ball, and how much later than it wants to a body turns. */
const COILS = 0.32;
const LAGS = 0.075;
/**
 * How far from the net somebody is turned who goes back for a high ball, in radians: for fun, as a professional, and at the most, for whoever has to run for
 * it. From how many metres per second on they turn further, and in how many more they do so all the way. How soon and how fast they turn. And how far they
 * turn in all when they were turned to the other side, unless that was so far that it is nearer around the back.
 */
const SIDE_ON = { fun: 1.15, pro: 1.7, most: 2.5, slow: 2, faster: 2, quick: 9, turns: 7.5, all: 3.6, turned: 2.6 } as const;
/** Seconds after the other pair hit it in which nobody knows yet that it is a high one, and metres from the place where they hit it in which they are there. */
const SEES = 0.18;
const THERE = 0.35;
/** Seconds in which the racket goes up for it, long before the stroke. */
const SETS: Readonly<Record<Waits, number>> = { high: 0.3, fh: 0.36, bh: 0.36 };
/** How much later somebody does so who plays for fun. */
const NOTICES_LATER = 0.1;
/** For a ball that bounces first: at most so long before the hit, but always so long before it touches the glass. */
const LONGEST = 1.4;
const BEFORE_GLASS = 0.6;
/**
 * Whoever runs as hard as they can (`SPRINTS` in `flow.ts`). It starts when they go this fast now and will so many seconds `ahead`, in metres per second: a run after a smash or through the
 * gate (`dash`) when they have only just set off, as long as they are going to be fast enough. It stops when they are slower than `from`, now and then, or about to go as slowly as `brakes`: anybody
 * who goes slower than that jogs, or it looks like a sprint on the spot. `most`: how far the way may be from where they look, in radians. `takes`: seconds until all of it is there, `leans`: how far they lean forward, in radians, for which the people who were recorded at one pace had no reason.
 */
const SPRINT = { starts: { dash: [2, 3.3], other: [4, 4], most: 0.7 }, stops: { from: 3.1, brakes: 2.2, most: 1.1 }, ahead: 0.3, takes: 0.25, leans: 0.28 } as const;
/**
 * What professionals do between their strokes in a rally on television, and the people who were recorded don't, because they waited for a serve: see "How they wait in a rally" in
 * `docs/ARCHITECTURE.md`. They lean further forward by `leans` radians, also on the way, unless they are `bent` already (from there, and all the way so much later), and sit `back` for it: their
 * feet are so many metres further to the front for every radian of that, or they would fall over. Each foot stands further to its own side: `wide` metres at the net and `deep` as much at the back
 * (from there, and so many metres on), but only for whoever hardly moves: less from `slow` m/s on and nothing at `fast`, because nobody gets their weight over feet that far apart on the move.
 * And they stay low: the hips go up and down `bobs` as much around `low`, as a part of how high they are when they stand up.
 */
const RALLIES = { leans: 0.26, back: 0.27, bent: [0.4, 0.45], wide: 0.09, deep: 0.4, net: [4.5, 2], slow: 0.3, fast: 1.8, low: 0.93, bobs: 0.5 } as const;
/** And whoever stands up because their partner plays an overhead (`Cue.tall`): how high the hips are then, as a part of how high they are when they stand, how far they lean forward at most, in radians, and how far apart their feet are, in metres for legs of one metre. */
const STANDS_UP = { hip: 0.985, pitch: 0.1, apart: 0.4 } as const;
/** Seconds after which the way of a run says over which shoulder they turn to go there. */
const FURTHER = 0.7;
/** Radians: further than this somebody turns the other way around, behind the back. */
const AROUND_FRONT = 4;
/** This quickly somebody can still go on around before the hit, in radians a second. */
const IN_TIME = 8;
/**
 * And this quickly rather than turn with their back to the ball, which throws the head from one shoulder to the other. At `SPINS_AT` they are just round in time,
 * because they may turn until the hit itself. But no further than so many radians: the other way is a small turn then, without much of that.
 */
const AT_MOST = 13;
const LONG_WAY = 4.3;
/** And this quickly they turn there and back without a whirl. */
const CALMLY = 4;
/** From how far around somebody rather goes on than back. */
const TURNED = 1;
/** How far from the front a ball is right behind them. */
const BEHIND = 2.4;
/** Metres. A ball that is nearer has no direction to turn to. */
const CLOSE = 0.8;
/** How far a body turns from the net to a ball that is for somebody else, and to the other pair. */
const OPEN = 0.5;
/** Seconds that two partners stay with each other after their hands have met. */
export const TOGETHER = 0.4;
/** Seconds before their hands are down in which whoever said sorry turns to their partner. */
const TO_MATE = 0.3;
/** From how far aside, in radians, a way doesn't lead to their partner. */
const ELSEWHERE = 1.2;
/** How much less than that they turn for a few small steps. */
const SHUFFLES = 0.85;
/** Metres per second: as fast as anybody goes on small steps, and from where they still are in a run, also when their new place is near. */
const STEPPING = 2.6;
const RUNNING = 4;
/** How far the hips turn away from the ball in a sprint, how far a neck turns, and how fast a body can. */
const HIPS = 1.15;
/** The same for somebody who sprints as in a recording. */
const ALONG = 2.4;
/** Seconds ahead in which they look where they are going to run. */
const SETS_OFF = 0.35;
/** How far hips and legs turn away from the chest to run somewhere. */
const LEGS = 1.3;
export const NECK = 1.35;
/** How far a head turns on the shoulders before these come along, how far they do at the most, in radians, and when they go with the racket after all, in seconds before the hit. */
const STRAINS = { from: 1.15, most: 1.1, until: 0.36, time: 0.24 } as const;
/** From how far around a ball is right behind the shoulders. */
const SIDES = 2.6;
/** How far the chest opens up to what somebody looks at, for a head that is turned so far: that is how people look over their shoulder. */
const opens = (head: number): number => clamp(head * 0.35, -0.45, 0.45) + Math.sign(head) * clamp((Math.abs(head) - NECK) * 0.8, 0, 0.44);
const SPINS_AT = 11;
/** From this speed on a run of their own to a ball is a sprint, in metres per second. */
const SPRINTS = 3.5;
/** How much of that is left right after a dive. */
const RISES = 0.35;
/** Whoever ran out for a ball and is there early turns to it more calmly, for as long as that leaves them so many seconds before the hit. */
const READIES = 0.3;
/** And how quickly they are at that speed in a rally, per second per second. */
const TURNS_IN = 170;

/** Seconds in which the racket goes from beside the leg to where they carry it. */
const HOLDS = 0.9;
/** How fast somebody turns around when nothing is being played, in radians per second, and how quickly they are at that speed, per second per second. */
const STROLLS = { turns: 4.5, starts: 22 } as const;
/** And how many seconds before they go somewhere else. */
const TURNS_FOR = 0.55;
/** Somebody who is turned less than this faces the net. */
const FACES_NET = 1.05;
/** When they choose which way around to turn, every radian beyond half a circle from the net counts for so much of a radian to turn now, and the other shoulder than they would rather use for so many. */
const WOUND = 0.5;
const RATHER = 1;
/** Nobody turns further than this in one go: the other way around is always shorter than half a circle. */
const AT_ONCE = 3.7;
/** About how far that turns them, in radians. */
const WINDS_UP = 1.3;
/** How far from the net somebody is turned who is about to serve, to the side of the racket, and the seconds in which the stroke takes over from that. */
const SERVES = { turned: 0.7, goes: 0.3 } as const;
/** Seconds in which somebody joins in with a recording, or leaves it. */
const JOINS = 0.35;
/** How fast they turn to where they want to look, on top of how the recording turns. */
const SWAYED = 3.5;
/** The same for hips that go down or up for a ball that comes by, all the way as in a spring that never goes too far. */
const HEAVY = 11;
/** Seconds after the hit of the other pair in which a split step is the highest, and from how much of a professional on somebody makes a real one. */
export const SPLIT_TOP = 0.07;
/** And when they begin with it. */
export const SPLIT_FROM = -0.28;
const SPLITS = 0.35;
/** How people wait for the ball: whoever plays for fun, whoever plays well, and anybody between two points. */
const HABITS = { fun: { hip: 0.98, pitch: 0.24, wide: 0.42 }, pro: { hip: 0.94, pitch: 0.42, wide: 0.62 }, calm: { hip: 1, pitch: 0.03, wide: 0.26 } } as const;
const habitOf = (skill: number, calm: number, { waits }: Manner, tired: number): Habit => {
  const of = (k: keyof Habit, weary: number): number => mix(mix(HABITS.fun[k], HABITS.pro[k], skill) + waits[k] + weary * tired, HABITS.calm[k], calm);
  // Tired legs don't go down that far, and the back does it instead.
  return { hip: of('hip', 0.025), pitch: of('pitch', 0.06), wide: of('wide', -0.05) };
};

/** Metres covered by a left and a right step at speed v. On the way to a ball they are shorter and quicker than those of somebody who goes for a walk. */
export const strideFor = (v: number, strolls = false): number => (strolls ? 0.75 + 0.5 * v : 0.72 + 0.4 * v);
/** Steps to the side and backwards are this much shorter. Longer ones to the side would cross. */
const SHUFFLE = 0.48;
const BACK = 0.65;
/** The least that somebody steps on court, in left and right steps a second. */
const LIVELY = 1.8;
/** Nobody can speed up or brake harder than this, in metres per second per second. */
const HARD = 9;
/** How soon the arms change over from carrying the racket to a run, and back: the higher, the sooner. */
const NOTICES = 9;
/** Radians a second: how fast a hand that goes from one side of the chest to the other changes its mind about which way around. */
const SWITCHES = 8;
/** How fast somebody who has lost a point straightens up again at most, in parts a second. */
const STRAIGHTENS = 2.5;
/** So many seconds after somebody went through the gate, their hands have changed over to the other side of the fence. */
const CROSSES = 0.35;

/** Metres between the racket and a ball that somebody doesn't get. */
export const SHORT = 0.25;

/** The ones for which they bend over the net. */
export const OVER: ReadonlySet<SwingKind> = new Set<SwingKind>(['hook', 'bhhook']);
export const ABOVE: ReadonlySet<SwingKind> = new Set<SwingKind>(['overhead', 'kick', 'bandeja', 'vibora', 'rulo']);
