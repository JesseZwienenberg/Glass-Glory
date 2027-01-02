/** Whoever stands at the net in the way of an overhead of their own partner goes down for it: only then, in time, and up again before the next ball. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { duckFor, type Duck } from '../src/match/ducks.ts';
import { ballAt, duckOf, newFilm, shoot, tryOf, type Film } from '../src/match/film.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { NOW } from '../src/sim/craft.ts';
import type { Spot } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { B } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

const at = (x: number, y: number) => (): Spot => ({ x, y, vx: 0, vy: 0 });
/** A smash in a straight line, from one place to another in so many seconds. */
const from = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], time = 0.25) => (u: number) => [u, x0! + ((x1! - x0!) * u) / time, y0! + ((y1! - y0!) * u) / time, z0! + ((z1! - z0!) * u) / time] as const;

describe('a smash of the partner right over somebody at the net', () => {
  test('sends them down, in time, until it is past them', () => {
    const duck = duckFor(10, from([-0.6, 5.5, 2.3], [-1.4, -3, 0]), at(-0.5, 0.9), 11.5)!;
    expect(duck.deep).toBe(1);
    expect(duck.down).toBeLessThan(9.8);
    expect(duck.up).toBeGreaterThan(10.12);
    expect(duck.stands).toBeLessThan(11.5);
  });
  test('does nothing when it goes past beside them, high over them, or is hit right beside them', () => {
    expect(duckFor(10, from([-3, 5.5, 2.3], [-4, -3, 0]), at(1, 0.9), 11.5)).toBeNull();
    expect(duckFor(10, from([-0.6, 5.5, 2.9], [-0.6, -9, 2.9]), at(-0.5, 0.9), 11.5)).toBeNull();
    expect(duckFor(10, from([-0.6, 2, 2.3], [-1.4, -3, 0]), at(-0.5, 1.2), 11.5)).toBeNull();
    expect(duckFor(10, from([-0.6, 7.5, 2.3], [-1.4, -3, 0]), at(-0.5, 5.8), 11.5)).toBeNull();
  });
  test('and nobody goes down for a volley', () => expect(duckFor(10, from([-0.6, 5.5, 1.3], [-1.4, -3, 0]), at(-0.5, 0.9), 11.5)).toBeNull());
});

const POINTS = 260;
function point(seed: number, rating: number): Film {
  const p = (k: number) => makePlayer({ id: `t${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, NOW);
  const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
  r.history = [];
  const film = newFilm(r);
  while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
  return film;
}

describe('in matches', () => {
  const ducks: { film: Film; i: number; duck: Duck }[] = [];
  for (const level of [0, 4]) for (let k = 1; k <= POINTS; k++) {
    const film = point(k, level);
    film.strokes.forEach((_, i) => {
      const duck = duckOf(film, i);
      if (duck) ducks.push({ film, i, duck });
    });
  }
  test('it happens now and then, and not in every other point', () => {
    expect(ducks.length).toBeGreaterThan(5);
    expect(ducks.length).toBeLessThan(0.12 * 2 * POINTS);
  });
  test('they are up again before the other pair hits it, and reach for no ball of their partner', () => {
    for (const { film, i, duck } of ducks) {
      expect(duck.stands).toBeLessThanOrEqual((film.strokes[i + 1]?.at ?? Infinity) + 0.05);
      expect(tryOf(film, i - 1, film.strokes[i]!.hitter ^ 1)).toBeNull();
    }
  });
  test('their head is under the ball when it goes over, and it comes up without a jerk', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, false, false], () => ({ group: new THREE.Group(), leave: () => {} }));
    for (const { film, i, duck } of ducks.filter((d) => d.duck.deep > 0.5).slice(0, 8)) {
      const s = film.strokes[i]!;
      const seat = s.hitter ^ 1;
      let [stood, low, ball, last, most] = [0, 9, 0, NaN, 0];
      for (let t = duck.from - 0.5; t < duck.stands + 0.3; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        const head = troupe.actors[seat]!.figure.bones[B.head]!.matrixWorld.elements[13]!;
        if (t < duck.from) stood = Math.max(stood, head);
        if (Math.abs(t - duck.up) < 0.13) [low, ball] = [Math.min(low, head), Math.max(ball, z)];
        if (t > duck.from - 0.3 && !Number.isNaN(last)) most = Math.max(most, Math.abs(head - last) * 60);
        last = head;
      }
      expect(stood - low).toBeGreaterThan(0.15);
      expect(most).toBeLessThan(3);
    }
  });
});

/** How far the back leans, in degrees, at the hit of every overhead: whoever's partner hits it, and the two of the other pair. */
test('whoever sees their partner go for an overhead stands up, and is down again for what comes back', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, false, false], () => ({ group: new THREE.Group(), leave: () => {} }));
  const leans: Record<'before' | 'then' | 'next', number[]> = { before: [], then: [], next: [] };
  const leanOf = (seat: number): number => {
    const { bones } = troupe.actors[seat]!.figure;
    const [hip, neck] = [B.pelvis, B.neck].map((b) => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld)) as [THREE.Vector3, THREE.Vector3];
    return (Math.atan2(Math.hypot(neck.x - hip.x, neck.z - hip.z), neck.y - hip.y) * 180) / Math.PI;
  };
  for (let k = 1; k <= 40 && leans.then.length < 24; k++) {
    const film = point(k, 0);
    film.strokes.forEach((s, i) => {
      const next = film.strokes[i + 1];
      const seat = s.hitter ^ 1;
      if (i < 2 || s.contact.kind !== Kind.Overhead || !next || next.at - s.at < 1.1 || duckOf(film, i)) return;
      let was = 0;
      for (let t = s.at - 1.6; t < next.at; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        const lean = leanOf(seat);
        if (t > s.at - 1.55) expect(Math.abs(lean - was) * 60).toBeLessThan(260);
        was = lean;
        for (const [name, at] of [['before', s.at - 1.1], ['then', s.at], ['next', next.at - 0.05]] as const) if (t <= at && t + 1 / 60 > at) leans[name].push(lean);
      }
    });
  }
  const middle = (all: number[]): number => all.sort((a, b) => a - b)[all.length >> 1]!;
  expect(leans.then.length).toBeGreaterThanOrEqual(20);
  expect(middle(leans.then)).toBeLessThan(13);
  expect(middle(leans.before)).toBeGreaterThan(17);
  expect(middle(leans.next)).toBeGreaterThan(17);
});
