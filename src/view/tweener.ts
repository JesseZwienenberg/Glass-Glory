/**
 * What it looks like when somebody hits a ball between their own legs (`Kind.Legs` and `Kind.Front` in contact.ts) or under one of them (a trick, see tricks.ts): one movement from the last steps to it until they stand again, and not a few poses of an arm.
 * With the back to the net they run away from it after the ball, get over it, and hop with the legs wide while the racket comes down from above their shoulder like a pendulum, through their legs and out behind them.
 * With the face to the net they come down on both feet, wide, with the ball in front of them. The racket goes around behind the thigh on its side and flicks it forward from there.
 * Under the leg they stand on the other one. The leg on the side of the racket goes up with its knee bent, and the racket goes around it from the outside, hits the ball under that thigh, and leaves the same way before the foot comes down.
 * Everything is seen from the floor under the hips, along the way they face: `x` to the side of the free hand, `y` up, `z` ahead, in metres for somebody of 1.8 m. Angles in radians.
 */
import { along, type Ankle, type Frame, type Plunging } from './dive.ts';
import { clamp, mix, smooth, type P2, type P3 } from './space.ts';

export type Between = 'tweener' | 'front' | 'under';
/** Whether this is a stroke like that. */
export const goesBetween = (s: { kind: string }): boolean => s.kind === 'tweener' || s.kind === 'front' || s.kind === 'under';
/** How many seconds after the hit it is over, and how long they have no eyes for anything else. */
const SEEN = { tweener: { from: -0.62, to: 0.86 }, front: { from: -0.52, to: 0.72 }, under: { from: -0.5, to: 0.78 } } as const;
/** Seconds from which to which the legs do this: the first two for when they begin, and the last two for when they are free again. On the floor from `lands` on. */
const LEGS = { tweener: { from: -0.22, all: -0.08, lands: 0.14, goes: 0.32, to: 0.44 }, front: { from: -0.27, all: -0.14, lands: -0.1, goes: 0.3, to: 0.42 }, under: { from: -0.4, all: -0.26, lands: -0.2, goes: 0.35, to: 0.46 } } as const;
/** From when on they turn along with the body again, and how long it takes to get there. It is over when that begins to turn around, or they would have to catch up with it. */
const TURNS = { tweener: 0.18, front: 0.4, under: 0.44, time: 0.16 } as const;
/** How far beyond the place of the hit the middle between the feet is when they land, for somebody who was running. */
const ON = { tweener: 0.26, front: 0, under: 0 } as const;
/** How much later than the other foot the one on the side of the racket comes down. From under the leg it steps on along with the body. */
const LATER = { tweener: 0.03, front: 0, under: 1 } as const;
/** How much of the way back to above their feet they go, of what the body drifted aside since those stand. */
const OVER = 0.5;
/** Seconds around the hit in which the hand goes to where the ball is, and not to where it usually is. */
const AIMS = 0.2;
/** Metres from the hand to the middle of the racket. */
export const SWEET = 0.27;

/** From 0 to 1: how high this ball is for a shot like this, for a body of 1.8 m. */
const highOf = (y: number): number => clamp((y - 0.18) / 0.42, 0, 1);

/**
 * `u`, hips up (1) and ahead (2), how far the hips (3) and the chest (4) lean over, twist of the hips (5) and the chest (6), tilt (7), nod (8), hand with the racket (9 to 11), two angles of the racket (12, 13),
 * elbow of that arm (14 to 16), free hand (17 to 19), then for both legs the ankle (3), how far its heel is up, how high the knee points and how far out: 20 to 25 on the side of the free hand, 26 to 31 on the other.
 */
function framesFor(kind: Between, y: number): Frame[] {
  const h = highOf(y);
  if (kind === 'tweener') {
    const [hips, air] = [mix(0.645, 0.97, h), mix(0.22, 0.27, h)];
    return [
      [-0.62, 0.87, 0, 0.1, 0.2, 0, 0, 0, 0.2, -0.32, 1.12, 0.3, 0.6, 0.1, -0.8, -0.6, -0.1, 0.3, 1.1, 0.25, 0.2, 0.1, 0.2, 0.3, 0.2, 0.2, -0.2, 0.1, -0.2, 0.5, 0.2, 0.2],
      [-0.42, 0.84, 0, 0.15, 0.28, -0.1, -0.3, 0, 0.45, -0.34, 1.42, 0.16, -0.25, -0.15, -0.8, -0.6, -0.1, 0.36, 1.16, 0.32, 0.2, 0.1, 0.2, 0.3, 0.2, 0.2, -0.2, 0.1, -0.2, 0.5, 0.2, 0.2],
      [-0.26, mix(0.76, 0.79, h), -0.02, 0.25, 0.45, -0.1, -0.32, 0, 0.8, -0.32, 1.54, 0.22, -0.2, -0.15, -0.9, -0.5, 0, 0.5, 1.2, 0.3, 0.24, 0.1, 0.16, 0.2, 0.2, 0.3, -0.24, 0.12, -0.3, 0.9, 0.1, 0.3],
      [-0.15, mix(0.785, 0.87, h), -0.04, 0.38, 0.72, 0, -0.1, 0.04, 1.05, -0.27, 1.28, 0.56, 0.95, -0.1, -1, -0.2, 0, 0.58, 1.2, 0.14, 0.36, 0.19, 0.16, 0.5, 0.25, 0.6, -0.34, 0.24, -0.26, 1.1, 0.1, 0.6],
      [-0.07, mix(0.715, 0.95, h), -0.07, mix(0.62, 0.5, h), mix(1.14, 0.95, h), 0.04, 0.06, 0.06, 1.2, -0.13, 0.9, 0.5, 2.35, -0.04, -1, 0.1, 0.1, 0.62, 1.16, 0, 0.43, air, 0.14, 0.55, 0.3, 0.75, -0.42, air + 0.04, -0.16, 0.9, 0.2, 0.75],
      [0, hips, -0.09, mix(0.76, 0.58, h), mix(1.3, 1.06, h), 0.05, 0.14, 0.06, 1.3, -0.02, y + 0.2, 0.12, 3.8, 0, -1, 0.15, 0.2, 0.64, 1.1, -0.1, 0.46, air + 0.01, 0.12, 0.5, 0.35, 0.8, -0.45, air + 0.03, -0.1, 0.75, 0.25, 0.8],
      [0.07, mix(0.625, 0.9, h), -0.1, mix(0.74, 0.6, h), mix(1.28, 1.1, h), 0.05, 0.18, 0.05, 1.35, 0.03, mix(0.47, 0.66, h), -0.04, 4.75, 0.02, -1, 0.15, 0.3, 0.64, 1.02, -0.12, 0.47, mix(0.18, 0.19, h), 0.12, 0.3, 0.35, 0.8, -0.46, mix(0.2, 0.22, h), -0.08, 0.5, 0.3, 0.8],
      [0.16, mix(0.63, 0.75, h), -0.11, 0.6, 1.08, 0.04, 0.16, 0.04, 1.25, 0.03, mix(0.47, 0.56, h), -0.07, 5.05, 0.02, -1, 0.15, 0.3, 0.62, 0.95, -0.06, 0.47, 0.09, 0.12, 0, 0.35, 0.75, -0.46, 0.105, -0.08, 0.1, 0.35, 0.75],
      [0.29, 0.68, -0.1, 0.52, 0.94, 0.02, 0.08, 0.04, 0.9, -0.02, 0.5, 0.1, 4, 0, -1, 0.1, 0.1, 0.55, 0.92, 0.1, 0.47, 0.09, 0.12, 0, 0.35, 0.7, -0.46, 0.09, -0.08, 0.1, 0.35, 0.7],
      [0.36, 0.71, -0.08, 0.44, 0.8, 0.01, 0.02, 0.03, 0.7, 0.02, 0.57, 0.38, 2.7, 0, -1, 0, 0.05, 0.48, 0.93, 0.17, 0.47, 0.09, 0.12, 0, 0.35, 0.65, -0.46, 0.09, -0.08, 0.1, 0.35, 0.65],
      [0.43, 0.76, -0.06, 0.34, 0.64, 0, -0.04, 0.02, 0.5, -0.17, 0.7, 0.42, 2.3, 0.05, -0.9, -0.2, 0, 0.42, 0.95, 0.24, 0.47, 0.09, 0.12, 0, 0.35, 0.6, -0.46, 0.09, -0.08, 0.1, 0.35, 0.6],
      [0.62, 0.85, 0, 0.14, 0.3, 0, 0, 0, 0.2, -0.32, 1, 0.24, 0.75, 0.1, -0.8, -0.6, -0.1, 0.3, 1.02, 0.28, 0.47, 0.09, 0.12, 0, 0.35, 0.6, -0.46, 0.09, -0.08, 0.1, 0.35, 0.6],
      [0.86, 0.87, 0, 0.1, 0.2, 0, 0, 0, 0.1, -0.3, 1.05, 0.34, 0.7, 0.1, -0.8, -0.6, -0.1, 0.28, 1.05, 0.28, 0.47, 0.09, 0.12, 0, 0.35, 0.6, -0.46, 0.09, -0.08, 0.1, 0.35, 0.6],
    ];
  }
  if (kind === 'under') {
    const [hips, knee] = [mix(0.66, 0.88, h), mix(0.42, 0.58, h)];
    return [
      [-0.5, 0.86, 0, 0.1, 0.24, 0, 0, 0, 0.3, -0.34, 1.02, 0.32, -3.14, 0.9, -0.8, -0.6, -0.1, 0.3, 1.04, 0.3, 0.14, 0.09, 0, 0.1, 0.2, 0.4, -0.2, 0.1, 0, 0.3, 0.2, 0.3],
      [-0.32, mix(0.78, 0.84, h), 0, 0.14, 0.38, -0.1, -0.25, 0.1, 0.6, -0.52, 0.95, 0.08, -1.7, 0.1, -0.9, 0.1, -0.5, 0.46, 1.1, 0.24, 0.08, 0.09, 0, 0, 0.2, 0.4, -0.18, 0.2, 0.12, 0.5, 0.9, 0.2],
      [-0.18, mix(0.72, 0.85, h), 0, 0.16, mix(0.58, 0.5, h), -0.12, -0.35, 0.26, 0.85, -0.52, mix(0.66, 0.78, h), -0.02, -0.5, -0.3, -0.9, 0.1, -0.5, 0.58, 1.14, 0.14, 0.07, 0.09, 0, 0, 0.2, 0.4, -0.16, knee - 0.06, 0.32, 0.3, 1.2, 0.1],
      [-0.08, mix(0.68, 0.84, h), -0.02, 0.16, mix(0.72, 0.6, h), -0.1, -0.3, 0.36, 1, -0.44, mix(0.5, 0.7, h), 0.05, 0.25, -0.1, -1, 0, -0.4, 0.62, 1.12, 0.06, 0.07, 0.09, 0, 0, 0.2, 0.4, -0.15, knee, 0.42, 0.1, 1.3, 0.08],
      [0, hips, -0.03, 0.16, mix(0.76, 0.62, h), -0.08, -0.2, 0.4, 1, -0.25, y + 0.12, 0.21, 1.08, 0.3, -1, 0.05, -0.2, 0.62, 1.08, 0.02, 0.07, 0.09, 0, 0, 0.2, 0.4, -0.15, knee + 0.02, 0.43, 0, 1.3, 0.08],
      [0.07, mix(0.66, 0.88, h), -0.03, 0.16, mix(0.72, 0.6, h), -0.08, -0.18, 0.4, 0.85, -0.26, mix(0.46, 0.7, h), 0.23, 1.15, 0.45, -1, 0.05, -0.2, 0.6, 1.08, 0.04, 0.07, 0.09, 0, 0, 0.2, 0.4, -0.15, knee + 0.02, 0.43, 0, 1.3, 0.08],
      [0.16, mix(0.68, 0.84, h), -0.02, 0.15, mix(0.62, 0.54, h), -0.1, -0.24, 0.34, 0.55, -0.33, mix(0.48, 0.7, h), 0.19, 0.75, 0.25, -1, 0.05, -0.3, 0.56, 1.06, 0.1, 0.07, 0.09, 0, 0, 0.2, 0.4, -0.15, knee, 0.42, 0, 1.3, 0.08],
      [0.25, mix(0.72, 0.84, h), -0.01, 0.14, 0.48, -0.1, -0.28, 0.22, 0.3, -0.46, mix(0.62, 0.78, h), 0.05, 0, -0.1, -0.9, 0.1, -0.5, 0.5, 1.05, 0.18, 0.07, 0.09, 0, 0, 0.2, 0.4, -0.16, 0.4, 0.37, 0, 1.2, 0.1],
      [0.36, 0.8, 0, 0.13, 0.36, -0.06, -0.18, 0.1, 0.2, -0.52, 0.88, 0.1, -1.4, 0.1, -0.9, 0, -0.4, 0.42, 1.04, 0.26, 0.08, 0.09, 0, 0, 0.2, 0.4, -0.19, 0.12, 0.27, 0, 0.6, 0.2],
      [0.52, 0.84, 0, 0.12, 0.3, 0, -0.06, 0.02, 0.15, -0.42, 1, 0.26, -2.6, 0.6, -0.8, -0.4, -0.2, 0.34, 1.04, 0.3, 0.1, 0.09, 0, 0, 0.2, 0.4, -0.24, 0.09, 0.06, 0, 0.3, 0.3],
      [0.78, 0.86, 0, 0.1, 0.24, 0, 0, 0, 0.1, -0.34, 1.02, 0.32, -3.14, 0.9, -0.8, -0.6, -0.1, 0.3, 1.04, 0.3, 0.12, 0.09, 0, 0, 0.2, 0.4, -0.24, 0.09, 0.06, 0, 0.2, 0.3],
    ];
  }
  const hips = mix(0.58, 0.84, h);
  return [
    [-0.52, 0.84, 0, 0.12, 0.28, 0, 0, 0, 0.3, -0.34, 1.02, 0.3, 0.1, 0.6, -0.8, -0.6, -0.1, 0.3, 1.04, 0.3, 0.3, 0.1, 0, 0.2, 0.2, 0.3, -0.3, 0.1, 0, 0.2, 0.2, 0.3],
    [-0.34, 0.78, -0.02, 0.2, 0.36, -0.1, -0.35, 0.06, 0.6, -0.52, 0.92, 0.05, -1.3, 0.05, -0.9, 0.1, -0.5, 0.42, 1.05, 0.32, 0.36, 0.14, 0, 0.3, 0.2, 0.5, -0.36, 0.14, 0, 0.3, 0.2, 0.5],
    [-0.2, 0.72, -0.04, 0.3, 0.46, -0.16, -0.6, 0.2, 0.85, -0.5, 0.7, -0.2, -2.75, -0.4, -0.9, 0.2, -0.6, 0.52, 1.02, 0.34, 0.43, 0.18, 0.02, 0.4, 0.25, 0.7, -0.43, 0.18, 0.02, 0.4, 0.25, 0.7],
    [-0.09, mix(hips, 0.7, 0.3), -0.06, 0.38, 0.55, -0.16, -0.64, 0.32, 1, -0.38, mix(0.5, 0.6, h), -0.32, -3.9, -0.45, -0.9, 0.2, -0.6, 0.56, 0.98, 0.34, 0.45, 0.09, 0.02, 0.05, 0.3, 0.8, -0.45, 0.09, 0.02, 0.05, 0.3, 0.8],
    [0, hips, -0.07, 0.42, 0.6, -0.14, -0.58, 0.38, 1.05, -0.2, y + 0.12, -0.24, -5.35, mix(-0.55, -0.28, h), -0.9, 0.2, -0.6, 0.58, 0.94, 0.3, 0.45, 0.09, 0.02, 0, 0.3, 0.85, -0.45, 0.09, 0.02, 0.1, 0.3, 0.85],
    [0.08, hips + 0.01, -0.06, 0.42, 0.58, -0.1, -0.48, 0.36, 0.95, -0.2, mix(0.38, 0.5, h), -0.21, -5.95, -0.36, -0.9, 0.2, -0.6, 0.57, 0.94, 0.26, 0.45, 0.09, 0.02, 0, 0.3, 0.85, -0.45, 0.09, 0.02, 0.15, 0.3, 0.85],
    [0.18, hips + 0.03, -0.05, 0.36, 0.5, -0.1, -0.46, 0.3, 0.6, -0.22, mix(0.37, 0.48, h), -0.24, -5.9, -0.36, -0.9, 0.2, -0.6, 0.52, 0.95, 0.26, 0.45, 0.09, 0.02, 0, 0.3, 0.8, -0.45, 0.09, 0.02, 0.1, 0.3, 0.8],
    [0.31, 0.74, -0.04, 0.26, 0.4, -0.1, -0.4, 0.14, 0.35, -0.5, 0.56, -0.28, -3.3, -0.25, -0.9, 0.2, -0.6, 0.44, 0.98, 0.28, 0.45, 0.09, 0.02, 0, 0.3, 0.7, -0.45, 0.09, 0.02, 0.05, 0.3, 0.7],
    [0.46, 0.81, -0.01, 0.15, 0.3, -0.04, -0.2, 0.04, 0.2, -0.5, 0.9, 0.06, -1.3, 0.1, -0.9, -0.1, -0.4, 0.36, 1.02, 0.3, 0.45, 0.09, 0.02, 0, 0.3, 0.6, -0.45, 0.09, 0.02, 0, 0.3, 0.6],
    [0.72, 0.86, 0, 0.1, 0.22, 0, 0, 0, 0.1, -0.32, 1.05, 0.32, 0.1, 0.65, -0.8, -0.6, -0.1, 0.28, 1.05, 0.3, 0.45, 0.09, 0.02, 0, 0.3, 0.5, -0.45, 0.09, 0.02, 0, 0.3, 0.5],
  ];
}

/** Which way the racket points, and which way its face goes when it swings on. With the back to the net it swings from above their head (0) to ahead, down and out behind them; with the face to it, it goes around them level with the floor. Under the leg it hangs down at 0, and goes up to the side of the free hand or to its own. */
function racketOf(kind: Between, by: number, other: number): { d: P3; face: P3 } {
  const [sin, cos] = [Math.sin(by), Math.cos(by)];
  if (kind === 'tweener') return { d: { x: other, y: cos, z: sin }, face: { x: 0, y: -sin, z: cos } };
  const flat = Math.cos(other);
  if (kind === 'under') return { d: { x: flat * sin, y: -flat * cos, z: Math.sin(other) }, face: { x: -Math.sin(other) * sin, y: Math.sin(other) * cos, z: flat } };
  return { d: { x: flat * sin, y: Math.sin(other), z: flat * cos }, face: { x: -cos, y: 0, z: sin } };
}

/** What they do `u` seconds after the hit of a ball that was `y` metres high, or nothing when none of it is to be seen. `since` is how long before the hit they knew of it, and `off` how far the hips are from where they should have been then, along the way that they face, and `goes` how fast they go. */
export function between(kind: Between, y: number, u: number, since: number, off: P2, goes: P2, s: number): Plunging | null {
  const { from, to } = SEEN[kind];
  const first = Math.max(from, -since);
  if (u <= first || u >= to) return null;
  const f = framesFor(kind, y / s);
  let i = 0;
  while (i < f.length - 2 && f[i + 1]![0]! <= u) i++;
  const v = (n: number): number => along(f, i, n, u);
  const hits = smooth(1.15 - Math.abs(u) / AIMS);
  /** When they don't quite get to where they should be for it, the whole body leans over there. */
  const [x, z] = [(goes.x * u - off.x) * hits, (goes.z * u - off.z) * hits];
  /** Once the feet stand while the body still drifts aside, hips and racket stay above them, or the racket comes back through a leg. */
  const over = kind === 'tweener' ? -OVER * clamp(off.x, -0.6, 0.6) * smooth((u - 0.1) / 0.16) * (1 - smooth((u - 0.38) / 0.24)) : 0;
  const at = (n: number): P3 => ({ x: v(n) * s + x, y: v(n + 1) * s, z: v(n + 2) * s + z });
  const legs = LEGS[kind];
  const foot = (n: number, late: number): Ankle => {
    const is = at(n);
    // On the floor it stays where it is, however the body moves on.
    const down = smooth((u - legs.lands - late + 0.14) / 0.12);
    return { x: is.x - (off.x + x) * down, y: is.y, z: is.z + (ON[kind] * s - off.z - z) * down, roll: v(n + 3), knee: v(n + 4), out: v(n + 5) };
  };
  const { d, face } = racketOf(kind, v(12), v(13));
  const hit = f.find((q) => q[0] === 0)!;
  const [by, r] = [racketOf(kind, hit[12]!, hit[13]!).d, { x: hit[9]! * s, y: hit[10]! * s, z: hit[11]! * s }];
  return {
    much: smooth((u - first) / Math.min(0.2, 0.5 * -first)) * (1 - smooth((u - to + 0.3) / 0.3)),
    legs: smooth((u - Math.max(legs.from, first)) / (legs.all - Math.max(legs.from, first))) * (1 - smooth((u - legs.goes) / (legs.to - legs.goes))),
    hits, straight: false, stays: 1 - smooth((u - TURNS[kind]) / TURNS.time),
    hips: v(1) * s, aside: x + over, ahead: v(2) * s + z, goes: 0, pelvis: v(3), chest: v(4), rolls: 0, turns: [v(5), v(6)], tilt: v(7), nods: v(8),
    r: { ...at(9), x: at(9).x + over }, d, face, flat: 1, elbow: { x: v(14), y: v(15), z: v(16) }, l: at(17), bow: { x: 1, y: -0.3, z: -0.4 }, feet: [foot(20, 0), foot(26, LATER[kind])],
    ball: { x: r.x + by.x * SWEET * s + x, y: r.y + by.y * SWEET * s, z: r.z + by.z * SWEET * s + z }, hit: by,
  };
}

/** How far the toes point outwards when they stand wide. */
export const TOES_OUT = 0.45;
/** How far somebody has the ball beside and ahead of the hips at the hit. */
export const MEETS: Readonly<Record<Between, P2>> = { tweener: { x: 0, z: -0.12 }, front: { x: 0, z: -0.08 }, under: { x: -0.02, z: 0.29 } };
/** How fast they turn back to the net after one with their back to it, as a part of how fast anybody turns, and for how many seconds after the hit. */
export const TURNS_BACK = { much: 0.5, until: 1 } as const;
