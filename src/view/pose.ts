/**
 * Bends a body into shape for one moment: from what it is doing (`motion.ts`) and where its feet are (`feet.ts`) to the
 * place of every bone. Everything is worked out for a right-hander; for a left-hander the world is mirrored on the way in
 * and the bones on the way out.
 */
import * as THREE from 'three';
import { GATE, HALF_LENGTH, HALF_WIDTH, netHeight } from '../sim/court.ts';
import { Detour, type Leg } from './detour.ts';
import { diveSteps, plunging } from './dive.ts';
import type { Lean } from './roll.ts';
import { STRADDLES, astride, givesWay, straddles, type Parts } from './dodge.ts';
import { goesAround, moveFeet, past, stand, type Foot, type Dancing, type Down, type Hip, type Place } from './feet.ts';
import { tooNear, turnsFor, type Bent, type Near } from './knees.ts';
import { clearsOf, swivel, turnsOut, type Trunk } from './trunk.ts';
import { B, holds, inside, orient, other, type Dims, type Figure, type Joints } from './figure.ts';
import type { Grip } from './handing.ts';
import type { Technique } from './pickup.ts';
import { slidesAlong, TUMBLE_LASTS, tumbleSteps, tumbling } from './tumble.ts';
import { goesDown, LANDED, landSteps, legOut, longerFor, staysFor, wayDown } from './landing.ts';
import { farTo, lungeSteps, lungeSwing, lungeWay } from './lunge.ts';
import { ACTS, type Act } from './manner.ts';
import { ABOVE, AWAY, COILED, WAITS, waitsFor, DOWN, OVER, CARRIED, CARRY, CAUGHT, NECK, RAISED, READY, RELAXED, SET, SHORT, SLUMP, SORRY, SPLIT_FROM, SPLIT_TOP, SWINGS, TOGETHER, UP, JUMPS_UP, downTo, further, jumpsOn, leapsWith, meetsAt, springs, stanceFor, tapAt, tapOn, tapSwing, TAP_LASTS, upTo, type Cue, type Key, type N3, type Puppet, type Waits, type Reaching, type Sides, type Swing, type SwingKind, type Swinging } from './motion.ts';
import { clapAt, fistAt, sorryAt } from './five.ts';
import { giveWay, nearHead, roomFor, yieldsNot } from './skull.ts';
import { CHOPPED, chopFor, hurried, hurryFor, punchFor, punches, volleyOf } from './punch.ts';
import { TAPPED, giveAt } from './netting.ts';
import { baseYaw, looks as looksTo, mix, smooth, wrap, type P2, type P3 } from './space.ts';
import { ALERT, BOTH, PRO, SERVER, dip } from './strokes.ts';
import { LASTS, TOES, goingOf, hangsIn, kneelsIn, momentOf, muchOf, paceOf, raises, startOf, stretches, swingsLeg, type Going, type Moment, type Raised, type Take } from './take.ts';
import { GRID, TAKES } from './takes.ts';
import { SWEET, TOES_OUT, between, goesBetween, type Between } from './tweener.ts';

/** How quickly an arm gets out of the way of the belly, per second. */
const CLEARS = { elbow: 42, hand: 30 } as const;

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const M = (): THREE.Matrix4 => new THREE.Matrix4();
const Q = (): THREE.Quaternion => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp;

/** The half of the court that somebody is on, or 0 beside it and in a portrait, which is taken in the middle of nowhere. */
const halfOf = ({ x, z, out = Math.abs(x) > HALF_WIDTH }: P2 & { out?: boolean }): -1 | 0 | 1 => (out || Math.abs(z) < 0.2 ? 0 : z < 0 ? -1 : 1);

/** Two-bone reach: returns the middle joint; pulls `end` in when it is too far. */
export function reach(root: THREE.Vector3, end: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, mid: THREE.Vector3): void {
  const dir = tmp.a.subVectors(end, root);
  let d = dir.length();
  const max = (l1 + l2) * 0.998;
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

/** Radians a second: how fast an elbow, and the racket in a hand, turn around at the most when there is no hit. */
const ROLLS = 15;
/** And an elbow at any time, also at a hit: what the hand has to be in time for doesn't ask for more, and an elbow that goes around its arm in one picture is a jolt. */
const ROLLS_AT_HIT = { racket: 40, free: 24 } as const;
/** And an arm that reaches for a ball that they don't get. */
const FOLLOWS = 12;
/** How fast that arm gets longer or shorter, in metres per second. */
const FOLDS_AT = 4;
/** Turns the way that `to` points to where it wants to, seen along `axis`, but not further than `most` from `was`. `both`: the other way around is as good. */
function steady(was: N3 | null, to: THREE.Vector3, axis: THREE.Vector3, most: number, both = false): N3 {
  const along = fk.up.copy(axis).normalize();
  to.addScaledVector(along, -to.dot(along));
  if (was) {
    const old = fk.fore.set(...was);
    old.addScaledVector(along, -old.dot(along));
    if (old.lengthSq() > 1e-4) {
      old.normalize();
      const by = to.lengthSq() < 1e-6 ? 0 : Math.atan2(fk.pole.crossVectors(old, to).dot(along), old.dot(to));
      const turn = both ? wrap(2 * by) / 2 : by;
      to.copy(old).applyAxisAngle(along, clamp(turn, -most, most));
    }
  }
  return to.normalize().toArray();
}

/** How far a racket is turned from the way back to the wrist, in radians: the fingers go around the handle at 122 degrees (`tools/bodies/grip.py`), and it hardly moves in them. */
const HELD = [2.01, 2.25] as const;
/** How far a wrist bends without any trouble, and how far at the most, in radians. Only so many seconds from the ball it is free to go further, bit by bit (`frees`). */
const WRIST = { easy: 0.7, most: 1.05, ball: 0.12, frees: 0.09 } as const;
/** Metres along the racket, from the hand, where its face is; and how much room the back and both legs need for it, to both sides and to the front or `up`. */
const FACE = [0.16, 0.24, 0.32, 0.4] as const;
/** How far a racket points down before it turns flat beside the leg, and how much further until it is. */
const HANGS_FLAT = { from: 0.3, more: 0.4 } as const;
/** Metres: how thick a thigh is from its middle, how much is left between it and the middle of a racket that hangs beside it, and how wide that racket is to both sides. */
const BESIDE_LEG = { thigh: 0.075, free: 0.04, wide: [-0.11, 0, 0.11] } as const;
const ROOM = [{ wide: 0.32, deep: 0.22, up: 0 }, { wide: 0.24, deep: 0.21, up: 0.8 }, { wide: 0.24, deep: 0.21, up: 0.8 }] as const;
/** And past the end of the back or a leg less and less, over so many metres. How quickly the arm goes around them. */
const ENDS = 0.12;
const SWERVES = 45;
/**
 * At a hit the racket has to be on the ball, so there the leg makes room: metres between the ball and that leg, how far a knee goes to the side for that at most, in
 * radians, and how much further it may be to the outside than to the inside; how quickly, and how many seconds around the hit.
 */
const YIELDS = { room: 0.17, most: 1, rather: 0.5, quick: 22, around: 0.22, follows: 16 } as const;
/** So far the hips can be down in a jump, and over how many metres more a foot doesn't come up as far any more as in a run, in metres: no further than `up` in the end. */
const CROUCHED = { low: 0.14, more: 0.14, up: 0.1 } as const;
/** Metres between the middle of one leg and that of the other, and how far a knee turns for that at the most, in radians. */
const APART = { room: 0.105, most: 0.6 } as const;
/** Of every metre that the trunk makes room, how much the hips do, and how many radians the back bends. */
const SWAYS = { hips: 0.45, back: 1.6 } as const;
/** So many seconds ahead a knee knows where a ball goes by. */
const KNEES_SEE = 0.12;
/** So many seconds ahead it looks at where the knees are. */
const KNEES_IN = 0.045;
/** The middle of the chest, for a body of 1.8 m: hands go around it, and not through it. */
const HEART: N3 = [-0.04, 1.3, -0.04];

/** The way that the racket turns when there is none that is the shortest, and the same for a hand on the side of the racket and the free one. */
const OUT: N3 = [-0.7, 0.7, 0.2];
const AROUND: readonly [N3, N3] = [[-1, 0, 0.3], [1, 0, 0.3]];

/**
 * From one direction to another along the shortest arc, with its length in between. Between two that are nearly opposite there is no shortest one, and it goes `past`.
 * Whoever is on their way stays on the side where they were in the picture before: `of` keeps that under `part`.
 */
function arc(a: N3, b: N3, s: number, about: N3, past = OUT, of?: Sides, part: 'r' | 'd' | 'l' = 'r'): N3 {
  const p = tmp.a.set(a[0] - about[0], a[1] - about[1], a[2] - about[2]);
  const q = tmp.b.set(b[0] - about[0], b[1] - about[1], b[2] - about[2]);
  const [lp, lq] = [p.length(), q.length()];
  const long = lp + (lq - lp) * s;
  p.divideScalar(lp || 1);
  q.divideScalar(lq || 1);
  const angle = Math.acos(clamp(p.dot(q), -1, 1));
  let opposite = smooth((angle - 2.7) / 0.35);
  const side = tmp.d.set(...past);
  if (of && s > 0.01 && angle > 0.02) {
    const [was, shortest] = [of[part], fk.short.copy(p).add(q).normalize()];
    if (was) side.set(...was);
    side.lerp(shortest, 1 - opposite);
    of[part] = steady(was, side, fk.d.subVectors(q, p), of.most);
    if (angle < 3.1) opposite = Math.max(opposite, smooth((side.angleTo(shortest) - 0.05) / 0.5));
  } else if (of) of[part] = null;
  if (opposite > 0) tmp.c.copy(p).multiplyScalar((1 - s) ** 2).addScaledVector(q, s * s).addScaledVector(side, 2 * s * (1 - s)).normalize();
  if (angle > 0.02 && opposite < 1) p.multiplyScalar(Math.sin((1 - s) * angle) / Math.sin(angle)).addScaledVector(q, Math.sin(s * angle) / Math.sin(angle));
  else p.lerp(q, s).normalize();
  if (opposite > 0) p.lerp(tmp.c, opposite).normalize();
  return [about[0] + p.x * long, about[1] + p.y * long, about[2] + p.z * long];
}

const ZERO: N3 = [0, 0, 0];
/** Where the elbow of the racket arm points when a stroke says nothing about it: out, down and back. */
const ELBOW: N3 = [-0.6, -0.8, -0.45];
/** The same for the free arm. */
const BOW: N3 = [0.6, -0.8, -0.45];
type Extra = 'wide' | 'hold' | 'grips' | 'aim' | 'side' | 'arch' | 'tilt' | 'heel' | 'flat' | 'taken' | 'hips';
const EXTRAS: readonly Extra[] = ['wide', 'hold', 'grips', 'aim', 'side', 'arch', 'tilt', 'heel', 'flat', 'taken', 'hips'];
const ELBOWS = [['elbow', ELBOW], ['bow', BOW]] as const;
/** The same hands, elbows and racket, for shoulders that are turned so much further. */
function turnedKey(k: Key, by: number): Key {
  const [sin, cos] = [Math.sin(by), Math.cos(by)];
  const at = ([x, y, z]: N3): N3 => [x * cos + z * sin, y, z * cos - x * sin];
  return { ...k, r: at(k.r), l: at(k.l), d: at(k.d), ...(k.elbow ? { elbow: at(k.elbow) } : {}), ...(k.bow ? { bow: at(k.bow) } : {}) };
}
/**
 * `s` for the hands, `d` for the racket, which follows later. With `of` the hands stay on the side where they were. And then they go along with the shoulders on
 * the way from one pose to the other: between two that are turned far apart a hand would go through the back otherwise, while the chest is still on its way.
 */
function mixKey(a: Key, b: Key, s: number, d = s, of?: Sides): Key {
  if (of && Math.abs(a.twist - b.twist) > 0.01) {
    const twist = mix(a.twist, b.twist, s);
    a = turnedKey(a, twist - a.twist);
    b = turnedKey(b, twist - b.twist);
  }
  const out: Key = {
    u: 0, r: arc(a.r, b.r, s, HEART, AROUND[0], of, 'r'), d: arc(a.d, b.d, d, ZERO, OUT, of, 'd'), l: arc(a.l, b.l, s, HEART, AROUND[1], of, 'l'), twist: mix(a.twist, b.twist, s), pitch: mix(a.pitch, b.pitch, s), low: mix(a.low, b.low, s),
  };
  for (const k of EXTRAS) if (a[k] || b[k]) out[k] = mix(a[k] ?? 0, b[k] ?? 0, s);
  for (const [k, usual] of ELBOWS) {
    if (!a[k] && !b[k]) continue;
    const [p, q] = [a[k] ?? usual, b[k] ?? usual];
    out[k] = [mix(p[0], q[0], s), mix(p[1], q[1], s), mix(p[2], q[2], s)];
  }
  return out;
}

/** The stroke for a ball at this height: a block goes straight up for one above the head, and is already down for one at the knees. */
function swingAt(kind: SwingKind, y: number): Swinging {
  const [usual, up, down] = [SWINGS[kind], upTo(kind, y), downTo(kind, y)];
  const [other, s] = up > 0 ? [UP[kind], up] : [DOWN[kind], down];
  if (!other || s <= 0) return usual;
  const both = (a: Key, b: Key): Key => ({ ...mixKey(a, b, s), u: mix(a.u, b.u, s) });
  return { prep: usual.prep.map((k, i) => both(k, other.prep[i]!)), hit: both({ ...usual.hit, u: 0, r: ZERO }, { ...other.hit, u: 0, r: ZERO }), after: usual.after.map((k, i) => both(k, other.after[i]!)) };
}

/**
 * A volley right at the net ends early: there is no room to swing on, so the racket comes up again in front of them, above the tape. How many seconds after the ball that
 * begins, how long it takes, how long the shoulders take to turn back, and how long before the end they are on their way to how they usually stand ready. Within how many
 * metres of the net it is all of that, and from how many none; and the same for how high the ball is.
 */
const CUT_SHORT = { from: 0.02, time: 0.2, turns: 0.4, ends: 0.35, near: 0.6, far: 1.3, low: 1.6, high: 2.1 } as const;
/** How they stand then: the racket up beside the head, with the other hand before the chest. */
const HELD_UP: typeof READY = { r: [-0.32, 1.06, 0.4], d: [0, 0.97, 0.24], l: [0.14, 1.1, 0.38], twist: 0, pitch: 0.12, low: 0.12 };
const cutShort = (y: number, net: number): number => smooth((CUT_SHORT.far - net) / (CUT_SHORT.far - CUT_SHORT.near)) * smooth((CUT_SHORT.high - y) / (CUT_SHORT.high - CUT_SHORT.low));

/** When whoever had the racket ready begins to swing, in seconds from the hit, and how long it takes until all of that is the stroke. */
const GOES_OFF: Record<Waits, { from: number; time: number }> = { high: { from: -0.42, time: 0.22 }, fh: { from: -0.52, time: 0.27 }, bh: { from: -0.52, time: 0.27 } };
/** How much of the turn of the shoulders there is in the hips. */
const HIPS_TOO = 0.35;
/** Seconds from standing ready into a stroke, and back out of it. */
const BEFORE = 0.34;
const AFTER = 0.5;
/** Seconds after a jump for a ball that they don't get until nothing of it is left. */
const JUMPED = 1;
/** How far the tip of a racket is from the hand, in times the way to its middle, and metres that it stays away from the net before that. */
const TIP = 1.75;
const NET_ROOM = 0.11;
/** Seconds after that tap until the racket is surely out of the net, and metres between the net and the middle and the tip of a racket that lies against it. */
const OUT_OF_NET = 0.5;
const IN_FRONT = 0.065;
const TIP_IN_FRONT = 0.035;
/** Metres from the net and the walls from which a racket that goes around a leg doesn't come any closer to them. */
const DETOUR_ROOM = 0.05;
/**
 * The free hand on the racket: how far from the other one its palm is, in metres, with the fingers across and with the fingers up (`further`), how far up they point, in
 * radians from across, how far the hand leans to the face, half of how thick a racket and a hand are together, and how far the tips are from the palm. From how far to
 * one side of the face the arm has to come before the hand goes there, how fast it does, and how far it goes around the edge, and how quickly it follows all of that.
 */
const CRADLE = { at: 0.14, further: 0.2, up: [0.35, 1.5], leans: 0.7, thick: 0.03, tips: 0.1, sure: 0.25, turns: 7, around: 0.22, follows: 16 } as const;
/** And when it goes on to the handle: how far it is from the other hand then, in metres, and how far it closes. */
const ABOVE_IT = 0.088;
const CLOSED = 0.85;
type Ease = (q: number) => number;
/** From one pose to the next: into the ball the hand speeds up and the racket whips through after it, then both run out. The hand first, then the racket. */
interface Pace { usual: Ease; hit: readonly [Ease, Ease]; out: readonly [Ease, Ease]; round?: number }
/** They stop for a moment in every pose. */
const HALTING: Pace = { usual: smooth, hit: [(q) => q ** 2, (q) => q ** 3], out: [(q) => 1 - (1 - q) ** 1.8, (q) => 1 - (1 - q) ** 2.2] };
/** One movement from beginning to end. */
const FLOWING: Pace = { usual: (q) => q, hit: [(q) => q ** 1.3, (q) => q ** 1.7], out: [(q) => 1 - (1 - q) ** 1.25, (q) => 1 - (1 - q) ** 1.4], round: 0.06 };
/** A short swing that goes through the ball as hard as it can. `round`: seconds over which a movement is rounded off, away from the ball. */
const PUNCHING: Pace = { usual: smooth, hit: [(q) => q ** 1.7, (q) => q ** 2.3], out: [(q) => 1 - (1 - q) ** 1.7, (q) => 1 - (1 - q) ** 2.2], round: 0.04 };

/** How far the knees of somebody who plays well bend at most, in metres that the hips go down, and how much further the back does, in radians. */
const DEEPEST = 0.42;
/** With both hands on the racket the back bends sooner than the knees. */
const DEEP_ENOUGH = 0.3;
const STOOP = 0.4;
/** How far somebody goes after a ball that their arm doesn't reach, in metres. */
const FURTHER = 0.35;
/** How low the hips get at most, as a part of how high they are for somebody who stands. For a ball that is lower still the back bends. */
const LOWEST = 0.56;
/**
 * And how far they still come down after a bounce for a ball that is so many metres high (`from`: as deep as for any ball, `to`: this far). Measured from the
 * professionals: nobody sits down for a ball at the chest. There is not a film of every height, and without this they sat as deep as on the film of a lower one.
 */
const HIGHER_BALL = { lowest: 0.78, from: 0.5, to: 1.15 } as const;
const BOUNCED = new Set<SwingKind>(['fh', 'bh', 'lob', 'bhlob', 'dig', 'bhdig']);
/** How far the hips come down at most for feet that stand far apart, in metres. */
const SINKS = 0.12;
/** How much somebody minds between two points that their feet don't stand like in the recording: nobody waits with their feet as far apart as in their last step. */
const SETTLES = 0.7;
/** How far the head of somebody who can't any more hangs down between two points, in radians. */
const HANGS_HEAD = 0.28;
/** How much higher the heel of a foot far behind them comes up for that than in the recording, in radians. */
const PUSHES = 0.45;
/** And how many seconds before a foot comes down they begin with it. */
const SOON = 0.1;
/**
 * On a walk between two points: how much lower the hips are than for somebody who stands up straight, and how much more for somebody who can't any more, in
 * metres; how straight a leg gets, as a part of how long it is; and what `SINKS` and `PUSHES` are then.
 */
const STROLL = { low: 0.012, tired: 0.02, long: 0.995, sinks: 0.1, pushes: 0.8 } as const;
/**
 * Whoever picks up a ball: how much lower the hips are, how far the back bends over, to the side of the free hand too, how far the head goes down with it, and how far the hips go to
 * the other leg, in metres, for whoever takes one off the floor for it.
 */
const STOOPS: Record<Technique, { low: number; pitch: number; lean: number; nod: number; sways: number }> = {
  hand: { low: 0.33, pitch: 1.2, lean: 0.24, nod: 0.5, sways: 0 },
  tap: { low: 0.3, pitch: 0.9, lean: -0.1, nod: 0.45, sways: 0 },
  foot: { low: 0.16, pitch: 0.62, lean: -0.24, nod: 0.5, sways: 0.07 },
};
/** Down on the heels at the net, under a ball of the partner: the racket between the knees, the eyes on the other pair. How much lower the hips are, in metres, and how far the back bends and the head goes down with it, in radians. */
const DUCKS = { low: 0.4, pitch: 0.42, nod: 0.12 } as const;
const DUCKED: Pick<Key, 'r' | 'd' | 'l' | 'twist' | 'hold'> = { r: [-0.08, 0.86, 0.42], d: [0.3, 0.55, 0.78], l: [0.13, 0.88, 0.44], twist: 0, hold: 1 };
/** For every metre that the hand is still too high: how much further the back bends, in radians, and the hips go down, in metres, how quickly they do, and how low hips get, as a part of how high they are. */
const FURTHER_DOWN = { bows: 1.1, sinks: 0.6, quick: 30, lowest: 0.48 } as const;
/** Seconds in which the arm goes on from there to the stroke with which they hit the ball to the server. */
const COMES_UP = 0.35;
/** And the racket goes back for it, out of the way. */
const OUT_OF_THE_WAY: Pick<Key, 'r' | 'd' | 'elbow'> = { r: [-0.42, 0.95, -0.12], d: [-0.3, -0.25, -0.9], elbow: [-0.6, 0.2, -0.75] };
/** How high a foot comes off the floor on its way to a ball, in metres. */
const STEPS_UP = 0.05;
/** How close an ankle gets to the hip at the most, as a part of how long the leg is. */
const HEEL = 0.3;
/** And how far it stays under the hip, as a part of the same. */
const UNDER = 0.22;
/** A leg that is swung out goes higher than that, up to `over` the hip, from so far out of it until so far, all as a part of how long the leg is. */
const SWUNG = { from: 0.55, to: 0.85, over: 0.3 } as const;
/** One that the recording itself throws up (`swingsLeg` in `take.ts`) goes as high as it did there, up to this far over the hip, so many seconds around the hit: a lower ceiling that comes and goes with how far out it is would let it dip on the way. */
const THROWN = { over: 0.55, before: 0.1, after: 0.6 } as const;
/** How much closer a heel has to bring a leg that is too short to the floor to come up for it, in metres for every radian. */
const HELPS = 0.05;
/** How much higher the hips stay at the most for feet that are closer together than in the recording, in metres, and how quickly that changes. */
const RAISED_BY = { most: 0.25, quick: 20 } as const;
/** How quickly the shoulders turn to a ball that comes by just out of reach. */
const GRABS = 12;
/** How far somebody leans into speeding up and braking, in radians for every metre per second per second. */
const LEAN = 0.03;
/** From how many metres before the glass a hand slows down, and how far from it a hand stays: a little more than an arm needs by itself (`LIMB` in gate.ts). */
const GIVES = 0.25;
/** The same for the net, and where on the racket that counts, from the hand. */
const BEFORE_NET = 0.18;
const RACKET = [0, 0.15, 0.3, 0.4, 0.47] as const;
/** How fast it lets go of that again, in metres per second. */
const LETS_GO = 2;
const THICK = 0.055;
/** For whoever picks up a ball right beside the net, the glass or the fence and turns around with it: how far the middle of the racket stays away from there, from how many metres before that the arm bends, and how quickly. */
const KEEPS = { wide: 0.08, from: 0.18, quick: 45 } as const;
/** How near a hand gets to its own shoulder, as a part of the arm. */
const FOLDS = 0.36;
/** And how near the hand with the racket gets to it when it goes by all the same, as somebody gets up from the floor for example. It goes around the shoulder then, at most so many radians a second, or the elbow would be on the other side from one picture to the next. */
const GOES_AROUND = { least: 0.18, turns: 45 } as const;
/** So many metres before the post of the gate a hand begins to give way to the fence behind it. */
const OPENS = 0.45;
/** How much of that a recording already has in it, for somebody who stops and who sets off. In turns there is next to nothing: people were recorded on straight lines. */
const HAS = { stop: 0.4, go: 0.7 } as const;
/**
 * A foot comes down where the body is going to need it (`downTo`): as if it went on as fast as now for so many seconds longer (`ahead`), and for every metre per second per second that it
 * speeds up `pushes` metres further back, because nobody in the recordings had to brake as hard as in the game. Whoever sets off on a walk puts it further to the front, for the speed that they are going to have.
 */
const STANDS = { ahead: 0.12, pushes: 0.025, sets: 0.04 } as const;
/** How much of the turn that is still to come somebody makes before a foot comes down. */
const SPARES = 0.7;
/** Metres that a hand stays away from the middle of the hips on its way to a ball between the legs. */
const AROUND_HIPS = 0.34;
/** How far a leg goes down for every metre that it is long when its knee begins to go under it. */
const LEVEL = 0.6;
/** How high a knee and an elbow are that are on the floor, in metres for somebody of 1.8 m. */
const KNEELS = 0.055;
/** Metres that the foot is behind the hips of somebody who goes down on that knee, and the other one ahead of them: from there on they can, and over how many more. And how many seconds that takes at least. */
const TO_KNEEL = { from: 0.18, ahead: 0.05, over: 0.18, lasts: 0.16 } as const;
/** And an ankle of a foot that has just left it. */
const IN_AIR = 0.115;
const LEANS = 0.04;
/** And how far the skin is from the joint of a shoulder, and from the neck up to the middle of the head and from there to the hair. */
const ROUND_SHOULDER = 0.07;
const SKULL = { up: 0.13, wide: 0.13 } as const;
/** Turns the way that a knee points around the leg (`down`) to another one, this `share` of it. When that is nearly the other way around it goes by the outside. Changes `pole`. */
function turnsTo(pole: THREE.Vector3, to: THREE.Vector3, down: THREE.Vector3, share: number, side: number): void {
  const flat = (v: THREE.Vector3): THREE.Vector3 => v.addScaledVector(down, -v.dot(down)).normalize();
  const [from, until] = [flat(pole.clone()), flat(to.clone())];
  const by = new THREE.Vector3().addVectors(from, until);
  flat(by.addScaledVector(new THREE.Vector3(side, 0, 0), smooth((1.2 - by.length()) / 0.8)));
  if (share < 0.5) partWay(pole, from, by, down, 2 * share);
  else partWay(pole, by, until, down, 2 * share - 1);
}
/** `a` turned around `axis` to `b`, as far as `k` says. */
function partWay(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, axis: THREE.Vector3, k: number): THREE.Vector3 {
  return out.copy(a).applyAxisAngle(axis, Math.atan2(new THREE.Vector3().crossVectors(a, b).dot(axis), a.dot(b)) * k);
}
/** Somebody who leans like that, as in `roll.ts`, and turned to the side by `turns`. */
const leaning = ({ over, tilt, round }: Lean, turns = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(over, turns, tilt, 'YXZ')).multiply(new THREE.Matrix4().makeRotationY(round));
/** Keeps a knee or an elbow between `from` and `to` out of the floor, `least` metres up: it goes out to its own side as far as it has to. With `way`, 1 or -1, it goes to that height in any case, and to that side of the leg, and with `aside` to that side. Changes `pole` and `mid` when that is so. */
function offFloor(from: THREE.Vector3, to: THREE.Vector3, upper: number, lower: number, pole: THREE.Vector3, mid: THREE.Vector3, least: number, side: number, way = 0, aside?: THREE.Vector3): boolean {
  if (mid.y >= least && !way) return false;
  const d = new THREE.Vector3().subVectors(to, from).normalize();
  const off = new THREE.Vector3().subVectors(mid, from);
  const k = off.dot(d);
  off.addScaledVector(d, -k);
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const c = clamp((least - from.y - k * d.y) / Math.max(0.01, off.length() * up.y), -1, 1);
  pole.crossVectors(up, d);
  pole.multiplyScalar((way || (aside ? (pole.dot(aside) < 0 ? -1 : 1) : pole.x < 0 ? -side : side)) * Math.sqrt(1 - c * c)).addScaledVector(up, c);
  reach(from, to, upper, lower, pole, mid);
  return true;
}
/** How fast a knee on the floor turns around the line from the hip to the foot at the most, in radians per second. */
const KNEE_TURNS = 9;
/** The same for the knees of somebody who sits down. */
const SITS_TURNS = 14;
/** And how fast the knee of any other leg goes around it, in metres a second for somebody of 1.8 m. */
const KNEE_GOES = 6;
/** How many seconds ahead a foot in a take sees that it goes by under the hip, where it has to be lower, and how quickly it goes there. */
const DIPS = { sees: 0.06, quick: 40 } as const;
/** From the joint of the head to the middle of it, in metres for somebody of 1.8 m. */
const HEAD = 0.105;
/** How far the upper lids hang, and how far they turn to close the eyes. */
const LIDS = 0.06;
const SHUT = 0.55;

/** How high the hips are for somebody of 1.8 m who stands up straight, as the takes were measured. */
export const LEG = 0.98;
/** From how much of a professional on somebody has their footwork as well, from 0 to 1. */
const DANCES = 0.35;
/** How far the arms go along with a chest that opens up to what they look at. */
const ARMS_ALONG = 0.5;

const VOLLEYS: ReadonlySet<SwingKind> = new Set(['vol', 'bhvol', 'block', 'bhblock']);
/** A volley with hardly any time for it. */
const BLOCKS: ReadonlySet<SwingKind> = new Set(['block', 'bhblock']);
/** Strokes with a full swing, that go faster through a ball that is hit harder. */
const DRIVES: ReadonlySet<SwingKind> = new Set(['fh', 'bh', 'dig', 'bhdig']);

/**
 * How far this knee has to turn around the line from the hip to the ankle until the leg is `room` from the ball, in radians. A racket swings to the inside, so the knee
 * opens to the outside (`out`, 1 or -1), unless that is a lot further. Once it goes one way it goes on.
 */
function yields(hip: THREE.Vector3, ankle: THREE.Vector3, thigh: number, shin: number, pole: THREE.Vector3, along: THREE.Vector3, ball: THREE.Vector3, room: number, out: 1 | -1, was: number): number {
  const [turned, knee, at] = [V(), V(), V()];
  const clear = (angle: number): number => {
    reach(hip, ankle, thigh, shin, turned.copy(pole).applyAxisAngle(along, angle), knee);
    return Math.min(line.set(hip, knee).closestPointToPoint(ball, true, at).distanceTo(ball), line.set(knee, ankle).closestPointToPoint(ball, true, at).distanceTo(ball));
  };
  const now = clear(0);
  if (now >= room) return 0;
  /** That way: the angle, and `YIELDS.most` when even that is not enough. */
  const turn = (way: number): number => {
    let before = now;
    for (let angle = 0.1; angle < YIELDS.most; angle += 0.1) {
      const next = clear(way * angle);
      if (next >= room) return angle - (0.1 * (next - room)) / (next - before);
      before = next;
    }
    return YIELDS.most;
  };
  const [open, close] = [turn(out), turn(-out)];
  const opens = Math.abs(was) > 0.03 ? was * out > 0 : open <= close + YIELDS.rather;
  return opens ? out * open : -out * close;
}
const line = new THREE.Line3();

/** What a stroke looks like `u` seconds from the ball, from and to how somebody stands ready. */
function during(spec: Swinging, contact: Key, ready: Key, u: number, pace: Pace): Key {
  const keys: Key[] = [{ ...ready, u: spec.prep[0]!.u - BEFORE }, ...spec.prep, contact, ...spec.after, { ...ready, u: spec.after.at(-1)!.u + AFTER }];
  const at = (when: number): Key => {
    let i = 0;
    while (i + 2 < keys.length && keys[i + 1]!.u <= when) i++;
    const [k0, k1] = [keys[i]!, keys[i + 1]!];
    const q = clamp((when - k0.u) / (k1.u - k0.u), 0, 1);
    const [hand, racket] = k1.u === 0 ? pace.hit : k0.u === 0 ? pace.out : [pace.usual, pace.usual];
    return mixKey(k0, k1, hand(q), racket(q));
  };
  const wide = Math.min(pace.round ?? 0, Math.abs(u) * 0.6);
  if (wide < 0.004) return at(u);
  let key = at(u);
  for (let n = 1; n < 5; n++) key = mixKey(key, at(u + wide * [0, -1, 1, -0.5, 0.5][n]!), 1 / (n + 1));
  return key;
}

/** A joint of somebody who holds the racket in the right hand, as their body was made. */
function jointOf(rest: Joints, left: boolean, name: string, out: THREE.Vector3): THREE.Vector3 {
  const side = name.at(-1);
  const v = rest[!left ? name : side === 'L' ? `${name.slice(0, -1)}R` : side === 'R' ? `${name.slice(0, -1)}L` : name]!;
  return out.set(left ? -v.x : v.x, v.y, v.z);
}

const fk = { chestAt: V(), hips: V(), at: V(), sh: V(), el: V(), wr: V(), to: V(), up: V(), fore: V(), pole: V(), d: V(), short: V(), pelvis: Q(), chest: Q(), spine: Q(), back: Q() };
/** One moment of a take as a pose of this body: both hands are where its own arms bring them. */
function keyOf(m: Moment, { s, hipY, shoulderY, upper, fore, fist, rest }: Dims, left: boolean): Key {
  const hs = shoulderY / 1.42;
  // The back is not one stiff piece: the chest leans further than the hips.
  const [pitch, arch, tilt] = [Math.max(0, m.pitch) * 1.18, Math.max(0, -m.pitch) * 1.45, m.lean * 1.15];
  fk.pelvis.setFromEuler(euler.set(pitch * 0.45 + arch * 0.2, m.yaw, -tilt * 0.5, 'YXZ'));
  fk.chest.setFromEuler(euler.set(pitch - arch, m.twist, -tilt, 'YXZ'));
  fk.spine.copy(fk.pelvis).slerp(fk.chest, 0.5);
  fk.back.copy(fk.chest).invert();
  const step = (from: THREE.Vector3 | string, to: string, r: THREE.Quaternion): void => {
    jointOf(rest, left, to, fk.to).sub(typeof from === 'string' ? jointOf(rest, left, from, fk.d) : from).applyQuaternion(r);
    fk.at.add(fk.to);
  };
  fk.at.set(0, m.hip * hipY, 0);
  step(fk.hips.set(0, hipY, 0), 'spine', fk.pelvis);
  step('spine', 'chest', fk.spine);
  const chest = fk.chestAt.copy(fk.at);
  /** Where the wrist is, and which way the elbow points. */
  const arm = (shoulder: string, upArm: N3, foreArm: N3, usual: N3): [THREE.Vector3, N3] => {
    fk.at.copy(chest);
    step('chest', shoulder, fk.chest);
    fk.sh.copy(fk.at);
    fk.up.set(...upArm);
    fk.fore.set(...foreArm);
    fk.wr.copy(fk.sh).addScaledVector(fk.up, upper).addScaledVector(fk.fore, fore);
    const line = fk.to.subVectors(fk.wr, fk.sh).normalize();
    fk.pole.copy(fk.up).addScaledVector(line, -fk.up.dot(line)).applyQuaternion(fk.back).add(fk.d.set(...usual).multiplyScalar(0.05)).normalize();
    return [fk.wr.clone(), fk.pole.toArray()];
  };
  const [free, bow] = arm('shoulderL', m.upL, m.foreL, BOW);
  const [wrist, elbow] = arm('shoulderR', m.upR, m.foreR, ELBOW);
  // From the wrist to the middle of the hand that holds the racket: as much along the forearm as a wrist allows.
  const d = fk.d.set(...m.racket);
  const angle = clamp(Math.acos(clamp(fk.fore.dot(d), -1, 1)), Math.PI - HELD[1], Math.PI - HELD[0]);
  const side = fk.to.copy(fk.fore).addScaledVector(d, -fk.fore.dot(d)).normalize();
  wrist.addScaledVector(d, Math.cos(angle) * fist).addScaledVector(side, Math.sin(angle) * fist);
  return {
    u: 0, r: [wrist.x / s, wrist.y / hs, wrist.z / s], d: m.racket, l: [free.x / s, free.y / hs, free.z / s], twist: m.twist, pitch, arch, tilt, low: ((1 - m.hip) * hipY) / s,
    elbow, bow, hold: m.hold, taken: 1, hips: m.yaw,
  };
}

const nearest = new Map<Take, number>();
/** How near to the middle of the head an arm comes in a take, in metres for somebody of 1.8 m: the forearm or the hand, of both arms the nearest. */
export function nearsHead(take: Take, D: Dims): number {
  let least = nearest.get(take);
  if (least === undefined) {
    least = Infinity;
    for (const u of GRID) {
      if (u < -LOW.before || u > LOW.after) continue;
      const m = momentOf(take, u);
      keyOf(m, D, false);
      const head = fk.at.copy(fk.chestAt);
      for (const [from, to] of [['chest', 'neck'], ['neck', 'head']] as const) head.add(jointOf(D.rest, false, to, fk.to).sub(jointOf(D.rest, false, from, fk.d)).applyQuaternion(fk.chest));
      head.add(fk.to.set(0, HEAD * D.s, 0).applyQuaternion(fk.chest));
      for (const [shoulder, up, fore, held] of [['shoulderR', m.upR, m.foreR, m.racket], ['shoulderL', m.upL, m.foreL, null]] as const) {
        const elbow = jointOf(D.rest, false, shoulder, V()).sub(jointOf(D.rest, false, 'chest', fk.d)).applyQuaternion(fk.chest).add(fk.chestAt).addScaledVector(fk.to.set(...up), D.upper);
        const wrist = elbow.clone().addScaledVector(fk.to.set(...fore), D.fore);
        nearHead({ elbow, wrist, held: held ? V(...held).multiplyScalar(HOLDS * D.s) : V(), head }, fk.to);
        least = Math.min(least, fk.to.length() / D.s);
      }
    }
    nearest.set(take, least);
  }
  return least;
}

const raising = Q();
/** The way of a racket that goes up along with the arm. */
function raisedBy(d: N3, { around, angle }: Raised, much: number): N3 {
  return fk.d.set(...d).applyQuaternion(raising.setFromAxisAngle(fk.to.set(...around), angle * much)).toArray();
}

/** Metres per second from which the racket arm begins to swing along with a run, and in how many more it does so all the way. The free arm does so sooner. */
const SWINGS_ALONG = { racket: [1.8, 2.4], free: [0.5, 1.1] } as const;
/** How far the head of the racket points ahead in a run, at least, and to the side that is away from the body when the hand is behind it. And how far to its own side the elbow of an arm that hangs points at least. */
const BESIDE = { ahead: 0.3, out: -0.2, elbow: 0.25 } as const;
/** How much of a further lean the racket doesn't go along with, and how many metres the hands come up, and ahead or the elbows would end up in the belly, for every radian of it. */
const HEAD_UP = { racket: 0.8, hands: 0.12 } as const;
/** Not more than `most`, and close to it already a bit less. */
const notOver = (v: number, most: number): number => most - 0.12 * Math.log1p(Math.exp((most - v) / 0.12));
/**
 * A moment of a recording as a pose of this body. Nobody in the recordings has a racket. So whoever stands or goes slowly carries it as in `ready`, in front
 * of the chest and along with it, and the faster they run, the more the arms do what the arms in the recording did. `hangs`: from 0 to 1, how much the racket hangs down.
 * `holds`: how much each hand, the one with the racket first, keeps it where it is instead. `sprints`: how much they run as hard as they can.
 */
function carried(m: Moment, D: Dims, left: boolean, ready: Key, speed: number, hangs: number, holds: readonly [number, number], sprints: number): Key {
  const key = keyOf(m, D, left);
  const hs = D.shoulderY / 1.42;
  const { is, was, along } = bodyOf(ready, key, D, left);
  const arm = ([from, more]: readonly [number, number]): number => Math.max(hangs * 0.75, smooth((speed - from) / more));
  const [racket, free] = [Math.max(sprints, arm(SWINGS_ALONG.racket)) * (1 - holds[0]), Math.max(sprints, arm(SWINGS_ALONG.free)) * (1 - holds[1])];
  /** How much of the swing of that arm there is in the racket arm: whoever runs as hard as they can needs both. */
  const pumps = 0.08 + mix(0.62, 0.9, sprints) * racket;
  const lerp = (a: N3, b: N3, k: number): N3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const [r, l] = [along(ready.r), along(ready.l)];
  const still = fk.to.set(...ready.d).normalize().applyQuaternion(was.back).applyQuaternion(is.turn).toArray();
  // Whoever leans further forward for the ball keeps the head of the racket up, and the hands a little.
  const bent = clamp(key.pitch - ready.pitch, 0, 0.5) * (1 - hangs);
  still[1] += HEAD_UP.racket * bent;
  for (const hand of [r, l]) {
    hand[1] += HEAD_UP.hands * bent;
    hand[2] += HEAD_UP.hands * bent;
  }
  // In a run the racket follows the forearm, with its head up a little. On a walk it hangs.
  const swings = fk.to.set(...m.foreR).multiplyScalar(0.8).add(fk.d.set(0.15, mix(0.75, -0.3, hangs), mix(0.1, 0.35, hangs))).normalize().applyQuaternion(is.back);
  // But the head never swings behind the back: it keeps pointing ahead, and beside the body when the hand goes back.
  const behind = smooth((0.2 - fk.d.set(key.r[0] * D.s, key.r[1] * hs, key.r[2] * D.s).sub(is.at).applyQuaternion(is.back).z / D.s) / 0.3);
  swings.x = notOver(swings.x, mix(0.45, BESIDE.out, Math.max(behind, hangs)));
  swings.z = -notOver(-swings.z, -BESIDE.ahead);
  const runs = swings.normalize().applyQuaternion(is.turn).toArray();
  // Nor does an elbow go into the body while the arm hangs: whoever was recorded may have had their arms crossed.
  const outside = ([x, y, z]: N3, side: 1 | -1): N3 => [mix(x, side * -notOver(-side * x, -BESIDE.elbow), hangs), y, z];
  return {
    ...key, r: lerp(r, key.r, pumps), l: lerp(l, key.l, free), d: lerp(still, runs, pumps), hold: (ready.hold ?? 0) * (1 - free), aim: ready.aim ?? 0,
    elbow: outside(lerp(ready.elbow ?? ELBOW, key.elbow ?? ELBOW, racket), -1), bow: outside(lerp(ready.bow ?? BOW, key.bow ?? BOW, free), 1),
  };
}
/** The same pose with the racket somewhere else, and the hand that helps to hold it. */
const shifted = (k: Key, [x, y, z]: N3): Key => ({ ...k, r: [k.r[0] + x, k.r[1] + y, k.r[2] + z], l: [k.l[0] + x, k.l[1] + y, k.l[2] + z] });
/** What somebody does with their hands, in the pose that they are in. */
function doing(key: Key, act: Act, { is, along }: ReturnType<typeof bodyOf>): Key {
  const turned = (d: N3): N3 => fk.d.set(...d).normalize().applyQuaternion(is.turn).toArray();
  return {
    ...key, r: act.r ? along(act.r) : key.r, d: act.d ? turned(act.d) : key.d, l: act.l ? along(act.l) : key.l, twist: key.twist + (act.twist ?? 0),
    ...(act.bow ? { bow: act.bow } : {}), ...(act.r || act.l || act.brow ? { hold: 0 } : {}),
  };
}
/** Takes a place that belongs to the body of one pose to where that is in another one. */
function bodyOf(from: Key, to: Key, D: Dims, left: boolean): { is: Chest; was: Chest; along: (at: N3) => N3 } {
  const hs = D.shoulderY / 1.42;
  const [is, was] = [chestOf(to, D, left), chestOf({ ...from, arch: 0, tilt: 0, hips: 0, twist: 0 }, D, left)];
  const along = (at: N3): N3 => {
    fk.to.set(at[0] * D.s, at[1] * hs, at[2] * D.s).sub(was.at).applyQuaternion(was.back).applyQuaternion(is.turn).add(is.at);
    return [fk.to.x / D.s, fk.to.y / hs, fk.to.z / D.s];
  };
  return { is, was, along };
}
/** Hands, elbows and racket of a pose, for a chest somewhere else. */
function armsOf(key: Key, { at, back }: Chest, to: Chest, D: Dims): Pick<Key, 'r' | 'l' | 'd' | 'elbow' | 'bow'> {
  const hs = D.shoulderY / 1.42;
  const turned = (d: N3): N3 => fk.to.set(...d).applyQuaternion(back).applyQuaternion(to.turn).toArray();
  const moved = ([x, y, z]: N3): N3 => {
    fk.to.set(x * D.s, y * hs, z * D.s).sub(at).applyQuaternion(back).applyQuaternion(to.turn).add(to.at);
    return [fk.to.x / D.s, fk.to.y / hs, fk.to.z / D.s];
  };
  return { r: moved(key.r), l: moved(key.l), d: turned(key.d), elbow: key.elbow ?? ELBOW, bow: key.bow ?? BOW };
}
/** The same pose with the shoulders turned further, and the arms along with them. */
const coiled = (key: Key, twist: number, D: Dims, left: boolean): Key => {
  const to = { ...key, twist };
  return { ...to, ...armsOf(key, chestOf(key, D, left), chestOf(to, D, left), D) };
};
interface Chest { at: THREE.Vector3; turn: THREE.Quaternion; back: THREE.Quaternion }
/** Where the chest of a pose is, and how it is turned. */
function chestOf(key: Key, { hipY, s, rest }: Dims, left: boolean): Chest {
  const [arch, tilt] = [key.arch ?? 0, key.tilt ?? 0];
  const pelvis = Q().setFromEuler(euler.set(key.pitch * 0.45 + arch * 0.2, key.hips ?? 0, -tilt * 0.5, 'YXZ'));
  const turn = Q().setFromEuler(euler.set(key.pitch - arch, key.twist, -tilt, 'YXZ'));
  const spine = jointOf(rest, left, 'spine', V());
  const at = jointOf(rest, left, 'chest', V()).sub(spine).applyQuaternion(pelvis.clone().slerp(turn, 0.5));
  at.add(spine.sub(V(0, hipY, 0)).applyQuaternion(pelvis)).add(V(0, hipY - key.low * s, 0));
  return { at, turn, back: turn.clone().invert() };
}

const tmp = { a: V(), b: V(), c: V(), d: V(), m: M(), q: Q(), r: Q() };
const j = {
  hips: V(), waist: V(), chest: V(), neck: V(), head: V(), shL: V(), shR: V(), hip: V(), handL: V(), handR: V(), elL: V(), elR: V(), swayL: V(), swayR: V(), knee: V(), ankle: V(), ball: V(),
  dir: V(), front: V(), up: V(), pole: V(), grip: V(), clav: V(), fist: V(),
};
const rot = { root: M(), pelvis: M(), spine: M(), chest: M(), head: M(), neck: M(), eyes: M(), clav: M() };
const euler = new THREE.Euler();

/** What never changes about somebody: how their hands lie on their arms when they hang loose. */
interface Loose { hand: THREE.Quaternion; arm: THREE.Quaternion }
const loose = new WeakMap<Joints, [Loose, Loose]>();
function looseOf(r: Joints, left: boolean): [Loose, Loose] {
  const had = loose.get(r);
  if (had) return had;
  const of = (side: 'L' | 'R'): Loose => {
    const p = (name: string): THREE.Vector3 => mirrored(r[name + side]!, left);
    const front = inside(p('shoulder'), p('elbow'), p('wrist'), V());
    const arm = Q().setFromRotationMatrix(orient(M(), V(), p('shoulder').sub(p('elbow')), front));
    const fore = Q().setFromRotationMatrix(orient(M(), V(), p('elbow').sub(p('wrist')), front));
    const free = (side === 'L') === !left;
    const hand = Q().setFromRotationMatrix(orient(M(), V(), p('wrist').sub(free ? p('middle') : mirrored(holds(r, side), left)), p('index').sub(p('pinky'))));
    return { hand: fore.invert().multiply(hand), arm };
  };
  // The free arm first, as if it were the left one.
  const both: [Loose, Loose] = left ? [of('R'), of('L')] : [of('L'), of('R')];
  loose.set(r, both);
  return both;
}
const mirrored = (p: THREE.Vector3, left: boolean): THREE.Vector3 => V(left ? -p.x : p.x, p.y, p.z);

/** Mirrors a bone's place and rotation left to right. */
function flip(m: THREE.Matrix4): void {
  const e = m.elements;
  for (const i of [1, 2, 4, 8, 12]) e[i] = -e[i]!;
}

/** How far `q` turns around its own y axis. */
const twistOf = (q: THREE.Quaternion): number => wrap(2 * Math.atan2(q.y, q.w));
const TURN = V(0, 1, 0);
/**
 * Takes a hand, as its forearm sees it, this `share` of the way to how it is in `to`. It turns over along the forearm and bends apart from that: the shortest way for half a turn can be to fold it back onto the arm. Changes both.
 */
function turnOver(hand: THREE.Quaternion, to: THREE.Quaternion, share: number): void {
  const [from, until] = [twistOf(hand), twistOf(to)];
  hand.multiply(turn.setFromAxisAngle(TURN, -from));
  to.multiply(turn.setFromAxisAngle(TURN, -until));
  hand.slerp(to, share).multiply(turn.setFromAxisAngle(TURN, from + wrap(until - from) * share));
}
const turn = new THREE.Quaternion();
/** How far the skin of an arm goes along with a turn of `r`. Half a turn to the left is half a turn to the right as well, so near there it goes back. */
const skinOf = (r: number): number => r * (1 - smooth((Math.abs(r) - 2.3) / (Math.PI - 2.3)));

/** How much a free hand that is up points at the ball, from 0 to 1. The rest is how it was held in the take. */
const POINTS = 0.8;
/** How much higher a shoulder gets when the arm stretches up all the way, in metres. And how much higher it is for an overhead than somebody who stands there untwisted would have it. */
const RISES = 0.07;
/**
 * Whoever taps out a ball that is almost too high makes themselves as long as they can before they jump for it: further up on the toes, in metres for somebody of 1.8 m, the shoulder
 * higher, in radians, and the ball up to so many metres above the middle of the racket.
 */
const TIPTOE = { toes: 0.1, shoulder: 0.35, above: 0.06 } as const;
const SHRUGS = 0.16;

/**
 * From how high a foot follows the whole way that it went in a recording, in metres: below that it is a step, and only where it comes down counts. Only in a stroke: in a run
 * the legs come up as high. `by` is how much of that can come or go in a second, and `lets` how fast a leg that is still out comes back when the stroke is over.
 * In the last `lands` seconds it goes to where it will stand. A foot that is down with more than `cut` seconds to go belongs to another recording, and so does one that goes at more than `leaps` m/s.
 */
const SWINGS_OUT = { from: 0.14, more: 0.14, by: 8, lets: 14, lands: 0.18, cut: 0.05, leaps: 20 } as const;
/** The same for a leg that stays behind: from how far away from the hips, in metres for somebody of 1.8 m. Less when it is further than `near` from where the recording has it, and not at all `far` beyond that: then the two are not at the same step, and the foot would shoot there and back. */
const TRAILS = { from: 0.7, more: 0.15, near: 0.45, far: 0.35 } as const;
/** How much further than in the recording the shoulders would have to turn to wait for a ball, in radians, before somebody doesn't do that: from `more` further on not at all. */
const OTHER_SIDE = { from: 0.7, more: 0.6 } as const;
/** How much of their bent knees somebody stretches for a ball that is too high for the arm, before they jump for it. */
const STRETCHES = 0.7;
/**
 * A split step, as measured in 546 of them on film. In seconds from the hit of the other pair: when it starts, when they are off the floor the highest,
 * when they are lowest after they came down, and when it is over. Then how high the feet get, how much further apart each of them comes down, and how
 * deep the knees go, in metres.
 */
const SPLIT = { starts: SPLIT_FROM, top: SPLIT_TOP, low: 0.34, over: 0.66, high: 0.035, wide: 0.08, deep: 0.08, late: 0.07 } as const;
/** From 0 to 1 and back, with the top at `top`. */
const bump = (u: number, from: number, top: number, to: number): number => (u < top ? smooth((u - from) / (top - from)) : 1 - smooth((u - top) / (to - top)));

/** A fist: how far that hand is from its shoulder to the side, up and to the front, and how much higher a big one is before and after it is pulled down, where the elbow is, and where the thumb points. The elbow stays below it, also for somebody who leans into a run. */
const FIST = { side: 0.03, at: -0.27, ahead: 0.27, up: 0.27, down: 0.09, elbow: V(0.4, -0.85, -0.3).normalize(), thumb: [0.55, 0.3, -0.75] as N3 } as const;

/**
 * A high five. In radians: how far that shoulder goes back before it and forward with it, how far they lean into it, how much they nod afterwards, how far a low and a high palm is turned to
 * the inside, how far the fingers point outside there, how far a wrist bends, and how fast a hand turns over in it, a second. In metres from the shoulder: where the hand waits (aside, lower
 * than where it goes, and ahead), how far it is pulled back, and how far it falls and comes back then. The elbow stays low.
 * The hand with the racket goes back by `against`, and the racket hangs down more, and when the next film takes over it comes back this fast (`returns`, a second).
 */
const CLAP = {
  back: 0.16, strike: 0.26, leans: 0.07, nods: 0.13, inward: [1, 0.25], over: [0.6, -0.2],
  bends: 1.1, turns: 16, side: 0.05, under: 0.05, ahead: 0.33, pulls: 0.1, drops: 0.26, leaves: 0.16, thick: 0.022, against: 0.07, hangs: 0.5, returns: 4, elbow: V(0.45, -0.85, -0.25).normalize(),
} as const;
/** Saying sorry: how far they nod and lean into it, in radians, where the thumb of the open hand points, and how much the fingers go up from where the arm below the elbow goes. */
const PLEADS = { nods: 0.16, leans: 0.05, thumb: [-0.95, 0.1, 0.1] as N3, up: 1.2 } as const;
const [fingers, palmTo] = [V(), V()];

/** Seconds before and after a hit in which the hips go to a ball that the arm doesn't reach by itself, and come back. */
const GOES = 0.32;
/** How that ball changes on the way: this quickly the way of the hips follows. And this quickly the last centimetres go away again that were only needed at the ball itself. */
const LEARNS = 30;
const FADES = 25;
/** Works out beforehand how far the hips have to go at the hits that are close, so that they do it bit by bit. */
function foresee(f: Figure, p: Puppet, a: Cue): void {
  p.goes = p.goes.filter((g) => Math.abs(a.t - g.t) < GOES && a.swings.some((s) => Math.abs(s.t - g.t) < 0.1));
  for (const s of a.swings) {
    if (!s.stands || s.dive || Math.abs(a.t - s.t) > GOES) continue;
    let going = p.goes.find((g) => Math.abs(g.t - s.t) < 0.1);
    const is = [s.kind, s.take, s.t, s.at.x, s.at.y, s.at.z, s.stands.x, s.stands.z, p.aways.leans(s.t, LOOKS.every)].map((x) => (typeof x === 'number' ? x.toFixed(2) : x)).join();
    if (!going || (going.for !== is && a.t < s.t)) {
      const then: Puppet = Object.assign(Object.create(Object.getPrototypeOf(p) as object) as Puppet, p, { dt: 0, turn: p.want - p.after, free: 0, sways: { x: 0, z: 0 }, sides: [new Map(), new Map()] satisfies Puppet['sides'] });
      const to = pose(f, then, { ...a, t: s.t, ...s.stands }, true);
      going ??= { t: s.t, for: is, hips: { ...to.hips }, back: { ...to.back }, to };
      Object.assign(going, { t: s.t, for: is, to });
      if (!p.goes.includes(going)) p.goes.push(going);
    }
    const k = 1 - Math.exp(-LEARNS * p.dt);
    for (const part of ['hips', 'back'] as const) for (const i of ['x', 'y', 'z'] as const) going[part][i] += (going.to[part][i] - going[part][i]) * k;
  }
}

/** Works out beforehand where the trunk, an arm or the racket is in the way of a ball that goes by, and how far it has to make room for that. */
function looksOut(f: Figure, p: Puppet, a: Cue): void {
  const { aways } = p;
  const { past, path } = a;
  if (!(p.dt > 0)) return;
  const [now, soon] = past ? [past(0), past(0.01)] : [];
  if (now && soon) aways.flies.set(soon.x - now.x, soon.y - now.y, soon.z - now.z).normalize();
  for (let n = Math.ceil(a.t / LOOKS.every); past && path && n * LOOKS.every < a.t + LOOKS.sees[0]; n++) {
    const u = n * LOOKS.every - a.t;
    // Again when it comes nearer: by then it is clearer how they will stand.
    const seen = LOOKS.sees.findLastIndex((q) => u < q);
    if ((aways.rooms.get(n)?.seen ?? -1) >= seen) continue;
    const at = past(u);
    // Most of the time it is far away, and then nothing has to be worked out.
    if (!at || at.y > 2.6 || Math.hypot(at.x - a.x, at.z - a.z) > LOOKS.near + LOOKS.runs * u) continue;
    const by = path(u);
    if (Math.hypot(at.x - a.x - by.x, at.z - a.z - by.z) > LOOKS.near) continue;
    const then: Puppet = Object.assign(Object.create(Object.getPrototypeOf(p) as object) as Puppet, p, {
      dt: 0, turn: p.soon(u), sides: [new Map(), new Map()] satisfies Puppet['sides'], holds: [...p.holds], out: p.out.map((o) => o.map(([is, by]) => [is, by] as [number, number])), clear: { is: { ...p.clear.is }, by: { ...p.clear.by } }, kept: { is: { ...p.kept.is }, by: { ...p.kept.by } },
    });
    pose(f, then, { ...a, t: a.t + u, x: a.x + by.x, z: a.z + by.z }, false, (parts, local) => {
      const balls = [-0.5, -0.25, 0, 0.25, 0.5].flatMap((q) => {
        const [b, me] = [past(u + q * LOOKS.every), path(u + q * LOOKS.every)];
        return b ? [V(...local({ x: b.x - me.x + by.x, y: b.y, z: b.z - me.z + by.z }))] : [];
      });
      const hit = a.swings.reduce((least, s) => (s.t > a.t && s.from === undefined ? Math.min(least, s.t - a.t - u) : least), 9);
      const [from, to] = [past(u - LOOKS.every / 2), past(u + LOOKS.every / 2)];
      if (balls.length > 1) aways.add(n, givesWay(parts, balls, f.dims.s, hit, !!from && !!to && to.z < from.z), seen);
    });
  }
  aways.goOn(a.t, p.dt, LOOKS.every);
}
/** How often that is looked at and how many seconds before. And how near the ball is then, in metres, for somebody who runs so many metres per second at most. */
const LOOKS = { every: 0.025, sees: [0.27, 0.16, 0.08], near: 1.35, runs: 8 } as const;

/**
 * At a low ball the arms come down beside the knees: how high the ball is at most, in metres, from how many seconds before the hit until how many after it. Somebody like them goes so many
 * seconds ahead, in steps of so many, and sets off again from where they are every so many seconds. And how near the ball is then too. What stays free, in metres from the
 * middle of the leg: for the arms, the racket and the ball. And how fast a knee turns for it at most, in radians per second.
 */
const LOW = { under: 0.95, before: 0.42, after: 0.65, every: 1 / 30, sees: 0.3, again: 0.13, ball: 0.04, arm: 0.125, handle: 0.105, face: 0.09, across: 0.11, leads: 0.055, quick: 36, turns: 8 } as const;
/**
 * A take in which an arm comes nearer to the middle of the head than `near` can bring it through the head of another body: about one in three. For so many seconds it is kept where an arm
 * went past, this quickly an arm follows what is worked out, and so many seconds later it is there.
 */
const PAST_HEAD = { near: 0.26, keeps: 0.16, quick: 90, sooner: 0.02 } as const;
/** The same person as a copy, for everything that changes from one picture to the next. What only `advance` changes stays as it is. */
function twin<T>(v: T, deep = 0): T {
  if (v === null || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (v instanceof Map) return new Map([...(v as Map<unknown, unknown>)].map(([k, w]) => [k, twin(w, deep + 1)])) as T;
  if (Array.isArray(v)) return v.map((w) => twin(w as unknown, deep + 1)) as T;
  if (v instanceof THREE.Vector3) return v.clone() as T;
  const kind = Object.getPrototypeOf(v) as object;
  if (deep > 0 && kind !== Object.prototype && !(v instanceof Detour)) return v;
  const out = Object.create(kind) as Record<string, unknown>;
  for (const k in v) out[k] = k === 'flow' || k === 'act' || k === 'scout' ? v[k] : twin(v[k], deep + 1);
  return out as T;
}
/** How much the hand with the racket holds: from the wrist to the other end of the hand, in metres for somebody of 1.8 m. */
const HOLDS = 0.1;
/** Works out beforehand how the arms go around the head, and how far the knees have to turn to let the arms and the racket by. */
function makesRoom(f: Figure, p: Puppet, a: Cue): void {
  if (!(p.dt > 0)) return;
  // Looking ahead takes as long as drawing the body, so only whoever needs it does that.
  const needs = (o: Swing): boolean => o.at.y < LOW.under || (o.take !== undefined && nearsHead(TAKES[o.take]!, f.dims) < PAST_HEAD.near);
  const s = a.swings.find((o) => !o.trick && !o.dive && a.t > o.t - LOW.before && a.t < o.t + LOW.after && needs(o));
  p.bent = [0, 0];
  if (!s) {
    p.scout = null;
    Object.assign(p.yields, [yieldsNot(), yieldsNot()]);
    return;
  }
  const low = s.at.y < LOW.under;
  const round = Math.floor((a.t - s.t + LOW.before) / LOW.again);
  if (p.scout?.hit !== s.t || p.scout.round < round) p.scout = { hit: s.t, round, t: a.t, was: twin(p), arms: p.scout?.hit === s.t ? p.scout.arms : [[], []], coming: p.scout?.hit === s.t ? p.scout.coming : [], last: null };
  const { scout } = p;
  const size = f.dims.s;
  for (let n = 0; n < 4 && scout.t < a.t + LOW.sees; n++) {
    scout.t += LOW.every;
    const u = scout.t - a.t;
    const by = a.path ? a.path(u) : { x: a.vx * u, z: a.vz * u };
    const then = scout.was;
    const free = freeAt(a, u);
    const sways = smooth(p.flowing) * free;
    Object.assign(then, { dt: LOW.every, turn: p.soon(u), settle: Math.max(0, then.settle - LOW.every / 0.22), free, sways: { x: p.balance.off.x * sways, z: p.balance.off.z * sways } });
    pose(f, then, { ...a, t: scout.t, x: a.x + by.x, z: a.z + by.z }, false, ({ r, l, racket, head }, local) => {
      for (const [i, [, elbow, wrist]] of [r, l].entries()) {
        const off = V();
        const on = nearHead({ elbow: elbow!, wrist: wrist!, held: i ? V() : V().subVectors(racket.at, wrist!).setLength(HOLDS * size), head: head.at }, off);
        scout.arms[i] = [...scout.arms[i]!.filter((c) => c.round === scout.round || Math.abs(c.t - scout.t) > LOW.every / 2), { t: scout.t, round: scout.round, off, on, front: head.front }];
      }
      if (!low) return;
      const way = V().subVectors(racket.at, r[2]!).normalize();
      const wide = V().crossVectors(way, racket.face).normalize().multiplyScalar(LOW.across * size);
      const tip = V().copy(racket.at).addScaledVector(way, 0.1 * size);
      const things: Near[] = [
        { from: r[1]!, to: r[2]!, room: LOW.arm * size }, { from: l[1]!, to: l[2]!, room: LOW.arm * size }, { from: r[2]!, to: tip, room: LOW.handle * size },
        ...[1, -1].map((side) => ({ from: V().copy(racket.at).addScaledVector(wide, side), to: V().copy(tip).addScaledVector(wide, side), room: LOW.face * size })),
      ];
      if (Math.abs(scout.t - s.t) < LOW.ball) {
        const ball = V(...local({ x: s.at.x - by.x, y: s.at.y, z: s.at.z - by.z }));
        things.push({ from: ball, to: ball, room: YIELDS.room * size });
      }
      const counts = smooth((s.t + LOW.after - scout.t) / 0.2);
      const legs = then.limbs.map((leg): Bent => [leg[0].clone(), leg[1].clone(), leg[2].clone()]);
      const near = legs.map((leg) => tooNear(leg, things));
      // A racket goes a long way from one look to the next: also where it is in between.
      const { last } = scout;
      if (last) {
        const half = (p: THREE.Vector3, q: THREE.Vector3): THREE.Vector3 => V().lerpVectors(p, q, 0.5);
        const mid = things.slice(0, last.things.length).map((q, k) => ({ from: half(q.from, last.things[k]!.from), to: half(q.to, last.things[k]!.to), room: q.room }));
        legs.forEach((leg, i) => tooNear([half(leg[0], last.legs[i]![0]), half(leg[1], last.legs[i]![1]), half(leg[2], last.legs[i]![2])], mid).forEach((much, k) => { near[i]![k] = Math.max(near[i]![k]!, much); }));
      }
      scout.last = { things: things.slice(0, 5), legs };
      scout.coming = scout.coming.filter((c) => c.round === scout.round || c.t > scout.t + LOW.every / 2);
      scout.coming.push({ t: scout.t, round: scout.round, near: near.map((ways) => ways.map((much) => much * counts)) });
    });
  }
  for (const i of [0, 1] as const) {
    const is = p.yields[i];
    scout.arms[i] = scout.arms[i].filter((c) => c.t > a.t - PAST_HEAD.keeps).sort((c, d) => c.t - d.t);
    const needs = roomFor(scout.arms[i], a.t + PAST_HEAD.sooner, size, is);
    [is.much, is.speed] = springs(is.much, is.speed, needs, PAST_HEAD.quick, p.dt);
    if (needs === 0 && is.much < 0.002) is.way = null;
  }
  scout.coming = scout.coming.filter((c) => c.t > a.t).sort((c, d) => c.t - d.t);
  const { coming } = scout;
  if (!coming.length) return;
  const starts = (coming[0]!.t - a.t) / LOW.every;
  p.bent = [0, 1].map((i) => {
    const now = p.opens[i]!.is;
    const turns = turnsFor(coming.map((c) => c.near[i]!), now, starts);
    const at = LOW.leads / LOW.every - starts;
    return at < 0 ? mix(now, turns[0]!, 1 + at / Math.max(0.05, starts)) : mix(turns[Math.floor(at)] ?? 0, turns[Math.floor(at) + 1] ?? 0, at % 1);
  });
}

/** How high the leg goes after this smash. Whoever turns out to run on right away puts it down sooner, but not in one picture. */
function landsWith(p: Puppet, s: Swing, { t, path }: Cue): number {
  const [from, to] = [path!(s.t - t), path!(s.t + LANDED - t)];
  const much = s.swings! * staysFor(Math.hypot(to.x - from.x, to.z - from.z)) * smooth(((p.goes.find((g) => Math.abs(g.t - s.t) < 0.1)?.to.high ?? 1) - SQUATS.none) / SQUATS.over);
  // So low that there is nothing to see of it: then it is an ordinary landing until the end.
  const had = p.lands?.t === s.t ? p.lands.much : much < SEEN ? 0 : much;
  if (p.lands?.t === s.t && !p.lands.swings) return 0;
  const now = had + clamp(much - had, -PUTS_DOWN * p.dt, PUTS_DOWN * p.dt);
  if (p.lands?.t !== s.t) p.lands = { t: s.t, much: now, swings: had > 0, foot: null, place: null, leaves: 0 };
  else if (p.dt > 0) p.lands.much = now;
  return now;
}
/** How much of it goes away in a second then. */
const PUTS_DOWN = 6;
const SEEN = 0.3;
/** In how many seconds a foot that comes down goes to its place for a long step to the next ball instead. */
const LEAVES_FOR = 0.18;
/** How high the hips are, in metres for somebody of 1.8 m, up to which nobody can throw a leg up, and over how many more it comes back: out of a squat that looks like tipping over. */
const SQUATS = { none: 0.68, over: 0.09 } as const;

export function poseFigure(f: Figure, p: Puppet, a: Cue): void {
  a = shifts(f, p, a);
  foresee(f, p, a);
  looksOut(f, p, a);
  makesRoom(f, p, a);
  pose(f, p, a, false);
}

/** How far above the hips the middle of the weight is along the back, for somebody of 1.8 m whose legs weigh something too. */
const WEIGHT = 0.24;
/** Seconds from a hit from which the hips begin to do that, and in which all of it comes: on the ball they are exactly where the stroke wants them. */
const FREES = { from: 0.1, time: 0.25 } as const;
/** How free the hips are for that so many seconds from now: not in a stroke, because there the ball says where they are. */
const freeAt = (a: Cue, u: number): number => a.swings.reduce((least, s) => Math.min(least, smooth((Math.abs(a.t + u - s.t) - (a.t + u > s.t && s.falls ? TUMBLE_LASTS - 0.3 : s.lunge || s.dive || s.swings || goesBetween(s) ? 0.6 : FREES.from)) / FREES.time)), (1 - (a.does?.stoop ?? 0)));
/** How much the hips go from one foot over the other: not in a stroke or for a ball that they pick up, because there the ball says where they are. */
function shifts(f: Figure, p: Puppet, a: Cue): Cue {
  const { balance } = p;
  const { path } = a;
  const size = f.dims.hipY / LEG;
  const free = (u: number): number => freeAt(a, u);
  if (path && p.feet && p.flow) {
    balance.step(p.dt, { path: (u) => { const { x, z } = path(u); return { x: a.x + x, z: a.z + z }; }, weight: p.weight, feet: p.feet, free, size });
  } else balance.reset();
  p.free = free(0);
  const much = smooth(p.flowing) * p.free;
  p.sways.x = balance.off.x * much;
  p.sways.z = balance.off.z * much;
  return { ...a, x: a.x + p.sways.x, z: a.z + p.sways.z };
}

/** `asks`: only how much further than by themselves the hips have to go for the ball at this moment. `tells`: only where everything is then. */
function pose(f: Figure, p: Puppet, a: Cue, asks: boolean, tells?: (parts: Parts & { head: { at: THREE.Vector3; front: THREE.Vector3 } }, local: (at: Swing['at']) => N3) => void): Reaching['to'] {
  const D: Dims = f.dims;
  const { rest } = D;
  const { t, five } = a;
  const hand = p.left ? -1 : 1;
  const speed = Math.hypot(a.vx, a.vz);
  /** Where the body is, and not its hips: see `shifts`. */
  const home: P2 = { x: a.x - p.sways.x, z: a.z - p.sways.z };
  const yaw = baseYaw(p.seat) + p.turn;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // World to body: x = left, z = forward.
  const toLocal = (wx: number, wz: number): [number, number] => [(wx * cos - wz * sin) * hand, wx * sin + wz * cos];
  /** Where something in the scene is, seen from the body. */
  const local = (at: Swing['at']): N3 => {
    const [x, z] = toLocal(at.x - a.x, at.z - a.z);
    return [x, at.y, z];
  };
  const toWorld = (x: number, z: number): [number, number] => [x * hand * cos + z * sin, -x * hand * sin + z * cos];
  const hs = D.shoulderY / 1.42;

  // Which swing, if any.
  const theirs = p.manner.waits.racket;
  const alert = shifted(a.skill > 0 ? mixKey({ u: 0, ...READY }, { u: 0, ...ALERT }, a.skill) : { u: 0, ...READY }, theirs);
  const held = p.carries && p.carries !== 'hangs' ? smooth(p.held) : 0;
  const [via, holds] = CARRIED[p.carries === 'across' ? 'across' : 'shoulder'];
  /** The racket beside the leg, or on its way from there to where they carry it. */
  const carrying = held <= 0 ? { u: 0, ...CARRY } : held < 0.5 ? mixKey({ u: 0, ...CARRY }, { u: 0, ...via }, 2 * held) : mixKey({ u: 0, ...via }, { u: 0, ...holds }, 2 * held - 1);
  const usual: Omit<Key, 'u'> = a.relaxed ? (held > 0 ? { ...holds, low: RELAXED.low, pitch: RELAXED.pitch } : RELAXED) : p.serves > 0 ? mixKey(alert, { u: 0, ...SERVER }, smooth(p.serves)) : alert;
  const carry = Math.max(a.carry ?? 0, five ? smooth((t - (five.glad ?? five.from)) / 0.5) * (a.relaxed ? smooth((five.at + TOGETHER + 0.5 - t) / 0.5) : 1) : 0);
  /** How much the racket is ready already for a ball that is still far away. In a sprint nobody runs like that. */
  const sets = WAITS.map((k) => smooth(p.sets[k]) * mix(0.85, 1, a.skill) * (1 - Math.max(0.45 * smooth((p.pace - 3.8) / 2), 0.85 * smooth(p.sprinting))));
  const up = Math.max(...sets);
  const setFor = (k: Waits): Key => mixKey({ u: 0, ...SET[k][0] }, { u: 0, ...SET[k][1] }, smooth((p.meets - 0.7) / 0.9));
  const waits = WAITS.reduce<Key>((k, w, i) => (sets[i]! > 0 ? mixKey(k, setFor(w), sets[i]!) : k), { u: 0, ...usual });
  const ready = carry > 0 ? mixKey(waits, carrying, carry) : waits;
  let key: Key = { ...ready, u: 0 };
  /** How much of the body goes along with a recording, and how much by the rules below. */
  const flowing = p.flow ? smooth(p.flowing) : 0;
  const rules = 1 - flowing;
  if (p.flow && flowing > 0) key = mixKey(key, carried(p.flow.moment, D, p.left, key, p.pace, carry * (1 - held), [Math.max(0.85 * carry * held, up), Math.max(p.carries === 'across' ? carry * held : 0, 0.7 * up)], smooth(p.sprinting)), flowing);
  const coil = (1 - carry) * WAITS.reduce((sum, w, i) => sum + COILED[w] * sets[i]!, 0);
  if (coil) key = { ...coiled(key, key.twist + coil, D, p.left), hips: (key.hips ?? 0) + HIPS_TOO * coil };
  /** What they do to pass the time, and how much of it is to be seen. */
  const told = a.acts && a.acts.much > 0 ? a.acts : null;
  const passes = told ? smooth(told.much) : p.acting > 0 && p.act ? smooth(p.acting) : 0;
  const act = told ? told.act : passes > 0 ? ACTS[p.act!.what].at(clamp(p.act!.u / ACTS[p.act!.what].long, 0, 1)) : null;
  const upright = act && bodyOf({ ...key, pitch: 0, low: 0, twist: 0 }, { ...key, twist: key.twist + (act.twist ?? 0) }, D, p.left);
  if (act && upright) key = mixKey(key, doing(key, act, upright), passes, passes, p.sidesOf('acts'));
  const stoop = a.does?.stoop ?? 0;
  const stoops = STOOPS[a.does?.way ?? 'hand'];
  const lifts = a.does?.racket;
  if (stoop > 0) key = mixKey(key, { ...key, ...(a.does?.way === 'hand' ? OUT_OF_THE_WAY : {}), hold: 0 }, stoop, stoop, p.sidesOf('stoops'));
  /** The hips and the chest are a little ahead of the arm: that is where a stroke comes from. */
  let hipTwist = key.twist;
  let chestTwist = key.twist;
  let inSwing = 0;
  /** The same, but not for a tap in the net: that is all arm, and the rest of them stands and walks as it does between two points. */
  let stroke = 0;
  let hop = 0;
  let extraLow = 0;
  let bend = 0;
  let tall = 0;
  let tilt = 0;
  let overhead = 0;
  /** From 0 to 1: they reach up as far as they can for a tap out. See `TIPTOE`. */
  let reaching = 0;
  /** How much of a professional is in this swing. */
  let trained = 0;
  /** How much the knee at the back is on the floor in a low volley. */
  let onKnee = 0;
  /** Where the feet are in the take that goes with it, or in the recording between two strokes. */
  let dance: (Moment & { going: Going; faces: number; lands?: (left: number) => number; much?: number; hangs?: boolean }) | null = p.flow && flowing > 0.5 ? { ...p.flow.moment, going: p.flow.going, faces: yaw } : null;
  let near = 0;
  let heading = '';
  /** The stroke of a moment ago is still in this one. */
  let flows = false;
  /** How far the ball is from where this swing would meet it by itself, and how near that moment is. */
  const missed = { much: 0, x: 0, z: 0 };
  /** How much further back the hand is because the ball is hit hard: the arm does that alone, the body doesn't go along. */
  const whips = V();
  /** How much the ball is too high to sit down for. */
  let tooHigh = 0;
  /** The hit before this one. */
  let earlier = -Infinity;
  for (const s of a.swings) {
    // What a dive looks like is all in `dive.ts`, and a ball between their own legs in `tweener.ts`.
    if (s.dive || goesBetween(s)) continue;
    const u = t - s.t;
    const name = `${s.kind}${s.t.toFixed(2)}`;
    // In a quick exchange the next stroke waits until this one is through the ball.
    const free = earlier + Math.min(0.25, (s.t - earlier) * 0.4);
    earlier = s.t;
    if (t < free) continue;
    // A last long step to a ball looks the same for everybody.
    const { lunge } = s;
    const [aside, ahead] = lunge ? lungeWay(lunge, u, yaw, baseYaw(p.seat) + (AWAY.has(s.kind) ? Math.PI : s.yaw ?? 0), hand) : [0, 0];
    const taps = s.kind === 'tap' ? hand * (s.yaw ?? 0) : null;
    const fun = lunge ? lungeSwing(lunge, { x: aside, z: ahead }, s.at.y, D.sweet, hs, D.s) : taps !== null ? tapSwing(taps) : s.both ? BOTH[s.kind]! : swingAt(s.kind, s.at.y);
    const take = s.take !== undefined && a.skill > 0 ? TAKES[s.take]! : null;
    const pro = a.skill > 0 && !take && !lunge ? (s.both ? BOTH : PRO)[s.kind] : undefined;
    const skill = pro || take ? a.skill : 0;
    const both = pro ? [fun, pro] : [fun];
    const since = s.since ?? 9;
    /** How hard this ball is hit: a volley becomes a punch, and a drive goes faster through the ball. */
    const has = take ? paceOf(take) : 1.5;
    const volleys = s.pace && s.to && !lunge && VOLLEYS.has(s.kind);
    const punch = volleys && !BLOCKS.has(s.kind) ? punchFor(s.pace!, has, since) : 0;
    /** And with how much slice: then the racket comes down through it. Also with hardly any time for it, when it is as short as a block. */
    const chop = volleys ? chopFor(s.cut ?? 0, s.at.y / hs, Math.abs(s.at.z)) * (BLOCKS.has(s.kind) ? 0.8 : 1) : 0;
    const hurry = s.pace && take && DRIVES.has(s.kind) ? hurryFor(s.pace) : 1;
    /** Up to a ball that they don't get. */
    const jumps = s.from !== undefined && !lunge && s.kind !== 'tap';
    const first = jumps ? JUMPS_UP - BEFORE : take ? startOf(since) : Math.min(...both.map((x) => x.prep[0]!.u - BEFORE));
    const last = s.kind === 'tap' ? TAP_LASTS : jumps ? JUMPED : Math.max(...both.map((x) => x.after.at(-1)!.u + AFTER), take ? LASTS : 0, chop > 0 ? CHOPPED + AFTER : 0);
    if (u < first || u > last || t < (s.from ?? -Infinity)) continue;
    // It takes over bit by bit from the one before it, and for a take from how somebody stands ready. And for a ball that they didn't see coming from how they are then.
    const start = Math.max(free, s.t + first, s.from ?? -Infinity);
    /** How long that takes. Whoever hits a ball to the server is still on the way up from the floor by then, and whoever throws themselves at a ball that they don't get doesn't go down faster than people fall. */
    const takes = lunge?.missed ? clamp(1.1 * (s.t - start), 0.12, 0.4) : Math.min(s.kind === 'feed' ? COMES_UP : 0.2, Math.max(0.03, 0.6 * (s.t - start)));
    const over = heading === '' && !take && s.kind !== 'feed' && start === s.t + first ? 1 : smooth((t - start) / takes);
    const before = { key, hips: hipTwist, chest: chestTwist };
    const plain = (x: Swinging): Key => ({ ...x.hit, u: 0, r: ZERO });
    const moment = take ? momentOf(take, 0) : null;
    const best = moment ? keyOf(moment, D, p.left) : null;
    /** Where the shoulder of that arm is then. */
    const real = best ? fk.sh.clone() : null;
    const up = take ? raises(take, s.at.y / hs) : null;
    const hit = pro ? mixKey(plain(fun), plain(pro), skill) : best ? mixKey(plain(fun), { ...best, r: ZERO }, skill) : plain(fun);
    if (pro || s.both) hit.d = arc(hit.d, dip(hit.d, s.at.y / hs, s.both), s.both ? 1 : skill, ZERO);
    // The hand must put the sweet spot on the ball at contact.
    const off = lunge ? { x: aside * farTo(lunge, s.at.y), z: ahead * farTo(lunge, s.at.y) } : taps !== null ? tapAt(taps) : { ...meetsAt(s, take ? 0 : skill) };
    const d = tmp.c.set(...hit.d).normalize().clone();
    if (best && up) {
      off.x = mix(off.x, best.r[0] * D.s + d.x * D.sweet + up.x * D.s, skill);
      off.z = mix(off.z, best.r[2] * D.s + d.z * D.sweet + up.z * D.s, skill);
      hit.d = raisedBy(d.toArray(), up, skill);
      d.set(...hit.d);
    }
    if (s.far) Object.assign(off, further(off, s.far));
    const armLen = (D.upper + D.fore) * 0.985 + D.fist * 0.7;
    const grip: N3 = [off.x - d.x * D.sweet, s.at.y - d.y * D.sweet, off.z - d.z * D.sweet];
    // Whoever had hardly any time for a ball that they don't get, gets even less close to it.
    const close = smooth(1 - Math.abs(u) / 0.16) * (s.from === undefined ? 1 : smooth((s.t - s.from - 0.2) / 0.3));
    if (close > missed.much) {
      const [x, z] = toLocal(s.at.x - a.x + a.vx * u, s.at.z - a.z + a.vz * u);
      Object.assign(missed, { much: close, x: x - off.x, z: z - off.z });
    }
    const above = ABOVE.has(s.kind);
    // For a high ball the body leans over and the shoulder goes up.
    const shoulder: N3 = [-D.shoulderX, D.shoulderY - hit.low + (above ? 0.1 : (UP[s.kind]?.lifts ?? 0) * upTo(s.kind, s.at.y)), 0.06];
    /** How much further the knees and the back of somebody who plays well have to bend to get down to the ball, from 0 to 1. */
    let down = 0;
    const knees = Math.max(0, (s.both ? DEEP_ENOUGH : DEEPEST) - hit.low);
    if (pro) {
      // Turned, leant over and bent back as far as it is then.
      const chest = D.shoulderY - D.waistY + (above ? 0.07 * D.s : 0);
      const at = tmp.a;
      for (; ; down += 0.1) {
        const [arch, low, over] = [hit.arch ?? 0, (hit.low + knees * down) * D.s, hit.pitch + STOOP * down];
        at.set(-D.shoulderX, chest, 0).applyEuler(euler.set(over - arch, hit.twist, -(hit.tilt ?? 0), 'YXZ'));
        at.y += D.waistY - low;
        at.z += 0.2 * arch * D.s - 0.12 * over - 0.1 * low;
        if (down > 1.5 || at.y < grip[1] || Math.hypot(at.x - grip[0], at.y - grip[1], at.z - grip[2]) < armLen * 0.98) break;
      }
      for (let i = 0; i < 3; i++) shoulder[i] = mix(shoulder[i]!, at.getComponent(i), skill);
    }
    // An arm that goes up takes its shoulder along.
    if (real) real.y += RISES * clamp((grip[1] - real.y) / armLen, 0, 1);
    if (real) for (let i = 0; i < 3; i++) shoulder[i] = mix(shoulder[i]! + (above && i === 1 ? SHRUGS : 0), real.getComponent(i), skill);
    // For a trick the body twists and bends far enough to matter: down to a ball that is out of reach. And over the net to one behind it, or to the net itself for a tap in it.
    let { pitch } = hit;
    if (s.kind === s.trick || OVER.has(s.kind) || taps !== null) {
      const chest = D.shoulderY - D.waistY;
      const [sinT, cosT] = [Math.sin(hit.twist), Math.cos(hit.twist)];
      const far = (): number => {
        const ahead = chest * Math.sin(pitch);
        shoulder[0] = ahead * sinT - D.shoulderX * cosT;
        shoulder[1] = D.waistY - hit.low + chest * Math.cos(pitch);
        shoulder[2] = ahead * cosT + D.shoulderX * sinT;
        return Math.hypot(grip[0] - shoulder[0], grip[1] - shoulder[1], grip[2] - shoulder[2]);
      };
      while (far() > armLen && s.kind !== 'back' && pitch < 1.15) pitch += 0.05;
    }
    const flat = (grip[0] - shoulder[0]) ** 2 + (grip[2] - shoulder[2]) ** 2;
    const room = Math.sqrt(Math.max(0.0025, armLen * armLen - flat));
    /** How much higher this ball is than the one in the take. The body makes up for most of it, and the arm for the rest, as far as it can. */
    const higher = best ? (grip[1] > best.r[1] * hs ? Math.max(0, s.at.y - hs * (take!.at[1]! + up!.by)) : (grip[1] - best.r[1] * hs) * 0.8) : 0;
    /** How much somebody makes themselves longer for a tap out, before they jump for it. */
    const tiptoe = CAUGHT.has(s.kind) && !lunge ? upTo(s.kind, s.at.y) : 0;
    grip[1] -= Math.min(Math.max(0, grip[1] - shoulder[1] - room), TIPTOE.above * tiptoe * D.s);
    const short = Math.max(0, grip[1] - shoulder[1] - room);
    const drop = Math.max(0, shoulder[1] - grip[1] - room);
    const deep = smooth(1 - Math.abs(u) / 0.45) * over;
    /** The knees are bent: they stretch first, in a take as far as the legs are long enough for where the feet are. */
    const bent = above ? 0 : Math.min(short, STRETCHES * hit.low * D.s);
    const legs = moment ? mix(bent, Math.min(Math.max(short, higher), stretches(moment) * hs), skill) : bent;
    extraLow -= (legs / D.s) * deep;
    // Then on the toes. What is still missing is a jump, that takes as long as gravity makes it.
    const lift = Math.max(s.flies ?? 0, mix(short, Math.max(short, Math.min(higher, legs + TOES * D.s)), best ? skill : 0) - legs);
    const toes = Math.min(lift, mix(TOES, TIPTOE.toes, tiptoe) * D.s);
    tall += over * toes * smooth(1.6 - Math.abs(u) / 0.16);
    reaching = Math.max(reaching, over * tiptoe * smooth(1.6 - Math.abs(u) / 0.16));
    if (lift > toes) hop += over * (lift - toes) * Math.max(0, 1 - u ** 2 / Math.max(0.026, (lift - toes) / 4.9));
    if (above) tilt += over * 0.24 * smooth(1.5 - Math.abs(u + 0.02) / 0.2) * (1 - skill);
    extraLow += (Math.min(drop, 0.36 * D.s) * (1 - skill) * (lunge?.ready ?? 1) + (knees * down + clamp(-higher, 0, 0.3) / D.s) * skill) * deep;
    bend += (clamp((drop - 0.3 * D.s) * 2, 0, 0.4) * (1 - skill) + STOOP * down * skill) * deep;
    const contact: Key = { ...hit, u: 0, pitch, r: [grip[0] / D.s, grip[1] / hs, grip[2] / D.s] };
    // It starts from what is left of the stroke before it.
    const from: Key = { ...key, u: 0 };
    /** Until the stroke really begins the racket stays where it is ready for it, and so do the shoulders. */
    const own = waitsFor(s.kind);
    const waited = own ? sets[WAITS.indexOf(own)]! : 0;
    const waiting = (key: Key, when: number): Key => {
      if (!own) return key;
      const [set, coil, way] = [setFor(own), (key.hips ?? 0) + COILED[own], Math.sign(COILED[own])];
      // But not for a stroke that was filmed with the shoulders still turned to the other side.
      const much = waited * (1 - smooth((when - GOES_OFF[own].from) / GOES_OFF[own].time)) * (1 - smooth((way * (coil - key.twist) - OTHER_SIDE.from) / OTHER_SIDE.more));
      if (much <= 0) return key;
      const twist = way < 0 ? Math.min(key.twist, coil) : Math.max(key.twist, coil);
      const to: Key = own === 'high' ? key : { ...key, twist };
      return mixKey(key, { ...to, ...armsOf(set, chestOf(set, D, p.left), chestOf(to, D, p.left), D), hold: set.hold ?? 0, grips: 0, aim: set.aim ?? 0 }, much, much, p.sidesOf(`waits ${name}`));
    };
    /** The take as it was, but for the hand with the racket, that has to get to this ball. */
    const taken = (when: number): Key => {
      const key = keyOf(momentOf(take!, when), D, p.left);
      const near = smooth(1 - Math.abs(when) / 0.24);
      for (let i = 0; i < 3; i++) key.r[i]! += (contact.r[i]! - best!.r[i]!) * near;
      if (up!.angle > 0) key.d = raisedBy(key.d, up!, near);
      if (skill < 1) key.d = arc(key.d, contact.d, near, ZERO);
      // The hand that went up to the ball then goes to where this one is.
      if (above) key.aim = POINTS * smooth((key.l[1] - 1.15) / 0.45) * (1 - smooth((when + 0.32) / 0.2));
      // For a ball that is higher than it was then they lean over less.
      if (above) key.tilt = (key.tilt ?? 0) * (1 - clamp(higher * 2.5, 0, 0.6) * near);
      const much = muchOf(when, since, s.calmly, take ?? undefined);
      return mixKey(from, waiting(key, when), much, much, p.sidesOf(`take ${name}`));
    };
    const leaps = CAUGHT.has(s.kind) && !lunge ? lift - toes : 0;
    const all = taps !== null ? { ...fun, after: tapOn(contact, taps) } : jumps ? jumpsOn(contact, fun) : leaps > 0 ? leapsWith(fun, leaps / hs) : fun;
    const at = (when: number): Key => {
      const key = during(all, contact, from, when, HALTING);
      return pro ? mixKey(key, during(pro, contact, from, when, FLOWING), skill) : key;
    };
    key = at(u);
    const calm = Math.min(1, Math.min(u - first, last - u) / 0.2);
    hipTwist = at(u + 0.075).twist;
    chestTwist = at(u + 0.03).twist;
    let busier = calm;
    const whip = V();
    if (take) {
      const much = muchOf(u, since, s.calmly, take);
      hipTwist -= key.twist;
      chestTwist -= key.twist;
      const filmed = taken(u);
      // The arm goes faster through a ball that is hit harder, and the hips stay where they were on the way.
      if (hurry > 1) {
        const { r, d, twist } = taken(hurried(u, hurry));
        whip.set(...r).sub(tmp.a.set(...filmed.r)).multiplyScalar(skill);
        Object.assign(filmed, { r, d, twist });
      }
      key = mixKey(key, filmed, skill);
      hipTwist = key.twist + hipTwist * (1 - skill);
      chestTwist = key.twist + chestTwist * (1 - skill);
      busier = mix(calm, much, skill);
      onKnee = Math.max(onKnee, skill * much * over * kneelsIn(take, u));
      // Whoever is turned further after a ball that has gone past makes the same steps, turned as far as the body is, and will be when the foot comes down.
      if (skill > DANCES && much > 0.5) {
        const front = baseYaw(p.seat) + (AWAY.has(s.kind) ? Math.PI : s.yaw ?? 0);
        dance = { ...momentOf(take, u), hangs: hangsIn(take, u), going: goingOf(take, u), faces: front + p.after, lands: (left) => front + p.turnedAt(t + left, s.t), much };
      }
    }
    if (punch > 0 || chop > 0) {
      const [x, z] = toLocal(s.to!.x, s.to!.z);
      const spec = volleyOf(contact, s.kind === 'vol' || s.kind === 'block' ? 1 : -1, { x, z }, punch, chop);
      const [own, much] = [key, Math.max(punch, chop) * punches(u, since)];
      const hits = (when: number): Key => during(spec, spec.hit as Key, own, when, PUNCHING);
      hipTwist += much * (hits(u + 0.05).twist - key.twist);
      chestTwist += much * (hits(u + 0.02).twist - key.twist);
      const hit = hits(u);
      // In a take the free hand does what it did there: on its way from here to there and back it would only come by for the ball.
      if (take) hit.l = arc(hit.l, turnedKey(own, hit.twist - own.twist).l, spec.prep[0]!.hold ? smooth((u + 0.06) / 0.12) : 1, HEART, AROUND[1]);
      key = mixKey(key, hit, much, much, p.sidesOf(`punch ${name}`));
      whip.set(...key.r).sub(tmp.a.set(...own.r));
      busier = Math.max(busier, much * smooth((0.75 - u) / 0.3));
    }
    const early = VOLLEYS.has(s.kind) && !lunge && !a.out ? cutShort(s.at.y / hs, Math.abs(s.at.z)) * smooth((u - CUT_SHORT.from) / CUT_SHORT.time) * smooth((last - u) / CUT_SHORT.ends) : 0;
    if (early > 0) {
      // Before the chest, wherever that is for somebody who bends over to a low ball and still has to turn back to the front, and with the racket up.
      const turned = 1 - smooth((u - CUT_SHORT.from) / CUT_SHORT.turns);
      const to: Key = { ...key, twist: key.twist * turned, hips: (key.hips ?? 0) * turned };
      const { r, l } = armsOf({ ...HELD_UP, u: 0 }, chestOf({ ...HELD_UP, u: 0 }, D, p.left), chestOf({ ...to, pitch: key.pitch + bend, low: key.low + extraLow }, D, p.left), D);
      key = mixKey(key, { ...to, r: [r[0], HELD_UP.r[1], r[2]], l, d: HELD_UP.d, hold: 0 }, early, early, p.sidesOf(`early ${name}`));
      hipTwist = mix(hipTwist, hipTwist * turned, early);
      chestTwist = mix(chestTwist, chestTwist * turned, early);
    }
    if (over < 1) {
      key = mixKey(before.key, key, over, over, p.sidesOf(`next ${name}`));
      hipTwist = mix(before.hips, hipTwist, over);
      chestTwist = mix(before.chest, chestTwist, over);
      busier *= over;
    }
    whips.lerp(whip.multiplyScalar(D.s), over);
    // Without a ball nothing has to be exact.
    if (s.from === undefined) near = Math.max(near, Math.min(1, Math.max(0, 1.4 - Math.abs(u + 0.04) / 0.13)));
    if (above) overhead = busier;
    if (BOUNCED.has(s.kind) && !lunge) tooHigh = Math.max(tooHigh, skill * busier * smooth((s.at.y / hs - HIGHER_BALL.from) / (HIGHER_BALL.to - HIGHER_BALL.from)));
    inSwing = Math.max(inSwing, busier);
    if (taps === null) stroke = Math.max(stroke, busier);
    trained = skill;
    flows ||= heading !== '' && heading === p.heading;
    heading = name;
  }
  // A new plan halfway through a swing flows out of the old one.
  if (p.last && p.heading && heading && heading !== p.heading && !flows) {
    p.from = p.last;
    p.settle = 1;
  }
  p.heading = heading;
  if (p.from && p.settle > 0) {
    const k = p.settle * p.settle * (3 - 2 * p.settle) * (1 - missed.much);
    key = mixKey(key, p.from, k, k, p.sidesOf('settles'));
    hipTwist += (p.from.twist - hipTwist) * k;
    chestTwist += (p.from.twist - chestTwist) * k;
  }
  p.last = key;
  hipTwist -= key.twist;
  chestTwist -= key.twist;

  // Split step when the other pair hits, but not in the middle of a run. Whoever plays less well makes a smaller one, a little late.
  let split = 0;
  let apart = 0;
  let toesUp = 0;
  const settled = (1 - clamp((speed - 1.6) / 1.4, 0, 1)) * mix(1 - (key.taken ?? 0), 1 - inSwing, flowing) * mix(0.55, 1, a.skill);
  for (const s of a.splits) {
    const u = t - s - SPLIT.late * (1 - a.skill);
    if (u < SPLIT.starts || u > SPLIT.over || s === p.leapt) continue;
    const high = SPLIT.high * settled * D.s;
    hop += Math.max(0, high - 4.9 * (u - SPLIT.top) ** 2);
    // The knees give a little to push off, and a lot to come down.
    split = Math.max(split, settled * Math.max(0.3 * bump(u, SPLIT.starts, -0.13, -0.02), bump(u, 0.1, SPLIT.low, SPLIT.over)));
    apart = Math.max(apart, settled * smooth((u + 0.05) / 0.2) * (1 - smooth((u - SPLIT.low) / (SPLIT.over - SPLIT.low))));
    toesUp = Math.max(toesUp, settled * bump(u, -0.16, SPLIT.top, 0.3));
  }

  const run = clamp((speed - 0.35) / 0.8, 0, 1);
  const still = (1 - run) * (1 - inSwing);
  const breathe = Math.sin(p.breath) * (1 + 1.6 * p.tired);
  /** Nobody stands like a statue: the weight goes from one foot to the other. */
  const sway = Math.sin(p.clock * 1.15 + p.seat * 2.3) * 0.7 + Math.sin(p.clock * 2.7 + p.seat) * 0.3;
  const after = smooth((t - a.endAt) / 0.5);
  const { slump } = p;
  if (slump > 0) key = mixKey(key, { u: 0, ...SLUMP }, slump, slump, p.sidesOf('slumps'));
  if (a.mood > 0 && after > 0) {
    // Not all the time: an arm gets tired.
    const now = (t - a.endAt) % 7.5;
    key = mixKey(key, { u: 0, ...RAISED }, a.mood * smooth(now / 0.6) * smooth((3.2 - now) / 0.8));
  }
  // The free hand for the high five goes up on the way, back a little, and forward to the other one. The shoulder goes along.
  const slap = clapAt(five ? t - five.at : -9, five?.first ?? false);
  const clap = slap.much;
  /** Whoever knows before the ball is dead that they have won makes a fist with that hand first: up in front of the shoulder, and pulled down twice. */
  const glad = fistAt(five?.glad === undefined ? -1 : t - five.glad);
  const big = five?.fist ?? 0;
  const fist = glad.much * smooth(big / 0.3) * (1 - inSwing) * (1 - clap);
  /** Whoever won it off the tape of the net holds up both hands first. */
  const excuse = sorryAt(five?.sorry ? t - five.sorry.from : -1);
  const sorry = excuse.much * (1 - inSwing) * (1 - clap);
  if (sorry > 0) key = mixKey(key, { u: 0, ...SORRY }, sorry, sorry, p.sidesOf('sorry'));
  key.pitch += PLEADS.leans * excuse.nod * sorry;
  key.pitch += 0.05 * big * glad.pull * fist;
  key.twist -= 0.12 * big * glad.pull * fist;
  key.twist += CLAP.back * slap.back * (1 - slap.strike) * clap - CLAP.strike * slap.strike;
  key.pitch += CLAP.leans * slap.strike;

  // Somebody who is not swinging turns the shoulders along with the head.
  const looks = p.gaze * hand;
  const opened = p.open * hand * (1 - inSwing) * (1 - slump);
  key.twist += opened;
  // And the arms with the shoulders, or the one with the racket ends up in the belly.
  if (opened) {
    const [s, c] = [Math.sin(opened * ARMS_ALONG), Math.cos(opened * ARMS_ALONG)];
    const along = ([x, y, z]: N3): N3 => [x * c + z * s, y, z * c - x * s];
    Object.assign(key, { r: along(key.r), l: along(key.l), d: along(key.d) });
  }
  // On the ball they are exactly where the stroke has them.
  const holdsBack = p.shoulders * hand * (1 - slump) * a.swings.reduce((least, s) => Math.min(least, smooth(Math.abs(t - s.t) / 0.1)), 1);
  if (Math.abs(holdsBack) > 1e-3) Object.assign(key, coiled(key, key.twist + holdsBack, D, p.left));
  const eyes = key.twist + clamp(wrap(looks - key.twist), -NECK, NECK);
  // A ball that comes by: they stretch, lean and jump for it, and fall just short.
  const grab = p.stretch * (1 - inSwing) * (1 - slump);
  const [gx, gz] = grab > 0.01 ? toLocal(p.to.x - a.x, p.to.z - a.z) : [0, 0];
  // One that goes past behind them is on their other side at once, and the shoulders are not.
  const side = clamp(Math.atan2(gx, Math.max(0.1, gz)), -1, 1);
  if (!asks && !tells && p.dt > 0) p.grabs = grab > 0.01 ? p.grabs + (side - p.grabs) * (1 - Math.exp(-GRABS * p.dt)) : 0;
  if (grab > 0.01) {
    key.twist += p.grabs * 0.5 * grab;
    key.low += (clamp(0.42 - p.high * 0.3, 0.06, 0.34) - key.low) * grab;
    hop += clamp(p.high - 2.1, 0, 0.6) * 0.55 * grab * (1 - run);
  }
  const ducks = (a.ducks ?? 0) * (1 - inSwing) * (1 - slump);
  if (ducks > 0) key = mixKey(key, { ...key, ...DUCKED }, ducks, ducks, p.sidesOf('ducks'));

  const [lvx, lvz] = toLocal(a.vx, a.vz);
  /** From 1 to -1: they run forward, sideways or backwards. */
  const ahead = lvz / Math.max(0.1, speed);
  const forward = clamp(ahead * 1.4, 0, 1);
  /** The same for the legs, that turn to where they go. */
  const striding = clamp(p.course * 1.4, 0, 1);
  const under = p.legs * hand * rules;
  // Running, the arms go against the legs. The one with the racket carries it along, and only swings freely in a sprint or on a walk.
  const free = rules * run * (1 - inSwing) * (1 - slump) * (1 - sorry);
  const pumpL = free * mix(0.25, 0.92, forward) * (1 - 0.9 * fist);
  const pumpR = free * forward * (carry > 0.5 ? 0.85 : mix(0.3, 0.7, clamp((speed - 2) / 3, 0, 1)));
  const hold = clamp((key.hold ?? 0) * (1 - (a.does?.full ?? 0)) * (1 - clap) * (1 - fist) * (1 - grab) * (1 - 0.95 * free), 0, 1);

  const gait = f.gait.at(speed / D.s);
  const g = { hips: gait.body('hips', p.round), pelvis: gait.body('pelvis', p.round), chest: gait.body('chest', p.round) };
  /** How much of the recorded run is in the hips and the shoulders: sideways they hardly turn. */
  const taken = key.taken ?? 0;
  const legs = run * (1 - 0.6 * inSwing) * (1 - taken) * mix(0.3, 1, Math.abs(p.course));
  const trunkOf = free * mix(0.25, 1, forward);
  // Somebody who has nothing to do stands like people do, on one leg more than on the other.
  const idle = gait.idle(p.clock + p.seat * 3.1);
  const wait = rules * still * (1 - slump) * (a.relaxed || carry > 0.5 ? 1 : 0.3);
  /** Whoever waits for the ball doesn't stand still: the weight goes from one foot to the other, on the toes. */
  const restless = still * (1 - carry) * (a.relaxed || after > 0 ? 0 : 1) * Math.min(1.4, p.manner.lively) * (1 - 0.5 * p.tired) * (0.55 + 0.45 * Math.sin(p.clock * 0.9 + p.seat * 1.9));
  const lively = rules * restless;
  const beat = p.clock * 2.1 * Math.PI + p.seat * 1.3;
  const [lpx, lpz] = toLocal(p.push.x, p.push.z);
  // The hands are never still either, and go up a little in the jump.
  const plays = restless * a.skill;
  if (plays > 0) {
    const [s1, s2, s3] = [Math.sin(p.clock * 3.7 + p.seat * 2.9), Math.sin(p.clock * 2.3 + p.seat * 1.7), Math.sin(p.clock * 4.9 + p.seat)];
    key = { ...key, r: [key.r[0] + 0.05 * s2 * plays, key.r[1] + (0.035 * s1 + 0.02 * s3) * plays, key.r[2] + 0.03 * s3 * plays], d: [key.d[0] + 0.16 * s1 * plays, key.d[1], key.d[2] + 0.14 * s2 * plays] };
  }
  if (toesUp > 0) key = { ...key, r: [key.r[0], key.r[1] + 0.05 * toesUp, key.r[2]] };

  // A runner stands taller than somebody who waits for the ball.
  const crouch = key.low * (1 - rules * run * (1 - inSwing) * mix(0.25, 0.7, forward));
  const braking = clamp(-(lpx * lvx + lpz * lvz) / Math.max(0.5, speed), 0, 9);
  const wish = (crouch + SPLIT.deep * split + extraLow + rules * (0.02 * run + 0.011 * braking * (1 - inSwing))) * D.s - breathe * 0.003 * (1 - run)
    - (g.hips[1]! * legs + idle[1]! * wait + mix(0.011, 0.02, a.skill) * lively * Math.abs(Math.sin(beat))) * D.s
    + (a.astride ? STRADDLES * D.s * astride(a.astride.u) : 0);
  const deepest = (1 - LOWEST) * D.hipY;
  const sits = deepest * mix(1, (1 - HIGHER_BALL.lowest) / (1 - LOWEST), tooHigh);
  // Not suddenly: the last bit goes slower and slower.
  const wished = wish < 0.7 * sits ? wish : sits * (0.7 + 0.3 * Math.tanh((wish / sits - 0.7) / 0.3));
  /** Between two points people walk and stand with their legs nearly straight: how high the hips are only depends on their feet. */
  const strolls = smooth((carry - 0.3) / 0.7) * (1 - stroke);
  let low = mix(wished, (STROLL.low + STROLL.tired * p.tired) * D.s, strolls) + (stoops.low * stoop + DUCKS.low * ducks) * D.s;
  if (!asks && p.dt > 0) {
    // Knees bend as far as in the recording: where the feet are closer together than there, that leaves the hips higher. Or somebody would squat down before they step out to a low ball.
    const [l, r] = dance?.feet ?? [];
    const [h, wide, own] = [D.hipY - low, l && r ? Math.hypot(l.x - r.x, l.z - r.z) * (D.hipY / LEG) : 0, p.feet ? Math.hypot(p.feet[0].x + p.swingsOut[0]!.x - p.feet[1].x - p.swingsOut[1]!.x, p.feet[0].z + p.swingsOut[0]!.z - p.feet[1].z - p.swingsOut[1]!.z) : 9];
    const more = wide > own ? Math.min(RAISED_BY.most * D.s, low, Math.sqrt(h * h + (wide ** 2 - own ** 2) / 4) - h) : 0;
    const soon = 1 - Math.exp(-RAISED_BY.quick * p.dt);
    p.raising += (more - p.raising) * soon;
    p.raised += (p.raising - p.raised) * soon;
  }
  low -= Math.min(Math.max(0, low), p.raised * p.free);
  if ((onKnee > 0 || p.kneeling > 0) && p.feet) {
    // Only with that foot behind them and the other one ahead: with one under the hips its knee would not know which way to go. Then low enough for it, and no lower.
    const [back, front] = p.feet.map((foot) => toLocal(foot.x - a.x, foot.z - a.z).map((v) => v / D.s)) as [[number, number], [number, number]];
    const fits = smooth((Math.abs(back[0]) / 2 - back[1] - TO_KNEEL.from) / TO_KNEEL.over) * smooth((front[1] - TO_KNEEL.ahead) / TO_KNEEL.over);
    // Once they are on their way down they go on: a knee that comes halfway up again swings out to the side.
    p.kneelsSo = onKnee > 0 ? Math.max(fits, p.kneelsSo) : 0;
    const [wants, most] = [onKnee * p.kneelsSo, p.dt > 0 ? p.dt / TO_KNEEL.lasts : 1];
    onKnee = clamp(wants, p.kneeling - most, p.kneeling + most);
    low = mix(low, D.hipY - D.thigh - KNEELS * D.s, onKnee);
  }
  if (p.dt > 0) p.kneeling = onKnee;
  // Hips come down for feet that stand far away, as far as the legs need.
  const long = (D.thigh + D.shin) * mix(0.985, STROLL.long, strolls);
  const sinkable = clamp(deepest - low, 0, mix(SINKS, STROLL.sinks, strolls) * D.s);
  let sinks = 0;
  p.feet?.forEach((foot, i) => {
    if (foot.k >= 0 && foot.left > SOON) return;
    const [x, z] = foot.k < 0 ? toLocal(foot.x - a.x, foot.z - a.z) : toLocal(foot.to.x - a.x - a.vx * foot.left, foot.to.z - a.z - a.vz * foot.left);
    const hip = rest[i ? 'hipR' : 'hipL']!;
    // Whoever stands on their toes needs a shorter leg for it: the ankle goes up, and ahead over the ball of the foot.
    const [ankle, ball] = [rest[i ? 'ankleR' : 'ankleL']!, rest[i ? 'ballR' : 'ballL']!];
    const way = wrap(foot.yaw - yaw) * hand;
    // The leg at the back pushes off with the heel higher, before the hips come down for it.
    const behind = smooth((-(x * Math.sin(way) + z * Math.cos(way)) / D.s - 0.2) / 0.25);
    const [up, toes] = [clamp(foot.lift + mix(PUSHES, STROLL.pushes, strolls) * behind, 0, Math.max(1, foot.lift)), Math.abs(ankle.z - ball.z)];
    const heel = flowing * Math.hypot(toes, ankle.y - ball.y) * Math.sin(up);
    const ahead = flowing * (toes * (1 - Math.cos(up)) + (ankle.y - ball.y) * Math.sin(up));
    const far = Math.hypot(Math.abs(x + Math.sin(way) * ahead) - Math.abs(hip.x), z + Math.cos(way) * ahead);
    sinks = Math.max(sinks, hip.y - low - ankle.y - heel - Math.sqrt(Math.max(0.05, long * long - far * far)));
  });
  const soft = 1 - Math.exp(-22 * p.dt);
  p.sinking += (clamp(sinks, 0, sinkable) - p.sinking) * soft;
  p.sinks = Math.min(p.sinks + (p.sinking - p.sinks) * soft, sinkable);
  const arch = key.arch ?? 0;
  // For a high five they stand up straight, or the hands don't meet.
  const leans = LEAN * (1 - 0.6 * inSwing) * (1 - clap);
  const lean = tilt + (key.tilt ?? 0) + stoops.lean * stoop + clamp(lvx * 0.012 * (1 - taken) + lpx * leans, -0.26, 0.26) + clamp(gx * 0.28, -0.4, 0.4) * grab;
  const pitch = mix(key.pitch, g.chest[0]!, trunkOf * 0.8) + bend + stoops.pitch * stoop + DUCKS.pitch * ducks + D.stoop * (1 - inSwing) + clamp(lvz * 0.008 * (1 - taken) + lpz * leans * (1 - taken * (lpz < 0 ? HAS.stop : HAS.go)), -0.2, 0.26) + clamp(gz * 0.15, -0.1, 0.25) * grab + breathe * 0.008
    + idle[6]! * wait;

  rot.root.makeRotationY(yaw).setPosition(a.x, 0, a.z);
  j.hips.set(
    lvx * 0.012 * (1 - taken) + (sway * 0.014 * (still - wait) + Math.sin(beat) * 0.012 * lively + idle[0]! * wait + Math.sin(p.round * Math.PI * 2) * 0.016 * run * striding) * D.s + stoops.sways * (a.does?.foot?.much ?? 0) * D.s,
    D.hipY - low - p.sinks + hop + tall, (-0.12 * pitch - 0.1 * low + 0.2 * arch * D.s) * (1 - taken) + (g.hips[2]! * legs + idle[2]! * wait) * D.s,
  );
  // In a run the hips turn along with the leg that goes forward, and the shoulders against it.
  const sideOn = key.side ?? 0;
  /** With a ball between their legs they stand square to its way, also when their stroke has begun. */
  const square = a.astride ? astride(a.astride.u) : 0;
  rot.pelvis.makeRotationFromEuler(euler.set(
    pitch * 0.45 + arch * 0.2 + idle[3]! * wait, ((key.twist + hipTwist) * (0.5 + 0.35 * sideOn) * (1 - taken) + (key.hips ?? 0)) * (1 - square) + 0.75 * under * (1 - taken) + g.pelvis[1]! * legs + idle[4]! * wait,
    -lean * 0.5 + g.pelvis[2]! * legs + (sway * 0.018 * (still - wait) + idle[5]! * wait), 'YXZ',
  ));
  rot.chest.makeRotationFromEuler(euler.set(
    pitch - arch, (key.twist + chestTwist) * (1 - 0.5 * square) + 0.2 * under * (1 - inSwing) + g.chest[1]! * trunkOf + idle[7]! * wait, -lean + g.chest[2]! * trunkOf - sway * 0.012 * (still - wait) + idle[8]! * wait, 'YXZ',
  ));
  // After a full smash they come down on one leg, and the other one swings out.
  const smashed = a.skill > 0 && a.path && !a.out ? a.swings.find((s) => s.swings && t > s.t - 0.1 && t < s.t + LANDED) : undefined;
  const swings = smashed ? landsWith(p, smashed, a) : 0;
  const throwsLeg = a.swings.some((s) => s.take !== undefined && t > s.t - THROWN.before && t < s.t + THROWN.after && swingsLeg(TAKES[s.take]!));
  const out = smashed ? legOut(swings, t - smashed.t, smashed.take === undefined ? 0 : longerFor(momentOf(TAKES[smashed.take]!, 0.05).feet[1])) : null;
  if (out) {
    rot.pelvis.premultiply(tmp.m.makeRotationZ(-out.hips));
    rot.chest.premultiply(tmp.m.makeRotationZ(-out.chest));
  }
  rot.spine.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(rot.pelvis).slerp(tmp.r.setFromRotationMatrix(rot.chest), 0.5));

  // Whoever throws themselves at a ball does nothing else. All of that lies along the way of the dive, however the body was turned for it.
  // The same for whoever hits it between their own legs, along the way that they face then.
  const whole = a.swings.reduce<Swing | undefined>((near, s) => ((s.dive || goesBetween(s) || (s.falls && t > s.t)) && Math.abs(t - s.t) < Math.abs(t - (near?.t ?? t + 2)) ? s : near), undefined);
  const [thrown, fell, through] = [whole?.dive ? whole : undefined, whole?.falls, whole?.dive || whole?.falls ? undefined : whole];
  const faced = through && { x: 0, z: looksTo(p.seat) * (AWAY.has(through.kind) ? -1 : 1) };
  const [wayX, wayZ] = thrown ? toLocal(thrown.dive!.to.x, thrown.dive!.to.z) : fell ? toLocal(fell.way.x, fell.way.z) : faced ? toLocal(faced.x, faced.z) : [0, 1];
  /** Where they stand for it, and something in the scene as seen along that way: to the side of the free hand, and ahead. */
  const stood = through && stanceFor(p.seat, p.left, through, a.skill);
  const alongIt = (x: number, z: number): P2 => ({ x: faced!.z * hand * x, z: faced!.z * z });
  const gone = fell && { x: fell.from.x - a.x, z: fell.from.z - a.z };
  const tumbles = fell && gone ? tumbling(fell, t - whole!.t, { x: (gone.x * fell.way.z - gone.z * fell.way.x) * hand, z: gone.x * fell.way.x + gone.z * fell.way.z }, D.s) : null;
  const plunge = thrown ? plunging(thrown.dive!, thrown.at.y, t - thrown.t, (a.x - thrown.at.x) * thrown.dive!.to.x + (a.z - thrown.at.z) * thrown.dive!.to.z, { s: D.s, arm: (D.upper + D.fore) * 0.985 + D.fist + D.sweet, back: D.shoulderY - D.hipY })
    : through ? between(through.kind as Between, through.at.y, t - through.t, through.since ?? 9, alongIt(a.x - stood!.x, a.z - stood!.z), alongIt(a.vx, a.vz), D.s) : tumbles;
  const flies = plunge?.much ?? 0;
  /** From there to the body. Once they are up it turns along with them, and only the feet stay where they are. */
  const lies = Math.atan2(wayX, wayZ);
  /** Whoever rolled gets up with their back to where they were going. */
  const back = plunge?.rolled?.back ? Math.PI : 0;
  const lying = M().makeRotationY(back + wrap(lies - back) * (plunge?.stays ?? 1));
  const onFloor = M().makeRotationY(lies);
  const thereAt = (at: P3, out: THREE.Vector3): THREE.Vector3 => out.set(at.x, at.y, at.z).applyMatrix4(lying);
  if (plunge && flies > 0) {
    for (const [r, over, rolls, turns, tilts, is] of [[rot.pelvis, plunge.pelvis, 0.4 * plunge.rolls, plunge.turns[0], 0.5 * plunge.tilt, plunge.rolled?.pelvis], [rot.chest, plunge.chest, plunge.rolls, plunge.turns[1], plunge.tilt, plunge.rolled?.chest]] as const) {
      const to = tmp.q.setFromRotationMatrix(tmp.m.copy(lying).multiply(leaning(is ?? { over, tilt: tilts, round: rolls }, turns)));
      r.makeRotationFromQuaternion(tmp.r.setFromRotationMatrix(r).slerp(to, flies));
    }
    rot.spine.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(rot.pelvis).slerp(tmp.r.setFromRotationMatrix(rot.chest), 0.5));
    j.hips.lerp(tmp.a.set(plunge.aside, plunge.hips, plunge.ahead).applyMatrix4(lying), flies);
  }

  const set = (bone: number, m: THREE.Matrix4): void => {
    if (p.left) flip(m);
    f.bones[p.left ? other(bone) : bone]!.matrixWorld.multiplyMatrices(rot.root, m);
  };
  const put = (bone: number, origin: THREE.Vector3, r: THREE.Matrix4): void => set(bone, tmp.m.copy(r).setPosition(origin));
  const joint = (name: string, out: THREE.Vector3): THREE.Vector3 => jointOf(rest, p.left, name, out);
  const { chest: chestAt, waist, neck, hips, head } = j;
  /** `to` is as far from `from` as in the body as it was made, turned by `r`. */
  const next = (to: string, from: string, r: THREE.Matrix4, origin: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 =>
    joint(to, out).sub(joint(from, tmp.c)).applyMatrix4(r).add(origin);
  const middle = tmp.c.set(0, D.hipY, 0).clone();
  const went: Reaching['to'] = { hips: { x: 0, y: 0, z: 0 }, back: { x: 0, y: 0, z: 0 }, high: 1 };
  /** The back bends over, the higher the more. `axis` is as long as the angle. */
  const bow = (axis: THREE.Vector3): void => {
    const angle = axis.length();
    if (angle < 1e-4) return;
    axis.divideScalar(angle);
    for (const [r, much] of [[rot.chest, 1], [rot.spine, 0.7], [rot.pelvis, 0.35]] as const) r.premultiply(tmp.m.makeRotationAxis(axis, angle * much));
  };
  /** How far that part of them is out of the way of a ball that goes by. */
  const aways = (part: 'r' | 'l' | 'trunk', out: THREE.Vector3): THREE.Vector3 => {
    const { x, y, z } = p.aways.flies;
    const [lx, lz] = toLocal(x, z);
    return p.aways.of(part, t, LOOKS.every, tmp.c.set(lx, y, lz), out);
  };
  /** So far the legs of somebody who reaches for a tap out can still stretch, because they are bent or not up on the toes yet. Only what is more than that is a jump. */
  let stretch = Math.max(0, p.sinks + TIPTOE.toes * D.s - tall) * reaching;
  const rises = (by: number): void => {
    const legs = clamp(by, 0, stretch);
    stretch -= legs;
    hop += Math.max(0, by - legs);
  };
  if (!asks && flies < 1) {
    for (const g of p.goes) {
      const k = smooth(1 - Math.abs(t - g.t) / GOES) * (1 - flies);
      hips.add(tmp.a.copy(g.hips as THREE.Vector3).multiplyScalar(k));
      rises(g.hips.y * k);
      bow(tmp.b.copy(g.back as THREE.Vector3).multiplyScalar(k));
    }
  }
  if (!tells) {
    // For a ball that goes past them the hips go aside a bit, and the back bends away from it. At the hit the arm has to reach from there too.
    const gives = aways('trunk', tmp.a);
    hips.addScaledVector(gives, SWAYS.hips);
    bow(tmp.b.set(gives.z, 0, -gives.x).multiplyScalar(SWAYS.back / D.s));
  }
  /** How far that lifted them. */
  let lifted = 0;
  const trunk = (): void => {
    put(B.pelvis, joint('pelvis', j.up).sub(middle).applyMatrix4(rot.pelvis).add(hips), rot.pelvis);
    joint('spine', waist).sub(middle).applyMatrix4(rot.pelvis).add(hips);
    put(B.spine, waist, rot.spine);
    next('chest', 'spine', rot.spine, waist, chestAt);
    put(B.chest, chestAt, rot.chest);
    next('neck', 'chest', rot.chest, chestAt, neck);
    // Whoever rolls over their back lies on the floor, and not in it.
    const { rolled: is } = plunge ?? {};
    if (!is || flies <= 0) return;
    const crown = tmp.a.set(0, 1, 0).applyMatrix4(tmp.m.copy(lying).multiply(leaning(is.head))).y;
    const least = Math.min(neck.y + Math.min(0, crown * SKULL.up * D.s) - SKULL.wide * D.s, ...(['shoulderL', 'shoulderR'] as const).map((S) => next(S, 'chest', rot.chest, chestAt, tmp.a).y - ROUND_SHOULDER * D.s));
    if (least > -1e-4) return;
    hips.y -= least * flies;
    lifted -= least * flies * is.free;
    trunk();
  };
  trunk();
  if (!asks && !tells) {
    const lean = tmp.a.set(0, WEIGHT * D.s, 0).applyMatrix4(rot.chest);
    const [x, z] = toWorld(hips.x + lean.x, hips.z + lean.z);
    Object.assign(p.weight, { x, z });
  }

  // Hands. The one with the racket is where the handle is.
  const ys = (y: number): number => y * hs - low + hop + key.low * D.s;
  /**
   * In a stroke a hand is as high as it says, and otherwise it goes down and up with the body. It goes from one to the other bit by bit, slowest for whoever comes up from the floor or goes down to a ball there.
   * A short swing at a high ball starts in the middle of a hop, and without this the racket was half a metre lower in one picture.
   */
  const exact = smooth(inSwing / mix(0.5, 1, heading.startsWith('feed') ? 1 : smooth(stoop / 0.3)));
  const high = (y: number, hops: number): number => mix(ys(y) - key.low * D.s * 0.6, y * hs + hop * hops, exact);
  j.handR.set(key.r[0] * D.s, high(key.r[1], (1 - missed.much) * mix(1 - smooth((key.r[1] - 1.2) / 0.6), 1, trained)), key.r[2] * D.s);
  j.handL.set(key.l[0] * D.s, high(key.l[1], mix(0.6, 1, trained)), key.l[2] * D.s);
  j.dir.set(...key.d).normalize();
  if (free > 0.01) {
    // From the shoulder, as far as the arm in the recording.
    for (const [to, S, phase, side, much] of [[j.handL, 'shoulderL', p.round, 1, pumpL], [j.handR, 'shoulderR', p.round + 0.5, -1, pumpR]] as const) {
      const [x, y, z, ex, ey, ez] = gait.body('arm', phase) as [number, number, number, number, number, number];
      const long = D.upper + D.fore;
      to.lerp(next(S, 'chest', rot.chest, chestAt, tmp.a).add(tmp.b.set(side * x * long, y * long, z * long)), much);
      (side > 0 ? j.swayL : j.swayR).set(side * ex, ey, ez);
    }
  }
  if (fist > 0) j.handL.lerp(next('shoulderL', 'chest', rot.chest, chestAt, tmp.a).add(tmp.b.set(FIST.side, FIST.at + big * mix(FIST.up, FIST.down, glad.pull), FIST.ahead).multiplyScalar(D.s)), fist);
  /** For a high five: from 0 for the short slap at the chest to 1 for hands in front of the face. */
  let raised = 1;
  if (five && clap > 0) {
    const [hx, hz] = toLocal(five.hands.x - a.x, five.hands.z - a.z);
    // The hand that waits is in front of the own shoulder, wherever that goes, and it swings from there to the other one.
    const own = next('shoulderL', 'chest', rot.chest, chestAt, j.grip);
    const high = (five.hands.y - own.y) / D.s;
    // Low hands meet as in a handshake, with the palms to the inside and the fingers ahead, and high ones with the palms to the front and the fingers up.
    raised = smooth((high + 0.1) / 0.25);
    const inward = five.same === false ? 0 : mix(CLAP.inward[0], CLAP.inward[1], raised);
    const over = five.same === false ? -CLAP.over[1] : mix(CLAP.over[0], CLAP.over[1], raised);
    palmTo.set(-Math.sin(inward), 0, Math.cos(inward));
    fingers.set(Math.cos(inward) * Math.sin(over), Math.cos(over), Math.sin(inward) * Math.sin(over));
    const waits = tmp.b.set(own.x, five.hands.y, own.z).add(tmp.a.set(CLAP.side + 0.03 * slap.back, -D.palm - CLAP.under * D.s - CLAP.drops * slap.falls * D.s, CLAP.ahead - CLAP.pulls * slap.back * (1 - slap.falls) - CLAP.leaves * slap.falls));
    // The palm is a bit further than the wrist, and in front of it.
    j.grip.set(hx, five.hands.y, hz).addScaledVector(fingers, -D.palm).addScaledVector(palmTo, -CLAP.thick);
    j.grip.lerpVectors(waits, j.grip, slap.meets);
    j.handL.lerp(j.grip, clap);
  }
  // The other arm swings back against it, and takes the racket out from between the two until they walk off.
  p.away = Math.max(slap.away, p.away - CLAP.returns * p.dt);
  if (p.away > 0) {
    j.handR.z -= CLAP.against * D.s * p.away;
    j.dir.z *= 1 - CLAP.hangs * p.away;
    j.dir.normalize();
  }
  // It goes to a ball that lies there, or that they throw or catch.
  const { does } = a;
  const holding = (g: Grip, out: THREE.Vector3): THREE.Vector3 => {
    const [[x, z], [wx, wz]] = [toLocal(g.at.x - a.x, g.at.z - a.z), toLocal(g.wrist.x, g.wrist.z)];
    return out.set(x, g.at.y, z).addScaledVector(tmp.b.set(wx, g.wrist.y, wz).normalize(), D.palm);
  };
  for (const g of does?.grips ?? []) j.handL.lerp(holding(g, j.grip), g.much);
  // The racket goes to a ball on the floor, around the body like in a stroke.
  const scoops = lifts?.much ?? 0;
  if (lifts && scoops > 0) {
    const sides = p.sidesOf('lifts');
    const turned = (d: P3): N3 => {
      const [x, z] = toLocal(d.x, d.z);
      return [x, d.y, z];
    };
    j.handR.set(...arc(j.handR.toArray(), local(lifts.at), scoops, chestAt.toArray(), AROUND[0], sides, 'r'));
    j.dir.set(...arc(j.dir.toArray(), turned(lifts.dir), scoops, ZERO, OUT, sides, 'd')).normalize();
  }
  // An arm that goes up or across takes its shoulder along.
  const shoulderOf = (side: 1 | -1, to: THREE.Vector3, out: THREE.Vector3): void => {
    const [bone, C, S] = side > 0 ? [B.clavL, 'clavL', 'shoulderL'] : [B.clavR, 'clavR', 'shoulderR'];
    next(C, 'chest', rot.chest, chestAt, j.clav);
    tmp.m.copy(rot.chest).transpose();
    const d = tmp.a.copy(to).sub(next(S, C, rot.chest, j.clav, out)).applyMatrix4(tmp.m);
    const long = Math.max(0.2, d.length());
    const up = clamp(d.y / long, -0.6, 1);
    const rise = (up > 0 ? up * (0.42 + (side < 0 ? TIPTOE.shoulder * reaching : 0)) : up * 0.06) + breathe * (0.006 + 0.03 * p.tired) * (1 - inSwing);
    const round = clamp(d.z / long, -0.7, 1) * 0.24 + clamp((-side * d.x) / long, 0, 1) * 0.2;
    rot.clav.makeRotationFromEuler(euler.set(0, -side * round, side * rise, 'YXZ')).premultiply(rot.chest);
    put(bone, j.clav, rot.clav);
    next(S, C, rot.clav, j.clav, out);
  };
  if (stoop > 0) {
    // What the arm is still short of the floor, the hips go down further and the back bends over: bit by bit, from one picture to the next.
    const more = p.further * stoop;
    if (more > 0) {
      bow(tmp.b.set(FURTHER_DOWN.bows * more, 0, 0));
      hips.y = Math.max(hips.y - FURTHER_DOWN.sinks * more, FURTHER_DOWN.lowest * D.hipY);
      trunk();
    }
    const [side, hand, shoulder] = scoops > 0 ? [-1, j.handR, j.shR] as const : [1, j.handL, j.shL] as const;
    shoulderOf(side, hand, shoulder);
    const short = scoops * (hand.distanceTo(shoulder) - (D.upper + D.fore) * 0.985 - D.fist * 0.7) + (1 - scoops) * (scoops > 0 ? 0 : hand.distanceTo(shoulder) - (D.upper + D.fore) * 0.985);
    p.further = clamp(p.further + short * (1 - Math.exp(-FURTHER_DOWN.quick * p.dt)), 0, 0.5);
  } else p.further = 0;
  if (plunge && flies > 0) {
    thereAt(plunge.r, tmp.a);
    /** Whoever still runs another way has the racket on the other side of the hips: that hand goes around them on its way, and not through them. */
    const wide = through ? Math.min(AROUND_HIPS * D.s, ...[j.handR, tmp.a].map((h) => Math.hypot(h.x - hips.x, h.z - hips.z))) : 0;
    j.handR.lerp(tmp.a, flies);
    const [hx, hz] = [j.handR.x - hips.x, j.handR.z - hips.z];
    const close_ = Math.max(1e-4, Math.hypot(hx, hz));
    if (close_ < wide) j.handR.set(hips.x + (hx / close_) * wide, j.handR.y, hips.z + (hz / close_) * wide);
    j.handL.lerp(thereAt(plunge.l, tmp.a), flies);
    j.handR.y += lifted;
    j.handL.y += lifted;
    // For a ball between the legs the racket sets off from where it is when they begin, whatever it would do in the run: that can flip over.
    if (through && t < through.t) {
      if (p.setsOff?.t !== through.t) {
        const [wx, wz] = toWorld(j.dir.x, j.dir.z);
        p.setsOff = { t: through.t, d: { x: wx, y: j.dir.y, z: wz } };
      }
      const { x, y, z } = p.setsOff.d;
      const [lx, lz] = toLocal(x, z);
      j.dir.set(lx, y, lz);
    }
    const [is, goes] = [j.dir.normalize().clone(), thereAt(plunge.d, V()).normalize()];
    /** From one way to another, as far as `flies`. */
    const turned = (from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 => from.clone().applyQuaternion(tmp.r.identity().slerp(tmp.q.setFromUnitVectors(from, to), flies));
    // When that is nearly all the way around, the racket goes by way of the front, on its own side.
    const by = V().addVectors(is, goes);
    const far = plunge.straight ? 0 : smooth((1 - by.length()) / 0.8);
    if (far > 0 && flies < 1) {
      by.addScaledVector(tmp.a.set(-0.6, 0, 0.8).applyMatrix4(lying), far).normalize();
      j.dir.copy(turned(turned(is, by), turned(by, goes)));
    } else j.dir.copy(turned(is, goes));
    if (!plunge.straight) {
      if (plunge.hits > 0) {
        // The ball is never quite where it usually is.
        const [x, z] = toLocal(through!.at.x - a.x + a.vx * (t - through!.t), through!.at.z - a.z + a.vz * (t - through!.t));
        j.handR.addScaledVector(tmp.b.set(x, through!.at.y, z).sub(thereAt(plunge.ball!, tmp.a)).addScaledVector(thereAt(plunge.hit!, tmp.a).normalize(), SWEET * D.s - D.sweet), plunge.hits * flies);
      }
      // What the arm is short the back bends further for, and then the knees.
      const arm = (D.upper + D.fore) * 0.985 + D.fist * 0.7;
      for (let i = 0; i < 6; i++) {
        shoulderOf(-1, j.handR, j.shR);
        const d = tmp.b.subVectors(j.handR, j.shR);
        const short = (d.length() - arm) * flies;
        if (short < 0.002) break;
        hips.addScaledVector(d.normalize(), short * 0.6);
        bow(V().crossVectors(V().subVectors(j.shR, waist), d).normalize().multiplyScalar(short));
        trunk();
      }
    } else if (plunge.hits > 0) {
      // At the hit arm and racket are one line from the shoulder to the ball, and what they are short the whole body flies further.
      const ball = V(...local(thrown!.at)).add(tmp.a.set(0, 0, plunge.goes).applyMatrix4(lying));
      const arm = (D.upper + D.fore) * 0.985 + D.fist;
      for (let i = 0; i < 5; i++) {
        shoulderOf(-1, ball, j.shR);
        const d = tmp.b.subVectors(ball, j.shR);
        const short = d.length() - arm - D.sweet;
        d.normalize();
        if (i === 4) {
          j.dir.lerp(d, plunge.hits).normalize();
          j.handR.lerp(tmp.a.copy(ball).addScaledVector(j.dir, -D.sweet), plunge.hits);
        } else if (short > 0.001) {
          hips.addScaledVector(d, short * plunge.hits);
          trunk();
        }
      }
    }
  }
  shoulderOf(-1, j.handR, j.shR);
  if (grab > 0.01) {
    const d = tmp.c.set(gx, p.to.y, gz).sub(j.shR);
    const far = d.length();
    d.divideScalar(Math.max(far, 1e-3));
    // A ball that comes by close to the shoulder is behind them in a moment, and an arm can't follow that.
    const [wx, wz] = toWorld(d.x, d.z);
    const way = V(wx, d.y, wz);
    let long = clamp(far - D.sweet - SHORT, 0.25, D.upper + D.fore + D.fist * 0.7);
    if (p.reaches) {
      const was = tmp.b.set(...p.reaches);
      // When the same ball comes by again off the glass, the arm folds and stretches in a moment, not in one picture.
      long = clamp(long, was.length() - FOLDS_AT * p.dt, was.length() + FOLDS_AT * p.dt);
      const by = was.angleTo(way) - FOLLOWS * p.dt;
      if (by > 0) way.applyAxisAngle(tmp.a.crossVectors(way, was).normalize(), by);
    }
    p.reaches = [way.x * long, way.y * long, way.z * long];
    const [lx, lz] = toLocal(way.x, way.z);
    d.set(lx, way.y, lz);
    j.grip.copy(j.shR).addScaledVector(d, long);
    j.handR.lerp(j.grip, smooth(grab));
    j.dir.lerp(d, grab).normalize();
  } else p.reaches = null;
  // The hand makes up for that on the way there and back, and doesn't wait for the ball.
  j.handR.x += missed.x * missed.much;
  j.handR.z += missed.z * missed.much;
  if (missed.much > 0) shoulderOf(-1, j.handR, j.shR);

  const [looseL, looseR] = looseOf(rest, p.left);
  /** How far a wrist, an elbow or the racket turns around in this picture at the most. At a hit all of it is as the stroke wants it. */
  const most = (ROLLS / Math.max(0.05, 1 - near)) * p.dt;
  /** From the hand around a handle that points to `dir` back to the wrist: as much towards the elbow as a wrist allows. */
  const wristOf = (at: THREE.Vector3, shoulder: THREE.Vector3, pole: THREE.Vector3, long: number, out: THREE.Vector3, bend: readonly [number, number], was: N3 | null): N3 => {
    const to = tmp.a.copy(shoulder).addScaledVector(pole, 0.28).sub(at).normalize();
    const angle = clamp(Math.acos(clamp(to.dot(j.dir), -1, 1)), bend[0], bend[1]);
    const side = tmp.b.copy(to).addScaledVector(j.dir, -to.dot(j.dir));
    if (side.lengthSq() < 1e-5) side.set(0, -1, 0).addScaledVector(j.dir, j.dir.y);
    const now = steady(was, side, j.dir, most);
    out.copy(at).addScaledVector(j.dir, Math.cos(angle) * long).addScaledVector(side, Math.sin(angle) * long);
    return now;
  };
  let ly = eyes;
  for (const s of a.swings) {
    if (s.trick !== 'blind') continue;
    // Away from where the ball goes, a moment before it is hit and for a while after.
    const away = smooth(clamp((t - s.t + 0.34) / 0.2, 0, 1)) * (1 - smooth(clamp((t - s.t - 0.55) / 0.3, 0, 1)));
    const [side] = toLocal(s.goes ?? 1, 0);
    ly += ((side > 0 ? -1.15 : 1.15) - ly) * away;
  }
  const { mien } = p;
  rot.head.makeRotationFromEuler(euler.set(
    p.nod * (1 - slump) + CLAP.nods * slap.nod + PLEADS.nods * excuse.nod * sorry + stoops.nod * stoop + DUCKS.nod * ducks + Math.max(slump * 0.5, HANGS_HEAD * p.tired * carry) + mien.sway.pitch + (act?.nod ?? 0) * passes, ly + mien.sway.yaw + (act?.look ?? 0) * passes, mien.sway.roll - (act?.tilt ?? 0) * passes, 'YXZ',
  ));
  if (plunge && flies > 0) rot.head.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(rot.head).slerp(tmp.r.setFromRotationMatrix(tmp.m.copy(lying).multiply(plunge.rolled ? leaning(plunge.rolled.head) : M().makeRotationX(plunge.nods))), flies));
  rot.neck.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(rot.chest).slerp(tmp.r.setFromRotationMatrix(rot.head), 0.5));
  /** The middle of the head. */
  const skull = next('head', 'neck', rot.neck, neck, V()).add(tmp.a.set(0, HEAD * D.s, 0).applyMatrix4(rot.head));
  // An arm gives way to the glass, the fence and the wire: it bends, instead of pushing the whole body away. At a hit nothing changes, because then the racket has to be on the ball.
  const giving = smooth((a.swings.reduce((least, s) => Math.min(least, Math.abs(t - s.t)), 9) - 0.01) / 0.1);
  /** And no elbow or forearm goes through the belly: the elbow turns away from it, and the hand gives way, so `much` of it. */
  const body: Trunk = { low: hips, high: neck, across: [V().setFromMatrixColumn(rot.pelvis, 0), V().setFromMatrixColumn(rot.chest, 0)], size: D.s, girth: f.look.girth, belly: f.look.belly };
  const staysOut = (i: 0 | 1, shoulder: THREE.Vector3, h: THREE.Vector3, elbow: THREE.Vector3, much: number): void => {
    if (tells) return;
    // Both go there and back on a spring: an arm that comes in from behind has another way out a moment later.
    const was = p.out[i]!;
    const follows = (k: 0 | 1 | 2 | 3, to: number): number => {
      const [is, speed] = p.dt > 0 ? springs(was[k]![0], was[k]![1], to, k ? CLEARS.hand : CLEARS.elbow, p.dt) : [to, 0];
      was[k] = [is, speed];
      return is;
    };
    swivel(j.pole, shoulder, h, follows(0, turnsOut(body, shoulder, h, D.upper, D.fore, j.pole, was[0]![0])));
    reach(shoulder, h, D.upper, D.fore, j.pole, elbow);
    const { x, y, z } = clearsOf(body, elbow, h, tmp.c);
    h.add(tmp.c.set(follows(1, x), follows(2, y), follows(3, z)).multiplyScalar(much));
  };
  /** And none goes through the head, where somebody like them, a moment ahead, would do that. */
  const aroundHead = (i: 0 | 1, shoulder: THREE.Vector3, h: THREE.Vector3, much: number): void => {
    if (!tells) giveWay(shoulder, h, p.yields[i], much, (D.upper + D.fore) * 0.998);
  };
  /** No arm folds so far that the hand is in the shoulder: on its way past it goes around, in front of it. */
  const unfolds = (h: THREE.Vector3, shoulder: THREE.Vector3, side: 1 | -1): void => {
    const least = FOLDS * (D.upper + D.fore);
    h.addScaledVector(tmp.a.set(0.35 * side, -0.2, 0.9).applyMatrix4(rot.chest), (side > 0 ? 1 : giving) * least * Math.exp(-((h.distanceTo(shoulder) / least) ** 2)));
  };
  /** Nor does the hand with the racket go right through it when it comes from behind or from below. */
  const passesBy = (h: THREE.Vector3, shoulder: THREE.Vector3): void => {
    const least = GOES_AROUND.least * (D.upper + D.fore);
    const way = tmp.a.subVectors(h, shoulder);
    const far = way.length();
    way.normalize();
    const was = p.holds[6];
    if (was && far < 2 * least) {
      const old = tmp.b.set(...was);
      const by = old.angleTo(way);
      const may = (GOES_AROUND.turns * p.dt) / Math.max(0.05, (1 - near) * (1 - smooth((far - least) / least)));
      if (by > may) {
        const axis = tmp.c.crossVectors(old, way);
        if (axis.lengthSq() < 1e-4) axis.set(0, 1, 0).applyMatrix4(rot.chest);
        way.copy(old).applyAxisAngle(axis.normalize(), may);
      }
    }
    p.holds[6] = way.toArray();
    // But not at the hit itself: there it is where the ball is.
    if (far < 2 * least) h.copy(shoulder).addScaledVector(way, Math.max(far, mix(far, least, giving)));
  };
  /** How much the racket hangs down. Then it is flat beside the leg, as a hand holds it: with its face to the front it would go through that leg at every step. */
  const flat = smooth((-j.dir.y - HANGS_FLAT.from) / HANGS_FLAT.more) * (1 - inSwing);
  const facesTo = (out: THREE.Vector3): THREE.Vector3 => out.set(mix(0.15, 1, flat), 0.1, 1 - flat);
  /** On its way from one side to the other the racket goes around in front of the body and over the legs, and not through them. */
  const clears = (h: THREE.Vector3): void => {
    // Between or behind the legs it has to go for some tricks.
    const free = (1 - flies) * a.swings.reduce((least, s) => (s.trick ? Math.min(least, smooth(Math.abs(t - s.t) - 0.5)) : least), giving);
    const [moved, front] = [V(), V(0, 0, 1).applyMatrix4(rot.pelvis).setY(0).normalize()];
    for (const [i, { wide, deep, up }] of ROOM.entries()) {
      const [from, to] = i ? [joint(i > 1 ? 'hipR' : 'hipL', V()).sub(middle).applyMatrix4(rot.pelvis).add(hips), V(...p.knees[i - 1]!)] : [hips, chestAt];
      const along = V().subVectors(to, from);
      const long = Math.max(0.05, along.length());
      along.divideScalar(long);
      const way = front.clone().setY(up);
      way.addScaledVector(along, -way.dot(along)).normalize();
      let most = 0;
      for (const u of FACE) {
        const at = tmp.a.copy(j.fist).add(moved).addScaledVector(j.dir, u * D.s).sub(from);
        const k = at.dot(along);
        const beyond = clamp(1 - Math.max(-k, k - long) / (ENDS * D.s), 0, 1);
        at.addScaledVector(along, -k);
        const far = at.dot(way);
        const side = Math.sqrt(Math.max(0, at.lengthSq() - far * far)) / (wide * D.s);
        if (side < 1) most = Math.max(most, beyond * smooth((far + 0.25) / 0.15) * (deep * D.s * (1 - side * side) ** 2 - far));
      }
      moved.addScaledVector(way, most);
      if (i < 2 || flat <= 0) continue;
      // A leg that comes forward pushes a racket that hangs beside it to the outside.
      const across = V().crossVectors(j.dir, facesTo(tmp.b)).normalize();
      const out = V(-1, 0, 0).addScaledVector(along, along.x).normalize();
      const thick = (BESIDE_LEG.thigh * f.look.girth + BESIDE_LEG.free) * D.s;
      let aside = 0;
      for (const u of FACE) for (const w of BESIDE_LEG.wide) {
        const at = tmp.a.copy(j.fist).add(moved).addScaledVector(j.dir, u * D.s).addScaledVector(across, w * D.s).sub(from);
        const k = at.dot(along);
        const beyond = clamp(1 - Math.max(-k, k - long) / (ENDS * D.s), 0, 1);
        at.addScaledVector(along, -k);
        const side = at.dot(out);
        const far = Math.sqrt(Math.max(0, at.lengthSq() - side * side)) / thick;
        if (far < 1) aside = Math.max(aside, beyond * smooth((side / thick + 1.5) / 0.5) * (thick * Math.sqrt(1 - far * far) - side));
      }
      moved.addScaledVector(out, flat * aside);
    }
    // The arm swings around them, and doesn't jump.
    const e = Math.exp(-SWERVES * p.dt);
    for (const i of ['x', 'y', 'z'] as const) {
      const off = p.clear.is[i] - moved[i];
      const by = (p.clear.by[i] + SWERVES * off) * p.dt;
      p.clear.is[i] = moved[i] + e * (off + by);
      p.clear.by[i] = e * (p.clear.by[i] - SWERVES * by);
      if (Math.abs(p.clear.is[i]) + Math.abs(p.clear.by[i]) < 1e-6) p.clear.is[i] = p.clear.by[i] = 0;
      h[i] += free * (1 - scoops) * p.clear.is[i];
    }
  };
  const gives = (h: THREE.Vector3): void => {
    let [x, z] = toWorld(h.x, h.z);
    x += a.x;
    z += a.z;
    /** As far from a wall as this may be, closer and closer but never through it. */
    const held = (far: number): number => (far < GIVES ? mix(far, GIVES * Math.exp(far / GIVES - 1), giving) : far);
    const [wide, deep] = [Math.abs(x), Math.abs(z)];
    // Bit by bit beside the opening and past the corner, so that an arm doesn't jump there.
    const beside = smooth((deep - GATE) / OPENS + 1) * smooth((HALF_LENGTH + 0.3 - deep) / 0.3 + 1);
    if (beside > 0) {
      const inner = HALF_WIDTH - THICK - held(HALF_WIDTH - THICK - wide) - wide;
      const outer = (HALF_WIDTH + THICK + held(wide - HALF_WIDTH - THICK) - wide) * smooth((wide - HALF_WIDTH + 0.6) / 0.3);
      x += Math.sign(x) * beside * mix(inner, outer, p.beyond);
    }
    if (!a.out) z = Math.sign(z) * (HALF_LENGTH - THICK - held(HALF_LENGTH - THICK - deep));
    const [lx, lz] = toLocal(x - a.x, z - a.z);
    h.x = lx;
    h.z = lz;
  };
  /** After a volley from close by, the racket stops before the net and doesn't swing on through it. `grip`: from the hand to the wrist. Above the tape it may go on. */
  const stops = (h: THREE.Vector3, grip: THREE.Vector3): void => {
    const much = (1 - after) * a.swings.reduce((most, s) => (VOLLEYS.has(s.kind) && t > s.t ? Math.max(most, smooth((t - s.t) / 0.07) * smooth((1.1 - t + s.t) / 0.4)) : most), 0);
    if ((much === 0 && p.stopped === 0) || a.out) return;
    const own = Math.sign(a.z);
    let most = 0;
    for (const u of RACKET) {
      const at = tmp.a.copy(h).sub(grip).addScaledVector(j.dir, u * D.s);
      const [x, z] = toWorld(at.x, at.z);
      const far = own * (z + a.z);
      if (far < BEFORE_NET) most = Math.max(most, smooth((netHeight(x + a.x) + 0.1 - at.y) / 0.1) * (BEFORE_NET * Math.exp(far / BEFORE_NET - 1) - far));
    }
    // When the racket comes up above the tape the arm goes on, but it doesn't jump there.
    p.stopped = Math.max(most * much, p.stopped - LETS_GO * p.dt, 0);
    const [x, z] = toLocal(0, own * p.stopped);
    h.x += x;
    h.z += z;
  };
  /** And whoever picks up a ball there and turns around with it bends that arm before the racket goes through something. */
  const keeps = (h: THREE.Vector3, grip: THREE.Vector3): void => {
    const { is, by } = p.kept;
    const wants = { x: 0, z: 0 };
    if ((a.does || (through && plunge)) && !a.out) {
      /** How much further away it has to be from what is `far` away. */
      const back = (far: number): number => (far < KEEPS.from ? KEEPS.from * Math.exp(far / KEEPS.from - 1) - far : 0);
      for (const u of RACKET) {
        const at = tmp.a.copy(h).sub(grip).addScaledVector(j.dir, u * D.s);
        const [dx, dz] = toWorld(at.x, at.z);
        const [x, z] = [dx + a.x, dz + a.z];
        const side = smooth((Math.abs(z) - GATE) / OPENS + 1) * back(HALF_WIDTH - KEEPS.wide - Math.abs(x));
        const net = smooth((netHeight(x) + 0.1 - at.y) / 0.1) * back(Math.sign(a.z) * z - KEEPS.wide);
        const glass = back(HALF_LENGTH - KEEPS.wide - Math.abs(z));
        if (side > Math.abs(wants.x)) wants.x = -Math.sign(x) * side;
        if (Math.max(net, glass) > Math.abs(wants.z)) wants.z = Math.sign(a.z) * (net > glass ? net : -glass);
      }
      // At the hit the racket has to be on the ball, and when it takes one off the floor as well.
      const free = (1 - scoops) * smooth((a.swings.reduce((least, s) => Math.min(least, Math.abs(t - s.t)), 9) - 0.03) / 0.15);
      wants.x *= free;
      wants.z *= free;
    }
    const e = Math.exp(-KEEPS.quick * p.dt);
    for (const i of ['x', 'z'] as const) {
      const off = is[i] - wants[i];
      const step = (by[i] + KEEPS.quick * off) * p.dt;
      is[i] = wants[i] + e * (off + step);
      by[i] = e * (by[i] - KEEPS.quick * step);
      if (Math.abs(is[i]) + Math.abs(by[i]) < 1e-6) is[i] = by[i] = 0;
    }
    if (!is.x && !is.z) return;
    const [x, z] = toLocal(is.x, is.z);
    h.x += x;
    h.z += z;
  };
  const Qs = { fore: Q(), hand: Q(), arm: Q(), d: Q() };
  /** Puts an arm and its hand in place. A turn of the hand is spread over the forearm, and one of the elbow over the upper arm. */
  const arm = (side: 1 | -1, shoulder: THREE.Vector3, elbow: THREE.Vector3, wrist: THREE.Vector3, l: Loose, turned: THREE.Matrix4 | null, much: number): void => {
    const [A, A2, F, F2, H] = side > 0 ? [B.armAL, B.armBL, B.foreAL, B.foreBL, B.handL] : [B.armAR, B.armBR, B.foreAR, B.foreBR, B.handR];
    const front = inside(shoulder, elbow, wrist, tmp.c);
    if (front.lengthSq() < 1e-7) front.copy(j.pole).negate();
    const m = orient(tmp.m, shoulder, j.up.subVectors(shoulder, elbow), front);
    Qs.arm.setFromRotationMatrix(m);
    const clav = tmp.q.setFromRotationMatrix(rot.chest);
    Qs.d.copy(l.arm).invert().multiply(clav.invert()).multiply(Qs.arm);
    const roll = skinOf(twistOf(Qs.d));
    set(A2, orient(tmp.m, shoulder, j.up, front));
    orient(tmp.m, shoulder, j.up, front);
    set(A, tmp.m.makeRotationFromQuaternion(Qs.arm.multiply(tmp.r.setFromAxisAngle(TURN, -roll * 0.6))).setPosition(shoulder));
    orient(tmp.m, elbow, j.up.subVectors(elbow, wrist), front);
    Qs.fore.setFromRotationMatrix(tmp.m);
    Qs.hand.copy(Qs.fore).multiply(l.hand);
    // On its way up for a high five a hand turns over like a hand, also when that is half a turn.
    if (side > 0 && clap > 0) {
      const now = Qs.d.copy(l.hand);
      if (turned) turnOver(now, tmp.q.copy(Qs.fore).invert().multiply(tmp.r.setFromRotationMatrix(turned)), much);
      const was = p.palm ? tmp.q.fromArray(p.palm) : now;
      const [by, most] = [was.angleTo(now), CLAP.turns * p.dt];
      if (by > most) {
        turnOver(was, now, most / by);
        now.copy(was);
      }
      p.palm = [now.x, now.y, now.z, now.w];
      Qs.hand.copy(Qs.fore).multiply(now);
    } else {
      if (turned) Qs.hand.slerp(tmp.q.setFromRotationMatrix(turned), much);
      if (side > 0) p.palm = null;
    }
    Qs.d.copy(Qs.fore).invert().multiply(Qs.hand).multiply(tmp.q.copy(l.hand).invert());
    const wind = skinOf(twistOf(Qs.d));
    set(F, tmp.m.makeRotationFromQuaternion(tmp.q.copy(Qs.fore).multiply(tmp.r.setFromAxisAngle(TURN, wind * 0.2))).setPosition(elbow));
    set(F2, tmp.m.makeRotationFromQuaternion(tmp.q.copy(Qs.fore).multiply(tmp.r.setFromAxisAngle(TURN, wind * 0.7))).setPosition(elbow));
    set(H, tmp.m.makeRotationFromQuaternion(Qs.hand).setPosition(wrist));
  };

  if (heading.startsWith('back')) j.pole.set(-0.5, -0.35, -0.9);
  else {
    const over = overhead * (1 - trained);
    j.pole.set(...(key.elbow ?? ELBOW)).add(tmp.a.set(0, 0.75 * over, -0.2 * over)).applyMatrix4(tmp.m.copy(rot.chest));
    if (pumpR > 0) j.pole.normalize().lerp(j.swayR, pumpR);
  }
  if (flies > 0) j.pole.normalize().lerp(thereAt(plunge!.elbow, tmp.a), flies);
  j.fist.copy(j.handR);
  let wrist = wristOf(j.fist, j.shR, j.pole, D.fist, j.handR, HELD, p.holds[3]!);
  // What they went further a moment ago goes away bit by bit, also right after the hit.
  if (!asks && !tells && Math.abs(p.short.x) + Math.abs(p.short.y) + Math.abs(p.short.z) > 1e-4) {
    const e = Math.exp(-FADES * p.dt);
    for (const i of ['x', 'y', 'z'] as const) hips[i] += p.short[i] *= e;
    rises(p.short.y);
    trunk();
    shoulderOf(-1, j.fist, j.shR);
    wrist = wristOf(j.fist, j.shR, j.pole, D.fist, j.handR, HELD, p.holds[3]!);
  }
  // What the arm is still short of a ball, the whole body goes further: a hop for a high one, the knees for a low one.
  let spare = 0;
  for (let i = 0; i < 7 && missed.much > 0; i++) {
    const d = tmp.a.copy(j.handR).sub(whips).sub(j.shR);
    const far = d.length() - (D.upper + D.fore) * 0.998;
    // Only at the ball it has to be exact. For a low one the hips set off for it earlier, so that they don't jolt; a jump goes up fast enough by itself.
    if (i === 0) {
      // And hips that can't go lower do nothing for an arm that is short halfway: the back bent over and came up again in three pictures. How far it bends at the ball is known before.
      const lower = -d.y * Math.min(1, (FURTHER * D.s) / d.length(), Math.max(0, far) / d.length()) - Math.max(0, hips.y - LOWEST * D.hipY);
      const late = mix(0.5 * overhead, 0.97, clamp(lower / 0.03, 0, 1));
      spare = Math.max(0, far) * (1 - smooth((missed.much - late) / (1 - late)));
    }
    const short = far - spare;
    if (short < 0.002) break;
    d.setLength(Math.min(short, FURTHER * D.s));
    const down = Math.min(0, Math.max(d.y, LOWEST * D.hipY - hips.y));
    if (down > d.y + 0.002) {
      // The hips are as low as they get: the back bends over to the ball.
      const over = tmp.b.copy(j.shR).sub(waist);
      const axis = V().crossVectors(over, d);
      if (axis.lengthSq() > 1e-6) {
        axis.setLength(clamp(short / Math.max(0.2, over.length()), 0, 0.35));
        for (const i of ['x', 'y', 'z'] as const) went.back[i] += axis[i];
        bow(axis);
      }
      d.multiplyScalar(0.4);
      d.y = Math.max(d.y, down);
    }
    hips.add(d);
    for (const i of ['x', 'y', 'z'] as const) went.hips[i] += d[i];
    rises(d.y);
    trunk();
    shoulderOf(-1, j.fist, j.shR);
    wrist = wristOf(j.fist, j.shR, j.pole, D.fist, j.handR, HELD, p.holds[3]!);
  }
  if (asks) return { ...went, high: hips.y / D.s };
  // Legs, from where the feet are. They come before the arms: the racket goes around them.
  const standing: Leg[] = [];
  const stands = (): void => {
    const turned = key.twist * (0.42 + 0.45 * sideOn) * inSwing;
    const width = (0.17 + SPLIT.wide * apart + 0.05 * (key.low / 0.2)) * mix(D.stance, 0.72, Math.max(carry, a.relaxed ? 0.6 : 0)) * D.s;
    const [su, cu] = [Math.sin(under), Math.cos(under)];
    const legsToWorld = (x: number, z: number): [number, number] => toWorld(x * cu + z * su, z * cu - x * su);
    const place = (side: 1 | -1): Place => {
      const x = side * (width + (key.wide ?? 0) * D.s);
      // In a side-on stance the feet line up with the shoulders.
      const [wx, wz] = legsToWorld(x * Math.cos(turned), -x * Math.sin(turned) * 1.25 + 0.02);
      return { x: home.x + wx, z: home.z + wz, yaw: yaw + p.legs + hand * (side * mix(0.24, 0.1, run) + turned * (side > 0 ? 0.9 - 0.35 * sideOn : 0.9)) };
    };
    const [ex, ez] = legsToWorld(1, 0);
    const air = hop > 0.028 * D.s;
    const middleOf = (hipN: string, ankleN: string): Hip => {
      const hip = joint(hipN, j.hip).sub(middle).applyMatrix4(rot.pelvis).add(hips);
      const [x, z] = toWorld(hip.x, hip.z);
      return { x: a.x + x, z: a.z + z, reach: Math.sqrt(Math.max(0.04, long ** 2 - (hip.y - (sinkable - p.sinks) - joint(ankleN, tmp.a).y) ** 2)) };
    };
    // In a take the feet go where they went then, seen by somebody who faces the net.
    const size = D.hipY / LEG;
    const faces = dance?.faces ?? 0;
    const [sinB, cosB] = [Math.sin(faces), Math.cos(faces)];
    const onCourt = ({ x, z }: P2, sin = sinB, cos = cosB): P2 => ({ x: (x * hand * cos + z * sin) * size, z: (-x * hand * sin + z * cos) * size });
    // A foot comes down where it belongs when the body has turned further.
    const then = (left: number): number => (dance?.lands?.(left) ?? faces) + clamp(p.spare, -0.8, 0.8) * SPARES * flowing;
    let steps: [Dancing, Dancing] | null = null;
    const drift = { x: 0, z: 0 };
    if (dance) {
      const { root, feet: lands } = dance.going;
      const body = onCourt(root);
      [drift.x, drift.z] = [a.vx - body.x, a.vz - body.z];
      /** Where the body needs a foot that came down there in the recording after `left` seconds. */
      const brace = flowing > 0.5 && !dance.lands ? mix(STANDS.pushes, -STANDS.sets, strolls) : 0;
      const downTo = (at: P2, left?: number): Down => (u) => {
        const turned = then(left ?? 0);
        const on = left === undefined ? onCourt(at) : onCourt(at, Math.sin(turned), Math.cos(turned));
        const by = left === undefined ? 0 : brace;
        return { x: home.x + on.x + drift.x * (u + STANDS.ahead) - p.push.x * by, z: home.z + on.z + drift.z * (u + STANDS.ahead) - p.push.z * by };
      };
      steps = dance.feet.map(({ yaw: to, up, lift, k, ...at }, i) => {
        const [on, to_] = [onCourt(at), lands[i]!];
        return { x: home.x + on.x, z: home.z + on.z, yaw: faces + to * hand, up: up * size, lift, k, down: k < 0 ? downTo(at) : downTo(to_, to_.left), left: to_.left, lifts: to_.lifts, next: to_.next && { down: downTo(to_.next, to_.next.left), left: to_.next.left } };
      }) as [Dancing, Dancing];
    }
    // A last long step to a ball has steps of its own.
    const far = a.swings.find((s) => s.lunge && Math.abs(t - s.t) < 0.7 && t >= (s.from ?? -Infinity));
    const falls = thrown ? diveSteps(thrown.dive!, thrown.at, t - thrown.t, D.s) : null;
    /** All of both legs is as in the plan of that movement, so that says where the feet are. */
    const ledBy = through || fell ? plunge && Math.min(plunge.legs, plunge.slower ?? 1) > 0.99 : false;
    // With a ball between their legs, or on their backside, the feet are where `tweener.ts` and `tumble.ts` have them, and when those let go of them they go on from there.
    if (ledBy) p.feet = plunge!.feet.map((leg, i) => {
      const at = tmp.a.set(leg.x, leg.y, leg.z).applyMatrix4(onFloor);
      const [x, z] = toWorld(at.x, at.z);
      const place = { x: a.x + x, z: a.z + z, yaw: yaw + hand * (lies + (i ? -1 : 1) * leg.out * TOES_OUT) };
      return { ...stand(place), k: leg.y > IN_AIR * D.s || (fell && slidesAlong(fell.how, t - whole!.t)) ? 0.5 : -1 };
    }) as [Foot, Foot];
    if (!fell && onKnee <= 0) [p.kneesTo, p.knelt, p.kneesWere] = [0, null, [null, null]];
    if (fell && p.feet && (p.holdsOn?.t !== whole!.t || ledBy)) p.holdsOn = { t: whole!.t, feet: p.feet.map((q) => { const { x, z } = ledBy || q.k < 0 ? q : q.to; return { x, z, yaw: q.yaw }; }) };
    const reaches = falls ?? (fell ? tumbleSteps(fell, t - whole!.t, p.holdsOn && p.holdsOn.feet) : null) ?? (far ? lungeSteps(far.lunge!, far.at, t - far.t, D.s, yaw, { x: ex, z: ez })
      : a.astride ? straddles(a.astride.legs, a.astride.u, D.s, yaw, { x: ex, z: ez })
      : smashed && p.lands!.swings ? landSteps(swings, p.lands!.place, t - smashed.t, D.s, yaw, { x: ex, z: ez }, (u) => { const by = a.path!(u); return { x: a.x + by.x, z: a.z + by.z }; }) : null);
    if (smashed && reaches && p.feet && goesDown(t - smashed.t) && !p.lands!.place) {
      // Not in the way of the one that they stand on.
      const at = reaches[1].down(0), beside = past(at, p.feet[0], 1, { left: { x: ex, z: ez }, s: D.s });
      p.lands!.place = { x: at.x + beside.x, z: at.z + beside.z };
    }
    if (reaches) drift.x = drift.z = 0;
    const [heelAt, ballAt] = [joint('ankleL', tmp.a).clone(), joint('ballL', tmp.b)];
    const feet = moveFeet(p, { ball: Math.hypot(ballAt.x - heelAt.x, ballAt.z - heelAt.z), dance: reaches ?? steps, led: flowing > 0.5 && !reaches, drift, ...home, vx: a.vx, vz: a.vz, left: { x: ex, z: ez }, places: [place(1), place(-1)], s: D.s, air, busy: near > 0.3 || a.keen, eager: a.relaxed ? 0 : carry > 0 ? SETTLES * carry : after > 0 ? 0 : a.skill, gait, ahead: p.course, calm: strolls, hips: [middleOf('hipL', 'ankleL'), middleOf('hipR', 'ankleR')], half: halfOf(a), out: a.out ?? false, low: smooth((low / deepest - 0.35) / 0.5) });
    /** How high the feet are in a jump. They leave the floor when the legs have stretched, and not while the hips are still low. */
    const jumps = Math.max(0, hop * 0.96 - Math.max(0, low - CROUCHED.low * D.s));
    const crouched = smooth((low / D.s - CROUCHED.low) / CROUCHED.more);
    const facing = Math.atan2(rot.pelvis.elements[8]!, rot.pelvis.elements[10]!);
    // In a take the hips turn with all of it: the side of a leg is where that hip is.
    const [hx, hz] = steps && p.dancing ? toWorld(Math.cos(facing), -Math.sin(facing)) : [ex, ez];
    const around = goesAround(p, feet, { s: D.s, left: { x: hx, z: hz }, vx: a.vx, vz: a.vz });
    /** In a jump as in the recording both legs go the way they went there, so they scissor in the air. */
    const hangs = Number(steps !== null && dance?.hangs === true);
    feet.forEach((went, i) => {
      // A leg that swings out high goes the way it went in the recording, and not straight to where it comes down. Until another movement takes over.
      const filmed = steps && p.dancing && went.k >= 0 ? steps[i]! : null;
      const sways = p.swingsOut[i]!;
      // A recording that gives way to the next one with this leg in the air: there it stands already, and it would be there at once.
      sways.cut = filmed !== null && filmed.left === 0 && (sways.cut || sways.left > SWINGS_OUT.cut);
      sways.left = filmed?.left ?? 0;
      // Or one that is taken over halfway: then that foot is somewhere else in one picture.
      const leaps = filmed !== null && sways.at !== null && p.dt > 0 && Math.hypot(filmed.x - sways.at.x, filmed.z - sways.at.z) > SWINGS_OUT.leaps * D.s * p.dt;
      sways.at = filmed && { x: filmed.x, z: filmed.z };
      const along = sways.cut ? null : filmed;
      // What the foot was out then comes back bit by bit, and the new one begins from nothing.
      if (!along || leaps) [sways.rest, sways.much] = [{ x: sways.x, z: sways.z, up: sways.up }, 0];
      for (const q of ['x', 'z', 'up'] as const) sways.rest[q] *= Math.exp(-SWINGS_OUT.lets * p.dt);
      const drags = along ? smooth((Math.hypot(along.x - a.x, along.z - a.z) / D.s - TRAILS.from) / TRAILS.more) * (1 - smooth((Math.hypot(along.x - went.x, along.z - went.z) / D.s - TRAILS.near) / TRAILS.far)) : 0;
      const wants = along && !reaches ? Math.max(hangs, drags, smooth((Math.min(went.up, along.up) / D.s - SWINGS_OUT.from) / SWINGS_OUT.more)) * smooth(((dance?.much ?? 0) - 0.5) / 0.3) : 0;
      sways.much = along ? sways.much + clamp(wants - sways.much, -SWINGS_OUT.by * p.dt, SWINGS_OUT.by * p.dt) : 0;
      if (along) {
        // It comes down where it is going to stand, or it would slide there.
        // A foot that stood there and leaves again goes back to its own way bit by bit.
        sways.free = Math.min(smooth(along.left / SWINGS_OUT.lands), sways.free + SWINGS_OUT.by * p.dt);
        const still = sways.much * sways.free;
        [sways.x, sways.z] = [sways.rest.x + (along.x - went.x) * still, sways.rest.z + (along.z - went.z) * still];
      }
      else [sways.free, sways.x, sways.z] = [1, sways.rest.x, sways.rest.z];
      const own = Math.min(went.up, mix(went.up, CROUCHED.up * D.s, crouched));
      sways.up = Math.max(sways.rest.up, along ? along.up * sways.much * (1 - crouched) - own : 0);
      const stands = { ...went, x: went.x + around[i]!.x + sways.x, z: went.z + around[i]!.z + sways.z, up: Math.max(around[i]!.up, own + sways.up) };
      // The one on the side of the racket goes up with a ball between the two, and then back to where it stood.
      const by = i ? a.does?.foot : null;
      const foot = by ? {
        ...stands, x: mix(stands.x, by.at.x, by.much), z: mix(stands.z, by.at.z, by.much), yaw: stands.yaw + wrap(by.yaw - stands.yaw) * by.much, k: Math.max(stands.k, 0),
        up: mix(stands.up, by.up, by.much) + STEPS_UP * 4 * by.much * (1 - by.much) * D.s, lift: mix(stands.lift, by.heel, by.much),
      } : stands;
      const side = i ? -1 : 1;
      const [hipN, ankleN, ballN] = i ? ['hipR', 'ankleR', 'ballR'] : ['hipL', 'ankleL', 'ballL'];
      const [thigh, shin, sole, toe] = i ? [B.thighR, B.shinR, B.footR, B.toeR] : [B.thighL, B.shinL, B.footL, B.toeL];
      const [x, z] = toLocal(foot.x - a.x, foot.z - a.z);
      let way = wrap(foot.yaw - yaw) * hand;
      let [fs, fc] = [Math.sin(way), Math.cos(way)];
      const hip = joint(hipN, j.hip).sub(middle).applyMatrix4(rot.pelvis).add(hips);
      // From the ankle to the ball of the foot.
      const [heel, bend] = [joint(ankleN, tmp.a).clone(), joint(ballN, tmp.b).clone()];
      const long = Math.hypot(bend.x - heel.x, bend.z - heel.z);
      const high = heel.y - bend.y;
      const flying = air ? Math.min(0.75, hop * 2.6) : 0;
      /** How far the heel is up: the foot rolls off over its ball at the end of a step, and comes down on the heel. */
      let roll = flying + 0.1 * inSwing * (1 - run) * (1 - taken) + 0.2 * toesUp + foot.lift + 0.2 * lively * Math.max(0, side * Math.sin(beat));
      if (foot.k >= 0 && !p.running && !steps) roll += 0.35 * Math.sin(Math.PI * Math.min(1, foot.k * 1.4));
      const ankleFor = (h: number): THREE.Vector3 => {
        const f = long * (1 - Math.cos(h)) + high * Math.sin(h);
        return j.ankle.set(x + fs * f, bend.y + long * Math.sin(Math.max(0, h)) + high * Math.cos(h) + foot.up + jumps, z + fc * f);
      };
      // A leg that is too short lifts the heel, as long as that helps: for a foot far in front it doesn't.
      const reachable = (D.thigh + D.shin) * 0.992;
      let short = ankleFor(roll).distanceTo(hip) - reachable;
      while (short > 0 && roll < 1) {
        const less = ankleFor(roll + 0.02).distanceTo(hip) - reachable;
        if (short - less < 0.02 * HELPS * D.s) break;
        [short, roll] = [less, roll + 0.02];
      }
      ankleFor(roll);
      // No knee bends so far that the heel is in the hip.
      const [folded, aside] = [HEEL * (D.thigh + D.shin), Math.hypot(j.ankle.x - hip.x, j.ankle.z - hip.z)];
      const lowers = (ax: number, az: number): number => Math.max(0, j.ankle.y - hip.y + Math.sqrt(Math.max(0, folded * folded - ax * ax - az * az)));
      const [ax, az, dips] = [j.ankle.x - hip.x, j.ankle.z - hip.z, p.dips[i]!];
      const needs = aside < folded ? lowers(ax, az) : 0;
      const takes = filmed !== null || dips.is > 0.005;
      if (takes && p.dt > 0 && dips.seen) {
        // A thrown leg that comes back under the hips is on its way down before it is there, or the foot would drop and come up again.
        const [sx, sz] = [ax + ((ax - dips.x) / p.dt) * DIPS.sees, az + ((az - dips.z) / p.dt) * DIPS.sees];
        // And once it is, it doesn't come up again while the recording comes down.
        const wants = Math.max(needs, Math.hypot(sx, sz) < folded ? lowers(sx, sz) : 0, dips.is > 0.02 && foot.up < dips.up ? j.ankle.y - dips.y : 0);
        const e = Math.exp(-DIPS.quick * p.dt);
        const by = (dips.by + DIPS.quick * (dips.is - wants)) * p.dt;
        [dips.is, dips.by] = [wants + e * (dips.is - wants + by), e * (dips.by - DIPS.quick * by)];
      } else [dips.is, dips.by] = [needs, 0];
      j.ankle.y -= dips.is;
      [dips.x, dips.y, dips.z, dips.up, dips.seen] = [ax, j.ankle.y, az, foot.up, takes];
      // And no heel comes up as high as the hip behind somebody who sinks down out of a sprint: that knee would not know whether to go over or under it.
      const flung = throwsLeg ? 1 : smooth((aside / (D.thigh + D.shin) - SWUNG.from) / (SWUNG.to - SWUNG.from));
      j.ankle.y = Math.min(j.ankle.y, hip.y - (UNDER * (1 - (side > 0 ? Math.max(tumbles?.kneels ?? 0, onKnee) : 0)) * (1 - flung) - (throwsLeg ? THROWN.over : SWUNG.over) * flung) * (D.thigh + D.shin));
      // A knee goes the way of the toes, but not further from the way of the hips than it can.
      const knee = facing + clamp(wrap(way - facing), -0.9, 0.9) * 0.6;
      /** That leg of somebody who rolls: it can go any way, also over their head. */
      const limb = plunge?.rolled?.legs[i];
      const ahead = (from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => {
        // Straight ahead, or for a leg that is nearly level, like the one at the back in a sprint: under it. Otherwise that knee would go up. One that is thrown up to the side keeps its knee to the front.
        const d = tmp.a.subVectors(to, from).normalize();
        const level = limb || throwsLeg ? 0 : smooth((LEVEL + d.y) / 0.3);
        if (level > 0) out.lerp(tmp.b.set(Math.cos(knee), 0, -Math.sin(knee)).crossVectors(d, tmp.b), level);
        return out;
      };
      ahead(hip, j.ankle, j.pole.set(Math.sin(knee), 0.1, Math.cos(knee)));
      /** In a dive they trail behind, and lie on the floor after it. */
      const leg = plunge?.feet[i];
      const trails = (side > 0 ? plunge?.slower : undefined) ?? plunge?.legs ?? 0;
      const shows = V();
      /** The knee at the back of somebody who goes down on a hand, or on that knee. */
      const kneels = side > 0 ? Math.max(tumbles?.kneels ?? 0, onKnee) : 0;
      if (kneels > 0) {
        shows.set(0.1, -1, 0.25).normalize().applyMatrix4(onFloor);
        turnsTo(j.pole, shows, tmp.a.subVectors(j.ankle, hip).normalize(), kneels, side);
      }
      if (leg && trails > 0) {
        // Out of a stand that foot first goes up.
        const [over, was] = [fell && t < whole!.t + 0.5 ? smooth((trails - 0.12) / 0.88) : trails, j.ankle.y];
        const there = tmp.a.set(leg.x, leg.y + lifted, leg.z).applyMatrix4(onFloor);
        const apart = Math.hypot(there.x - j.ankle.x, there.z - j.ankle.z);
        j.ankle.lerp(there, over);
        if (over !== trails) j.ankle.y = mix(was, leg.y, trails);
        // A foot on its way there is off the floor, and on its way back out of a shot between the legs too when it has somewhere else to go.
        if (fell || through) j.ankle.y += 4 * trails * (1 - trails) * (fell || t < through!.t ? STEPS_UP * D.s : Math.min(STEPS_UP * D.s, apart));
        if (limb) shows.copy(tmp.b.set(limb.knee.x, limb.knee.y, limb.knee.z)).normalize().applyMatrix4(onFloor);
        else shows.set(side * leg.out, Math.sin(leg.knee), Math.cos(leg.knee)).normalize().applyMatrix4(onFloor);
        if (fell) turnsTo(j.pole, shows, tmp.a.subVectors(j.ankle, hip).normalize(), Math.min(1, 2.5 * trails), side);
        else j.pole.normalize().lerp(shows, trails).normalize();
        roll = mix(roll, leg.roll, trails);
        // No toes in the floor.
        j.ankle.y = Math.max(j.ankle.y, limb ? high * limb.top.y - long * limb.toes.y + 0.02 : high * Math.cos(roll) + long * Math.sin(Math.min(roll, 2.4)) + 0.02);
        way += wrap(Math.atan2(wayX, wayZ) + back + side * leg.out * TOES_OUT - way) * trails;
        [fs, fc] = [Math.sin(way), Math.cos(way)];
      }
      // The heel goes up in the jump, and not while the knees still bend for it.
      const swung = side < 0 ? (key.heel ?? 0) * smooth((0.24 - (D.hipY - hips.y) / D.s) / 0.14) : 0;
      const swinging = side < 0 && out ? out.much : 0;
      if (swinging > 0) {
        const [leg, was, lands] = [out!.long * (D.thigh + D.shin), j.ankle.y, p.lands!];
        if (lands.foot && lands.place && goesDown(t - smashed!.t)) {
          const to = wayDown(lands.foot, { ...lands.place, y: heel.y }, t - smashed!.t);
          const [lx, lz] = toLocal(to.x - a.x, to.z - a.z);
          // Whoever already has to go far for the next ball puts it down for that.
          if (far && p.dt > 0) lands.leaves = Math.min(1, lands.leaves + p.dt / LEAVES_FOR);
          j.ankle.lerp(tmp.a.set(lx, to.y, lz), out!.goes * (1 - smooth(lands.leaves)));
        } else {
          tmp.a.set(...out!.way).multiplyScalar(leg).add(hip);
          const rises = mix(was, tmp.a.y, out!.lifts) + out!.over * D.s;
          j.ankle.lerp(tmp.a, out!.goes).y = rises;
          const [wx, wz] = toWorld(j.ankle.x, j.ankle.z);
          const [now, old] = [{ u: t - smashed!.t, x: a.x + wx, y: rises, z: a.z + wz }, lands.foot];
          if (p.dt > 0) lands.foot = { ...now, ...(old ? { vx: (now.x - old.x) / p.dt, vy: (now.y - old.y) / p.dt, vz: (now.z - old.z) / p.dt } : { vx: 0, vy: 0, vz: 0 }) };
        }
        // No toes in the floor.
        j.ankle.y = Math.max(j.ankle.y, Math.min(was, high) + long * Math.sin(out!.points * swinging));
        shows.set(Math.sin(facing), -0.25, Math.cos(facing)).normalize();
        j.pole.normalize().lerp(shows, swinging).normalize();
      }
      if (swung > 0) {
        j.ankle.y += 0.3 * swung * D.s;
        j.ankle.z -= 0.34 * swung * D.s;
        roll += 0.8 * swung;
      }
      reach(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee);
      if (kneels > 0) {
        // A knee on its way to the floor is at its place beside the other leg before it gets there.
        const nears = smooth((KNEELS * D.s + 0.24 - j.knee.y) / 0.22) * Math.min(1, 5 * kneels);
        const axis = tmp.a.subVectors(j.ankle, hip).normalize();
        const had = j.pole.clone().addScaledVector(axis, -j.pole.dot(axis)).normalize();
        if (nears > 0) {
          // It goes ahead of them or else out to its own side, and stays there until they get up.
          const ahead = tmp.b.set(0.4 * side, 0, 1).applyMatrix4(onFloor);
          p.kneesTo ||= ahead.x * axis.z > ahead.z * axis.x ? 1 : -1;
          offFloor(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee, KNEELS * D.s, side, p.kneesTo);
          partWay(j.pole, had, j.pole.clone(), axis, nears);
          // With the foot right under the hips what is one side of the leg becomes the other, and the knee stays where it is.
          const { knelt } = p;
          if (knelt && knelt.dot(j.pole) < 0 && p.dt > 0) {
            p.kneesTo *= -1;
            offFloor(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee, KNEELS * D.s, side, p.kneesTo);
            partWay(j.pole, had, j.pole.clone(), axis, nears);
          }
          // And it never turns faster than a leg can.
          if (knelt && p.dt > 0) {
            const was = knelt.clone().addScaledVector(axis, -knelt.dot(axis)).normalize();
            const angle = was.angleTo(j.pole);
            if (angle > KNEE_TURNS * p.dt) partWay(j.pole, was, j.pole.clone(), axis, (KNEE_TURNS * p.dt) / angle);
          }
          if (p.dt > 0) p.knelt = j.pole.clone();
          reach(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee);
        }
      }
      // And no knee.
      if ((trails > 0 || kneels > 0) && offFloor(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee, KNEELS * D.s, side, kneels > 0.05 && j.knee.y < KNEELS * D.s ? p.kneesTo : 0, limb ? V(limb.side.x, limb.side.y, limb.side.z).applyMatrix4(onFloor) : fell?.how === 'side' ? p.kneesWere[i] ?? undefined : undefined)) shows.copy(j.pole);
      const opens = p.opens[i]!;
      const down = V().subVectors(j.ankle, hip).normalize();
      const had = p.limbs[i];
      if (had && p.dt > 0 && trails === 0 && kneels === 0) {
        // The knee of a folded leg would jump to its other side when the foot goes by right under the hip.
        const [was, is] = [V().subVectors(had[1], had[0]), V().subVectors(j.knee, hip)];
        for (const v of [was, is]) v.addScaledVector(down, -v.dot(down));
        const [angle, most] = [was.angleTo(is), (KNEE_GOES * D.s * p.dt) / Math.max(0.01, is.length())];
        if (angle > most && was.lengthSq() > 1e-6) {
          partWay(j.pole, was.normalize(), is.normalize(), down, most / angle);
          reach(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee);
        }
      }
      {
        const s = a.swings.reduce<Swing | null>((near, o) => (o.trick || (near && Math.abs(t - near.t) < Math.abs(t - o.t)) ? near : o), null);
        const much = s && trails === 0 ? 1 - smooth(Math.abs(t - s.t) / YIELDS.around - 0.5) : 0;
        let wants = much > 0 ? much * yields(hip, j.ankle, D.thigh, D.shin, j.pole, down, V(...local(s!.at)), YIELDS.room * D.s, side > 0 ? -1 : 1, opens.is) : 0;
        // The same for a ball that goes by, from a moment before it is there.
        for (let u = 0; u < KNEES_SEE && a.past && a.path && trails === 0; u += KNEES_SEE / 6) {
          const at = a.past(u);
          if (!at || at.y > 1.1 * D.s || Math.hypot(at.x - a.x, at.z - a.z) > 0.8 + LOOKS.runs * u) continue;
          const by = a.path(u);
          if (Math.hypot(at.x - a.x - by.x, at.z - a.z - by.z) > 0.8) continue;
          const turn = (1 - smooth(u / KNEES_SEE - 0.4)) * yields(hip, j.ankle, D.thigh, D.shin, j.pole, down, V(...local({ x: at.x - by.x, y: at.y, z: at.z - by.z })), YIELDS.room * D.s, side > 0 ? -1 : 1, opens.is);
          if (Math.abs(turn) > Math.abs(wants)) wants = turn;
        }
        // And the two legs for each other, each of them half of it.
        const other = p.limbs[1 - i];
        if (other) {
          const [line, at, on] = [new THREE.Line3(), V(), V()];
          let [near, room]: [THREE.Vector3 | null, number] = [null, APART.room * D.s];
          for (const [from, to] of [[0, 1], [1, 2]] as const) for (let u = 0.25; u < 0.8; u += 0.25) {
            at.lerpVectors(other[from], other[to], u);
            for (const [b, e] of [[hip, j.knee], [j.knee, j.ankle]] as const) {
              const d = line.set(b, e).closestPointToPoint(at, true, on).distanceTo(at);
              if (d < room) [near, room] = [at.clone(), d];
            }
          }
          if (near) {
            const turn = yields(hip, j.ankle, D.thigh, D.shin, j.pole, down, near, (room + APART.room * D.s) / 2, side > 0 ? -1 : 1, opens.is);
            if (Math.abs(turn) > Math.abs(wants)) wants = clamp(turn, -APART.most, APART.most);
          }
        }
        p.limbs[i] = [hip.clone(), j.knee.clone(), j.ankle.clone()];
        // For a low ball it is known what the arms need.
        const low = p.scout !== null && trails === 0;
        if (low) wants = p.bent[i]!;
        const quick = low ? LOW.quick : YIELDS.quick;
        const e = Math.exp(-quick * p.dt);
        const off = opens.is - wants;
        const by = (opens.by + quick * off) * p.dt;
        const to = wants + e * (off + by);
        const most = LOW.turns * p.dt;
        opens.by = Math.abs(to - opens.is) > most && low ? Math.sign(to - opens.is) * LOW.turns : e * (opens.by - quick * by);
        opens.is = low ? opens.is + clamp(to - opens.is, -most, most) : to;
        if (Math.abs(opens.is) + Math.abs(opens.by) < 1e-4) opens.is = opens.by = 0;
        if (opens.is) reach(hip, j.ankle, D.thigh, D.shin, j.pole.applyAxisAngle(down, opens.is), j.knee);
      }
      if (fell && fell.how !== 'hand' && p.dt > 0) {
        // A leg that comes from behind and goes up in front of them turns over, and that takes a moment.
        const is = j.knee.clone().sub(hip);
        is.addScaledVector(down, -is.dot(down)).normalize();
        const was = p.kneesWere[i]?.addScaledVector(down, -p.kneesWere[i]!.dot(down)).normalize();
        const angle = was ? was.angleTo(is) : 0;
        if (was && angle > SITS_TURNS * p.dt) {
          partWay(is, was, is.clone(), down, (SITS_TURNS * p.dt) / angle);
          reach(hip, j.ankle, D.thigh, D.shin, j.pole.copy(is), j.knee);
          if (fell.how === 'side' && offFloor(hip, j.ankle, D.thigh, D.shin, j.pole, j.knee, KNEELS * D.s, side, 0, was)) is.copy(j.pole);
        }
        p.kneesWere[i] = is;
      }
      standing[i] = [hip.clone(), j.knee.clone(), j.ankle.clone()];
      const kneeAhead = (): THREE.Vector3 => (swinging > 0 ? j.front.set(Math.sin(knee), 0, Math.cos(knee)).lerp(shows, swinging) : trails > 0 || kneels > 0 ? j.front.set(Math.sin(knee), 0, Math.cos(knee)).lerp(shows, Math.max(trails, kneels)) : j.front.set(Math.sin(knee), 0, Math.cos(knee))).applyAxisAngle(down, opens.is);
      ahead(hip, j.knee, kneeAhead());
      // The arm takes a moment to go around a leg, and a knee comes up fast: so it goes around where the knee is going.
      const [seen, going] = [p.kneed[i]!, p.dt > 1e-4 ? KNEES_IN / p.dt : 0];
      j.knee.toArray(p.knees[i]!);
      p.knees[i]!.forEach((v, k) => {
        p.knees[i]![k] = v + clamp((v - seen[k]!) * going, -0.2, 0.2);
        seen[k] = v;
      });
      set(thigh, orient(tmp.m, hip, j.up.subVectors(hip, j.knee), j.front));
      ahead(j.knee, j.ankle, kneeAhead());
      set(shin, orient(tmp.m, j.knee, j.up.subVectors(j.knee, j.ankle), j.front));
      const [rs, rc] = [Math.sin(roll), Math.cos(roll)];
      j.front.set(fs * rc, -rs, fc * rc);
      j.up.set(fs * rs, rc, fc * rs);
      if (swinging > 0) {
        // That foot hangs on the leg, with the toes pointed.
        const along = V().subVectors(j.ankle, j.knee).normalize();
        const ahead = shows.clone().addScaledVector(along, -shows.dot(along)).normalize();
        const [ps, pc] = [Math.sin(out!.points), Math.cos(out!.points)];
        j.front.lerp(V().addScaledVector(ahead, pc).addScaledVector(along, ps), swinging).normalize();
        j.up.lerp(V().addScaledVector(ahead, ps).addScaledVector(along, -pc), swinging);
        j.up.addScaledVector(j.front, -j.up.dot(j.front)).normalize();
      }
      if (limb && trails > 0) {
        j.front.lerp(tmp.a.set(limb.toes.x, limb.toes.y, limb.toes.z).applyMatrix4(onFloor), trails).normalize();
        j.up.lerp(tmp.a.set(limb.top.x, limb.top.y, limb.top.z).applyMatrix4(onFloor), trails);
        j.up.addScaledVector(j.front, -j.up.dot(j.front)).normalize();
      }
      set(sole, orient(tmp.m, j.ankle, j.up, j.front));
      j.ball.copy(j.ankle).addScaledVector(j.up, -high).addScaledVector(j.front.normalize(), long);
      // On the floor the toes stay flat while the heel comes up.
      const flat = trails > 0 ? mix(clamp(roll, 0, 1.2), 0.2, smooth((roll - 1.6) / 0.5)) : clamp(roll, 0, 0.8) * (foot.k < 0 && !air ? 1 : 0.35);
      const [ts, tc] = [Math.sin(roll - flat), Math.cos(roll - flat)];
      if (swinging > 0 || (limb && trails > 0.5)) set(toe, orient(tmp.m, j.ball, j.up, j.front));
      else set(toe, orient(tmp.m, j.ball, j.up.set(fs * ts, tc, fc * ts), j.front.set(fs * tc, -ts, fc * tc)));
    });
  };
  if (!tells || p.dt > 0) {
    const pole = j.pole.clone();
    stands();
    j.pole.copy(pole);
  }
  if (p.dt > 0) for (const i of ['x', 'y', 'z'] as const) p.short[i] += went.hips[i];
  p.holds[3] = wrist;
  const wanted = tmp.c.copy(j.handR).sub(j.fist).clone();
  unfolds(j.handR, j.shR, -1);
  clears(j.handR);
  if (!tells) {
    // At the hit the racket is on the ball.
    const hit = a.swings.reduce((least, s) => (s.from === undefined ? Math.min(least, Math.abs(t - s.t)) : least), 9);
    j.handR.add(aways('r', tmp.a).multiplyScalar(smooth((hit - 0.012) / 0.05)));
  }
  gives(j.handR);
  stops(j.handR, wanted);
  keeps(j.handR, wanted);
  // Whoever taps the net has often just turned around to it, right in front of it: until then the racket stays on their side, and the arm bends for that.
  const taps = a.swings.find((s) => s.kind === 'tap' && t < s.t);
  if (taps) {
    const side = Math.sign(taps.at.z);
    const tip = tmp.a.copy(j.handR).addScaledVector(j.dir, D.sweet * TIP);
    const room = (toWorld(tip.x, tip.z)[1] + a.z) * side;
    // Bit by bit, or the hand jerks when it begins, and not yet on their way in from outside the court, where they can be past the net.
    const by = NET_ROOM - room;
    const back = by > NET_ROOM ? by : by < -NET_ROOM ? 0 : (by + NET_ROOM) ** 2 / (4 * NET_ROOM);
    const [x, z] = toLocal(0, side * back * smooth((taps.t - t - 0.03) / 0.12) * smooth((0.9 - taps.t + t) / 0.3) * (1 - p.beyond));
    j.handR.x += x;
    j.handR.z += z;
  }
  // And after it they don't push it on through the net when they come running: no further than that gives.
  const tapped = a.swings.find((s) => s.kind === 'tap' && t >= s.t && t < s.t + OUT_OF_NET);
  if (tapped) {
    const side = Math.sign(tapped.at.z);
    const dent = { x: tapped.at.x, y: tapped.at.y, speed: TAPPED, side, age: t - tapped.t };
    let back = 0;
    for (const [far, room] of [[1, IN_FRONT], [TIP, TIP_IN_FRONT]] as const) {
      const p = tmp.a.copy(j.handR).addScaledVector(j.dir, D.sweet * far);
      const [x, z] = toWorld(p.x, p.z);
      back = Math.max(back, room + (giveAt(dent, x + a.x, p.y) - z - a.z) * side);
    }
    const [x, z] = toLocal(0, side * back * smooth((t - tapped.t) / 0.05) * (1 - smooth((t - tapped.t - OUT_OF_NET + 0.1) / 0.1)));
    j.handR.x += x;
    j.handR.z += z;
  }
  if (flies > 0) j.handR.y = Math.max(j.handR.y, LEANS * D.s + Math.max(0, wanted.y));
  if (p.dt > 0) passesBy(j.handR, j.shR);
  p.holds[1] = steady(p.holds[1]!, j.pole, tmp.a.subVectors(j.handR, j.shR), Math.min(most, ROLLS_AT_HIT.racket * p.dt));
  staysOut(0, j.shR, j.handR, j.elR, giving);
  aroundHead(0, j.shR, j.handR, giving);
  const wields = (): void => {
    reach(j.shR, j.handR, D.upper, D.fore, j.pole, j.elR);
    if (flies > 0) offFloor(j.shR, j.handR, D.upper, D.fore, j.pole, j.elR, LEANS * D.s, -1, 0, plunge!.rolled && j.pole.clone());
    // No wrist bends any further than it can: the racket turns back with the hand. Only on the ball it is as the stroke wants it.
    const fore = tmp.a.subVectors(j.handR, j.elR).normalize();
    const hand = tmp.b.copy(wanted).negate().normalize();
    const bends = Math.acos(clamp(fore.dot(hand), -1, 1));
    const much = bends - WRIST.easy;
    const axis = tmp.d.crossVectors(hand, fore);
    const hit = a.swings.reduce((least, s) => (s.from === undefined ? Math.min(least, Math.abs(t - s.t)) : least), 9);
    const onBall = smooth((WRIST.ball - hit) / WRIST.frees);
    if (much > 0 && axis.lengthSq() > 1e-8) {
      const back = (much - (WRIST.most - WRIST.easy) * Math.tanh(much / (WRIST.most - WRIST.easy))) * (1 - onBall);
      for (const v of [wanted, j.dir]) v.applyAxisAngle(axis.normalize(), back);
    }
    j.fist.copy(j.handR).sub(wanted);
    facesTo(j.front);
    if (act?.face) j.front.lerp(tmp.a.set(...act.face).applyMatrix4(rot.chest), passes);
    if (act?.roll) j.front.applyAxisAngle(j.dir, act.roll);
    // Into the net it goes with its face, however they stand beside it.
    const slaps = a.swings.reduce((most, s) => (s.kind === 'tap' ? Math.max(most, smooth((t - s.t + 0.3) / 0.22) * smooth((s.t + 0.4 - t) / 0.22)) : most), 0);
    if (slaps > 0) {
      const [x, z] = toLocal(0, 1);
      const face = tmp.a.set(x, 0.1, z);
      j.front.normalize().lerp(face.multiplyScalar(face.dot(j.front) < 0 ? -1 : 1), slaps);
    }
    if (key.flat) j.front.lerp(tmp.a.set(0, 1, 0), key.flat);
    if (plunge && flies > 0) j.front.lerp(thereAt(plunge.face, tmp.a), plunge.flat * flies);
    if (lifts && scoops > 0) {
      const [x, z] = toLocal(lifts.face.x, lifts.face.z);
      const face = tmp.a.set(x, lifts.face.y, z);
      // Either side of a racket will do.
      j.front.normalize().lerp(face.multiplyScalar(face.dot(j.front) < 0 ? -1 : 1), scoops);
    }
  };
  const [meant, points] = [wanted.clone(), j.dir.clone()];
  wields();
  /** How many metres three places on the racket are from the glass at the back, that or the fence at their side, and the net, for whoever is on the court. In the gate there is nothing at their side. */
  const besides = (): number[] => [0, 1, TIP].flatMap((far) => {
    const q = tmp.a.copy(j.fist).addScaledVector(j.dir, D.sweet * far);
    const [x, z] = toWorld(q.x, q.z);
    const end = Math.sign(a.z);
    const over = Math.max(0, q.y - netHeight(x + a.x));
    return [HALF_LENGTH - end * (z + a.z), Math.abs(z + a.z) > GATE ? HALF_WIDTH - Math.sign(a.x) * (x + a.x) : Infinity, end * (z + a.z) + over];
  });
  if (!tells) {
    // Now that it is known where arm, racket and legs are: off those legs. Between or behind them it has to go for some tricks, and in front of them is the net for whoever taps that.
    const free = (1 - flies) * (1 - scoops) * a.swings.reduce((least, s) => (s.trick || s.kind === 'tap' ? Math.min(least, smooth(Math.abs(t - s.t) - 0.5)) : least), giving);
    const face = j.front.clone();
    steady(p.holds[2]!, face, j.dir, most, true);
    const off = p.detour.step({ at: j.fist, dir: j.dir, face }, standing, V(0, 0, 1).applyMatrix4(rot.pelvis).setY(0).normalize(), { size: D.s, girth: f.look.girth, skirt: f.look.skirt === true }, free, p.dt, V());
    if (off.lengthSq() > 1e-8) {
      // But not into the glass, the fence or the net, for whoever picks up a ball right beside one of those. The wrist turns the racket too, so that shows only afterwards.
      // Bit by bit less of that for whoever walks out, and for a racket that comes out of the gate: it can be past the fence already.
      const on = smooth((HALF_WIDTH - Math.abs(a.x)) / 0.3);
      const walls = on > 0 ? besides() : [];
      for (let n = 0; n < 3 && off.lengthSq() > 1e-8; n++) {
        j.handR.add(off);
        wanted.copy(meant);
        j.dir.copy(points);
        wields();
        const now = walls.length ? besides() : [];
        const [back, side, net] = [0, 1, 2].map((k) => now.reduce((most, room, i) => (i % 3 === k && walls[i]! < Infinity ? Math.max(most, (Math.min(DETOUR_ROOM, walls[i]!) - room) * on) : most), 0)) as N3;
        const [x, z] = toLocal(-Math.sign(a.x) * side, Math.sign(a.z) * (net - back));
        off.set(x, 0, z);
      }
    }
  }
  const handle = orient(M(), j.handR, wanted, j.dir);
  arm(-1, j.shR, j.elR, j.handR, looseR, handle, 1);
  p.holds[2] = steady(p.holds[2]!, j.front, j.dir, most, true);
  put(B.racket, j.fist, orient(M(), j.fist, j.dir, j.front));
  const racket = j.front.clone();

  put(B.neck, neck, rot.neck);
  put(B.head, next('head', 'neck', rot.neck, neck, head), rot.head);
  put(B.jaw, next('jaw', 'head', rot.head, head, j.up), rot.head);
  f.mood.set(mien.joy, mien.strain, smooth(fist / 0.7));
  const eyesDown = p.eyes.pitch + mien.glance.pitch - mien.sway.pitch;
  // Not in `tmp.m`: `put` mirrors that for a left-hander, and then the second eye would look the other way.
  rot.eyes.makeRotationFromEuler(euler.set(eyesDown, p.eyes.yaw * hand + mien.glance.yaw - mien.sway.yaw, 0, 'YXZ')).premultiply(rot.head);
  put(B.eyeL, next('eyeL', 'head', rot.head, head, j.up), rot.eyes);
  put(B.eyeR, next('eyeR', 'head', rot.head, head, j.up), rot.eyes);
  // The upper lids go along with the eyes, and come down for a blink. They are one bone, in the left eye of everybody: also when the world is mirrored.
  put(B.lids, next(p.left ? 'eyeR' : 'eyeL', 'head', rot.head, head, j.up), tmp.m.makeRotationX(LIDS + 0.6 * eyesDown + SHUT * mien.blink).premultiply(rot.head));

  // The free hand, on the throat of the racket when it helps to carry it.
  let palm: THREE.Matrix4 | null = null;
  let much = 0;
  shoulderOf(1, j.handL, j.shL);
  j.pole.set(...(key.bow ?? BOW)).applyMatrix4(tmp.m.copy(rot.chest));
  if (fist > 0) j.pole.normalize().lerp(FIST.elbow, fist);
  if (clap > 0) j.pole.normalize().lerp(CLAP.elbow, clap);
  if (pumpL > 0) j.pole.normalize().lerp(j.swayL, pumpL);
  if (flies > 0) j.pole.normalize().lerp(thereAt(plunge!.bow, tmp.a), flies);
  const aim = key.aim ?? 0;
  if (aim > 0.01 && flies === 0) {
    // The free hand points at the ball, as long as that is in front of them or above.
    const [bx, bz] = toLocal(a.ball.x - a.x, a.ball.z - a.z);
    const d = tmp.a.set(bx, a.ball.y, Math.max(0.05, bz)).sub(j.shL);
    d.y = Math.max(d.y, 0.35 * Math.hypot(d.x, d.z));
    j.handL.lerp(tmp.b.copy(j.shL).addScaledVector(d.normalize(), (D.upper + D.fore) * 0.96), aim);
  }
  const helps = hold * (1 - flies);
  if (helps > 0.01) {
    // It lies against the face on the side where its arm comes from, on the fingers, with the palm a little off it.
    const face = racket.clone().addScaledVector(j.dir, -racket.dot(j.dir)).normalize();
    const side = V().crossVectors(j.dir, face);
    const comes = j.fist.clone().addScaledVector(j.dir, CRADLE.at * D.s).sub(j.shL).addScaledVector(j.pole, -0.28).normalize();
    const through = comes.dot(face);
    if (p.behind === 0) p.behind = Math.sign(through) || 1;
    const [is, to] = [p.behind, Math.abs(through) > CRADLE.sure ? Math.sign(through) : Math.sign(p.behind)];
    p.behind = is + clamp(to - is, -CRADLE.turns * p.dt, CRADLE.turns * p.dt) || to * 1e-3;
    const lies = (way: 1 | -1): THREE.Matrix4 => {
      // The thumb is up, along the racket, when the arm comes from the side for that, and else the fingers are.
      const up = mix(CRADLE.up[0], CRADLE.up[1], (1 - comes.dot(side) * way) / 2);
      const out = face.clone().multiplyScalar(way);
      const fingers = side.clone().multiplyScalar(way * Math.cos(up)).addScaledVector(j.dir, Math.sin(up));
      const thumb = V().crossVectors(out, fingers);
      const wrist = j.fist.clone().addScaledVector(j.dir, mix(CRADLE.at, CRADLE.further, Math.sin(up)) * D.s);
      // The tips of the fingers are on the face.
      fingers.multiplyScalar(Math.cos(CRADLE.leans)).addScaledVector(out, Math.sin(CRADLE.leans));
      wrist.addScaledVector(out, -(CRADLE.thick + Math.sin(CRADLE.leans) * CRADLE.tips) * D.s).addScaledVector(fingers, -D.palm);
      return orient(M(), wrist, fingers.negate(), thumb);
    };
    const way = p.behind > 0 ? 1 : -1;
    palm = lies(way);
    j.ankle.setFromMatrixPosition(palm).lerp(tmp.a.setFromMatrixPosition(lies(way > 0 ? -1 : 1)), (1 - Math.abs(p.behind)) / 2);
    // From one side to the other it goes around the edge that is nearest to its shoulder.
    const around = comes.clone().addScaledVector(j.dir, -comes.dot(j.dir)).addScaledVector(face, -through);
    j.ankle.addScaledVector(around.normalize(), -CRADLE.around * D.s * (1 - p.behind ** 2));
    // The hand turns around the tips of its fingers as far as the wrist can't bend.
    for (let i = 0; i < 2; i++) {
      reach(j.shL, j.ankle, D.upper, D.fore, j.pole, j.elL);
      const fingers = V().setFromMatrixColumn(palm, 1).negate();
      const fore = V().subVectors(j.ankle, j.elL).normalize();
      const long = D.palm + CRADLE.tips * D.s;
      const bends = fingers.angleTo(fore);
      const axis = V().crossVectors(fingers, fore);
      if (bends <= WRIST.easy || axis.lengthSq() < 1e-8) break;
      const back = bends - WRIST.easy - (WRIST.most - WRIST.easy) * Math.tanh((bends - WRIST.easy) / (WRIST.most - WRIST.easy));
      const turn = M().makeRotationAxis(axis.normalize(), back);
      j.ankle.addScaledVector(fingers, long).addScaledVector(fingers.applyMatrix4(turn), -long);
      palm.premultiply(turn);
    }
    // Seen from the racket it never jumps, also when the racket goes off to a stroke.
    const frame = M().makeBasis(side, j.dir, face).setPosition(j.fist);
    const seen = palm.setPosition(j.ankle).premultiply(frame.clone().invert());
    const [spot, turns] = [V().setFromMatrixPosition(seen), Q().setFromRotationMatrix(seen)];
    // Halfway around the edge the hand turns with the arm alone, so there it may as well start for the other side.
    const was = p.cradle && p.cradle.way !== way ? { ...p.cradle, turn: turns.toArray() as [number, number, number, number], spin: [0, 0, 0] } : p.cradle;
    if (was) {
      const went = (['x', 'y', 'z'] as const).map((i, k) => springs(was.at[k]!, was.by[k]!, spot[i], CRADLE.follows, p.dt));
      spot.set(went[0]![0], went[1]![0], went[2]![0]);
      // The turn that is left goes the same way as the place: as an axis, as long as the angle.
      const left = Q().fromArray(was.turn).multiply(tmp.q.copy(turns).invert());
      if (left.w < 0) left.set(-left.x, -left.y, -left.z, -left.w);
      const sine = Math.hypot(left.x, left.y, left.z);
      const angle = sine > 1e-6 ? (2 * Math.atan2(sine, left.w)) / sine : 2;
      const spun = ([left.x, left.y, left.z] as const).map((v, k) => springs(v * angle, was.spin[k]!, 0, CRADLE.follows, p.dt));
      const off = V(spun[0]![0], spun[1]![0], spun[2]![0]);
      const far = off.length();
      if (far > 1e-6) turns.premultiply(tmp.q.setFromAxisAngle(off.divideScalar(far), far));
      p.cradle = { way, at: [spot.x, spot.y, spot.z], by: [went[0]![1], went[1]![1], went[2]![1]], turn: [turns.x, turns.y, turns.z, turns.w], spin: [spun[0]![1], spun[1]![1], spun[2]![1]] };
    } else p.cradle = { way, at: [spot.x, spot.y, spot.z], by: [0, 0, 0], turn: [turns.x, turns.y, turns.z, turns.w], spin: [0, 0, 0] };
    palm.makeRotationFromQuaternion(turns).setPosition(spot).premultiply(frame);
    j.ankle.setFromMatrixPosition(palm);
    much = smooth(helps);
    j.handL.lerp(j.ankle, much);
    much *= smooth(Math.abs(p.behind));
    // Or around the handle, right above the other one.
    const grips = smooth(key.grips ?? 0);
    if (grips > 0) {
      const at = j.fist.clone().addScaledVector(j.dir, ABOVE_IT * D.s);
      const wrist = V();
      p.holds[5] = wristOf(at, j.shL, j.pole, D.fist, wrist, HELD, p.holds[5]!);
      const around = orient(M(), wrist, wrist.clone().sub(at), j.dir);
      j.handL.lerp(wrist, grips * much);
      palm.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(palm).slerp(tmp.r.setFromRotationMatrix(around), grips));
      much = Math.max(much, grips * smooth(helps));
      f.mood.z = Math.max(f.mood.z, CLOSED * grips * smooth(helps));
    }
  } else if (!tells) p.cradle = null;
  if (clap > 0) {
    // For a high five the palm turns to the other one. A hand that waits or falls goes on where the arm below the elbow goes, only a little further up.
    reach(j.shL, j.ankle.copy(j.handL), D.upper, D.fore, j.pole, j.elL);
    const flat = Math.max(smooth(slap.meets / 0.7), mix(0.15, 0.5, raised) * (1 - slap.falls));
    const below = V().subVectors(j.ankle, j.elL).normalize();
    const along = below.clone().add(tmp.b.set(0, 0.35 * (1 - slap.falls), 0)).normalize().lerp(fingers, flat).normalize();
    // No wrist bends further than a wrist can.
    if (below.angleTo(along) > CLAP.bends) along.copy(below).applyAxisAngle(tmp.b.crossVectors(below, along).normalize(), CLAP.bends);
    const does = orient(M(), j.handL, along.clone().negate(), tmp.b.set(-0.8, 0, 0.6).lerp(palmTo, flat).cross(along));
    if (palm && much > 0) does.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(palm).slerp(tmp.r.setFromRotationMatrix(does), clap / (clap + much)));
    [palm, much] = [does, Math.max(much, clap)];
  }
  if (fist > 0.001) {
    // The wrist is straight: the hand goes on where the arm below the elbow goes.
    reach(j.shL, j.ankle.copy(j.handL), D.upper, D.fore, j.pole, j.elL);
    const does = orient(M(), j.handL, tmp.a.subVectors(j.elL, j.ankle), tmp.b.set(...FIST.thumb).applyMatrix4(rot.chest));
    if (palm && much > 0) does.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(palm).slerp(tmp.r.setFromRotationMatrix(does), fist / (fist + much)));
    [palm, much] = [does, Math.max(much, fist)];
  }
  if (sorry > 0.001) {
    // An open hand, with the palm to the other pair.
    reach(j.shL, j.ankle.copy(j.handL), D.upper, D.fore, j.pole, j.elL);
    const along = tmp.a.subVectors(j.ankle, j.elL).normalize();
    along.y += PLEADS.up;
    const does = orient(M(), j.handL, along.negate(), tmp.b.set(...PLEADS.thumb).applyMatrix4(rot.chest));
    if (palm && much > 0) does.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(palm).slerp(tmp.r.setFromRotationMatrix(does), sorry / (sorry + much)));
    [palm, much] = [does, Math.max(much, sorry)];
  }
  if (act?.brow) j.handL.lerp(tmp.a.set(...act.brow).multiplyScalar(D.s).applyMatrix4(tmp.m.copy(rot.head)).add(head), passes);
  if (act?.palm) {
    const [to, thumb] = act.palm;
    const by = act.brow ? rot.head : rot.chest;
    const does = orient(M(), j.handL, tmp.a.set(...to).applyMatrix4(by), tmp.b.set(...thumb).applyMatrix4(by));
    // The hand comes from the racket, or from a high five.
    if (palm && much > 0) does.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(palm).slerp(tmp.r.setFromRotationMatrix(does), passes / (passes + much)));
    [palm, much] = [does, Math.max(much, passes)];
  }
  for (const g of does?.grips ?? []) {
    const [[wx, wz], [tx, tz]] = [toLocal(g.wrist.x, g.wrist.z), toLocal(g.thumb.x, g.thumb.z)];
    const holds = orient(M(), j.handL, tmp.a.set(wx, g.wrist.y, wz), tmp.b.set(tx, g.thumb.y, tz));
    if (palm && much > 0 && g.much < 1) holds.makeRotationFromQuaternion(tmp.q.setFromRotationMatrix(palm).slerp(tmp.r.setFromRotationMatrix(holds), g.much / (g.much + much * (1 - g.much))));
    if (g.much > 0.001) [palm, much] = [holds, Math.max(much, g.much)];
  }
  unfolds(j.handL, j.shL, 1);
  if (!tells) j.handL.add(aways('l', tmp.a).multiplyScalar(1 - smooth(helps)));
  gives(j.handL);
  if (flies > 0) j.handL.y = Math.max(j.handL.y, LEANS * D.s);
  p.holds[0] = steady(p.holds[0]!, j.pole, tmp.a.subVectors(j.handL, j.shL), Math.min(most, ROLLS_AT_HIT.free * p.dt));
  staysOut(1, j.shL, j.handL, j.elL, 1 - smooth(helps));
  aroundHead(1, j.shL, j.handL, 1 - smooth(helps));
  reach(j.shL, j.handL, D.upper, D.fore, j.pole, j.elL);
  if (flies > 0) offFloor(j.shL, j.handL, D.upper, D.fore, j.pole, j.elL, LEANS * D.s, 1, 0, plunge!.rolled && j.pole.clone());
  if (tells) {
    const face = racket.addScaledVector(j.dir, -racket.dot(j.dir)).normalize();
    tells({ r: [j.shR, j.elR, j.handR], l: [j.shL, j.elL, j.handL], racket: { at: j.fist.clone().addScaledVector(j.dir, 0.27 * D.s), face }, back: [waist, neck, tmp.a.subVectors(head, neck).setLength(0.1 * D.s).add(head).clone()], head: { at: skull, front: V().setFromMatrixColumn(rot.head, 2) } }, local);
    return went;
  }
  arm(1, j.shL, j.elL, j.handL, looseL, palm, much);

  return went;
}
