/** Aiming and turning the camera with the same finger, while time stands still. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { eyesAt, headAt, rigFor, type Shot } from '../src/view/camera.ts';
import { doesFinger, pointed, STRIP, swiped, tapped, type Track } from '../src/view/finger.ts';

describe('a swipe', () => {
  /** A thumb that goes this far in so many milliseconds, a place for every 16 of them, along an arc that `bends` it so many pixels aside halfway. */
  const track = (dx: number, dy: number, ms: number, bends = 0): Track[] => Array.from({ length: Math.ceil(ms / 16) + 1 }, (_, i) => {
    const u = i / Math.ceil(ms / 16);
    const off = 4 * bends * u * (1 - u);
    const far = Math.hypot(dx, dy) || 1;
    return { x: 100 + dx * u - (dy / far) * off, y: 700 + dy * u + (dx / far) * off, t: 5000 + ms * u };
  });
  /** What it calls on its way: it is asked at every place, and the first answer counts. */
  const calls = (t: Track[]): string | null => {
    for (let i = 1; i <= t.length; i++) {
      const what = swiped(t.slice(0, i));
      if (what) return what;
    }
    return null;
  };

  test('goes up, back or sideways', () => {
    expect(calls(track(0, -90, 120))).toBe('up');
    expect(calls(track(0, 90, 120))).toBe('back');
    expect(calls(track(90, 0, 120))).toBe('swap');
    expect(calls(track(-90, 0, 120))).toBe('swap');
  });

  test('may be as crooked as a thumb is', () => {
    for (const aside of [-55, -30, 30, 55]) for (const bends of [-12, 0, 12]) {
      expect(calls(track(aside, -90, 140, bends))).toBe('up');
      expect(calls(track(aside, 90, 140, bends))).toBe('back');
    }
    for (const aside of [-25, 25]) for (const way of [-90, 90]) for (const bends of [-12, 0, 12]) expect(calls(track(way, aside, 140, bends))).toBe('swap');
  });

  test('is something else than a tap, which is short and stays where it is', () => {
    expect(tapped(track(3, -5, 90))).toBe(true);
    expect(tapped(track(0, 0, 20))).toBe(true);
    for (const t of [track(0, -30, 90), track(2, 2, 700), track(0, 90, 120), []]) expect(tapped(t)).toBe(false);
  });

  test('is quick and not small, so a thumb that rests or slides along calls nothing', () => {
    expect(calls(track(6, -14, 60))).toBeNull();
    expect(calls(track(0, -200, 2200))).toBeNull();
    expect(calls(track(200, 0, 2200))).toBeNull();
    expect(swiped([])).toBeNull();
    // Even when it waited there before.
    const rest = Array.from({ length: 60 }, (_, i) => ({ x: 100, y: 700, t: 4000 + i * 16 }));
    expect(calls([...rest, ...track(0, -90, 120)])).toBe('up');
  });

  test('says nothing while it could still be either', () => {
    expect(calls(track(60, -64, 120))).toBeNull();
  });
});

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
