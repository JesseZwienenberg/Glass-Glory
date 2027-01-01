/** A wide window: what counts as one, and where the court is in it. */
import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { rigFor, type Fitted } from '../src/view/camera.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { columnFor, isWide } = await import('../src/app/shape.ts');

const WINDOWS = [[1920, 1080], [1920, 940], [1366, 650], [1280, 720], [1000, 760], [900, 500], [911, 437], [2560, 1080], [3440, 1440], [2560, 1440]] as const;

/** Where a place on the floor is, in pixels, when the picture has moved `aside`. */
function at(w: number, h: number, s: Fitted, aside: number, x: number, z: number): { x: number; y: number } {
  const cam = new THREE.PerspectiveCamera(s.fov, w / h, 0.1, 500);
  cam.position.copy(s.pos);
  cam.up.set(0, s.look.distanceTo(s.pos) > 40 ? 0 : 1, s.look.distanceTo(s.pos) > 40 ? -1 : 0);
  cam.lookAt(s.look);
  cam.updateMatrixWorld();
  const p = new THREE.Vector3(x, 0, z).project(cam);
  return { x: ((p.x + 1) / 2) * w + aside, y: ((1 - p.y) / 2) * h };
}
const corners = [[-5, 10], [5, 10], [-5, -10], [5, -10]] as const;

test('a computer has a wide window, and a phone never has, whichever way it is held', () => {
  for (const [w, h] of WINDOWS) expect(isWide(w, h, h < 480), `${w} x ${h}`).toBe(true);
  for (const [w, h] of [[412, 915], [360, 640], [915, 412], [932, 430], [844, 390], [820, 1180], [700, 900], [800, 600]] as const) expect(isWide(w, h), `${w} x ${h}`).toBe(false);
});

test('a computer may have a lower window than a phone on its side, but not as low as you like', () => {
  for (const [w, h] of [[911, 437], [1093, 420]] as const) {
    expect(isWide(w, h), `${w} x ${h}`).toBe(false);
    expect(isWide(w, h, true), `${w} x ${h} with a mouse`).toBe(true);
  }
  expect(isWide(1093, 380, true)).toBe(false);
  expect(isWide(700, 437, true)).toBe(false);
});

describe.each(WINDOWS)('in a window of %i by %i', (w, h) => {
  const column = columnFor(w);
  const inside = (s: Fitted, left: number, aside: number): void => {
    for (const [x, z] of corners) {
      const p = at(w, h, s, aside, x, z);
      expect(p.x).toBeGreaterThan(left - 1);
      expect(p.x).toBeLessThan(w + 1);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(h);
    }
  };

  test('the whole court is beside what I choose from while time stands still', () => {
    const left = column - 20;
    const rig = rigFor(w, h, 24, 24, { column: 0, left });
    for (const turn of [0, -0.5, 0.5]) for (const s of [rig.at(turn).decide, rig.at(turn).top, rig.tv(turn).decide]) inside(s, left, rig.aside(s.across));
  });

  test('a rally that I watch fills the window', () => {
    const rig = rigFor(w, h, 24, 24, { column: 0, left: 0 });
    for (const s of [rig.at(0).live, rig.tv(0).live, rig.tv(0).watch]) {
      inside(s, 0, 0);
      const [near, far] = [at(w, h, s, 0, 0, 10).y, at(w, h, s, 0, 0, -10).y];
      // As high as the window, or else as wide.
      const across = at(w, h, s, 0, 5, 10).x - at(w, h, s, 0, -5, 10).x;
      expect(Math.max((near - far) / (0.55 * h), across / (0.85 * w))).toBeGreaterThan(1);
    }
  });

  test('a menu leaves the court alone', () => {
    const rig = rigFor(w, h, 24, 24, { column, left: 0 });
    for (const s of [rig.at(0).live, rig.tv(0).watch]) inside(s, column, column / 2);
  });
});
