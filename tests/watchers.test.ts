/** The people beside the court: with their feet on the floor, on their seats, and cheap enough for a full stand. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { Rng } from '../src/sim/rng.ts';
import { crowdOf, type Watcher } from '../src/view/watchers.ts';
import './on-disk.ts';

const dice = (seed: number): (() => number) => { const r = new Rng(seed); return () => r.next(); };
const row = (n: number, more: Partial<Watcher>): Watcher[] => Array.from({ length: n }, (_, i) => ({ x: 2 * i, y: 0.4, z: -14, turn: 0, ...more }));
/** Everybody apart: the lowest and highest corner of who sits or stands at `x`, quiet or clapping. */
function each(g: THREE.BufferGeometry, n: number, glad: number): THREE.Box3[] {
  const boxes = Array.from({ length: n }, () => new THREE.Box3());
  const [at, cheer, who, rise] = ['position', 'cheer', 'who', 'rise'].map((name) => g.getAttribute(name)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  for (let i = 0; i < at.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(at, i).addScaledVector(new THREE.Vector3().fromBufferAttribute(cheer, i), glad);
    boxes[Math.round(who.getX(i) / 2)]!.expandByPoint(p);
    expect(Math.abs(rise.getX(i))).toBeLessThan(0.2);
  }
  return boxes;
}

describe('people who watch', () => {
  test('whoever stands has the feet on the floor and is as tall as people are', () => {
    const g = crowdOf(row(24, {}), ['#333333'], dice(3));
    for (const glad of [0, 1]) {
      for (const b of each(g, 24, glad)) {
        expect(Math.abs(b.min.y - 0.4)).toBeLessThan(0.04);
        expect(b.max.y - 0.4).toBeGreaterThan(1.5);
        expect(b.max.y - 0.4).toBeLessThan(2);
      }
    }
  });

  test('whoever sits stays in the seat, except for the few who get up for the best points', () => {
    const g = crowdOf(row(40, { seat: 0.45 }), ['#333333', '#aa3333'], dice(5));
    for (const b of each(g, 40, 0)) {
      expect(Math.abs(b.min.y - 0.4)).toBeLessThan(0.05);
      expect(b.max.y - 0.4).toBeGreaterThan(1);
      expect(b.max.y - 0.4).toBeLessThan(1.5);
      expect(b.max.z - b.min.z).toBeLessThan(1.1);
    }
    const up = each(g, 40, 1).filter((b) => b.max.y - 0.4 > 1.55).length;
    expect(up).toBeGreaterThan(3);
    expect(up).toBeLessThan(22);
  });

  test('every number is a number, every corner looks somewhere, and one of them is less than 1,000 triangles', () => {
    const g = crowdOf([...row(20, {}), ...row(20, { seat: 0.45, turn: 2 })], ['#333333'], dice(8));
    for (const [name, a] of Object.entries(g.attributes)) expect([name, (a.array as Float32Array).every(Number.isFinite)]).toEqual([name, true]);
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeGreaterThan(0.5);
    expect(g.index!.count / 3 / 40).toBeLessThan(1000);
  });

  test('the same place always has the same people', () => {
    const [a, b] = [1, 1].map((seed) => crowdOf(row(5, { seat: 0.4 }), ['#333333', '#882222'], dice(seed)));
    expect(a!.getAttribute('position').array).toEqual(b!.getAttribute('position').array);
  });
});
