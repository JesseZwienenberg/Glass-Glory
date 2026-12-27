/** Turns what the film says into bodies: running, split step, swings, looking at the ball. */
import * as THREE from 'three';
import { Kind, type Contact } from '../sim/contact.ts';
import type { Shot } from '../sim/types.ts';
import type { Trick } from '../match/tricks.ts';
import { B, type Dims, type Figure } from './figure.ts';
import { baseYaw, looks, smooth, wrap, type P2, type P3 } from './space.ts';

export type SwingKind = 'fh' | 'bh' | 'lob' | 'bhlob' | 'dig' | 'bhdig' | 'vol' | 'bhvol' | 'bandeja' | 'vibora' | 'overhead' | 'serve' | 'boast' | 'under' | 'tweener' | 'back';
type N3 = [number, number, number];
/** Hands in metres for a 1.8 m player (x = left, y = up, z = forward). */
export interface Key {
  u: number; r: N3; d: N3; l: N3; twist: number; pitch: number; low: number;
  /** For tricks: how high the leg on the racket side is lifted (0 to 1), and how much wider the feet are, in metres. */
  kick?: number; wide?: number;
}

const READY: Omit<Key, 'u'> = { r: [-0.13, 1.08, 0.4], d: [0.42, 0.8, 0.42], l: [0.12, 1.12, 0.43], twist: 0, pitch: 0.2, low: 0.12 };

const RELAXED: typeof READY = { r: [-0.3, 0.92, 0.3], d: [-0.42, 0.8, 0.3], l: [0.24, 0.9, 0.2], twist: 0, pitch: 0.06, low: 0.04 };
/** Between two points: the racket hangs beside the leg. */
const CARRY: typeof READY = { r: [-0.31, 0.88, 0.1], d: [-0.16, -0.8, 0.55], l: [0.3, 0.88, 0.08], twist: 0, pitch: 0.04, low: 0.02 };
/** The racket goes up to the people. */
const RAISED: typeof READY = { r: [-0.36, 1.78, 0.14], d: [-0.12, 1, 0.12], l: [0.28, 0.9, 0.1], twist: 0, pitch: -0.05, low: 0.01 };
/** Beaten. */
const SLUMP: typeof READY = { r: [-0.26, 0.82, 0.16], d: [-0.1, -0.9, 0.35], l: [0.2, 0.95, 0.06], twist: 0, pitch: 0.34, low: 0.03 };

const SWINGS: Record<SwingKind, { prep: Key[]; hit: Omit<Key, 'u' | 'r'>; after: Key[] }> = {
  fh: {
    prep: [{ u: -0.42, r: [-0.55, 1.2, -0.28], d: [-0.35, 0.75, -0.55], l: [0.02, 1.15, 0.5], twist: -1.0, pitch: 0.12, low: 0.14 }],
    hit: { d: [-0.8, -0.05, 0.55], l: [0.3, 1.1, 0.25], twist: -0.1, pitch: 0.16, low: 0.16 },
    after: [{ u: 0.2, r: [0.22, 1.42, 0.36], d: [0.75, 0.6, -0.2], l: [0.4, 1.15, 0.05], twist: 0.75, pitch: 0.1, low: 0.08 }],
  },
  bh: {
    prep: [{ u: -0.42, r: [0.42, 1.15, -0.1], d: [0.5, 0.7, -0.5], l: [0.45, 1.25, -0.05], twist: 1.1, pitch: 0.14, low: 0.14 }],
    hit: { d: [0.8, -0.02, 0.55], l: [0.35, 1.0, -0.2], twist: 0.35, pitch: 0.16, low: 0.16 },
    after: [{ u: 0.2, r: [-0.6, 1.4, 0.35], d: [-0.7, 0.7, 0.1], l: [0.45, 1.05, -0.3], twist: -0.35, pitch: 0.08, low: 0.08 }],
  },
  lob: {
    prep: [{ u: -0.42, r: [-0.5, 0.95, -0.3], d: [-0.3, -0.1, -0.8], l: [0.1, 1.1, 0.45], twist: -0.9, pitch: 0.22, low: 0.22 }],
    hit: { d: [-0.75, -0.35, 0.55], l: [0.3, 1.0, 0.25], twist: -0.1, pitch: 0.22, low: 0.24 },
    after: [{ u: 0.26, r: [-0.05, 1.75, 0.45], d: [0.15, 1, 0.05], l: [0.35, 1.05, 0.2], twist: 0.45, pitch: 0.02, low: 0.04 }],
  },
  bhlob: {
    prep: [{ u: -0.42, r: [0.42, 0.95, -0.15], d: [0.4, -0.05, -0.75], l: [0.48, 1.1, -0.1], twist: 1.1, pitch: 0.24, low: 0.24 }],
    hit: { d: [0.78, -0.35, 0.5], l: [0.42, 0.95, -0.2], twist: 0.35, pitch: 0.24, low: 0.26 },
    after: [{ u: 0.28, r: [-0.3, 1.72, 0.45], d: [-0.2, 1, 0.1], l: [0.45, 1.0, -0.25], twist: -0.3, pitch: 0.02, low: 0.05 }],
  },
  dig: {
    prep: [{ u: -0.36, r: [-0.55, 0.85, -0.1], d: [-0.6, -0.2, -0.5], l: [0.25, 1.1, 0.35], twist: -0.7, pitch: 0.35, low: 0.26 }],
    hit: { d: [-0.8, -0.35, 0.45], l: [0.5, 1.1, -0.1], twist: -0.35, pitch: 0.42, low: 0.32 },
    after: [{ u: 0.24, r: [-0.15, 1.45, 0.5], d: [0.1, 0.95, 0.2], l: [0.45, 1.0, 0.1], twist: 0.3, pitch: 0.2, low: 0.16 }],
  },
  bhdig: {
    prep: [{ u: -0.36, r: [0.4, 0.9, 0.0], d: [0.7, -0.2, -0.4], l: [0.4, 1.1, -0.2], twist: 0.9, pitch: 0.35, low: 0.26 }],
    hit: { d: [0.82, -0.3, 0.4], l: [0.1, 1.05, -0.45], twist: 0.6, pitch: 0.42, low: 0.32 },
    after: [{ u: 0.24, r: [-0.2, 1.5, 0.5], d: [-0.1, 0.95, 0.2], l: [0.4, 0.95, -0.3], twist: -0.1, pitch: 0.2, low: 0.16 }],
  },
  overhead: {
    prep: [
      { u: -0.62, r: [-0.42, 1.45, -0.12], d: [-0.15, 0.95, -0.1], l: [0.12, 1.7, 0.4], twist: -1.15, pitch: -0.04, low: 0.12 },
      { u: -0.27, r: [-0.4, 1.68, -0.22], d: [0.3, 0.35, -0.85], l: [0.16, 2.02, 0.36], twist: -1.25, pitch: -0.14, low: 0.1 },
    ],
    hit: { d: [-0.16, 0.95, 0.22], l: [0.3, 1.25, 0.25], twist: -0.1, pitch: 0.1, low: 0 },
    after: [{ u: 0.2, r: [0.28, 1.0, 0.45], d: [0.5, -0.55, 0.35], l: [0.38, 1.0, 0.0], twist: 0.75, pitch: 0.32, low: 0.1 }],
  },
  vol: {
    prep: [{ u: -0.28, r: [-0.44, 1.34, 0.18], d: [-0.35, 0.9, 0.0], l: [0.08, 1.25, 0.45], twist: -0.6, pitch: 0.12, low: 0.14 }],
    hit: { d: [-0.62, 0.55, 0.4], l: [0.26, 1.15, 0.35], twist: -0.12, pitch: 0.18, low: 0.16 },
    after: [{ u: 0.16, r: [-0.12, 1.12, 0.6], d: [-0.15, 0.7, 0.6], l: [0.3, 1.1, 0.3], twist: 0.2, pitch: 0.18, low: 0.14 }],
  },
  bhvol: {
    prep: [{ u: -0.28, r: [0.36, 1.34, 0.18], d: [0.4, 0.9, 0.0], l: [0.4, 1.36, 0.12], twist: 0.65, pitch: 0.12, low: 0.14 }],
    hit: { d: [0.62, 0.55, 0.4], l: [0.44, 1.1, -0.12], twist: 0.25, pitch: 0.18, low: 0.16 },
    after: [{ u: 0.16, r: [0.02, 1.1, 0.6], d: [0.1, 0.7, 0.6], l: [0.46, 1.05, -0.18], twist: -0.05, pitch: 0.18, low: 0.14 }],
  },
  bandeja: {
    prep: [
      { u: -0.6, r: [-0.42, 1.42, -0.1], d: [-0.2, 0.95, -0.1], l: [0.12, 1.68, 0.4], twist: -1.1, pitch: -0.02, low: 0.12 },
      { u: -0.24, r: [-0.52, 1.6, -0.2], d: [-0.1, 0.85, -0.45], l: [0.16, 1.95, 0.36], twist: -1.2, pitch: -0.08, low: 0.12 },
    ],
    hit: { d: [-0.42, 0.85, 0.28], l: [0.32, 1.3, 0.2], twist: -0.35, pitch: 0.06, low: 0.06 },
    after: [{ u: 0.26, r: [0.34, 1.3, 0.42], d: [0.8, 0.25, 0.3], l: [0.4, 1.0, 0.0], twist: 0.55, pitch: 0.14, low: 0.1 }],
  },
  vibora: {
    prep: [
      { u: -0.62, r: [-0.46, 1.4, -0.16], d: [-0.25, 0.95, -0.15], l: [0.1, 1.66, 0.42], twist: -1.3, pitch: -0.02, low: 0.14 },
      { u: -0.24, r: [-0.6, 1.55, -0.24], d: [-0.3, 0.6, -0.7], l: [0.14, 1.9, 0.38], twist: -1.45, pitch: -0.08, low: 0.14 },
    ],
    hit: { d: [-0.68, 0.62, 0.25], l: [0.34, 1.2, 0.15], twist: -0.45, pitch: 0.12, low: 0.08 },
    after: [{ u: 0.2, r: [0.38, 1.0, 0.3], d: [0.7, -0.3, -0.2], l: [0.4, 0.95, -0.1], twist: 0.95, pitch: 0.24, low: 0.12 }],
  },
  boast: {
    prep: [{ u: -0.36, r: [-0.55, 0.9, -0.1], d: [-0.5, -0.1, -0.6], l: [0.25, 1.1, 0.35], twist: -0.7, pitch: 0.28, low: 0.24 }],
    hit: { d: [-0.8, -0.3, 0.45], l: [0.5, 1.1, -0.1], twist: -0.3, pitch: 0.32, low: 0.28 },
    after: [{ u: 0.26, r: [-0.1, 1.6, 0.5], d: [0.1, 0.95, 0.2], l: [0.45, 1.0, 0.1], twist: 0.35, pitch: 0.1, low: 0.12 }],
  },
  // Under the lifted leg: around it from the outside, bent over deep.
  under: {
    prep: [
      { u: -0.44, r: [-0.6, 1.0, 0.1], d: [-0.6, -0.1, 0.5], l: [0.5, 1.2, 0.15], twist: -0.5, pitch: 0.35, low: 0.1, kick: 0.25 },
      { u: -0.14, r: [-0.5, 0.72, 0.02], d: [-0.2, -0.8, 0.3], l: [0.62, 1.25, 0.0], twist: -0.35, pitch: 0.7, low: 0.12, kick: 1 },
    ],
    hit: { d: [0.8, -0.42, 0.35], l: [0.66, 1.3, -0.1], twist: -0.2, pitch: 0.85, low: 0.14, kick: 1 },
    after: [{ u: 0.16, r: [-0.2, 0.75, 0.5], d: [0.75, 0.1, 0.6], l: [0.6, 1.2, 0.0], twist: 0.1, pitch: 0.55, low: 0.12, kick: 0.8 }],
  },
  // Back to the net: down in front of the body and out between the legs.
  tweener: {
    prep: [
      { u: -0.46, r: [-0.4, 1.3, 0.3], d: [-0.3, 0.9, 0.2], l: [0.45, 1.15, 0.3], twist: -0.35, pitch: 0.1, low: 0.06 },
      { u: -0.17, r: [-0.14, 1.12, 0.52], d: [-0.05, -0.1, 0.95], l: [0.55, 1.2, 0.15], twist: -0.1, pitch: 0.3, low: 0.1, wide: 0.14 },
    ],
    hit: { d: [0.05, -0.93, -0.36], l: [0.62, 1.15, 0.1], twist: 0, pitch: 0.45, low: 0.12, wide: 0.2 },
    after: [{ u: 0.13, r: [0.02, 0.86, 0.02], d: [0.05, -0.5, -0.86], l: [0.6, 1.1, 0.2], twist: 0.05, pitch: 0.6, low: 0.16, wide: 0.2 }],
  },
  // On the wrong side, so the arm goes around the back instead of across the body.
  back: {
    prep: [
      { u: -0.42, r: [-0.52, 1.15, -0.05], d: [-0.6, 0.3, -0.5], l: [0.3, 1.25, 0.4], twist: -0.5, pitch: 0.08, low: 0.1 },
      { u: -0.13, r: [-0.36, 0.95, -0.36], d: [0.1, -0.35, -0.9], l: [0.35, 1.3, 0.42], twist: -0.75, pitch: 0.06, low: 0.12 },
    ],
    hit: { d: [0.94, 0.06, 0.3], l: [0.2, 1.4, 0.5], twist: -0.7, pitch: 0.08, low: 0.12 },
    after: [{ u: 0.15, r: [0.12, 0.98, -0.3], d: [0.7, 0.2, 0.7], l: [0.25, 1.35, 0.45], twist: -0.35, pitch: 0.1, low: 0.1 }],
  },
  serve: {
    prep: [{ u: -0.5, r: [-0.45, 0.98, -0.42], d: [-0.2, -0.2, -0.9], l: [-0.25, 1.05, 0.42], twist: -0.85, pitch: 0.16, low: 0.08 }],
    hit: { d: [-0.82, -0.1, 0.5], l: [0.2, 1.05, 0.3], twist: -0.1, pitch: 0.16, low: 0.12 },
    after: [{ u: 0.24, r: [0.12, 1.45, 0.45], d: [0.5, 0.8, 0.1], l: [0.4, 1.1, 0.1], twist: 0.6, pitch: 0.08, low: 0.06 }],
  },
};

export interface Swing {
  /** Film time of contact. */
  t: number;
  kind: SwingKind;
  at: P3;
  trick?: Trick | null;
  /** Which way along the scene's x axis the ball goes: a player who plays without looking looks the other way. */
  goes?: number;
}

/** The swing that goes with a shot, from the ball it is played on. */
export function swingOf(shot: Shot, c: Contact, trick: Trick | null = null): SwingKind {
  if (trick === 'under' || trick === 'tweener' || trick === 'back') return trick;
  switch (shot) {
    case 'serve': return 'serve';
    case 'smash': case 'kick': return 'overhead';
    case 'bandeja': return 'bandeja';
    case 'vibora': case 'rulo': return 'vibora';
    case 'boast': return 'boast';
    case 'lob': return c.kind === Kind.Overhead ? 'bandeja' : c.forehand ? 'lob' : 'bhlob';
    case 'volley': case 'block': case 'drop':
      return c.kind === Kind.Volley ? (c.forehand ? 'vol' : 'bhvol') : c.forehand ? 'fh' : 'bh';
    default: return c.z < 0.42 ? (c.forehand ? 'dig' : 'bhdig') : c.forehand ? 'fh' : 'bh';
  }
}

/** Where the ball sits relative to the body at contact, in body axes (x = left, z = forward). */
const OFFSET: Record<SwingKind, P2> = {
  fh: { x: -0.72, z: 0.32 },
  lob: { x: -0.68, z: 0.36 },
  dig: { x: -0.85, z: 0.38 },
  bh: { x: 0.62, z: 0.36 },
  bhlob: { x: 0.62, z: 0.4 },
  bhdig: { x: 0.78, z: 0.4 },
  vol: { x: -0.58, z: 0.5 },
  bhvol: { x: 0.52, z: 0.52 },
  bandeja: { x: -0.44, z: 0.28 },
  vibora: { x: -0.58, z: 0.2 },
  overhead: { x: -0.24, z: 0.24 },
  serve: { x: -0.6, z: 0.36 },
  boast: { x: -0.72, z: 0.42 },
  under: { x: -0.1, z: 0.2 },
  tweener: { x: 0, z: -0.06 },
  back: { x: 0.44, z: -0.12 },
};
/** Played with the back to the net. */
const AWAY: ReadonlySet<SwingKind> = new Set<SwingKind>(['boast', 'tweener']);

/** Where a body stands so that this swing meets the ball. */
export function stanceFor(seat: number, left: boolean, s: Swing): P2 {
  const o = OFFSET[s.kind];
  const dir = looks(seat) * (AWAY.has(s.kind) ? -1 : 1);
  return { x: s.at.x - dir * o.x * (left ? -1 : 1), z: s.at.z - dir * o.z };
}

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
  /** Moments when the other pair hits: time for a split step. */
  splits: readonly number[];
  /** From `endAt` on: +1 shows the racket to the people, -1 slumps. */
  mood: number;
  endAt: number;
  ball: P3;
  /** They may well hit the ball that is in the air, so they turn to it. Everybody else looks over at the other pair. */
  keen: boolean;
  /** The middle of the other pair. */
  them: P2;
  /** The high five after a point that they won: from when, when and where the hands meet, which way they turn for it, and the eyes of their partner. */
  five?: { from: number; at: number; hands: P3; turn: number; mate: P3 } | null;
  /** A ball that comes by and that somebody else will play, or nobody: where it is nearest, and from 0 to 1 how much they try for it. */
  grab?: { at: P3; much: number } | null;
  /** They walk from one place to another between two points: then they look where they go. */
  strolls?: boolean;
  /** From 0 to 1: the racket hangs down along the leg. */
  carry?: number;
  /** Racket low and to the side, so the face shows. */
  relaxed: boolean;
  /** Which way the body is turned, whatever it looks at. */
  front?: number;
}

/** What a body remembers from one frame to the next. */
export class Puppet {
  readonly seat: number;
  readonly left: boolean;
  phase = 0;
  turn = 0;
  /** Where the body wants to turn to, and where the head looks, both seen from what is under it. */
  private want = 0;
  gaze = 0;
  /** How far the head is bent, down is more. */
  nod = 0;
  /** They can see the ball without turning around. */
  private ahead = true;
  /** How far the racket is stretched out for a ball that comes by, and to where. */
  stretch = 0;
  readonly to: P3 = { x: 0, y: 1, z: 0 };
  /** Swing the pose was heading for, so a change of plan blends instead of jumping. */
  heading = '';
  from: Key | null = null;
  settle = 0;
  last: Key | null = null;
  clock = 0;

  constructor(seat: number, left: boolean) {
    this.seat = seat;
    this.left = left;
  }

  /** Forgets everything: after a cut to another moment. */
  reset(): void {
    this.turn = 0;
    this.heading = '';
    this.from = null;
    this.last = null;
    this.settle = 0;
    this.want = 0;
    this.stretch = 0;
    this.fresh = true;
  }
  private fresh = true;

  /** Steps and turns follow from how the body moves. `dt` in film time, `real` on the clock. */
  advance(c: Cue, dt: number, real: number): void {
    const v = Math.hypot(c.vx, c.vz);
    this.phase += (v * dt) / strideFor(v);
    const swing = c.swings.find((s) => c.t > s.t - (AWAY.has(s.kind) ? 0.75 : SQUARE) && c.t < s.t + 0.35);
    const racket = this.left ? 1 : -1;
    const base = baseYaw(this.seat);
    const to = (p: P2): number => wrap(Math.atan2(p.x - c.x, p.z - c.z) - base);
    const far = Math.hypot(c.ball.x - c.x, c.ball.z - c.z);
    const ball = to(c.ball);
    this.ahead = far > CLOSE && Math.abs(ball) < (this.ahead ? 1.4 : 1.1);
    const five = c.five && c.t > c.five.from && c.t < c.five.at + TOGETHER ? c.five : null;
    /** Whoever runs turns the hips that way, and looks over the shoulder. */
    const hips = (front: number): number => {
      const run = v > 0.8 ? wrap(Math.atan2(c.vx, c.vz) - base - front) : 0;
      const side = Math.abs(run) > 2.6 ? (Math.abs(this.turn) > 0.3 ? Math.sign(this.turn) : racket) * Math.abs(run) : run;
      return front + clamp(side, -HIPS, HIPS) * clamp((v - 0.8) / 2.4, 0, 1);
    };
    const away = swing !== undefined && AWAY.has(swing.kind);
    if (away) this.want = -racket * Math.PI;
    else if (swing) this.want = 0;
    else if (five) this.want = v > 0.7 && c.t < five.at - 0.4 ? wrap(Math.atan2(c.vx, c.vz) - base) : five.turn;
    else if (c.strolls) this.want = v > 0.3 ? wrap(Math.atan2(c.vx, c.vz) - base) : this.want;
    else if (c.front !== undefined) this.want = c.front;
    // They keep a ball that they may hit in front of them, also when it goes past them to the glass.
    else if (c.keen) this.want = far > CLOSE ? hips(ball) : this.want;
    // A ball that is for somebody else is no reason to turn away from the other pair.
    else this.want = hips(clamp(this.ahead ? ball : to(c.them), -OPEN, OPEN));
    // The short way around, or the way of the racket when both are as long.
    let turn = wrap(this.want - this.turn);
    if (Math.abs(turn) > 2.9) turn = Math.abs(turn) * (away ? -racket : racket);
    if (this.fresh) this.turn = this.want;
    else this.turn += clamp(turn * (1 - Math.exp(-(swing ? 13 : 9) * dt)), -SPINS_AT * dt, SPINS_AT * dt);
    const eyes = five ? five.mate : c.strolls ? { x: c.x + c.vx * 9, y: 1.2, z: c.z + c.vz * 9 } : swing || c.keen || this.ahead ? c.ball : { ...c.them, y: 1.3 };
    const off = Math.hypot(eyes.x - c.x, eyes.z - c.z);
    const look = wrap(to(eyes) - this.turn);
    // A ball right behind them: they keep looking over the shoulder they were looking over.
    const seen = off < 0.3 ? 0 : clamp(Math.abs(look) > 2.6 ? Math.sign(this.gaze || look) * NECK : look, -NECK, NECK);
    const quick = this.fresh ? 1 : 1 - Math.exp(-(eyes === c.ball ? 16 : 9) * real);
    this.gaze += (seen - this.gaze) * quick;
    this.nod += (clamp(-Math.atan2(eyes.y - 1.5, Math.max(0.6, off)), -0.75, 0.45) - this.nod) * quick;
    this.fresh = false;
    const much = c.grab?.much ?? 0;
    if (c.grab) Object.assign(this.to, c.grab.at);
    this.stretch += (much - this.stretch) * (1 - Math.exp(-(much > this.stretch ? 16 : 6) * dt));
    this.settle = Math.max(0, this.settle - real / 0.22);
    this.clock += real;
  }
}

/** Seconds before the hit that a body starts to turn to the net. Until then it follows the ball, also around the back. */
const SQUARE = 0.42;
/** Metres. A ball that is nearer has no direction to turn to. */
const CLOSE = 0.8;
/** How far a body turns from the net to a ball that is for somebody else, and to the other pair. */
const OPEN = 0.5;
/** Seconds that two partners stay with each other after their hands have met. */
const TOGETHER = 0.5;
/** How far the hips turn away from the ball in a sprint, how far a neck turns, and how fast a body can. */
const HIPS = 1.15;
const NECK = 1.35;
const SPINS_AT = 11;

/** The full turn before a stroke: how long before the ball it starts, and how long it takes. */
const SPIN = { from: 1.02, time: 0.62 };

/** Metres covered by one full cycle (two steps) at speed v. */
const strideFor = (v: number): number => 0.75 + 0.3 * v;

/** Metres between the racket and a ball that somebody doesn't get. */
const SHORT = 0.25;

const ABOVE: ReadonlySet<SwingKind> = new Set<SwingKind>(['overhead', 'bandeja', 'vibora']);
const V = (): THREE.Vector3 => new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
const tmp = { a: V(), b: V(), c: V(), x: V(), y: V(), z: V(), m: new THREE.Matrix4() };

function orient(m: THREE.Matrix4, origin: THREE.Vector3, up: THREE.Vector3, front: THREE.Vector3): void {
  const { x, y, z } = tmp;
  y.copy(up).normalize();
  x.crossVectors(y, front);
  if (x.lengthSq() < 1e-6) x.crossVectors(y, z.set(0.3, 0.1, 1));
  x.normalize();
  z.crossVectors(x, y);
  m.makeBasis(x, y, z).setPosition(origin);
}

/** Two-bone reach: returns the middle joint; pulls `end` in when it is too far. */
function reach(root: THREE.Vector3, end: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, mid: THREE.Vector3): void {
  const dir = tmp.a.subVectors(end, root);
  let d = dir.length();
  const max = (l1 + l2) * 0.995;
  if (d > max) {
    dir.multiplyScalar(max / d);
    end.addVectors(root, dir);
    d = max;
  }
  d = Math.max(d, Math.abs(l1 - l2) + 0.02);
  dir.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const side = tmp.b.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
  side.normalize();
  mid.copy(root).addScaledVector(dir, a).addScaledVector(side, h);
}

const mixKey = (a: Key, b: Key, s: number): Key => {
  const m3 = (p: N3, q: N3): N3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
  const m = (p: number, q: number): number => p + (q - p) * s;
  return { u: 0, r: m3(a.r, b.r), d: m3(a.d, b.d), l: m3(a.l, b.l), twist: m(a.twist, b.twist), pitch: m(a.pitch, b.pitch), low: m(a.low, b.low), kick: m(a.kick ?? 0, b.kick ?? 0), wide: m(a.wide ?? 0, b.wide ?? 0) };
};

const j = {
  pelvis: V(), waist: V(), neck: V(), shL: V(), shR: V(), hipL: V(), hipR: V(),
  handL: V(), handR: V(), elL: V(), elR: V(), ankL: V(), ankR: V(), knL: V(), knR: V(),
  dir: V(), front: V(), up: V(), pole: V(), look: V(), grip: V(),
};
const rootM = new THREE.Matrix4();
const chestR = new THREE.Matrix4();
const pelvisR = new THREE.Matrix4();
const euler = new THREE.Euler();

/** Left arm and leg of a right-hander are the right ones of a left-hander. */
const SWAP: readonly number[] = [B.pelvis, B.chest, B.head, B.armR, B.foreR, B.armL, B.foreL, B.racket, B.thighR, B.shinR, B.footR, B.thighL, B.shinL, B.footL];

/** Mirrors a bone's place and rotation left to right. */
function flip(m: THREE.Matrix4): void {
  const e = m.elements;
  for (const i of [1, 2, 4, 8, 12]) e[i] = -e[i]!;
}

/**
 * Bends the figure into shape for one moment. Everything is worked out for a right-hander; for a
 * left-hander the world is mirrored on the way in and the bones on the way out.
 */
export function poseFigure(f: Figure, p: Puppet, a: Cue): void {
  const D: Dims = f.dims;
  const { t, five } = a;
  const hand = p.left ? -1 : 1;
  const now = { x: a.x, z: a.z, vx: a.vx, vz: a.vz, phase: p.phase };
  const speed = Math.hypot(now.vx, now.vz);
  const spin = a.swings.reduce((sum, s) => sum + (s.trick === 'spin' ? smooth(clamp((t - s.t + SPIN.from) / SPIN.time, 0, 1)) : 0), 0);
  const yaw = baseYaw(p.seat) + p.turn - spin * Math.PI * 2 * hand;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // World to body: x = left, z = forward.
  const toLocal = (wx: number, wz: number): [number, number] => [(wx * cos - wz * sin) * hand, wx * sin + wz * cos];
  const hs = D.shoulderY / 1.42;

  // Which swing, if any.
  const usual = a.relaxed ? RELAXED : READY;
  const carry = Math.max(a.carry ?? 0, five ? smooth((t - five.from) / 0.5) * (a.relaxed ? smooth((five.at + TOGETHER + 0.5 - t) / 0.5) : 1) : 0);
  const ready = carry > 0 ? mixKey({ u: 0, ...usual }, { u: 0, ...CARRY }, carry) : usual;
  let key: Key = { ...ready, u: 0 };
  let inSwing = 0;
  let hop = 0;
  let extraLow = 0;
  let overhead = 0;
  let heading = '';
  for (const s of a.swings) {
    const u = t - s.t;
    const spec = SWINGS[s.kind];
    const first = spec.prep[0]!.u - 0.34;
    const last = spec.after[0]!.u + 0.42;
    if (u < first || u > last) continue;
    // The hand must put the sweet spot on the ball at contact.
    const off = OFFSET[s.kind];
    const d = new THREE.Vector3(...spec.hit.d).normalize();
    const armLen = (D.upper + D.fore) * 0.97;
    const grip: N3 = [off.x - d.x * D.sweet, s.at.y - d.y * D.sweet, off.z - d.z * D.sweet];
    const shoulder: N3 = [-D.shoulderX, D.shoulderY - spec.hit.low, 0.06];
    // For a trick the body twists and bends far enough to matter: down to a ball that is out of reach.
    let { pitch } = spec.hit;
    if (s.kind === s.trick) {
      const chest = D.shoulderY - D.waistY;
      const [sin, cos] = [Math.sin(spec.hit.twist), Math.cos(spec.hit.twist)];
      const far = (): number => {
        const ahead = chest * Math.sin(pitch);
        shoulder[0] = ahead * sin - D.shoulderX * cos;
        shoulder[1] = D.waistY - spec.hit.low + chest * Math.cos(pitch);
        shoulder[2] = ahead * cos + D.shoulderX * sin;
        return Math.hypot(grip[0] - shoulder[0], grip[1] - shoulder[1], grip[2] - shoulder[2]);
      };
      while (far() > armLen && s.kind !== 'back' && pitch < 1.15) pitch += 0.05;
    }
    const flat = (grip[0] - shoulder[0]) ** 2 + (grip[2] - shoulder[2]) ** 2;
    const room = Math.sqrt(Math.max(0.0025, armLen * armLen - flat));
    const lift = Math.max(0, grip[1] - shoulder[1] - room);
    const drop = Math.max(0, shoulder[1] - grip[1] - room);
    hop += lift * Math.max(0, 1 - (u / 0.3) ** 2);
    extraLow += Math.min(drop, 0.3 * D.s) * Math.max(0, 1 - (u / 0.42) ** 2);
    const contact: Key = { ...spec.hit, u: 0, pitch, r: [grip[0], grip[1] / hs, grip[2]] };
    const keys: Key[] = [{ ...ready, u: first }, ...spec.prep, contact, ...spec.after, { ...ready, u: last }];
    let i = 0;
    while (i + 2 < keys.length && keys[i + 1]!.u <= u) i++;
    const k0 = keys[i]!;
    const k1 = keys[i + 1]!;
    const q = clamp((u - k0.u) / (k1.u - k0.u), 0, 1);
    const e = k1.u === 0 ? q ** 2.2 : k0.u === 0 ? 1 - (1 - q) ** 1.8 : smooth(q);
    key = mixKey(k0, k1, e);
    inSwing = Math.min(1, Math.min(u - first, last - u) / 0.2);
    if (ABOVE.has(s.kind)) overhead = inSwing;
    heading = `${s.kind}${s.t.toFixed(2)}`;
  }
  // A new plan halfway through a swing flows out of the old one.
  if (p.last && p.heading && heading && heading !== p.heading) {
    p.from = p.last;
    p.settle = 1;
  }
  p.heading = heading;
  if (p.from && p.settle > 0) key = mixKey(key, p.from, p.settle * p.settle * (3 - 2 * p.settle));
  p.last = key;

  // Split step when the other pair hits.
  let split = 0;
  for (const s of a.splits) {
    const u = t - s;
    if (u > -0.2 && u < 0.36) {
      if (u < 0.08) hop += 0.09 * D.s * Math.max(0, 1 - ((u + 0.06) / 0.14) ** 2);
      split = Math.max(split, Math.sin(clamp((u + 0.2) / 0.56, 0, 1) * Math.PI));
    }
  }

  const run = clamp((speed - 0.35) / 1.4, 0, 1);
  const breathe = Math.sin(p.clock * 2.6 + p.seat * 1.7);
  const after = smooth((t - a.endAt) / 0.5);
  const slump = after * Math.max(0, -a.mood);
  if (slump > 0) key = mixKey(key, { u: 0, ...SLUMP }, slump);
  if (a.mood > 0 && after > 0) {
    // Not all the time: an arm gets tired.
    const now = (t - a.endAt) % 7.5;
    key = mixKey(key, { u: 0, ...RAISED }, a.mood * smooth(now / 0.6) * smooth((3.2 - now) / 0.8));
  }
  // The free hand for the high five goes up on the way, back a little, and forward.
  const u = five ? t - five.at : -9;
  const clap = smooth((u + 0.55) / 0.34) * (1 - smooth((u - 0.14) / 0.42));
  const back = u < 0 ? smooth(-u / 0.17) : 0;
  key.twist += (0.3 * back - 0.25) * clap;

  // Somebody who is not swinging turns the shoulders along with the head.
  const relative = wrap(p.gaze + spin * Math.PI * 2 * hand);
  const eyes = clamp(relative, -NECK, NECK) * hand;
  key.twist += clamp(eyes * 0.35, -0.45, 0.45) * (1 - inSwing) * (1 - slump);
  // A ball that comes by: they stretch, lean and jump for it, and fall just short.
  const grab = p.stretch * (1 - inSwing) * (1 - slump);
  const [gx, gz] = grab > 0.01 ? toLocal(p.to.x - now.x, p.to.z - now.z) : [0, 0];
  if (grab > 0.01) {
    key.twist += clamp(Math.atan2(gx, Math.max(0.1, gz)), -1, 1) * 0.5 * grab;
    key.low += (clamp(0.42 - p.to.y * 0.3, 0.06, 0.34) - key.low) * grab;
    hop += clamp(p.to.y - 2.1, 0, 0.6) * 0.55 * grab;
  }

  // Running arms.
  const ph = now.phase * Math.PI * 2;
  const armSwing = Math.sin(ph) * run * (1 - inSwing) * (1 - slump);
  key.r = [key.r[0] - 0.14 * run * (1 - inSwing), key.r[1] + 0.05 * Math.abs(armSwing), key.r[2] - 0.16 * run * (1 - inSwing) + 0.2 * armSwing];
  key.l = [key.l[0] + 0.14 * run * (1 - inSwing), key.l[1] + 0.05 * Math.abs(armSwing), key.l[2] - 0.18 * run * (1 - inSwing) - 0.26 * armSwing];

  const [lvx, lvz] = toLocal(now.vx, now.vz);
  const bob = run * 0.035 * D.s * Math.abs(Math.cos(ph));
  const low = (key.low + 0.07 * split + extraLow + 0.02 * run) * D.s - breathe * 0.004;
  const lean = clamp(lvx * 0.035, -0.16, 0.16) + clamp(gx * 0.28, -0.4, 0.4) * grab;
  const pitch = key.pitch + D.stoop * (1 - inSwing) + clamp(lvz * 0.03, -0.08, 0.14) + clamp(gz * 0.15, -0.1, 0.25) * grab;

  rootM.makeRotationY(yaw).setPosition(now.x, 0, now.z);
  j.pelvis.set(lvx * 0.012, D.hipY - low + hop + bob, -0.05 * pitch);
  pelvisR.makeRotationFromEuler(euler.set(pitch * 0.3, key.twist * 0.45, -lean * 0.5, 'YXZ'));
  chestR.makeRotationFromEuler(euler.set(pitch, key.twist, -lean, 'YXZ'));

  const set = (bone: number, m: THREE.Matrix4): void => {
    if (p.left) flip(m);
    f.bones[p.left ? SWAP[bone]! : bone]!.matrixWorld.multiplyMatrices(rootM, m);
  };
  const put = (bone: number, origin: THREE.Vector3, up: THREE.Vector3, front: THREE.Vector3): void => {
    orient(tmp.m, origin, up, front);
    set(bone, tmp.m);
  };

  set(B.pelvis, tmp.m.copy(pelvisR).setPosition(j.pelvis));
  j.waist.set(0, D.waistY - D.hipY, 0).applyMatrix4(pelvisR).add(j.pelvis);
  set(B.chest, tmp.m.copy(chestR).setPosition(j.waist));
  j.neck.set(0, D.neckY - D.waistY, 0).applyMatrix4(chestR).add(j.waist);
  j.shL.set(D.shoulderX, D.shoulderY - D.waistY, 0).applyMatrix4(chestR).add(j.waist);
  j.shR.set(-D.shoulderX, D.shoulderY - D.waistY, 0).applyMatrix4(chestR).add(j.waist);

  let ly = eyes;
  for (const s of a.swings) {
    if (s.trick !== 'blind') continue;
    // Away from where the ball goes, a moment before it is hit and for a while after.
    const away = smooth(clamp((t - s.t + 0.34) / 0.2, 0, 1)) * (1 - smooth(clamp((t - s.t - 0.55) / 0.3, 0, 1)));
    const [gx] = toLocal(s.goes ?? 1, 0);
    ly += ((gx > 0 ? -1.15 : 1.15) - ly) * away;
  }
  pelvisR.makeRotationFromEuler(euler.set(p.nod * (1 - slump) + slump * 0.5, ly, 0, 'YXZ'));
  set(B.head, tmp.m.copy(pelvisR).setPosition(j.neck));

  // Arms.
  const ys = (y: number): number => (y * hs) - low + hop + (key.low * D.s);
  j.handR.set(key.r[0] * D.s, inSwing > 0 ? key.r[1] * hs + hop * (key.r[1] > 1.4 ? 0 : 1) : ys(key.r[1]) - key.low * D.s * 0.6, key.r[2] * D.s);
  j.handL.set(key.l[0] * D.s, (inSwing > 0 ? key.l[1] * hs + hop * 0.6 : ys(key.l[1]) - key.low * D.s * 0.6), key.l[2] * D.s);
  if (five && clap > 0) {
    const [hx, hz] = toLocal(five.hands.x - now.x, five.hands.z - now.z);
    // The palm is a bit further than the wrist.
    j.grip.set(hx + 0.05 * back, five.hands.y - 0.08 + 0.05 * back, hz - 0.02 - 0.2 * back);
    j.handL.lerp(j.grip, clap);
  }
  if (grab > 0.01) {
    const d = tmp.c.set(gx, p.to.y, gz).sub(j.shR);
    const far = d.length();
    d.divideScalar(Math.max(far, 1e-3));
    j.grip.copy(j.shR).addScaledVector(d, clamp(far - D.sweet - SHORT, 0.25, (D.upper + D.fore) * 0.98));
    j.handR.lerp(j.grip, smooth(grab));
    key.d = [key.d[0] + (d.x - key.d[0]) * grab, key.d[1] + (d.y - key.d[1]) * grab, key.d[2] + (d.z - key.d[2]) * grab];
  }
  // Contact is an exact point, so it must not scale with the body.
  for (const s of a.swings) {
    const u = Math.abs(t - s.t);
    if (u < 0.1) {
      const k = 1 - u / 0.1;
      const d = tmp.c.set(...SWINGS[s.kind].hit.d).normalize();
      const [cx, cz] = toLocal(s.at.x - now.x, s.at.z - now.z);
      j.grip.set(cx - d.x * D.sweet, s.at.y - d.y * D.sweet, cz - d.z * D.sweet);
      j.handR.lerp(j.grip, smooth(k));
    }
  }
  if (heading.startsWith('back')) j.pole.set(-0.5, -0.35, -0.9);
  else j.pole.set(-0.55, -0.8 + overhead * 0.9, -0.45);
  reach(j.shR, j.handR, D.upper, D.fore, j.pole, j.elR);
  j.pole.set(0.55, -0.8, -0.45);
  reach(j.shL, j.handL, D.upper, D.fore, j.pole, j.elL);
  j.front.set(0, 0, 1);
  put(B.armR, j.shR, j.up.subVectors(j.shR, j.elR), j.front);
  put(B.foreR, j.elR, j.up.subVectors(j.elR, j.handR), j.front);
  put(B.armL, j.shL, j.up.subVectors(j.shL, j.elL), j.front);
  // For a high five the palm turns to the front.
  j.front.set(-clap, 0, 1 - clap);
  put(B.foreL, j.elL, j.up.subVectors(j.elL, j.handL), j.front);
  j.dir.set(...key.d).normalize();
  j.grip.subVectors(j.handR, j.elR).normalize().multiplyScalar(0.045 * D.s).add(j.handR);
  j.front.set(0.15, 0.1, 1);
  put(B.racket, j.grip, j.dir, j.front);

  // Legs. A stance foot moves back exactly as fast as the body moves forward.
  const stride = strideFor(speed);
  const step = (side: 1 | -1, ank: THREE.Vector3, hip: THREE.Vector3, knee: THREE.Vector3, bones: [number, number, number]): void => {
    const c = (((now.phase + (side > 0 ? 0 : 0.5)) % 1) + 1) % 1;
    let along: number;
    let lift = 0;
    if (c < 0.5) along = 0.25 - c;
    else {
      const q = (c - 0.5) * 2;
      along = -0.25 + 0.5 * smooth(q);
      lift = Math.sin(q * Math.PI);
    }
    const k = speed > 0.05 ? (stride * along * run) / speed : 0;
    const width = (0.17 + 0.06 * split + 0.05 * (key.low / 0.2)) * D.stance * D.s;
    const turned = key.twist * 0.42 * inSwing;
    const rx = side * (width * (1 - 0.35 * run) + (key.wide ?? 0) * D.s);
    // In a side-on stance the feet line up with the shoulders.
    const fx = rx * Math.cos(turned) + lvx * k;
    const fz = -rx * Math.sin(turned) * 1.25 + lvz * k + 0.02;
    const up = lift * run * (0.1 + 0.035 * speed) * D.s;
    const toe = lift * run * 0.7;
    ank.set(fx, D.ankle + up + hop * 0.96 + (hop > 0.03 ? 0.01 : 0) + toe * 0.03, fz);
    hip.set(side * D.hipX, 0, 0).applyMatrix4(tmpRot(pitch, key.twist, lean)).add(j.pelvis);
    j.pole.set(side * 0.22 + turned * 0.6, 0.12, 1);
    const kick = side < 0 ? (key.kick ?? 0) : 0;
    if (kick > 0) {
      ank.lerp(tmp.c.set(-0.16 * D.s, 0.5 * D.s, 0.5 * D.s), kick);
      j.pole.lerp(tmp.c.set(-0.15, 1, 0.5), kick);
    }
    reach(hip, ank, D.thigh, D.shin, j.pole, knee);
    j.front.copy(j.pole).setY(0);
    put(bones[0], hip, j.up.subVectors(hip, knee), j.front);
    put(bones[1], knee, j.up.subVectors(knee, ank), j.front);
    j.front.set(side * 0.28 + turned * 0.9, -toe - Math.min(0.5, hop * 2.2), 1).normalize();
    j.up.set(0, 1, toe + Math.min(0.5, hop * 2.2));
    put(bones[2], ank, j.up, j.front);
  };
  step(1, j.ankL, j.hipL, j.knL, [B.thighL, B.shinL, B.footL]);
  step(-1, j.ankR, j.hipR, j.knR, [B.thighR, B.shinR, B.footR]);
}

const legR = new THREE.Matrix4();
const tmpRot = (pitch: number, twist: number, lean: number): THREE.Matrix4 =>
  legR.makeRotationFromEuler(euler.set(pitch * 0.3, twist * 0.45, -lean * 0.5, 'YXZ'));
