/** Aiming and turning the camera with the same finger, while time stands still. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { eyesAt, headAt, rigFor, type Shot } from '../src/view/camera.ts';
import { doesFinger, pointed, STRIP } from '../src/view/finger.ts';

/** Width, height, and pixels of interface at the top and the bottom: of a list and of the sliders. */
const PHONES = [[412, 840, 34, 205], [412, 840, 34, 288], [360, 640, 34, 240], [360, 640, 34, 300]] as const;

function cameras(w: number, h: number, top: number, bottom: number): Record<string, THREE.PerspectiveCamera> {
  const rig = rigFor(w, h, top, bottom);
  const film = (s: Shot, steep = false): THREE.PerspectiveCamera => {
    const cam = new THREE.PerspectiveCamera(s.fov, w / h, 0.1, 500);
    if (steep) cam.up.set(0, 0, -1);
    cam.position.copy(s.pos);
    cam.lookAt(s.look);
    cam.updateMatrixWorld();
    return cam;
  };
  return {
    ...Object.fromEntries([-1, 0, 1].flatMap((turn) => {
      const { live, flat } = rig.at(turn);
      return [[`behind ${turn}`, film(live)], [`above ${turn}`, film(flat, true)],
        ...[1.5, 6].flatMap((z) => [[`head ${turn} ${z}`, film(headAt(rig, 1.5, z, true, turn))], [`eyes ${turn} ${z}`, film(eyesAt(rig, 1.5, z, true, turn))]])];
    })),
  };
}

describe.each(PHONES)('on a screen of %i by %i, with %i pixels covered at the top and %i at the bottom', (w, h, top, bottom) => {
  const views = Object.entries(cameras(w, h, top, bottom));

  test('a finger points at the place that is under it', () => {
    for (const [, cam] of views) {
      for (const [x, y] of [[0, 5], [-3, 2], [4, 9.5], [1, -2]] as const) {
        const p = new THREE.Vector3(x, 0, -y).project(cam);
        const at = pointed(cam, p.x, p.y)!;
        expect(at.x).toBeCloseTo(x, 3);
        expect(at.y).toBeCloseTo(y, 3);
      }
    }
  });

  test('on their back glass it means a ball as deep as that, also above the horizon', () => {
    for (const [, cam] of views) {
      for (const height of [0.5, 1.5, 2.8]) {
        const p = new THREE.Vector3(2, height, -10).project(cam);
        const at = pointed(cam, p.x, p.y)!;
        expect(at.x).toBeCloseTo(2, 3);
        expect(at.y).toBeCloseTo(10, 3);
      }
    }
  });

  test('wherever I can aim, a finger aims, also far from the target', () => {
    for (const [, cam] of views) {
      for (let x = -4.5; x <= 4.5; x += 1.5) {
        for (let y = 1.2; y < 10; y += 0.8) {
          const p = new THREE.Vector3(x, 0, -y).project(cam);
          const down = ((1 - p.y) / 2) * h;
          expect(doesFinger(200, pointed(cam, p.x, p.y), down, h, bottom)).toBe('bring');
        }
      }
    }
  });

  test('only at the bottom of the picture it turns the camera, and there it always can', () => {
    const edge = h - bottom - STRIP;
    for (const [, cam] of views) {
      for (let y = 0; y < h; y += 10) {
        for (const x of [-0.9, 0, 0.9]) {
          const at = pointed(cam, x, 1 - (2 * y) / h);
          expect(doesFinger(200, at, y, h, bottom) === 'turn').toBe(y > edge && !(at !== null && at.y > 1));
          // Where the sign stands nobody can aim.
          if (x === 0 && y > h - bottom - 30) expect(doesFinger(200, at, y, h, bottom)).toBe('turn');
          expect(doesFinger(null, at, y, h, bottom)).toBe(y > edge ? 'turn' : 'nothing');
        }
      }
    }
  });
});

test('a finger close to the target takes it along, and does not put it under itself', () => {
  expect(doesFinger(40, { x: 1, y: 4 }, 200, 840, 288)).toBe('move');
  // On my own half there is nothing to aim at, so there a thumb moves the target without covering it.
  expect(doesFinger(200, { x: 1, y: -4 }, 400, 840, 288)).toBe('move');
});

test('before there is a target, a finger puts one down on their half, and does nothing on mine', () => {
  expect(doesFinger(Infinity, { x: 1, y: 4 }, 200, 840, 288)).toBe('bring');
  expect(doesFinger(Infinity, { x: 1, y: -4 }, 400, 840, 288)).toBe('nothing');
  expect(doesFinger(Infinity, { x: 1, y: -8 }, 520, 840, 288)).toBe('turn');
});

test('a target that is all the way at the bottom can still be taken along, by a finger that is on it', () => {
  expect(doesFinger(5, { x: 1, y: -0.2 }, 500, 840, 288)).toBe('move');
  expect(doesFinger(40, { x: 1, y: -0.9 }, 500, 840, 288)).toBe('turn');
});
