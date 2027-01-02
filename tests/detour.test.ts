/** Between two strokes the racket goes around the legs, and a skirt stays on them: also in a deep lunge and in a dive. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Detour, type Leg } from '../src/view/detour.ts';
import { B } from '../src/view/figure.ts';
import { COLS, ROWS, Skirt, type Cut, type Limb } from '../src/view/skirt.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const on = V();
const offLine = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number => new THREE.Line3(a, b).closestPointToPoint(p, true, on).distanceTo(p);

describe('the racket goes around the legs', () => {
  test('in front of a thigh that is up, without a jerk', () => {
    const detour = new Detour();
    const legs: Leg[] = [[V(0.1, 0.95, 0), V(0.14, 0.75, 0.38), V(0.14, 0.35, 0.3)], [V(-0.1, 0.95, 0), V(-0.12, 0.52, 0.08), V(-0.12, 0.1, -0.1)]];
    const was: THREE.Vector3[] = [];
    let furthest = 0;
    // From their left to their right in half a second, as low as the thigh.
    for (let k = 0; k <= 60; k++) {
      const at = V(0.75 - k * 0.025, 0.95, 0.15);
      const held = { at, dir: V(0, -0.8, 0.6), face: V(0, 0.6, 0.8) };
      const off = detour.step(held, legs, V(0, 0, 1), { size: 1, girth: 1, skirt: false }, 1, 1 / 60, V());
      const middle = at.clone().add(off).addScaledVector(held.dir, 0.27);
      for (const [a, b, c] of legs) expect(Math.min(offLine(middle, a, b) - 0.07, offLine(middle, b, c) - 0.05), `picture ${k}`).toBeGreaterThan(-0.005);
      was.push(off);
      furthest = Math.max(furthest, off.length());
      // So many metres per second per second at the most: an arm that swings.
      if (k > 1) expect(off.clone().add(was[k - 2]!).addScaledVector(was[k - 1]!, -2).length() * 3600, `picture ${k}`).toBeLessThan(150);
    }
    expect(furthest).toBeGreaterThan(0.1);
    expect(was[0]!.length() + was[60]!.length()).toBeLessThan(0.03);
  });

  test('it stays where it is when there is no leg, and at a hit', () => {
    const legs: Leg[] = [[V(0.1, 0.95, 0), V(0.12, 0.5, 0.05), V(0.12, 0.1, 0)]];
    const held = (x: number): Parameters<Detour['step']>[0] => ({ at: V(x, 0.9, 0), dir: V(0, -1, 0), face: V(1, 0, 0) });
    const body = { size: 1, girth: 1, skirt: false };
    expect(new Detour().step(held(-0.6), legs, V(0, 0, 1), body, 1, 1 / 60, V()).length()).toBe(0);
    expect(new Detour().step(held(0.1), legs, V(0, 0, 1), body, 1, 1 / 60, V()).length()).toBeGreaterThan(0.05);
    expect(new Detour().step(held(0.1), legs, V(0, 0, 1), body, 0, 1 / 60, V()).length()).toBe(0);
  });

  test('in whole points, for everybody', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave() {} }));
    troupe.loose = false;
    const through: string[] = [];
    const s = new Session(newSave(setupFor(22, 0), 0));
    for (let n = 0; n < 10 && !s.over; n++) {
      s.begin();
      while (stepOn(s));
      const film = s.film!;
      const last = [-1, -1, -1, -1];
      for (let t = 0; t < film.over!.at + 2; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        troupe.actors.forEach(({ figure: { bones } }, seat) => {
          // At the hit itself the racket is where the ball is.
          if (film.strokes.some((q) => q.hitter === seat && Math.abs(q.at - t) < 0.12)) return;
          const joint = (b: number): THREE.Vector3 => V().setFromMatrixPosition(bones[b]!.matrixWorld);
          const face = V(0, 0.27, 0).applyMatrix4(bones[B.racket]!.matrixWorld);
          const tip = V(0, 0.39, 0).applyMatrix4(bones[B.racket]!.matrixWorld);
          const deep = Math.max(...[[B.thighL, B.shinL, 0.07], [B.shinL, B.footL, 0.045], [B.thighR, B.shinR, 0.07], [B.shinR, B.footR, 0.045]].flatMap(([a, b, thick]) => [face, tip].map((p) => thick! - offLine(p, joint(a!), joint(b!)))));
          if (deep < 0.02) return;
          if (t - last[seat]! > 0.2) through.push(`point ${n}, seat ${seat}, ${t.toFixed(2)} s: ${(100 * deep).toFixed(1)} cm`);
          last[seat] = t;
        });
      }
      s.finish();
    }
    expect(through.length, through.join('\n')).toBeLessThanOrEqual(1);
  }, 120_000);
});

describe('a skirt', () => {
  /** One that is 34 cm long and gets a bit wider, on hips that are a metre up. */
  const cut: Cut = {
    middle: 0, top: 1.04, hem: 0.7, hips: 0.97, body: Array.from({ length: COLS }, () => 0.14),
    points: Array.from({ length: COLS * (ROWS + 1) }, (_, i) => {
      const [row, angle] = [Math.floor(i / COLS), (2 * Math.PI * (i % COLS)) / COLS];
      return V(Math.sin(angle) * (0.15 + 0.03 * row), 1.04 - (0.34 * row) / ROWS, Math.cos(angle) * (0.15 + 0.03 * row));
    }),
  };
  const thigh = (side: 1 | -1, to: THREE.Vector3): Limb => ({ from: V(0.09 * side, 0.97, 0), to, thick: 0.1, thin: 0.065, thigh: true });
  const nothing = { at: V(9, 9, 9), dir: V(0, 1, 0), face: V(1, 0, 0) };

  test('lies on a thigh that comes up as high as the waist, and doesn’t slide off', () => {
    const skirt = new Skirt(cut);
    const knee = (up: number): THREE.Vector3 => V(0.12, 0.97 - 0.42 * Math.cos(up), 0.42 * Math.sin(up));
    const limbs = [thigh(1, knee(0)), thigh(-1, V(-0.1, 0.56, -0.1))];
    skirt.step(new THREE.Matrix4(), limbs, nothing, 0, true);
    for (let k = 1; k <= 40; k++) {
      limbs[0]!.to.copy(knee(Math.min(1, k / 15) * 2));
      skirt.step(new THREE.Matrix4(), limbs, nothing, 1 / 60, false);
      if (k < 15) continue;
      // Halfway that thigh there is cloth on top of it, straight above the middle.
      const { from, to } = limbs[0]!;
      const along = to.clone().sub(from).normalize();
      const over = V(0, 0, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), along));
      const near = Math.min(...skirt.places.slice(COLS).map((q) => q.distanceTo(from.clone().lerp(to, 0.45).addScaledVector(over, 0.1))));
      expect(near, `picture ${k}`).toBeLessThan(0.07);
    }
  });

  test('doesn’t open like an umbrella when somebody falls on the floor', () => {
    const skirt = new Skirt(cut);
    const limbs = [thigh(1, V(0.1, 0.56, 0)), thigh(-1, V(-0.1, 0.56, 0))];
    const rest = limbs.map((l) => ({ from: l.from.clone(), to: l.to.clone() }));
    const at = new THREE.Matrix4();
    const lie = (height: number): void => {
      // Flat on the belly, and so high.
      at.makeRotationX(Math.PI / 2).setPosition(0, height, 0);
      limbs.forEach((l, i) => { l.from.copy(rest[i]!.from).applyMatrix4(at); l.to.copy(rest[i]!.to).applyMatrix4(at); });
    };
    lie(0.9);
    skirt.step(at, limbs, nothing, 0, true);
    for (let k = 1; k <= 50; k++) {
      lie(Math.max(0.16, 0.9 - 4 * (k / 60)));
      skirt.step(at, limbs, nothing, 1 / 60, false);
      const back = at.clone().invert();
      // Still around the legs: no hem further up the body than a good deal above where it was made.
      const highest = Math.max(...skirt.places.slice(COLS * ROWS).map((q) => q.clone().applyMatrix4(back).y));
      expect(highest, `picture ${k}`).toBeLessThan(cut.top - 0.2);
    }
  });
});

describe('a ball that flies back over the net', () => {
  test('whoever jumps for it has the arm up before the hit and after it, and doesn\'t poke', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave() {} }));
    troupe.loose = false;
    let seen = 0;
    // One in 50 points has one.
    for (let seed = 73; seed < 300 && seen < 2; seed += 17) {
      const s = new Session(newSave(setupFor(seed, 0), 0));
      for (let n = 0; n < 30 && !s.over && seen < 2; n++) {
        s.begin();
        while (stepOn(s));
        const film = s.film!;
        const hit = film.strokes.find((q) => ['tapout', 'touch'].includes(q.shot) && q.contact.z > 2.85);
        if (hit) {
          seen++;
          let was: number | null = null;
          for (let t = 0; t < hit.at + 0.2; t += 1 / 60) {
            const [, x, y, z] = ballAt(film, t);
            troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
            const hand = V().setFromMatrixPosition(troupe.actors[hit.hitter]!.figure.bones[B.racket]!.matrixWorld).y;
            // It was 15 metres per second, for a racket that only has to be in the way.
            if (was !== null && Math.abs(t - hit.at) < 0.15) expect(Math.abs(hand - was) * 60, `${hit.shot}, point ${n} of ${seed}, ${(t - hit.at).toFixed(2)} s`).toBeLessThan(hit.shot === 'touch' ? 7 : 11);
            was = hand;
          }
        }
        s.finish();
      }
    }
    expect(seen).toBe(2);
  }, 120_000);
});
