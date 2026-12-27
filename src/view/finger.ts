/** What a finger on the court does while time stands still. */
import * as THREE from 'three';
import { HALF_LENGTH } from '../sim/court.ts';

/** Pixels at the bottom of the picture, right above the interface, where a finger turns the camera. Everywhere else it aims. */
export const STRIP = 80;
/** Pixels around the target where a finger takes hold of it, and the same inside that strip: there it has to be nearly on it. */
const HOLD = 64;
const CLOSE = 16;
/** Metres in front of the net where a finger still means a ball that comes down just behind it, and metres behind it where one can. */
const FOOT = 1;
const NEAREST = 1;

export interface Spot { x: number; y: number }

/** `move` takes the target along from where it is, `bring` puts it under the finger first. */
export type Does = 'move' | 'bring' | 'turn' | 'nothing';

/**
 * @param off pixels from the finger to the edge of the target: infinity when there is none yet, and null when there is nothing to aim
 * @param at where it points at, see `pointed`
 * @param y pixels from the top, on a screen of this height with so many pixels of interface at the bottom
 */
export function doesFinger(off: number | null, at: Spot | null, y: number, height: number, bottom: number): Does {
  // From the net on a short screen their half comes down to there: whatever I can aim at, a finger aims at.
  const low = y > height - bottom - STRIP && !(off !== null && at !== null && at.y > NEAREST);
  if (off !== null && off <= (low ? CLOSE : HOLD)) return 'move';
  if (low) return 'turn';
  if (off === null) return 'nothing';
  return overNet(at) ? 'bring' : off < Infinity ? 'move' : 'nothing';
}

/** Whether a ball could be aimed there. */
export const overNet = (at: Spot | null): at is Spot => at !== null && at.y > -FOOT;

const ray = new THREE.Raycaster();
const hit = new THREE.Vector3();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const glass = new THREE.Plane(new THREE.Vector3(0, 0, 1), HALF_LENGTH);

/** The place on the floor under a finger, on their side at most as deep as the glass that it is on. `x` and `y` go from -1 to 1 over the picture. */
export function pointed(camera: THREE.Camera, x: number, y: number): Spot | null {
  ray.setFromCamera(new THREE.Vector2(x, y), camera);
  const p = ray.ray.intersectPlane(floor, hit);
  if (p && -p.z <= HALF_LENGTH) return { x: p.x, y: -p.z };
  const q = ray.ray.intersectPlane(glass, hit);
  return q && { x: q.x, y: HALF_LENGTH };
}
