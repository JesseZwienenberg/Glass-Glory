/** An arm stays outside the trunk: see `src/view/trunk.ts`. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt } from '../src/match/film.ts';
import { B } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import { clearsOf, depth, swivel, turnsOut, type Trunk } from '../src/view/trunk.ts';
import { films } from './helpers.ts';
import './on-disk.ts';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** Somebody of 1.8 m who stands up straight and looks along +z. */
const trunk: Trunk = { low: V(0, 0.95, 0), high: V(0, 1.5, 0), across: [V(1, 0, 0), V(1, 0, 0)], size: 1, girth: 1, belly: 0 };
const out = V(0, 0, 0);

describe('the trunk', () => {
  test('is only where the body is', () => {
    expect(depth(trunk, V(0, 1.2, 0), out)).toBeGreaterThan(0.95);
    for (const p of [V(0.2, 1.2, 0), V(0, 1.2, 0.16), V(0, 1.2, -0.16), V(0, 1.55, 0), V(0, 0.9, 0)]) expect(depth(trunk, p, out)).toBe(0);
    // A belly is in front.
    expect(depth({ ...trunk, belly: 1 }, V(0, 1.2, 0.16), out)).toBeGreaterThan(0);
    expect(depth({ ...trunk, belly: 1 }, V(0, 1.2, -0.16), out)).toBe(0);
  });

  test('sends whatever is in it around the front, to just outside', () => {
    for (const p of [V(0.1, 1.2, 0.05), V(-0.1, 1.2, 0), V(0, 1.2, 0.1), V(0.02, 1.25, -0.04)]) {
      depth(trunk, p, out);
      expect(out.z).toBeGreaterThan(-1e-9);
      expect(depth(trunk, p.clone().addScaledVector(out, 1.001), V(0, 0, 0))).toBeLessThan(0.01);
    }
  });

  test('has no place where the way out changes all of a sudden', () => {
    const last = V(0, 0, 0);
    for (let x = -0.18; x <= 0.18; x += 0.005) {
      depth(trunk, V(x, 1.2, 0.02), out);
      if (x > -0.18) expect(out.distanceTo(last)).toBeLessThan(0.03);
      last.copy(out);
    }
  });
});

describe('an arm', () => {
  const [shoulder, hand] = [V(-0.19, 1.45, 0), V(0.05, 1.1, 0.25)];
  const elbow = (pole: THREE.Vector3): THREE.Vector3 => {
    const d = hand.clone().sub(shoulder);
    const far = d.length();
    d.normalize();
    const along = (0.29 ** 2 - 0.26 ** 2 + far ** 2) / (2 * far);
    const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return shoulder.clone().addScaledVector(d, along).addScaledVector(side, Math.sqrt(0.29 ** 2 - along ** 2));
  };
  /** How deep the middle of the forearm and the elbow are. */
  const deep = (pole: THREE.Vector3): number => Math.max(...[0, 0.25, 0.5].map((k) => depth(trunk, elbow(pole).lerp(hand, k), out)));

  test('turns its elbow out of it, and leaves it where it was when it is outside already', () => {
    const inside = V(1, -0.2, -0.6);
    expect(deep(inside)).toBeGreaterThan(0.1);
    swivel(inside, shoulder, hand, turnsOut(trunk, shoulder, hand, 0.29, 0.26, inside, 0));
    expect(deep(inside)).toBeLessThan(0.03);
    expect(turnsOut(trunk, shoulder, hand, 0.29, 0.26, V(-1, -0.3, 0), 0)).toBe(0);
  });

  test('takes its hand out of it', () => {
    const at = V(0.02, 1.2, 0.05);
    const by = clearsOf(trunk, V(-0.25, 1.2, 0.1), at, V(0, 0, 0));
    expect(by.length()).toBeGreaterThan(0.05);
    expect(depth(trunk, at.add(by), out)).toBeLessThan(0.02);
  });
});

test('in a match hardly any arm is in the belly', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave() {} }));
  troupe.loose = false;
  let [looked, inside, points] = [0, 0, 0];
  for (const film of films(0)) {
    if (film.strokes.length < 6) continue;
    if (++points > 8) break;
    for (let t = 0; t < film.strokes.at(-1)!.at + 0.4; t += 1 / 60) {
      const [, x, y, z] = ballAt(film, t);
      troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
      if (t < 1) continue;
      for (const { figure } of troupe.actors) {
        const at = (b: number): THREE.Vector3 => V(0, 0, 0).setFromMatrixPosition(figure.bones[b]!.matrixWorld);
        const across = (b: number): THREE.Vector3 => V(0, 0, 0).setFromMatrixColumn(figure.bones[b]!.matrixWorld, 0).normalize();
        const body: Trunk = { low: at(B.pelvis), high: at(B.neck), across: [across(B.pelvis), across(B.chest)], size: figure.dims.s, girth: 1, belly: 0 };
        for (const [fore, hand] of [[B.foreAL, B.handL], [B.foreAR, B.handR]] as const) {
          looked++;
          if ([0, 0.3, 0.6].some((k) => depth(body, at(fore).lerp(at(hand), k), out) > 0.3)) inside++;
        }
      }
    }
  }
  expect(looked).toBeGreaterThan(20000);
  // 7 in 10,000. It was 44 before arms stayed out of it.
  expect(inside / looked).toBeLessThan(0.0015);
});
