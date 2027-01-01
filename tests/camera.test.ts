/** The right stick: the camera swings around me. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { Chaser, acrossOf, eyesAt, headAt, inSight, lobAt, lookAside, lookRound, makeRoom, rigFor, roomFor, swing, swingTo, TV, waiting, type Shot } from '../src/view/camera.ts';

const rig = rigFor(412, 840, 90, 240);
const me = { x: 1.5, z: 6 };
const shots = (): Record<'behind' | 'tv' | 'above' | 'head' | 'eyes', Shot> => {
  const { live, flat } = rig.at(0);
  const copy = (s: Shot): Shot => ({ pos: s.pos.clone(), look: s.look.clone(), fov: s.fov });
  return { behind: copy(live), tv: copy(rig.tv(0).live), above: copy(flat), head: headAt(rig, me.x, me.z, false, 0), eyes: eyesAt(rig, me.x, me.z, false, 0) };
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
  for (const view of ['behind', 'tv', 'head'] as const) {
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
    for (const view of ['behind', 'tv', 'head', 'eyes'] as const) {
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
    for (const view of ['behind', 'tv', 'head', 'above', 'eyes'] as const) {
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
    for (const view of ['behind', 'tv', 'head', 'above', 'eyes'] as const) {
      const s = shots()[view];
      lookRound(s, view, me, 0, 0);
      expect(s.pos.distanceTo(shots()[view].pos)).toBeLessThan(1e-9);
    }
  });
});

describe('the camera of a broadcast', () => {
  const on = (r: ReturnType<typeof rigFor>, s: Shot, x: number, y: number, z: number): THREE.Vector3 => {
    const cam = new THREE.PerspectiveCamera(s.fov, r.aspect, 0.1, 500);
    cam.position.copy(s.pos);
    cam.lookAt(s.look);
    cam.updateMatrixWorld();
    return new THREE.Vector3(x, y, z).project(cam);
  };

  test('shows the court as in a picture of a real tournament', () => {
    const [w, h] = [1591, 895];
    const wide = rigFor(w, h, 100, 200);
    const { watch } = wide.tv(0);
    // Where these places are in that picture, in pixels.
    for (const [x, y, z, px, py] of [[-5, 0, 10, 190, 798], [5, 0, 10, 1420, 799], [0, 0, 6.95, 801, 662], [0, 0.88, 0, 800, 381], [0, 0, -6.95, 798, 319], [-5, 0, -10, 492, 276]] as const) {
      const p = on(wide, watch, x, y, z);
      expect(Math.hypot(((p.x + 1) / 2) * w - px, ((1 - p.y) / 2) * h - py), `${x} ${z}`).toBeLessThan(25);
    }
  });

  test('stays where it is, with the whole floor in the part of the screen that is free', () => {
    for (const [w, h, head, foot] of [[412, 840, 90, 240], [360, 640, 100, 300], [844, 390, 60, 120]] as const) for (const turn of [-1, 0, 1]) {
      const r = rigFor(w, h, head, foot);
      const { live, watch, decide } = r.tv(turn);
      for (const s of [live, watch, decide]) {
        expect(s.pos.y).toBe(TV.high);
        expect(Math.hypot(s.pos.x, s.pos.z)).toBeCloseTo(TV.back);
      }
      for (const x of [-5, 5]) for (const z of [-10, 10]) {
        const p = on(r, decide, x, 0, z);
        expect(Math.abs(p.x)).toBeLessThan(1);
        expect(p.y).toBeGreaterThan(r.low);
        expect(p.y).toBeLessThan(r.high);
      }
    }
  });

  test('zooms out for a ball beside the court', () => {
    const { live } = rig.tv(0, 3);
    expect(Math.abs(on(rig, live, 7.5, 0, 0).x)).toBeLessThan(1);
    expect(live.pos.distanceTo(rig.tv(0).live.pos)).toBeLessThan(1e-9);
  });
});

describe('a ball into the side fence next to me', () => {
  const low = [['head', me], ['eyes', null]] as const;

  test('comes into the picture, and from behind my head I stay in it', () => {
    for (const [view, around] of low)
      for (const x of [-5, 5])
        for (const z of [2.5, 4, 5.5, 6.5]) {
          const s = shots()[view];
          swing(s, swingTo(rig, s, { x, z }, around), around);
          const at = seen(s, x, 0.6, z);
          expect(at.z).toBeLessThan(1);
          expect(Math.abs(at.x), `${view} ${x} ${z}`).toBeLessThan(0.95);
          expect(Math.abs(s.pos.x)).toBeLessThan(5);
          if (around) expect(Math.abs(seen(s, me.x, 1.4, me.z).x)).toBeLessThan(1);
        }
  });

  test('asks nothing of a camera that already sees it', () => {
    for (const [view, around] of low) expect(swingTo(rig, shots()[view], { x: 0, z: -3 }, around)).toBeCloseTo(0);
  });

  test('never turns the camera all the way around', () => {
    for (const [view, around] of low)
      for (let a = 0; a < 360; a += 10) {
        const by = swingTo(rig, shots()[view], { x: me.x + 3 * Math.sin((a * Math.PI) / 180), z: me.z + 3 * Math.cos((a * Math.PI) / 180) }, around);
        expect(Math.abs(by)).toBeLessThanOrEqual(100);
      }
  });
});

describe('the horizon', () => {
  /** How far the picture tilts to a side: 0 is level. */
  const tilt = (pos: readonly [number, number, number], look: readonly [number, number, number]): number => {
    const camera = new THREE.PerspectiveCamera(40, 0.45, 0.3, 200);
    const chaser = new Chaser();
    chaser.goal.pos.set(...pos);
    chaser.goal.look.set(...look);
    chaser.update(camera, 1 / 60, 7, true, true);
    return Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y);
  };

  test('is level for a low camera, also when it looks straight at the side fence', () => {
    for (let a = 0; a < 360; a += 15) {
      const [x, z] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
      expect(tilt([0, 0.95, -4], [x * 4, 0.3, -4 - z * 4])).toBeLessThan(1e-6);
    }
  });

  test('from above the far end is at the top', () => {
    expect(tilt([0, 20, -0.01], [0, 0, 0])).toBeLessThan(1e-6);
  });
});

test('a low camera knows what is in its picture, and turns no further than to get it there', () => {
  for (const at of [eyesAt, headAt]) {
    for (const x of [-4.7, -2, 0, 2, 4.7]) {
      const s = at(rig, me.x, me.z, true, 0);
      const spot = { x, z: -3 };
      const p = seen(s, x, 0, -3);
      expect(inSight(rig, s, spot)).toBe(Math.abs(p.x) < 0.95);
      lookAside(rig, s, spot, 40);
      expect(inSight(rig, s, spot)).toBe(true);
    }
  }
});

describe('running out of the court', () => {
  test('keeps me and the place to hit the ball in the view from behind my head, and turns slowly', () => {
    for (const stand of [{ x: -8.8, z: 1.2 }, { x: -7.2, z: 2.1 }, { x: -5.6, z: 0.6 }, { x: 7.5, z: 3 }]) {
      const out = Math.sign(stand.x);
      // To the gate first, and from there to the place outside.
      const legs = [{ x: out * 2.8, z: 3.6 }, { x: out * 5.3, z: 0.7 }, stand];
      let last: Shot | null = null;
      for (let i = 0; i <= 40; i++) {
        const [a, b] = i < 20 ? [legs[0]!, legs[1]!] : [legs[1]!, legs[2]!];
        const k = (i < 20 ? i : i - 20) / 20;
        const at = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
        const shot = lobAt(rig, at, stand, 0);
        for (const [p, y] of [[at, 1.2], [stand, 0]] as const) {
          const on = seen(shot, p.x, y, p.z);
          expect(Math.abs(on.x)).toBeLessThan(0.97);
          expect(Math.abs(on.y)).toBeLessThan(0.6);
        }
        // On my side of the fence, and not through the back glass.
        expect(Math.abs(shot.pos.x) > 5).toBe(Math.abs(at.x) > 5);
        expect(shot.pos.z).toBeLessThan(10);
        const ahead = (s: Shot): THREE.Vector3 => s.look.clone().sub(s.pos).setY(0).normalize();
        if (last) expect(ahead(shot).angleTo(ahead(last))).toBeLessThan(0.35);
        last = shot;
      }
    }
  });

  test('turns to the net when I aim at it from their side, well into the picture', () => {
    for (const out of [-1, 1])
      for (const x of [5.6, 6.5, 8])
        for (const z of [-0.4, -1, -1.6]) {
          const at = { x: out * x, z };
          const net = { x: out * 2, z: -0.12 };
          for (const [s, around] of [[headAt(rig, at.x, at.z, true, 0), at], [eyesAt(rig, at.x, at.z, true, 0), null]] as const) {
            swing(s, swingTo(rig, s, net, around, 0.3), around);
            const on = seen(s, net.x, 0.4, net.z);
            expect(on.z).toBeLessThan(1);
            expect(Math.abs(on.x), `${around ? 'head' : 'eyes'} ${at.x} ${z}`).toBeLessThan(0.55);
          }
        }
  });

  test('never swings the camera into the fence, or so close to me that I leave the picture', () => {
    for (const x of [-9, -6.5, -5.6, 5.6, 6.5, 9]) {
      for (const by of [-90, -45, 45, 90]) {
        const at = { x, z: 1.2 };
        const shot = swing(headAt(rig, at.x, at.z, false, 0), by, at);
        expect(Math.abs(shot.pos.x)).toBeGreaterThan(5.2);
        expect(Math.hypot(shot.pos.x - at.x, shot.pos.z - at.z)).toBeGreaterThan(1.8);
        expect(Math.abs(seen(shot, at.x, 1.2, at.z).y)).toBeLessThan(1);
        // My own eyes turn all the way, where they are.
        const plain = eyesAt(rig, at.x, at.z, false, 0);
        const eyes = swing(eyesAt(rig, at.x, at.z, false, 0), by, null);
        expect(eyes.pos.distanceTo(plain.pos)).toBeLessThan(0.01);
        const flat = (s: Shot): THREE.Vector3 => s.look.clone().sub(s.pos).setY(0);
        expect(THREE.MathUtils.radToDeg(flat(eyes).angleTo(flat(plain)))).toBeCloseTo(Math.abs(by), 3);
      }
    }
  });
});

describe('room for the start of my ball', () => {
  const target = { x: 2, y: 0, z: -6 };
  const free = (s: Shot, p: { x: number; y: number; z: number }): boolean => {
    const at = seen(s, p.x, p.y, p.z);
    return Math.abs(at.x) < 0.95 && at.y > rig.low - 0.01 && at.y < rig.high + 0.01 && at.z < 1;
  };

  test('is there already for a smash above my head, and then the camera stays', () => {
    const s = headAt(rig, me.x, me.z, true, 0);
    expect(roomFor(rig, s, [{ x: me.x - 0.2, y: 2.3, z: me.z - 0.4 }, target])).toEqual({ turn: 0, tilt: 0, back: 0 });
  });

  test('is made for a smash that I still run to, beside the camera on either side', () => {
    for (const x of [-3, -1, 0, 1, 3]) for (const aside of [-1.1, 1.1]) {
      const all = [{ x: x + aside, y: 2.35, z: 5 + 0.8 }, { x, y: 1.3, z: 5 }, target];
      const s = headAt(rig, x, 5, true, 0);
      const room = roomFor(rig, s, all);
      expect(room.back + Math.abs(room.turn)).toBeGreaterThan(0);
      expect(room.back).toBeLessThan(3.5);
      makeRoom(s, room);
      for (const p of all) expect(free(s, p)).toBe(true);
    }
  });

  test('is made for a ball against my own side glass, also through my own eyes', () => {
    for (const side of [-1, 1]) {
      const across = { x: -side * 2.5, y: 0, z: -6 };
      const glass = { x: side * 4.97, y: 0.6, z: 7 };
      for (const s of [headAt(rig, side * 3.6, 7.8, true, 0), eyesAt(rig, side * 4.4, 7.6, true, 0)]) {
        const room = roomFor(rig, s, [glass, across]);
        expect(room.back).toBeLessThan(3.5);
        makeRoom(s, room);
        for (const p of [glass, across]) expect(free(s, p)).toBe(true);
      }
    }
  });
  test('stays there after "Play", without the dark outside our own glass at the bottom', () => {
    const glass = { x: -4.97, y: 0.6, z: 7 };
    const s = headAt(rig, -3.6, 7.8, true, 0);
    makeRoom(s, roomFor(rig, s, [glass, { x: 2.5, y: 0, z: -6 }]));
    expect(s.pos.z).toBeGreaterThan(11);
    const w = waiting(s);
    expect(w.pos.distanceTo(s.pos)).toBe(0);
    expect(seen(w, w.pos.x, 0, 9.8).y).toBeLessThanOrEqual(-1);
    const at = seen(w, glass.x, glass.y, glass.z);
    expect(Math.max(Math.abs(at.x), Math.abs(at.y))).toBeLessThan(0.95);
    // Inside the court there is nothing to hide.
    const inside = headAt(rig, 1, 4, true, 0);
    expect(waiting(inside).look.distanceTo(inside.look)).toBeLessThan(1e-6);
  });
});
