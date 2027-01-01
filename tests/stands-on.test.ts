/** Nothing silly around the courts: what is low stands on something, also when one end isn't drawn, and whoever sits has a seat with their legs in front of it. */
import * as THREE from 'three';
import { beforeEach, expect, test, vi } from 'vitest';
import { VENUES } from '../src/view/venues/index.ts';
import type { Watcher } from '../src/view/watchers.ts';
import './on-disk.ts';
import './page.ts';

const sat = vi.hoisted(() => ({ all: [] as unknown[] }));
vi.mock('../src/view/watchers.ts', async (original) => {
  const real = await original<typeof import('../src/view/watchers.ts')>();
  return { ...real, watchers: (...a: Parameters<typeof real.watchers>) => { sat.all.push(...a[0]); return real.watchers(...a); } };
});
beforeEach(() => { sat.all = []; });

type Tri = [THREE.Vector3, THREE.Vector3, THREE.Vector3];
/** What hangs together in one mesh: a plank, a leg, a cushion. */
interface Piece { box: THREE.Box3; tris: Tri[] }
function piecesOf(mesh: THREE.Mesh): Piece[] {
  const { index } = mesh.geometry;
  const at = mesh.geometry.getAttribute('position');
  const ids = new Map<string, number>();
  const up: number[] = [];
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  const spots = Array.from({ length: index?.count ?? at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, index?.getX(i) ?? i).applyMatrix4(mesh.matrixWorld));
  const own = spots.map((p) => {
    const key = p.toArray().map((v) => v.toFixed(3)).join();
    if (!ids.has(key)) up.push(ids.size) && ids.set(key, ids.size);
    return ids.get(key)!;
  });
  for (let i = 0; i < own.length; i += 3) for (const k of [1, 2]) up[root(own[i + k]!)] = root(own[i]!);
  const found = new Map<number, Piece>();
  for (let i = 0; i < own.length; i += 3) {
    const r = root(own[i]!);
    const piece = found.get(r) ?? { box: new THREE.Box3(), tris: [] };
    const tri = spots.slice(i, i + 3) as Tri;
    tri.forEach((p) => piece.box.expandByPoint(p));
    piece.tris.push(tri);
    found.set(r, piece);
  }
  return [...found.values()];
}

/** The pieces that hang in the air among these: nothing holds them up from the floor, and nothing from a roof. */
function floating(pieces: readonly Piece[]): Piece[] {
  const near = pieces.map(({ box }) => box.clone().expandByScalar(0.015));
  const stands = new Set(pieces.flatMap(({ box }, i) => (box.min.y < 0.06 || box.max.y > 9 ? [i] : [])));
  for (const i of stands) near.forEach((b, j) => { if (!stands.has(j) && b.intersectsBox(near[i]!)) stands.add(j); });
  return pieces.filter((_, i) => !stands.has(i));
}
const say = ({ box: { min, max } }: Piece): string => [min, max].map((p) => p.toArray().map((v) => v.toFixed(2)).join(' ')).join(' to ');

test.each(Object.entries(VENUES))('%s', (_, build) => {
  const venue = build();
  venue.group.updateMatrixWorld(true);
  const parts: { end: number; pieces: Piece[] }[] = [];
  const visit = (o: THREE.Object3D, end: number): void => {
    const here = o === venue.ends[0] ? -1 : o === venue.ends[1] ? 1 : end;
    // Only what the lamps shine on: light itself, and pictures of it, may hang anywhere.
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.name !== 'people' && !(o.geometry instanceof THREE.InstancedBufferGeometry)) parts.push({ end: here, pieces: piecesOf(o) });
    for (const c of o.children) visit(c, here);
  };
  visit(venue.group, 0);

  for (const hidden of [0, -1, 1]) {
    const seen = parts.filter(({ end }) => end !== hidden || !hidden).flatMap(({ pieces }) => pieces);
    expect(floating(seen).filter(({ box }) => box.min.y < 2.9).map(say), `floats${hidden ? ` without end ${hidden}` : ''}`).toEqual([]);
  }

  // A bench that loses one leg still stands on the other. So nothing small is in two parts of the place; a long wall may be.
  const small = parts.flatMap(({ end, pieces }) => pieces.filter(({ box }) => box.max.y > 0.03 && box.min.y < 2.5 && Math.max(...box.getSize(new THREE.Vector3()).toArray()) < 4).map((piece) => ({ end, piece, near: piece.box.clone().expandByScalar(0.015) })));
  const ends = small.filter(({ end }) => end);
  expect(small.filter((a) => !a.end).flatMap((a) => ends.filter((b) => b.near.intersectsBox(a.near)).map((b) => `${say(a.piece)} and ${say(b.piece)}`)), 'loses a part').toEqual([]);

  const all = parts.flatMap(({ pieces }) => pieces);

  // No benches there in reality (Jesse), and it is where people run. What is higher is a lamp on its arm.
  const beside = new THREE.Box3(new THREE.Vector3(5.3, 0.1, -8.5), new THREE.Vector3(9, 1.5, 8.5));
  const other = new THREE.Box3(new THREE.Vector3(-9, 0.1, -8.5), new THREE.Vector3(-5.3, 1.5, 8.5));
  expect(all.filter(({ box }) => box.max.y < 3 && (beside.intersectsBox(box) || other.intersectsBox(box))).map(say), 'stands beside the court').toEqual([]);
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  for (const { x, y, z, turn, seat } of sat.all as Watcher[]) {
    if (seat === undefined) continue;
    const who = `who sits at ${x} ${z}`;
    const on = new THREE.Vector3(x, y + seat - 0.04, z);
    expect(all.some(({ box }) => box.containsPoint(on)), `${who} has a seat`).toBe(true);
    // From halfway down their shins to the front: the first thing there must not be the inside of something.
    ray.direction.set(Math.sin(turn), 0, Math.cos(turn));
    ray.origin.set(x, y + seat * 0.5, z).addScaledVector(ray.direction, 0.38);
    let [first, inside] = [0.6, false];
    for (const { box, tris } of all) {
      if (!ray.intersectsBox(box)) continue;
      for (const [a, b, c] of tris) {
        if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
        const d = hit.distanceTo(ray.origin);
        if (d < first) [first, inside] = [d, b.clone().sub(a).cross(c.clone().sub(a)).dot(ray.direction) > 0];
      }
    }
    expect(inside, `${who} has legs in front of the seat`).toBe(false);
  }
});
