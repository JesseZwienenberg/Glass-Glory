/** What a ball between somebody's own legs looks like from close by: the racket swings from high to low through the legs, touches neither of them, and the feet are wide apart. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, newFilm, shoot, type Film } from '../src/match/film.ts';
import { contextOf } from '../src/sim/context.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { B } from '../src/view/figure.ts';
import { COLS, ROWS } from '../src/view/skirt.ts';
import { Troupe } from '../src/view/troupe.ts';
import { tricksFor } from '../src/match/tricks.ts';
import './on-disk.ts';

const LEFT: Film['left'] = [false, true, false, true];
/** Strokes of this kind in points between computer players who all dare. Under a leg is only a trick: then it is every ball that suits it. */
function strokes(shot: 'tweener' | 'front' | 'under', most: number): { film: Film; i: number }[] {
  const out: { film: Film; i: number }[] = [];
  for (let seed = 1; out.length < most && seed < 1500; seed++) {
    const p = (k: number): SimPlayer => makePlayer({ id: `b${seed}-${k}`, rating: seed % 2 ? 0 : 4, traits: ['flair'] });
    const r = new Rally(contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    film.left = LEFT;
    while (!r.over) shoot(film, r, decide(r, newChoice()));
    film.strokes.forEach((s, i) => {
      if (shot === 'under' ? s.trick || out.at(-1)?.film === film || !tricksFor({ contact: s.contact, shot: s.shot, back: 0 }).includes('under') : s.shot !== shot) return;
      if (shot === 'under') s.trick = shot;
      out.push({ film, i });
    });
  }
  return out.slice(0, most);
}

interface Seen { u: number; size: number; racket: THREE.Vector3; dir: THREE.Vector3; hips: THREE.Vector3; head: THREE.Vector3; sweet: THREE.Vector3; ball: THREE.Vector3; feet: [THREE.Vector3, THREE.Vector3]; toes: [THREE.Vector3, THREE.Vector3]; gap: number; ahead: number; yaw: number;
  /** If the ball or the racket goes through a skirt, and how far that hangs down, as a part of how long it is. */
  ball_: boolean; racket_: boolean; long: number }
/** If a straight line from here to there goes through this cloth. */
function cuts(cloth: readonly THREE.Vector3[], from: THREE.Vector3, to: THREE.Vector3): boolean {
  const ray = new THREE.Ray(from, to.clone().sub(from).normalize());
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const [a, b, c, d] = [[row, col], [row, (col + 1) % COLS], [row + 1, col], [row + 1, (col + 1) % COLS]].map(([r, q]) => cloth[r! * COLS + q!]!) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    for (const [p, q, r] of [[a, b, c], [b, c, d]] as const) if ((ray.intersectTriangle(p, q, r, false, hit)?.distanceTo(from) ?? 9) < from.distanceTo(to)) return true;
  }
  return false;
}
const hit = new THREE.Vector3();
/** Looks at whoever hits it in every picture, and at how far the racket and the hand are from both legs, without what is around the bones. */
function watch({ film, i }: { film: Film; i: number }, away: boolean, skirt = false): Seen[] {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, k) => (skirt ? { ...dress(id, { ...bodyOf(id), face: 'w04', woman: true }, k < 2), skirt } : dress(id, bodyOf(id), k < 2))), LEFT, () => ({ group: new THREE.Group(), leave() {} }));
  const s = film.strokes[i]!;
  /** Which way they face, along the court. */
  const faces = (s.hitter < 2 ? -1 : 1) * (away ? -1 : 1);
  const out: Seen[] = [];
  for (let k = -120; k <= 50; k++) {
    const t = s.at + k / 60;
    if (t < 0) continue;
    const [, x, y, z] = ballAt(film, t);
    troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
    if (k < -36) continue;
    const { figure: f } = troupe.actors[s.hitter]!;
    const at = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(f.bones[b]!.matrixWorld);
    const axis = (n: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixColumn(f.bones[B.racket]!.matrixWorld, n).normalize();
    const [racket, dir, side] = [at(B.racket), axis(1), axis(0)];
    const size = f.dims.s;
    const points = [[0, 0], [0, 0.08], [0, 0.15], ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => [0.115 * Math.cos((n * Math.PI) / 4), 0.27 + 0.125 * Math.sin((n * Math.PI) / 4)])].map(([w, h]) => racket.clone().addScaledVector(dir, h! * size).addScaledVector(side, w! * size));
    const bones = [[B.thighL, B.shinL, 0.075], [B.shinL, B.footL, 0.05], [B.thighR, B.shinR, 0.075], [B.shinR, B.footR, 0.05]] as const;
    const gap = Math.min(...bones.flatMap(([from, to, thick]) => points.map((p) => new THREE.Line3(at(from), at(to)).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) - thick * size)));
    const ball = new THREE.Vector3(x, z, -y);
    const cloth = f.drape.skirt?.places;
    const through = { ball_: !!cloth && !!out.length && cuts(cloth, out.at(-1)!.ball, ball), racket_: !!cloth && cuts(cloth, racket.clone().addScaledVector(dir, 0.05), racket.clone().addScaledVector(dir, 0.39 * size)) };
    const long = cloth ? Math.max(...Array.from({ length: COLS }, (_, c) => cloth[c]!.y - cloth[ROWS * COLS + c]!.y)) / (f.drape.skirt!.cut.top - f.drape.skirt!.cut.hem) : 0;
    const sweet = racket.clone().addScaledVector(dir, f.dims.sweet);
    out.push({ u: k / 60, size, racket, dir, hips: at(B.pelvis), head: at(B.head), sweet, ball, ...through, long, feet: [at(B.footL), at(B.footR)], toes: [at(B.toeL), at(B.toeR)], gap, ahead: (sweet.z - at(B.pelvis).z) * faces, yaw: Math.atan2(...([8, 10].map((n) => f.bones[B.pelvis]!.matrixWorld.elements[n]!) as [number, number])) });
  }
  return out;
}

/** One foot stands, and the other leg is over the racket. */
describe('a ball under the leg', () => {
  const seen = strokes('under', 14).map((s) => watch(s, false));
  test('the racket hits it under a thigh that is up, and goes around that leg', () => {
    expect(seen.length).toBe(14);
    for (const film of seen) {
      const s = film.find((q) => Math.abs(q.u) < 0.001)!;
      expect(s.sweet.distanceTo(s.ball)).toBeLessThan(0.02);
      const [low, high] = [...s.feet].sort((a, b) => a.y - b.y) as [THREE.Vector3, THREE.Vector3];
      expect(low.y).toBeLessThan(0.14 * s.size);
      expect(high.y).toBeGreaterThan(0.35 * s.size);
      expect(s.sweet.y).toBeLessThan(s.hips.y - 0.1);
      const near = film.filter((q) => Math.abs(q.u) < 0.45);
      expect(Math.min(...near.map((q) => q.gap))).toBeGreaterThan(-0.03);
      for (const q of near) for (const h of [0.15, 0.39]) expect(q.racket.y + q.dir.y * h * q.size).toBeGreaterThan(0.01);
    }
  });
});

describe('in a skirt', () => {
  test.each([['tweener', true], ['front', false], ['under', false]] as const)('%s: the ball and the racket go under it, and it is never longer than it was made', (shot, away) => {
    const films = strokes(shot, 10).map((s) => watch(s, away, true));
    const near = films.flatMap((film) => film.filter((s) => Math.abs(s.u) < 0.35));
    // Now and then a ball that goes up steeply meets the hem for one picture. Before it was cloth of its own it hung down to the shins between wide legs.
    expect(films.filter((film) => film.some((s) => s.ball_ && Math.abs(s.u) < 0.1)).length).toBeLessThan(3);
    expect(near.filter((s) => s.racket_).length / near.length).toBeLessThan(0.08);
    expect(Math.max(...films.flat().map((s) => s.long))).toBeLessThan(1.15);
  });
});

describe.each([['with the back to the net', 'tweener'], ['with the face to the net', 'front']] as const)('a ball between the legs %s', (_, shot) => {
  const seen = strokes(shot, 14).map((s) => watch(s, shot === 'tweener'));
  const at = (film: Seen[], u: number): Seen => film.reduce((a, b) => (Math.abs(b.u - u) < Math.abs(a.u - u) ? b : a));

  test('the racket is on the ball, and under the hips between two feet that are wide apart', () => {
    expect(seen.length).toBe(14);
    for (const film of seen) {
      const s = at(film, 0);
      expect(s.sweet.distanceTo(s.ball)).toBeLessThan(0.01);
      expect(s.sweet.y).toBeLessThan(s.hips.y - 0.1);
      expect(Math.hypot(s.sweet.x - s.hips.x, s.sweet.z - s.hips.z)).toBeLessThan(0.3 * s.size);
      expect(Math.hypot(s.feet[0].x - s.feet[1].x, s.feet[0].z - s.feet[1].z)).toBeGreaterThan(0.85 * s.size);
      const between = s.sweet.clone().sub(s.feet[0]).dot(s.feet[1].clone().sub(s.feet[0])) / s.feet[1].distanceToSquared(s.feet[0]);
      expect(Math.abs(between - 0.5)).toBeLessThan(0.25);
    }
  });

  test('it swings through there', () => {
    for (const film of seen) {
      if (shot === 'tweener') {
        // From above the head, down in front of them, and out behind them.
        expect(at(film, -0.25).sweet.y).toBeGreaterThan(at(film, -0.25).head.y);
        expect(at(film, -0.08).ahead).toBeGreaterThan(0.25);
        expect(at(film, 0.1).ahead).toBeLessThan(-0.15);
      } else {
        // From behind the leg forward.
        expect(at(film, -0.15).ahead).toBeLessThan(-0.25);
        expect(at(film, 0.08).ahead).toBeGreaterThan(at(film, -0.15).ahead + 0.25);
      }
    }
  });

  test('and not through a leg, and the racket stays off the floor', () => {
    // Just after the hit it comes a little closer than 4.5 cm inside that roundness in 1 or 2 of 100 of them.
    const close = seen.map((film) => Math.min(...film.filter((s) => Math.abs(s.u) < 0.45).map((s) => s.gap)));
    expect(Math.min(...close)).toBeGreaterThan(-0.08);
    expect(close.filter((gap) => gap < -0.045).length).toBeLessThan(2);
    for (const s of seen.flat()) {
      for (const h of [0.15, 0.39]) expect(s.racket.y + s.dir.y * h * s.size).toBeGreaterThan(0.01);
    }
  });

  test('and no foot glides over the floor: they hop over the ball, or stand', () => {
    const glides = seen.flatMap((film) => [0, 1].map((i) => {
      let [most, far] = [0, 0];
      film.forEach((s, n) => {
        const was = film[n - 1];
        const by = was ? Math.min(...([[s.feet, was.feet], [s.toes, was.toes]] as const).map(([a, b]) => Math.hypot(a[i]!.x - b[i]!.x, a[i]!.z - b[i]!.z))) : 0;
        far = s.toes[i]!.y < 0.035 && by > 0.005 ? far + by : 0;
        most = Math.max(most, far);
      });
      return most;
    }));
    // With the back to the net it was over 30 cm for 48 of 64 feet, and up to 1.2 m.
    expect(Math.max(...glides)).toBeLessThan(0.09);
  });

  test('for a low ball the hips come down in one go, and afterwards nobody spins around', () => {
    let low = 0;
    for (const film of seen) {
      const steps = film.slice(1).map((s, i) => ({ u: s.u, down: (film[i]!.hips.y - s.hips.y) / s.size, turns: Math.abs(Math.atan2(Math.sin(s.yaw - film[i]!.yaw), Math.cos(s.yaw - film[i]!.yaw))) * 60 }));
      // Hardly as fast as anybody can, which is 11 radians per second, with hips that move on top of it. Of 60 of them one or two go over 9, and most stay under 8.
      for (const s of steps) if (s.u > 0.05) expect(s.turns, `${s.u}`).toBeLessThan(10.5);
      if (shot !== 'tweener' || at(film, 0).ball.y > 0.3 * at(film, 0).size) continue;
      low++;
      for (const s of steps) {
        if (s.u > -0.11 && s.u < 0.001) expect(s.down, `${s.u}`).toBeGreaterThan(0.005);
        expect(s.down, `${s.u}`).toBeLessThan(0.035);
      }
    }
    if (shot === 'tweener') expect(low).toBeGreaterThan(5);
  });
});
