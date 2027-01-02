/** A wide window: what counts as one, and where the court is in it. */
import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { rigFor, type Fitted } from '../src/view/camera.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { columnFor, isLow, isWide } = await import('../src/app/shape.ts');

const WINDOWS = [[1920, 1080], [1920, 940], [1366, 650], [1280, 720], [1000, 760], [900, 500], [911, 437], [891, 388], [740, 332], [667, 331], [640, 280], [2560, 1080], [3440, 1440], [2560, 1440]] as const;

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

test('a computer has a wide window, and an upright phone never has, also not with a keyboard on it', () => {
  for (const [w, h] of WINDOWS) expect(isWide(w, h), `${w} x ${h}`).toBe(true);
  for (const [w, h] of [[412, 915], [360, 640], [820, 1180], [700, 900], [800, 600], [412, 380]] as const) expect(isWide(w, h), `${w} x ${h}`).toBe(false);
});

test('a phone on its side has a wide window as well, and a low one, also with the bars of a browser and with a keyboard', () => {
  for (const [w, h] of [[915, 412], [932, 430], [844, 390], [891, 388], [740, 300], [667, 331], [640, 280], [568, 320], [891, 150]] as const) {
    expect(isWide(w, h), `${w} x ${h}`).toBe(true);
    expect(isLow(w, h), `${w} x ${h}`).toBe(true);
  }
  for (const [w, h] of [[900, 500], [1366, 650]] as const) expect(isLow(w, h), `${w} x ${h}`).toBe(false);
});

describe.each(WINDOWS)('in a window of %i by %i', (w, h) => {
  const column = columnFor(w, h);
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

  test.runIf(isLow(w, h))('on a phone on its side it is beside "Play" under the other thumb too', () => {
    const [left, right] = [Math.min(320, Math.max(246, w * 0.36)) + 10, 136];
    const rig = rigFor(w, h, 24, 24, { column: 0, left, right });
    for (const s of [rig.at(0).decide, rig.at(0).top]) {
      inside(s, left, rig.aside(s.across));
      for (const [x, z] of corners) expect(at(w, h, s, rig.aside(s.across), x, z).x).toBeLessThan(w - right + 1);
    }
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
