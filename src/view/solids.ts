/**
 * Everything around a court that a ball can bounce off, exactly as it is drawn: the same triangles. Whoever builds a place puts them in here together
 * with the picture (`Props` and `Place.solid` in `venues/kit.ts`), so what can be seen can be hit. The bounce itself is in `src/match/loose.ts`.
 */
import * as THREE from 'three';
import type { Film, Path, Tail } from '../match/film.ts';
import { meets, type Around, type Meets, type Stuff } from '../match/loose.ts';
import { BALL_RADIUS } from '../sim/physics.ts';

/** Lower than this it is part of the floor, in metres: lines, turf, a kerb. */
const FLOOR = 0.05;
/** No ball gets further than this from the middle of the court, or higher. */
const FAR = 36;
const HIGH = 13;
/** The size of the squares of the floor in which the triangles are looked up, and how many there are in a row. */
const CELL = 1;
const ROW = (2 * FAR) / CELL;
/** An end of the place, or 0 for what stands beside the court. */
export type End = -1 | 0 | 1;
/** Metres from the net beyond which something belongs to an end of the place, and not to what stands around the court. */
export const END = 8.5;
/** Where something belongs that reaches from `z0` to `z1`: only the ends that we look at are drawn. */
export const partOf = (z0: number, z1: number): End => (z1 < -END ? -1 : z0 > END ? 1 : 0);
/** What isn't always drawn has a bit of its own: the two ends, and every lamp over the court. Added up they say what can't be seen now. */
export const endBit = (end: End): number => (end < 0 ? 1 : end > 0 ? 2 : 0);
export const lampBit = (i: number): number => 4 << i;
const cell = (v: number): number => Math.max(0, Math.min(ROW - 1, Math.floor((v + FAR) / CELL)));

/** The place as a ball meets it, in court coordinates, and what it did to the paths that were worked out before. */
export interface Side extends Around { place: Solids; tails: WeakMap<Path, Tail | null> }

export class Solids {
  /** Per triangle its three corners, and per triangle the way it faces and how far that plane is from the middle of the court. */
  private corners: number[] = [];
  private planes: number[] = [];
  private readonly stuff: Stuff[] = [];
  private readonly bits: number[] = [];
  private grid: { at: Float32Array; planes: Float32Array; from: Uint32Array; which: Uint32Array } | null = null;
  private readonly found: Meets = { share: 2, nx: 0, ny: 0, nz: 0, stuff: 'hard' };

  /** `at` is where the shape stands, when it is not in its place yet, and `bit` when it can be seen, if that doesn't follow from where it stands. */
  add(shape: THREE.BufferGeometry, stuff: Stuff, at?: THREE.Matrix4, bit?: number): void {
    const pos = shape.getAttribute('position');
    const { index } = shape;
    const n = index ? index.count : pos.count;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const face = new THREE.Vector3();
    const edge = new THREE.Vector3();
    const had = this.size;
    let [z0, z1] = [Infinity, -Infinity];
    for (let i = 0; i + 2 < n; i += 3) {
      [a, b, c].forEach((v, k) => {
        v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k);
        if (at) v.applyMatrix4(at);
      });
      z0 = Math.min(z0, a.z, b.z, c.z);
      z1 = Math.max(z1, a.z, b.z, c.z);
      const low = Math.min(a.y, b.y, c.y);
      if (Math.max(a.y, b.y, c.y) < FLOOR || low > HIGH || [a, b, c].every((v) => Math.abs(v.x) > FAR || Math.abs(v.z) > FAR)) continue;
      face.subVectors(b, a).cross(edge.subVectors(c, a));
      if (face.lengthSq() < 1e-12) continue;
      face.normalize();
      this.corners.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      this.planes.push(face.x, face.y, face.z, face.dot(a));
      this.stuff.push(stuff);
    }
    for (let i = had; i < this.size; i++) this.bits.push(bit ?? endBit(partOf(z0, z1)));
  }

  /** How many triangles there are. */
  get size(): number {
    return this.stuff.length;
  }

  /** Sorts them by where they stand, the first time that a ball asks. After that nothing can be added any more. */
  private sort(): NonNullable<Solids['grid']> {
    if (this.grid) return this.grid;
    const { corners: q, size } = this;
    const each = (visit: (square: number, i: number) => void): void => {
      for (let i = 0; i < size; i++) {
        const k = 9 * i;
        const [x0, x1] = [cell(Math.min(q[k]!, q[k + 3]!, q[k + 6]!) - BALL_RADIUS), cell(Math.max(q[k]!, q[k + 3]!, q[k + 6]!) + BALL_RADIUS)];
        const [z0, z1] = [cell(Math.min(q[k + 2]!, q[k + 5]!, q[k + 8]!) - BALL_RADIUS), cell(Math.max(q[k + 2]!, q[k + 5]!, q[k + 8]!) + BALL_RADIUS)];
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) visit(z * ROW + x, i);
      }
    };
    const from = new Uint32Array(ROW * ROW + 1);
    each((s) => from[s + 1]!++);
    for (let s = 0; s < ROW * ROW; s++) from[s + 1]! += from[s]!;
    const next = from.slice();
    const which = new Uint32Array(from[ROW * ROW]!);
    each((s, i) => { which[next[s]!++] = i; });
    this.grid = { at: Float32Array.from(q), planes: Float32Array.from(this.planes), from, which };
    this.corners = this.planes = [];
    return this.grid;
  }

  /** In the coordinates of the place itself: x across, y up, z along the court. What is `unseen` isn't there for a ball either. */
  first(ax: number, ay: number, az: number, bx: number, by: number, bz: number, unseen: number): Meets | null {
    const { at, planes, from, which } = this.sort();
    const { found, bits } = this;
    found.share = 2;
    const [x0, x1] = [cell(Math.min(ax, bx)), cell(Math.max(ax, bx))];
    const [z0, z1] = [cell(Math.min(az, bz)), cell(Math.max(az, bz))];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const s = z * ROW + x;
      for (let j = from[s]!; j < from[s + 1]!; j++) {
        const i = which[j]!;
        if (bits[i]! & unseen) continue;
        const p = 4 * i;
        const [nx, ny, nz, d] = [planes[p]!, planes[p + 1]!, planes[p + 2]!, planes[p + 3]!];
        const da = nx * ax + ny * ay + nz * az - d;
        const db = nx * bx + ny * by + nz * bz - d;
        const side = da >= 0 ? 1 : -1;
        if (db * side >= BALL_RADIUS || db * side >= da * side) continue;
        const share = Math.max(0, (da * side - BALL_RADIUS) / ((da - db) * side));
        if (share >= found.share) continue;
        // Where the ball touches the plane: a radius closer to it than its middle.
        const off = nx * (ax + (bx - ax) * share) + ny * (ay + (by - ay) * share) + nz * (az + (bz - az) * share) - d;
        if (!inside(at, 9 * i, ax + (bx - ax) * share - off * nx, ay + (by - ay) * share - off * ny, az + (bz - az) * share - off * nz, nx, ny, nz)) {
          // Next to it there, but between a fold and the next one its middle can still go through.
          if (db * side >= 0) continue;
          const k = da / (da - db);
          if (!inside(at, 9 * i, ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k, nx, ny, nz)) continue;
        }
        Object.assign(found, { share, nx: nx * side, ny: ny * side, nz: nz * side, stuff: this.stuff[i]! });
      }
    }
    return found.share <= 1 ? found : null;
  }

  private readonly sides = new Map<string, Side>();
  /** The place around a court on which the pairs have `changed` ends or not, without what is `unseen` (`endBit` and `lampBit`). The same one every time. */
  around(changed: boolean, unseen = 0): Side {
    const key = `${changed} ${unseen}`;
    const had = this.sides.get(key);
    if (had) return had;
    const k = changed ? -1 : 1;
    const made: Side = {
      place: this,
      tails: new WeakMap(),
      meets: (ax, ay, az, bx, by, bz) => {
        const m = this.first(k * ax, az, -k * ay, k * bx, bz, -k * by, unseen);
        if (m) [m.nx, m.ny, m.nz] = [k * m.nx, -k * m.nz, m.ny];
        return m;
      },
    };
    this.sides.set(key, made);
    return made;
  }
}

/** Whether a place in the plane of this triangle lies in it. */
function inside(q: Float32Array, k: number, x: number, y: number, z: number, nx: number, ny: number, nz: number): boolean {
  for (let i = 0; i < 3; i++) {
    const a = k + 3 * i;
    const b = k + 3 * ((i + 1) % 3);
    const [ex, ey, ez] = [q[b]! - q[a]!, q[b + 1]! - q[a + 1]!, q[b + 2]! - q[a + 2]!];
    const [px, py, pz] = [x - q[a]!, y - q[a + 1]!, z - q[a + 2]!];
    if ((ey * pz - ez * py) * nx + (ez * px - ex * pz) * ny + (ex * py - ey * px) * nz < -1e-6) return false;
  }
  return true;
}

/** The place around which a path has been worked out. */
const place = new WeakMap<Path, Solids>();
/**
 * Lets every ball of a film that nobody plays any more bounce off what stands around this court, at moment `now` of the film. As long as somebody may
 * still hit one it goes where the engine says. When the camera moves to where another end can be seen, a ball that is already past it goes on as it did.
 */
export function surround(film: Film, side: Side, now: number): void {
  film.strokes.forEach(({ path, at }, i) => {
    const next = film.strokes[i + 1];
    if (!(next ? next.shot === 'serve' : film.over)) return;
    let tail = side.tails.get(path);
    if (tail === undefined) side.tails.set(path, (tail = meets(path, side)));
    if (path.then === tail || (place.get(path) === side.place && now - at > Math.min(path.then?.t ?? Infinity, tail?.t ?? Infinity))) return;
    path.then = tail;
    place.set(path, side.place);
  });
}
