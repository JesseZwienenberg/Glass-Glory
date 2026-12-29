/** The way of a body that weighs something: close to where the engine wants it, never pushing harder than a person can, and exactly right at a hit. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { ballAt, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { bodyOf, dress } from '../src/data/cast.ts';
import { B } from '../src/view/figure.ts';
import { Course, rounds, settle } from '../src/view/heft.ts';
import type { P2 } from '../src/view/space.ts';
import { Troupe, standsAt } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const STEP = 1 / 60;
const on = (x: number): P2 => ({ x, z: 0 });
/** How hard somebody pushes who goes this way, in metres per second per second. */
const push = (at: (t: number) => P2, t: number, h = 0.04): number => Math.hypot(at(t + h).x - 2 * at(t).x + at(t - h).x, at(t + h).z - 2 * at(t).z + at(t - h).z) / (h * h);
const most = (from: number, to: number, of: (t: number) => number): number => {
  let all = 0;
  for (let t = from; t < to; t += STEP) all = Math.max(all, of(t));
  return all;
};

describe('a way with weight', () => {
  test('is the same as the wish for somebody who goes straight on', () => {
    const way = new Course((t) => ({ x: 5 * t, z: 3 - 2 * t }), []);
    for (let t = 1; t < 3; t += STEP) expect(Math.hypot(way.at(t).x - 5 * t, way.at(t).z - 3 + 2 * t)).toBeLessThan(0.002);
  });

  test('gets up to speed like a person, and starts a little earlier for it', () => {
    const wish = (t: number): P2 => on(4.5 * Math.max(0, t - 2));
    const way = new Course(wish, []);
    expect(most(0.5, 4, (t) => push((u) => way.at(u), t))).toBeLessThan(9);
    expect(way.at(2).x).toBeGreaterThan(0.1);
    expect(way.at(2).x).toBeLessThan(0.45);
    expect(Math.abs(way.at(1.3).x)).toBeLessThan(0.06);
    expect(Math.abs(way.at(3).x - wish(3).x)).toBeLessThan(0.06);
  });

  test('goes exactly through every hit, also when two of them are close together', () => {
    const wish = (t: number): P2 => ({ x: Math.abs(((t * 1.7) % 4) - 2), z: t < 3.1 ? 6 : 4 });
    const hits = [1.18, 2.35, 3.05, 3.6];
    const way = new Course(wish, hits);
    for (const t of hits) expect(Math.hypot(way.at(t).x - wish(t).x, way.at(t).z - wish(t).z)).toBeLessThan(0.001);
    // Which hits count changes with time, and nobody may jump because of that.
    for (let t = 0; t < 6; t += STEP) expect(Math.hypot(way.at(t + 1e-4).x - way.at(t).x, way.at(t + 1e-4).z - way.at(t).z)).toBeLessThan(0.002);
  });

  test('slows down for a wall right after a hit, and is not stopped by it', () => {
    const wall = (p: P2): P2 => ({ x: Math.min(p.x, 4.6), z: p.z });
    const wish = (t: number): P2 => wall(on(4.2 + 3 * (t - 2)));
    const through = new Course(wish, [2]);
    const way = new Course(wish, [2], wall);
    expect(most(2, 3, (t) => through.at(t).x)).toBeGreaterThan(4.64);
    expect(most(2, 3, (t) => way.at(t).x)).toBeLessThan(4.64);
    expect(way.at(2).x).toBeCloseTo(4.2, 3);
  });

  test('is found again after it has changed, before the next hit', () => {
    for (const left of [0.3, 0.6, 1.5]) {
      const s = { x: 0.3, z: -0.2, vx: 1, vz: 0 };
      let hard = 0;
      for (let t = 0; t < left; t += STEP) {
        const { vx, vz } = s;
        settle(s, left - t, STEP);
        hard = Math.max(hard, Math.hypot(s.vx - vx, s.vz - vz) / STEP);
      }
      expect(Math.hypot(s.x, s.z), `${left}`).toBeLessThan(0.03);
      if (left > 0.6) expect(hard).toBeLessThan(12);
    }
  });
});

describe('around a corner', () => {
  const corner = (left: (t: number) => number): { hard: number; off: number; end: number } => {
    const s = { x: 0, z: 0, vx: 4, vz: 0 };
    let [hard, off] = [0, 0];
    for (let t = 0; t < 1; t += STEP) {
      const { vx, vz } = s;
      // Along the fence at 4 m/s, and then at once through the gate.
      rounds(s, t < 0.3 ? { x: 4 * STEP, z: 0 } : { x: 0, z: 4 * STEP }, left(t), 8, STEP);
      hard = Math.max(hard, Math.hypot(s.vx - vx, s.vz - vz) / STEP);
      off = Math.max(off, Math.hypot(s.x, s.z));
    }
    return { hard, off, end: Math.hypot(s.x, s.z) };
  };

  test('somebody goes around it, and is on their way again soon after', () => {
    const { hard, off, end } = corner(() => Infinity);
    expect(hard).toBeLessThan(33);
    expect(off).toBeGreaterThan(0.05);
    expect(off).toBeLessThan(0.65);
    expect(end).toBeLessThan(0.01);
  });

  test('and is right in their place for a hit', () => {
    expect(corner((t) => Math.abs(1 - t)).end).toBeLessThan(0.002);
  });
});

describe('bodies in a match', () => {
  const films: Film[] = [];
  // In the matches of 4 and 6 somebody hits the ball right beside the glass, and then an arm has to give way.
  for (const seed of [1, 4, 6]) {
    const s = new Session(newSave(setupFor(5, seed), 0));
    for (let n = 0; n < 7 && !s.over;) {
      s.begin();
      while (stepOn(s));
      if (s.film && s.film.strokes.length > 3) {
        films.push(s.film);
        n++;
      }
      s.finish();
    }
  }

  test('do not push harder than people can', () => {
    const all: number[] = [];
    for (const f of films) {
      for (let seat = 0; seat < 4; seat++) {
        for (let t = 1.4; t < f.over!.at; t += 0.08) all.push(push((u) => standsAt(f, seat, u), t));
      }
    }
    expect(all.length).toBeGreaterThan(2000);
    expect(all.filter((a) => a > 8).length / all.length).toBeLessThan(0.08);
    expect(all.filter((a) => a > 12).length / all.length).toBeLessThan(0.01);
  });

  test('do not jump and do not turn on the spot when the film changes under them', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, true, false], () => ({ group: {} as never, leave: () => {} }));
    let [seen, hard] = [0, 0];
    for (const f of films) {
      // Who goes for the next ball, and where, is known when the one before is hit.
      const live: Film = { ...f, strokes: f.strokes.slice(0, 1), over: null, pending: null };
      const was = troupe.actors.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
      let last = -1;
      for (let t = 0.6; t < f.strokes.at(-1)!.at; t += STEP) {
        const known = f.strokes.filter((q) => q.at < t).length + 1;
        if (known > live.strokes.length) live.strokes = f.strokes.slice(0, known);
        const [, x, y, z] = ballAt(f, t);
        troupe.update(live, t, STEP, { x, y: z, z: -y });
        troupe.actors.forEach(({ cue }, seat) => {
          const p = was[seat]!;
          const v = { vx: (cue.x - p.x) / STEP, vz: (cue.z - p.z) / STEP };
          if (last >= 2) {
            expect(Math.hypot(v.vx, v.vz), `${seat} at ${t.toFixed(2)}`).toBeLessThan(8.5);
            seen++;
            const jolt = Math.hypot(v.vx - p.vx, v.vz - p.vz);
            // A volley a third of a second later, somewhere else than they thought, asks more than legs can do.
            expect(jolt, `${seat} at ${t.toFixed(2)}`).toBeLessThan(1.1);
            if (jolt > 0.25) hard++;
          }
          was[seat] = { x: cue.x, z: cue.z, ...v };
        });
        last++;
      }
    }
    expect(seen).toBeGreaterThan(5000);
    // Harder than legs push at all: next to never.
    expect(hard / seen).toBeLessThan(0.01);
  });

  test('have quiet feet, and never swing the racket behind their back in a run', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, true, false], () => ({ group: {} as never, leave: () => {} }));
    let [minutes, flicks, runs, behind] = [0, 0, 0, 0];
    const [at, x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const f of films.slice(0, 14)) {
      const feet = troupe.actors.map(() => [[], []] as [THREE.Vector3[], THREE.Vector3[]]);
      for (let t = 1.4; t < f.over!.at; t += STEP) {
        const [, bx, by, bz] = ballAt(f, t);
        troupe.update(f, t, STEP, { x: bx, y: bz, z: -by });
        troupe.actors.forEach(({ figure: { bones, dims }, cue }, seat) => {
          minutes += STEP / 60;
          [B.footL, B.footR].forEach((bone, i) => {
            const had = feet[seat]![i]!;
            had.push(new THREE.Vector3().setFromMatrixPosition(bones[bone]!.matrixWorld));
            if (had.length < 4) return;
            const [a, b, c] = had.slice(-3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
            // There and back again within two pictures.
            if (a.distanceTo(b) + b.distanceTo(c) - a.distanceTo(c) > 0.06) flicks++;
          });
          if (Math.hypot(cue.vx, cue.vz) < 2 || f.strokes.some((q) => q.hitter === seat && t > q.at - 0.8 && t < q.at + 0.7)) return;
          runs++;
          bones[B.chest]!.matrixWorld.extractBasis(x, y, z);
          const face = at.set(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(bones[B.chest]!.matrixWorld));
          if (face.dot(z) < -0.1 && Math.abs(face.dot(x)) < 0.22) behind++;
        });
      }
    }
    expect(runs).toBeGreaterThan(2000);
    expect(flicks / minutes).toBeLessThan(1.5);
    expect(behind / runs).toBeLessThan(0.004);
  });
});
