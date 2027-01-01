/** The net gives when a ball hits it, so that everybody can see that the net stopped that ball. */
import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH, netHeight, sideFenceHeight } from '../sim/court.ts';

/** Metres that it gives at the most, and per metre a second of the ball. */
const MOST = 0.13;
const PER_SPEED = 0.014;
/** Metres around the ball where it gives. */
const WIDE = 0.55;
/** Seconds until it has given all it can, and how fast it swings and calms down after that. */
const OUT = 0.05;
const SWINGS = 13;
const CALMS = 5;
/** How fast a ball would go that hits the net as hard as a racket that is tapped into it, in metres per second. */
export const TAPPED = 8;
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

/** Half of how thick a post of the net is, and how high it is: see `netPosts` in `court.ts`. */
const POST = { half: 0.045, top: 0.96 } as const;
/** How far under the edge the middle of a ball may be that still goes over it: it touched the tape. */
const TOUCHES = 0.035;

/**
 * Keeps a ball on the outside of everything it can meet, as big as it is drawn: it lies against the net, as far as that has not given, rolls over
 * the tape and over the top of the fence, and goes around the posts. The ball in the engine is smaller, and one that is through none of these stays
 * where it is.
 */
export function offNet(p: THREE.Vector3, radius: number, dent: Dent | null): void {
  const beside = Math.abs(p.x) - HALF_WIDTH;
  if (beside <= 0) {
    const under = netHeight(p.x) - p.y;
    const side = Math.sign(p.z) || 1;
    if (under > TOUCHES) p.z = side * Math.max(p.z * side, Math.max(0.001, radius + side * giveAt(dent, p.x, p.y)));
    else p.y += over(-under, p.z, radius);
  }
  if (Math.abs(p.z) < HALF_LENGTH) {
    const up = p.y - sideFenceHeight(Math.abs(p.z));
    if (up > -TOUCHES) p.y += over(up, beside, radius);
  }
  // The posts stand at both ends of the net, with a round top as far as this ball is concerned.
  const high = Math.max(0, p.y - POST.top);
  const away = Math.hypot(beside, high, p.z);
  const room = POST.half + radius;
  if (away >= room || away < 1e-6) return;
  p.x = Math.sign(p.x) * (HALF_WIDTH + (beside / away) * room);
  p.y += (high / away) * room - high;
  p.z *= room / away;
}

/** How much higher a ball has to be to lie on an edge that it is `up` above and `past` beside: nothing for one that is nowhere near it. */
const over = (up: number, past: number, radius: number): number => (Math.abs(past) >= radius ? 0 : Math.max(0, Math.sqrt(radius * radius - past * past) - up));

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
