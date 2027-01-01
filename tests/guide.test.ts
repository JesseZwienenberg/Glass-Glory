import { expect, test } from 'vitest';
import type { Vector4 } from 'three';
import { Guide } from '../src/view/guide.ts';

const chase = (a: number, b: number, k: number): number => a + (b - a) * (1 - Math.exp(-k / 30));
const nowhere = { x: 0, y: 0 };

test('there is no yellow mark on the floor until there is a place to stand, and none after it', () => {
  const guide = new Guide();
  const stand = guide.mesh.material.uniforms.stand!.value as Vector4;
  const step = (at: { x: number; y: number; r: number; at: number } | null): void => guide.update(1, { stand: at, going: null }, nowhere, nowhere, 0, chase);
  step(null);
  expect(guide.mesh.visible).toBe(true);
  expect(stand.w).toBe(0);
  for (let i = 0; i < 30; i++) step({ x: 2, y: -6, r: 0.6, at: 1 });
  expect(stand.toArray().slice(0, 3)).toEqual([2, 6, 0.6]);
  expect(stand.w).toBeGreaterThan(0.9);
  for (let i = 0; i < 60; i++) step(null);
  expect(stand.w).toBe(0);
});
