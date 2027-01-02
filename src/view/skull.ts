/**
 * An arm goes around the head, and not through it. A camera sees an arm before a face, but not how far before it, and every body has other arms than the one that was recorded.
 * Somebody like them goes a moment ahead (`makesRoom` in `pose.ts`). Where a forearm or a hand gets too near to the head then, the hand gives way in time and takes the elbow along, to
 * the side on which that arm goes past anyway.
 */
import * as THREE from 'three';
import { clamp, mix, smooth } from './space.ts';

/** One arm, in metres: elbow and wrist, and `held` from the wrist to the other end of the hand. And the middle of the head. */
export interface Arm { elbow: THREE.Vector3; wrist: THREE.Vector3; held: THREE.Vector3; head: THREE.Vector3 }
/** Where an arm is so many seconds into the film: from the middle of the head to the nearest place on it, and where on it that is, 0 at the elbow and 1 in the hand. And which way the face looks then. */
export interface Passes { t: number; round: number; off: THREE.Vector3; on: number; front: THREE.Vector3 }
/** Which way an arm gives way, as long as it does, for which place on it, how far, and how fast that changes. */
export interface Yields { way: THREE.Vector3 | null; on: number; much: number; speed: number }
export const yieldsNot = (): Yields => ({ way: null, on: 1, much: 0, speed: 0 });

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** How far the middle of a forearm stays from the middle of the head, in metres for somebody of 1.8 m: half a head and half an arm. */
const ROOM = 0.15;
/** So many seconds before it is there an arm begins to give way, and as long after it all of that is gone. */
const SOONER = 0.13;
/** Nearer to the middle of the head than this there is no side on which it goes past: then it goes around the front. */
const NO_SIDE = 0.02;
const FURTHEST = 0.26;
/** Between two looks an arm goes a long way: so many places in between count too. */
const BETWEEN = 4;

const [line, hand, q, at] = [V(), V(), V(), V()];
/** From the middle of the head to the nearest place on this forearm and hand, into `out`. Gives where that is: 0 at the elbow, 1 from the wrist on. */
export function nearHead({ elbow, wrist, held, head }: Arm, out: THREE.Vector3): number {
  let [best, least] = [0, Infinity];
  for (const [i, from, to] of [[0, elbow, wrist], [1, wrist, hand.copy(wrist).add(held)]] as const) {
    line.subVectors(to, from);
    const k = clamp(q.subVectors(head, from).dot(line) / Math.max(1e-6, line.lengthSq()), 0, 1);
    q.copy(from).addScaledVector(line, k).sub(head);
    if (q.lengthSq() >= least) continue;
    [best, least] = [Math.min(1, i + k), q.lengthSq()];
    out.copy(q);
  }
  return best;
}

/** How far an arm has to give way at `t`, for the places where it comes, in the order of time. Chooses the way too, and keeps it until it is past. */
export function roomFor(coming: readonly Passes[], t: number, size: number, is: Yields): number {
  const room = ROOM * size;
  let [least, much] = [room, 0];
  const between = (i: number, k: number): number => {
    const [from, to] = [coming[i]!, coming[i + 1]!];
    at.lerpVectors(from.off, to.off, k / BETWEEN);
    return from.t + ((to.t - from.t) * k) / BETWEEN;
  };
  if (!is.way) {
    const way = V();
    for (let i = 0; i + 1 < coming.length; i++) {
      const [from, to] = [coming[i]!, coming[i + 1]!];
      line.subVectors(to.off, from.off);
      const k = clamp(-from.off.dot(line) / Math.max(1e-6, line.lengthSq()), 0, 1);
      at.copy(from.off).addScaledVector(line, k);
      if (at.length() >= least) continue;
      least = at.length();
      is.on = from.on + (to.on - from.on) * k;
      way.copy(at);
      // Right through the middle: around the front, as far as that is square to the way it goes.
      if (least < NO_SIDE * size) way.addScaledVector(from.front, NO_SIDE * size).addScaledVector(line.normalize(), -way.dot(line));
    }
    if (least < room) is.way = way.normalize();
  }
  const { way } = is;
  if (!way) return 0;
  for (let i = 0; i + 1 < coming.length; i++) {
    for (let k = 0; k < BETWEEN; k++) {
      const when = between(i, k);
      const side = at.dot(way);
      const short = Math.sqrt(Math.max(0, room * room - Math.max(0, at.lengthSq() - side * side))) - side;
      if (at.length() < room) much = Math.max(much, Math.min(short, FURTHEST * size) * smooth(1 - Math.abs(t - when) / SOONER));
    }
  }
  return much;
}

/** For every centimetre that an arm is too near to the head the hand goes so many: most for a place at the elbow, which comes along only for a part, and least for one at the wrist. */
const GOES = [2.8, 1.15] as const;
/** Lets an arm give way: the hand goes aside, and the elbow follows. An elbow that is sent somewhere itself jumps from one side to the other when the arm is folded. */
export function giveWay(shoulder: THREE.Vector3, wrist: THREE.Vector3, { way, on, much }: Yields, may: number, long: number): void {
  const by = much * may;
  if (!way || by < 1e-4) return;
  wrist.addScaledVector(way, by * mix(...GOES, on));
  // Not further than an arm is long.
  line.subVectors(wrist, shoulder);
  if (line.length() > long) wrist.copy(shoulder).addScaledVector(line.normalize(), long);
}
