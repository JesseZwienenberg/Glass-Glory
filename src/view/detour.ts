/**
 * Between two strokes the racket goes around the legs, and not through them. A hand goes from one pose to the next by itself, and knees come up under it in a run:
 * so after both are known, this finds out how much further that hand has to go. It sees a racket come that way a moment before, and swings around in time.
 */
import * as THREE from 'three';
import { clamp, smooth } from './space.ts';

/** A racket: where the hand has it, which way it points and which way it looks. */
export interface Held { at: THREE.Vector3; dir: THREE.Vector3; face: THREE.Vector3 }
/** A leg: hip, knee and ankle. */
export type Leg = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** How thick a thigh is at the hip and at the knee, and a shin at the knee and the ankle: from the middle, in metres for somebody of 1.8 m. */
const THIGH = [0.095, 0.068] as const;
const SHIN = [0.062, 0.045] as const;
/** How much is left between a leg and the middle of the racket, and how much more with a skirt around it, in metres. */
const FREE = 0.03;
const CLOTH = 0.02;
/** The face of a racket: how far its middle is from the hand, half as wide and half as long. And where the handle is. */
const MIDDLE = 0.27;
const WIDE = 0.12;
const LONG = 0.13;
const HANDLE = [0.05, 0.12] as const;
/** It goes around in front of a leg, and over it: how much over it, and how much to the side for every metre that it is there. Only behind it by so many metres it doesn't any more, until so many. */
const RATHER = { up: 0.2, side: 2.5, behind: 0.12, until: 0.2 } as const;
/** So many seconds ahead it sees a leg come, in so many looks, and how fast anything goes there at the most, in metres per second. */
const SEES = 0.2;
const LOOKS = 6;
const FASTEST = 7;
/** How quickly the arm swings around a leg, and back, per second. What it is still short of then it makes up for at so many metres per second. And how far it ever goes. */
const SWINGS = 32;
const RETURNS = 12;
const HURRIES = 2.5;
const MOST = 0.35;

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** The places of a racket that count, along it and across. */
const PLACES: readonly (readonly [along: number, across: number])[] = [
  ...HANDLE.map((l) => [l, 0] as const), [MIDDLE, 0], [MIDDLE - LONG / 2, 0], [MIDDLE + LONG / 2, 0],
  ...Array.from({ length: 10 }, (_, i) => [MIDDLE + LONG * Math.sin((i * Math.PI) / 5), WIDE * Math.cos((i * Math.PI) / 5)] as const),
];
const FACE = 2;

/** How much further these places have to go until none of them is in one of the legs: into `out`. `front` is where the body faces. */
function needs(places: readonly THREE.Vector3[], legs: readonly Leg[], front: THREE.Vector3, size: number, girth: number, free: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  for (let round = 0; round < 4; round++) {
    let most = 0;
    for (const leg of legs) for (const part of [0, 1] as const) {
      const [from, to] = [leg[part], leg[part + 1]!];
      axis.subVectors(to, from);
      const all = Math.max(1e-6, axis.lengthSq());
      const [thick, thin] = part ? SHIN : THIGH;
      /** From the leg to this place. */
      const offLeg = (q: THREE.Vector3): number => {
        r.copy(q).add(out).sub(from);
        const k = clamp(r.dot(axis) / all, 0, 1);
        r.addScaledVector(axis, -k);
        return (thick + (thin - thick) * k) * girth * size + free;
      };
      let way: THREE.Vector3 | null = null;
      for (const q of places) {
        const room = offLeg(q);
        const far = r.lengthSq();
        if (far >= room * room) continue;
        if (!way) {
          // Which way out: the one where the middle of the racket already is, and rather to the front.
          const mine = V().copy(r);
          offLeg(places[FACE]!);
          way = aside.copy(r).addScaledVector(axis, -r.dot(axis) / all);
          ahead.copy(front).setY(RATHER.up).addScaledVector(axis, -(front.x * axis.x + RATHER.up * axis.y + front.z * axis.z) / all).normalize();
          const far = way.dot(ahead);
          const rather = smooth((far / size + RATHER.until) / (RATHER.until - RATHER.behind));
          // In front of it: on over it, and a little to the side where it is. Behind it: back to where it came from.
          side.copy(way).addScaledVector(ahead, -far).multiplyScalar(RATHER.side / size);
          side.y = Math.max(0, side.y);
          way.normalize().lerp(side.add(ahead).normalize(), rather);
          if (way.lengthSq() < 1e-4) way.copy(ahead);
          way.normalize();
          r.copy(mine);
        }
        const along = r.dot(way);
        const further = -along + Math.sqrt(Math.max(0, along * along - far + room * room));
        if (further > most) {
          most = further;
          best.copy(way);
        }
      }
    }
    if (most < 0.001) break;
    out.addScaledVector(best, most);
  }
  const long = out.length();
  return long > MOST * size ? out.multiplyScalar((MOST * size) / long) : out;
}

/** The way around for one hand with a racket. Everything is seen from the body. */
export class Detour {
  /** How far it is out of its way, and how fast that changes. */
  private readonly is = V();
  private readonly by = V();
  private readonly places = PLACES.map(() => V());
  private readonly soon = PLACES.map(() => V());
  /** Where the racket would have been and where the legs were in the picture before. */
  private was: { places: THREE.Vector3[]; legs: THREE.Vector3[] } | null = null;

  /** Somebody who is suddenly here comes from nowhere. */
  reset(): void {
    this.is.set(0, 0, 0);
    this.by.set(0, 0, 0);
    this.was = null;
  }

  /** `much` from 0 to 1: at a hit the racket has to be where the ball is. `skirt`: cloth needs a little room too. */
  step(held: Held, legs: readonly Leg[], front: THREE.Vector3, { size, girth, skirt }: { size: number; girth: number; skirt: boolean }, much: number, dt: number, out: THREE.Vector3): THREE.Vector3 {
    const { places, soon, is, by } = this;
    const free = (FREE + (skirt ? CLOTH : 0)) * size;
    across.crossVectors(held.dir, held.face).normalize();
    places.forEach((q, i) => q.copy(held.at).addScaledVector(held.dir, PLACES[i]![0] * size).addScaledVector(across, PLACES[i]![1] * size));
    needs(places, legs, front, size, girth, free, wants);
    const was = this.was;
    if (was && dt > 1e-4) {
      const later = legs.map(() => [V(), V(), V()] as const);
      for (let n = 1; n <= LOOKS; n++) {
        const u = (SEES * n) / (LOOKS + 1);
        const goes = (to: THREE.Vector3, now: THREE.Vector3, old: THREE.Vector3): void => {
          to.subVectors(now, old).divideScalar(dt);
          to.multiplyScalar(u * Math.min(1, FASTEST / Math.max(1e-4, to.length()))).add(now);
        };
        places.forEach((q, i) => goes(soon[i]!, q, was.places[i]!));
        legs.forEach((leg, i) => leg.forEach((q, k) => goes(later[i]![k]!, q, was.legs[3 * i + k]!)));
        needs(soon, later, front, size, girth, free, then).multiplyScalar(smooth(1 - u / SEES));
        const long = then.length();
        if (long < 1e-4) continue;
        const more = long - wants.dot(then) / long;
        if (more > 0) wants.addScaledVector(then, more / long);
      }
    }
    this.was = { places: places.map((q) => q.clone()), legs: legs.flatMap((leg) => leg.map((q) => q.clone())) };
    if (was && dt > 0) {
      const quick = wants.lengthSq() > is.lengthSq() ? SWINGS : RETURNS;
      const e = Math.exp(-quick * dt);
      // A spring that doesn't swing on: see `clears` in `pose.ts`.
      then.subVectors(is, wants);
      r.copy(by).addScaledVector(then, quick).multiplyScalar(dt);
      is.copy(wants).addScaledVector(then.add(r), e);
      by.addScaledVector(r, -quick).multiplyScalar(e);
    } else is.copy(wants);
    if (is.lengthSq() + by.lengthSq() < 1e-7) { is.set(0, 0, 0); by.set(0, 0, 0); }
    // Whatever it has seen coming: now it is out of there.
    for (const q of places) q.add(is);
    needs(places, legs, front, size, girth, free, then);
    is.add(was && dt > 0 ? then.multiplyScalar(Math.min(1, (HURRIES * dt) / Math.max(1e-5, then.length()))) : then);
    return out.copy(is).multiplyScalar(much);
  }
}

const [axis, r, aside, ahead, side, best, wants, then, across] = Array.from({ length: 9 }, () => V()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
