/**
 * Rolling on over a shoulder after a dive (`Contact.rolls`), as professionals do who come fast at a ball along the net: they land on their front, turn over the hip on the side of the racket until they half sit with
 * their back to where they are going, go on over their back and the free shoulder with their knees pulled up, and come out of it on one knee, looking back to where they came from.
 * Until they land it is the dive of `dive.ts`, and from the knee on they get up as after any other one, only turned around.
 * While they turn over, hands and feet are where they are seen from the body itself: `x` to the side of the free hand, `y` to the head, `z` ahead of the chest.
 */
import type { Frame } from './dive.ts';
import { clamp, mix, smooth, type P3 } from './space.ts';

/** Which way a part of the body is turned: how far it leans over along the way of the dive, all the way round to `ROUND`, how far to the side of the racket, and how far around its own length. */
export interface Lean { over: number; tilt: number; round: number }

export const ROUND = 2 * Math.PI;
/** Metres beyond the ball where they get up again (`ROLLS.past` in contact.ts). */
export const PAST = 0.7;
/** Seconds after the hit at which the legs are over, and from when to when hands and feet go from the body to the floor. */
const LANDED = 1.06;
const DOWN = [0.8, 0.97] as const;
/** And at which the knees are up in the air. */
const OVER = 0.6;
/** The moment of landing that the frames below were made for. */
const LANDS = 0.1;

/**
 * `u`, hips high, lean of the hips (over, tilt, round), of the chest and of the head, then from the body the hand with the racket, which way that points, the free hand, and for the leg on the side of the free hand and the other one the ankle
 * and how far the toes point.
 */
const P = Math.PI;
const FRAMES: readonly Frame[] = [
  [0.1, 0.16, 1.5, 0, 0.15, 1.5, 0, 0.3, 0.5, 0, 0.2, -0.3, 0.75, 0.3, -0.2, 1, 0.4, 0.3, 0.72, 0.1, 0.12, -0.78, -0.1, 1, -0.13, -0.78, -0.1, 1],
  [0.2, 0.17, 1.42, 0.05, 1.1, 1.22, 0.05, 1.25, 0.8, 0.1, 1.1, -0.2, 0.75, 0.42, -0.2, 0.9, 0.6, 0.3, 0.5, 0.25, 0.14, -0.66, 0.1, 0.8, -0.12, -0.74, 0.06, 0.8],
  [0.32, 0.17, 1.2, 0.05, 2.3, 0.85, 0.05, 2.35, 0.5, 0, 2.3, -0.28, 0.42, 0.46, -0.3, 0.7, 0.8, 0.34, 0.24, 0.24, 0.14, -0.42, 0.32, 0.5, -0.12, -0.66, 0.2, 0.5],
  [0.44, 0.15, 1.25, 0, 3, 0.9, 0, 3, 0.55, 0, 3, -0.3, 0.3, 0.38, -0.2, 0.6, 0.9, 0.36, 0.26, 0.22, 0.13, -0.28, 0.42, 0.4, -0.13, -0.42, 0.42, 0.4],
  [0.55, 0.17, 1.75, -0.15, P, 1.25, -0.2, P, 0.8, -0.1, P, -0.32, 0.32, 0.38, -0.1, 0.5, 0.95, 0.42, 0.42, 0.16, 0.13, -0.12, 0.45, 0.5, -0.13, -0.2, 0.5, 0.5],
  [0.65, 0.34, 2.55, -0.45, P, 1.95, -0.6, P, 1.35, -0.6, P, -0.34, 0.32, 0.38, 0, 0.35, 1, 0.46, 0.5, 0.12, 0.14, -0.1, 0.46, 0.7, -0.14, -0.16, 0.48, 0.7],
  [0.74, 0.47, 3.45, -0.6, P, 2.85, -0.85, P, 2.3, -0.8, P, -0.36, 0.28, 0.4, 0, 0, 1, 0.48, 0.46, 0.14, 0.14, -0.3, 0.42, 0.8, -0.14, -0.3, 0.42, 0.8],
  [0.84, 0.46, 4.45, -0.35, P, 4, -0.55, P, 3.55, -0.5, P, -0.36, 0.2, 0.42, -0.1, -0.5, 0.9, 0.42, 0.36, 0.26, 0.14, -0.5, 0.3, 0.4, -0.14, -0.55, 0.2, 0.8],
  [0.95, 0.41, 5.2, -0.1, P, 5, -0.15, P, 5.1, -0.15, P, -0.36, 0.1, 0.4, -0.2, -0.3, 0.9, 0.36, 0.3, 0.36, 0.14, -0.45, 0.3, 0, -0.14, -0.55, -0.1, 0.8],
  [LANDED, 0.47, ROUND - 0.85, 0, P, ROUND - 0.72, 0, P, ROUND - 0.25, 0, P, -0.34, 0.1, 0.42, 0, 0, 1, 0.3, 0.3, 0.4, 0.14, -0.5, 0.3, 0, -0.14, -0.6, -0.3, 0.8],
  [1.28, 0.68, ROUND - 0.5, 0, P, ROUND - 0.46, 0, P, ROUND - 0.12, 0, P, -0.34, 0.1, 0.42, 0, 0, 1, 0.3, 0.3, 0.4, 0.14, -0.6, 0.2, 0, -0.14, -0.7, -0.3, 0.5],
  [1.55, 0.86, ROUND - 0.2, 0, P, ROUND - 0.26, 0, P, ROUND - 0.05, 0, P, -0.3, 0.1, 0.4, 0, 0, 1, 0.3, 0.2, 0.4, 0.14, -0.8, 0.1, 0, -0.14, -0.8, -0.1, 0.2],
];

/** Seen from the floor, what somebody sees at `v` from a body that leans like this. */
export function outOf({ over, tilt, round }: Lean, v: P3): P3 {
  const [x1, z1] = [v.x * Math.cos(round) + v.z * Math.sin(round), v.z * Math.cos(round) - v.x * Math.sin(round)];
  const [x2, y2] = [x1 * Math.cos(tilt) - v.y * Math.sin(tilt), x1 * Math.sin(tilt) + v.y * Math.cos(tilt)];
  return { x: x2, y: y2 * Math.cos(over) - z1 * Math.sin(over), z: y2 * Math.sin(over) + z1 * Math.cos(over) };
}

/** One leg: where its ankle is, which way the knee, the toes and the top of the foot are, and to which side the knee goes when the floor is in its way. */
export interface Limb { at: P3; knee: P3; toes: P3; top: P3; side: P3 }
export interface Turning {
  hips: number; pelvis: Lean; chest: Lean; head: Lean;
  r: P3; d: P3; l: P3; elbow: P3; bow: P3; legs: [Limb, Limb];
  /** From 0 to 1: how much of this is not the dive any more, and how much hands and feet are on the floor again. */
  much: number; down: number;
}

/** From where the dive lands on: the body `u` seconds after the hit, for somebody who landed at `lands`. */
export function turning(u: number, lands: number, along: (f: readonly Frame[], i: number, n: number, u: number) => number): Turning {
  // Whoever lands later has to be a bit quicker.
  const at = u < LANDED ? LANDED - ((LANDED - u) * (LANDED - LANDS)) / (LANDED - lands) : u;
  let i = 0;
  while (i < FRAMES.length - 2 && FRAMES[i + 1]![0]! <= at) i++;
  const v = (n: number): number => along(FRAMES, i, n, clamp(at, LANDS, 1.55));
  const lean = (n: number): Lean => ({ over: v(n), tilt: v(n + 1), round: v(n + 2) });
  const [pelvis, chest, head] = [lean(2), lean(5), lean(8)];
  const p3 = (n: number): P3 => ({ x: v(n), y: v(n + 1), z: v(n + 2) });
  const leg = (n: number, side: 1 | -1): Limb => {
    const points = v(n + 3);
    return {
      at: outOf(pelvis, p3(n)), knee: outOf(pelvis, { x: 0.25 * side, y: 0.3, z: 1 }),
      toes: outOf(pelvis, { x: 0, y: -Math.sin(points), z: Math.cos(points) }), top: outOf(pelvis, { x: 0, y: Math.cos(points), z: Math.sin(points) }),
      // First both turn over with the hips, and after that they come down each on their own side.
      side: { x: u < OVER ? 1 : -side, y: 0, z: 0 },
    };
  };
  return {
    hips: v(1), pelvis, chest, head, r: outOf(chest, p3(11)), d: outOf(chest, p3(14)), l: outOf(chest, p3(17)),
    elbow: outOf(chest, { x: -1, y: -0.5, z: -0.2 }), bow: outOf(chest, { x: 1, y: -0.5, z: -0.2 }), legs: [leg(20, 1), leg(24, -1)],
    much: smooth((at - LANDS) / 0.13), down: smooth((u - DOWN[0]) / (DOWN[1] - DOWN[0])),
  };
}

/** From one place or way to another. */
export const between = (a: P3, b: P3, k: number): P3 => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
/** The same, seen by somebody who looks the other way. */
export const turned = ({ x, y, z }: P3): P3 => ({ x: -x, y, z: -z });
