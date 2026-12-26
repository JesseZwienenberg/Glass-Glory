/** The right stick: the camera swings around me. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { acrossOf, eyesAt, headAt, lookRound, rigFor, type Shot } from '../src/view/camera.ts';

const rig = rigFor(412, 840, 90, 240);
const me = { x: 1.5, z: 6 };
const shots = (): Record<'behind' | 'above' | 'head' | 'eyes', Shot> => {
  const { live, flat } = rig.at(0);
  const copy = (s: Shot): Shot => ({ pos: s.pos.clone(), look: s.look.clone(), fov: s.fov });
  return { behind: copy(live), above: copy(flat), head: headAt(rig, me.x, me.z, false, 0), eyes: eyesAt(rig, me.x, me.z, false, 0) };
};
/** Where a place in the hall is on the screen, from -1 to 1. */
function seen(s: Shot, x: number, y: number, z: number): THREE.Vector3 {
  const cam = new THREE.PerspectiveCamera(s.fov, rig.aspect, 0.1, 500);
  cam.position.copy(s.pos);
  cam.lookAt(s.look);
  cam.updateMatrixWorld();
  return new THREE.Vector3(x, y, z).project(cam);
}

describe('the right stick', () => {
  for (const view of ['behind', 'head'] as const) {
    test(`turns the view "${view}" around me, and I stay where I am on the screen`, () => {
      const plain = shots()[view];
      const at = seen(plain, me.x, view === 'head' ? 1.4 : 0.8, me.z);
      for (const [side, up] of [[1, 0], [-1, 0], [0.4, 0.5], [0, 1], [0, -1]] as const) {
        const s = shots()[view];
        lookRound(s, view, me, side, up);
        expect(s.pos.y).toBeGreaterThan(0.6);
        const now = seen(s, me.x, view === 'head' ? 1.4 : 0.8, me.z);
        expect(now.z).toBeLessThan(1);
        // Near the floor and the walls the camera gives way a little.
        expect(Math.hypot(now.x - at.x, now.y - at.y)).toBeLessThan(view === 'head' ? 0.75 : 0.01);
      }
    });
  }

  test('shows more of what is on the right, and up shows more of the sky', () => {
    for (const view of ['behind', 'head', 'eyes'] as const) {
      const ahead = (s: Shot): THREE.Vector3 => s.look.clone().sub(s.pos).normalize();
      const plain = ahead(shots()[view]);
      const right = shots()[view];
      lookRound(right, view, me, 1, 0);
      expect(ahead(right).x).toBeGreaterThan(plain.x + 0.2);
      // Only a little: it is there to see some depth.
      expect(ahead(right).x).toBeLessThan(plain.x + 0.6);
      const up = shots()[view];
      lookRound(up, view, me, 0, 1);
      expect(ahead(up).y).toBeGreaterThan(plain.y + 0.08);
    }
  });

  test('from above it only comes down, because there is nothing higher to see it from', () => {
    const [up, down] = [shots().above, shots().above];
    lookRound(up, 'above', me, 0, 1);
    lookRound(down, 'above', me, 0, -1);
    expect(up.pos.y).toBeLessThan(shots().above.pos.y * 0.95);
    expect(down.pos.distanceTo(shots().above.pos)).toBeLessThan(0.01);
  });

  test('has a right hand side of its own in every view, which is always the same from above', () => {
    for (const view of ['behind', 'head', 'above', 'eyes'] as const) {
      const right = acrossOf(shots()[view], view, new THREE.Vector3());
      expect(right.length()).toBeCloseTo(1);
      expect(right.y).toBe(0);
      expect(right.x).toBeGreaterThan(0.9);
    }
    // Leaning over the side line is no other way to look.
    const side = shots().above;
    lookRound(side, 'above', me, 1, 0);
    expect(acrossOf(side, 'above', new THREE.Vector3()).x).toBe(1);
  });

  test('that is let go changes nothing', () => {
    for (const view of ['behind', 'head', 'above', 'eyes'] as const) {
      const s = shots()[view];
      lookRound(s, view, me, 0, 0);
      expect(s.pos.distanceTo(shots()[view].pos)).toBeLessThan(1e-9);
    }
  });
});
