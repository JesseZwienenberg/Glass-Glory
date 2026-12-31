/** What a finger on the court means: while the rally runs it swipes, and while time stands still it aims or turns the camera. */
import * as THREE from 'three';
import { HALF_LENGTH } from '../sim/court.ts';
import type { Shout } from '../sim/formation.ts';

/** Where a finger was, in pixels, and when, in milliseconds. */
export interface Track { x: number; y: number; t: number }

/** Pixels that a finger moves in this many milliseconds before it is a swipe. Slower than that a thumb only lies there. */
export const LONG = 38;
const QUICK = 260;
/**
 * How far it may lean before it is about something else, as height over width. A thumb goes around in an arc, and one that goes aside
 * bends the most. In between it says nothing yet.
 */
const UPRIGHT = 1.2;
const FLAT = 0.9;

/** What this way of a finger calls out, or null when that isn't clear. */
export function swiped(track: readonly Track[]): Shout | null {
  const now = track.at(-1);
  const from = now && track.find((p) => now.t - p.t <= QUICK);
  if (!now || !from) return null;
  const [dx, dy] = [Math.abs(now.x - from.x), now.y - from.y];
  if (Math.hypot(dx, dy) < LONG) return null;
  if (Math.abs(dy) >= UPRIGHT * dx) return dy < 0 ? 'up' : 'back';
  return Math.abs(dy) <= FLAT * dx ? 'swap' : null;
}

/** Pixels that a finger may move in a tap. */
const STILL = 12;
/** Whether this whole way of a finger, from where it came down to where it went up, is only a tap. */
export function tapped(track: readonly Track[]): boolean {
  const [from, to] = [track[0], track.at(-1)];
  return !!from && !!to && to.t - from.t <= QUICK && track.every((p) => Math.hypot(p.x - from.x, p.y - from.y) < STILL);
}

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
