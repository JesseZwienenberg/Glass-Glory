/**
 * An arm stays outside the trunk. Every stroke was made or recorded for one body and one place of the ball, and in a match both are different: then an elbow or a forearm
 * could end up in the belly. So after hand and shoulder are known, the elbow turns around the line between those two as far as it has to, and a hand that is free gives way.
 */
import * as THREE from 'three';
import { clamp, smooth } from './space.ts';

/** The trunk from the hips to the neck: its middle line, which way is across it at both ends, and how thick somebody is, as a part of the usual. */
export interface Trunk { low: THREE.Vector3; high: THREE.Vector3; across: readonly [THREE.Vector3, THREE.Vector3]; size: number; girth: number; belly: number }

/** Half as wide and half as deep as the trunk is, with half an arm around it, in metres for somebody of 1.8 m, how much a belly adds to the front, and how far behind the middle line the place is that everything goes away from. */
const ROUND = { wide: 0.185, deep: 0.145, belly: 0.05, back: 0.6 } as const;
/** From the hips (0) to the neck (1): it counts from there, fully until there, and no more at the shoulder, where an arm belongs. */
const COUNTS = { from: -0.05, full: 0.06, until: 0.62, ends: 0.84 } as const;
/** Places on the arm: on the upper arm from the shoulder, and on the forearm from the elbow. */
const UPPER = [0.75, 1] as const;
const FORE = [0.25, 0.5, 0.75, 1] as const;
/** How far an elbow turns for it at the most, in radians, in steps of so much, and how much further the way past the back or over the shoulder has to be better. */
const TURNS = { most: 1.5, step: 0.15, rather: 0.35 } as const;

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const [axis, off, across, front, at] = [V(), V(), V(), V(), V()];
const [dir, mid, u, v, e] = [V(), V(), V(), V(), V()];

/** How deep a place is in the trunk: 0 outside, 1 on its middle line. Into `out` the way out of it, as long as it has to go. */
export function depth({ low, high, across: [below, above], size, girth, belly }: Trunk, p: THREE.Vector3, out: THREE.Vector3): number {
  out.set(0, 0, 0);
  axis.subVectors(high, low);
  const k = at.subVectors(p, low).dot(axis) / Math.max(1e-6, axis.lengthSq());
  const counts = smooth((k - COUNTS.from) / (COUNTS.full - COUNTS.from)) * smooth((COUNTS.ends - k) / (COUNTS.ends - COUNTS.until));
  if (counts === 0) return 0;
  off.copy(at).addScaledVector(axis, -k);
  axis.normalize();
  across.copy(below).lerp(above, clamp(k, 0, 1));
  across.addScaledVector(axis, -across.dot(axis)).normalize();
  front.crossVectors(across, axis);
  const [x, z] = [off.dot(across), off.dot(front)];
  const wide = ROUND.wide * size * girth;
  const deep = (ROUND.deep * girth + (z > 0 ? ROUND.belly * belly : 0)) * size;
  const far = Math.hypot(x / wide, z / deep);
  if (far >= 1) return 0;
  // Out along the line from a place at the back: so a hand that comes past goes around the front, and does not change its mind halfway.
  const [u0, w0] = [x / wide, z / deep + ROUND.back];
  const long = Math.max(1e-6, Math.hypot(u0, w0));
  const [du, dw] = long > 1e-3 ? [u0 / long, w0 / long] : [0, 1];
  const t = ROUND.back * dw + Math.sqrt((ROUND.back * dw) ** 2 + 1 - ROUND.back ** 2);
  const [a, b] = [t * du * wide, (t * dw - ROUND.back) * deep];
  out.addScaledVector(across, a - x).addScaledVector(front, b - z).multiplyScalar(counts);
  return (1 - far) * counts;
}

/** The elbow for a hand at `hand`, turned `by` radians from where `pole` has it. */
function elbowAt(shoulder: THREE.Vector3, hand: THREE.Vector3, upper: number, fore: number, pole: THREE.Vector3): (by: number) => THREE.Vector3 {
  dir.subVectors(hand, shoulder);
  const far = Math.max(Math.abs(upper - fore) + 0.02, Math.min(dir.length(), (upper + fore) * 0.998));
  dir.normalize();
  const along = (upper * upper - fore * fore + far * far) / (2 * far);
  const high = Math.sqrt(Math.max(0, upper * upper - along * along));
  mid.copy(shoulder).addScaledVector(dir, along);
  u.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (u.lengthSq() < 1e-6) u.set(0, 0, 1);
  u.normalize();
  v.crossVectors(dir, u);
  return (by) => e.copy(mid).addScaledVector(u, high * Math.cos(by)).addScaledVector(v, high * Math.sin(by));
}

const spot = V();
const way = V();
/** How deep the deepest place of this arm is. The last bit of the forearm only says something about the hand. */
function deepest(trunk: Trunk, shoulder: THREE.Vector3, elbow: THREE.Vector3, hand: THREE.Vector3): number {
  let most = 0;
  for (const k of UPPER) most = Math.max(most, depth(trunk, spot.lerpVectors(shoulder, elbow, k), way));
  for (const k of FORE.slice(0, 3)) most = Math.max(most, depth(trunk, spot.lerpVectors(elbow, hand, k), way));
  return most;
}

/** How many radians an elbow turns to get out of the trunk, `side` 1 for the left arm and -1 for the right. 0 when it is outside already. */
export function turnsOut(trunk: Trunk, shoulder: THREE.Vector3, hand: THREE.Vector3, upper: number, fore: number, pole: THREE.Vector3, was: number): number {
  const elbow = elbowAt(shoulder, hand, upper, fore, pole);
  const now = deepest(trunk, shoulder, elbow(0), hand);
  if (now === 0) return 0;
  let [found, cost] = [0, now * 4];
  for (const s of [1, -1] as const) {
    let before = now;
    for (let by: number = TURNS.step; by <= TURNS.most + 1e-6; by += TURNS.step) {
      const d = deepest(trunk, shoulder, elbow(s * by), hand);
      // In between two looks it is out where the line between them says.
      const turn = d === 0 ? by - TURNS.step * (1 - Math.min(1, before / (before + 0.1))) : by;
      const costs = d * 4 + turn * 0.5 + (was * s < -0.05 ? TURNS.rather : 0);
      if (costs < cost) [found, cost] = [s * turn, costs];
      if (d === 0) break;
      before = d;
    }
  }
  return found;
}

/** Turns `pole` so many radians around the line from the shoulder to the hand. */
export function swivel(pole: THREE.Vector3, shoulder: THREE.Vector3, hand: THREE.Vector3, by: number): void {
  if (by) pole.applyAxisAngle(dir.subVectors(hand, shoulder).normalize(), by);
}

/** How much further a hand has to go, so that neither the hand nor the half of the forearm beside it is in the trunk: into `out`. */
export function clearsOf(trunk: Trunk, elbow: THREE.Vector3, hand: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  for (const k of FORE.slice(1)) {
    depth(trunk, spot.lerpVectors(elbow, hand, k), way);
    way.divideScalar(k);
    if (way.lengthSq() > out.lengthSq()) out.copy(way);
  }
  return out;
}
