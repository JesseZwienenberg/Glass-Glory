/** The net gives when a ball hits it, so that everybody can see that the net stopped that ball. */
import * as THREE from 'three';
import { HALF_WIDTH, netHeight } from '../sim/court.ts';

/** Metres that it gives at the most, and per metre a second of the ball. */
const MOST = 0.13;
const PER_SPEED = 0.014;
/** Metres around the ball where it gives. */
const WIDE = 0.55;
/** Seconds until it has given all it can, and how fast it swings and calms down after that. */
const OUT = 0.05;
const SWINGS = 13;
const CALMS = 5;
/** After this many seconds it hangs still. */
export const STILL = 1.2;

/** A ball that hit the net: where, how fast, on which side it lies (1 or -1 along the scene's z), and how many seconds ago. */
export interface Dent { x: number; y: number; speed: number; side: number; age: number }

/** How far the net is from where it hangs, along the scene's z, at this place and height. */
export function giveAt(d: Dent | null, x: number, y: number): number {
  if (!d || d.age < 0 || d.age > STILL) return 0;
  const { age } = d;
  const swing = age < OUT ? Math.sin((age / OUT) * (Math.PI / 2)) : Math.cos((age - OUT) * SWINGS) * Math.exp(-CALMS * (age - OUT));
  const last = Math.min(1, (STILL - age) / 0.2);
  // It hangs from the tape and is tied to the floor.
  const up = Math.max(0, Math.min(1, y / netHeight(x)));
  const free = Math.sqrt(Math.sin(Math.PI * up)) || 0;
  const near = Math.exp(-(((x - d.x) / WIDE) ** 2) - ((y - d.y) / WIDE) ** 2);
  return -d.side * Math.min(MOST, d.speed * PER_SPEED) * swing * last * free * near;
}

/** Keeps a ball of this size on its own side of the net, as far as that has not given. */
export function offNet(p: THREE.Vector3, radius: number, dent: Dent | null): void {
  const under = netHeight(p.x) - p.y;
  if (Math.abs(p.x) > HALF_WIDTH || under <= 0) return;
  const side = Math.sign(p.z) || 1;
  // Right under the tape it moves out little by little, because a ball that only just comes over goes on.
  const room = Math.min(radius, under) + side * giveAt(dent, p.x, p.y);
  if (p.z * side < room) p.z = side * Math.max(0.001, room);
}

/** Bends the sheet of `netSheet`. Returns whether it hangs still again. */
export function bend(sheet: THREE.BufferGeometry, dent: Dent | null): boolean {
  const at = sheet.getAttribute('position') as THREE.BufferAttribute;
  let still = true;
  for (let i = 0; i < at.count; i++) {
    const z = giveAt(dent, at.getX(i), at.getY(i));
    if (Math.abs(z) > 1e-4) still = false;
    at.setZ(i, z);
  }
  at.needsUpdate = true;
  return still;
}
