/** The strokes that were measured from professionals: what is in them, and what becomes of them on court. */
import * as THREE from 'three';
import { beforeAll, describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, place, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { teamOf } from '../src/sim/court.ts';
import { B } from '../src/view/figure.ts';
import { toScene, type P3 } from '../src/view/space.ts';
import { EARLIER, LASTS, LATER, momentOf, muchOf, rootOf, startOf, takeFor, type Asked } from '../src/view/take.ts';
import { TAKES } from '../src/view/takes.ts';
import { Troupe, standsAt } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const angle = (a: readonly number[], b: readonly number[]): number => Math.acos(Math.min(1, a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!));
const asked = (kind: Asked['kind'], y: number, more: Partial<Asked> = {}): Asked => ({ kind, y, net: 5, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, luck: 0.3, ...more });

describe('a take', () => {
  test('is one whole stroke of a body that could be real', () => {
    expect(TAKES.length).toBeGreaterThan(100);
    for (const take of TAKES) {
      const at = momentOf(take, 0);
      expect(Math.hypot(at.root.x, at.root.z), `${take.n}`).toBeLessThan(0.01);
      let last = momentOf(take, -0.95);
      for (let u = -0.94; u <= 0.75; u += 0.01) {
        const now = momentOf(take, u);
        expect(now.hip, `${take.n} at ${u}`).toBeGreaterThan(0.5);
        expect(now.hip, `${take.n} at ${u}`).toBeLessThan(1.35);
        // Nothing turns or runs faster than people do: the racket of the hardest smash turns at some 75 radians a second for a moment, others at 30.
        expect(angle(now.racket, last.racket), `${take.n} at ${u}`).toBeLessThan(take.kind === 'kick' ? 0.8 : 0.62);
        expect(angle(now.upR, last.upR), `${take.n} at ${u}`).toBeLessThan(0.2);
        expect(Math.hypot(now.root.x - last.root.x, now.root.z - last.root.z), `${take.n} at ${u}`).toBeLessThan(0.065);
        last = now;
      }
    }
  });

  test('has feet that stand still, or are on their way', () => {
    for (const take of TAKES) {
      for (let u = -0.9; u <= 0.7; u += 0.01) {
        const [a, b] = [momentOf(take, u), momentOf(take, u + 0.01)];
        a.feet.forEach((foot, i) => {
          const next = b.feet[i]!;
          if (foot.k >= 0 || next.k >= 0) return;
          const moved = Math.hypot(next.x + b.root.x - foot.x - a.root.x, next.z + b.root.z - foot.z - a.root.z);
          expect(moved, `${take.n} at ${u}`).toBeLessThan(0.045);
          expect(foot.up, `${take.n} at ${u}`).toBeLessThan(0.11);
        });
      }
    }
  });

  test('is there for every stroke that was filmed, at the height of the ball, and for nothing else', () => {
    for (const [kind, heights] of Object.entries({ fh: [0.3, 1.1], bh: [0.3, 1], lob: [0.3, 0.9], bhlob: [0.3, 0.9], vol: [0.6, 1.5], bhvol: [0.6, 1.5], dig: [0.3, 1], bhdig: [0.3, 1], serve: [0.8, 0.8] })) {
      for (const y of heights) {
        const take = takeFor(asked(kind as Asked['kind'], y, { luck: 0.5 }));
        expect(take, `${kind} at ${y}`).toBeDefined();
        expect(Math.abs(TAKES[take!]!.at[1]! - y), `${kind} at ${y}`).toBeLessThan(0.6);
      }
    }
    for (const kind of ['bandeja', 'vibora', 'overhead', 'kick', 'rulo'] as const) expect(TAKES[takeFor(asked(kind, 2.6))!]!.at[1]).toBeGreaterThan(1.7);
    for (const kind of ['tweener', 'back', 'under'] as const) expect(takeFor(asked(kind, 0.6)), kind).toBeUndefined();
  });

  test('fits where somebody comes from, and is not the same one every time', () => {
    const many = Array.from({ length: 60 }, (_, i) => takeFor(asked('bandeja', 2.4, { luck: i / 60 })));
    expect(new Set(many).size).toBeGreaterThan(5);
    const back = [0.1, 0.3, 0.5, 0.7, 0.9].map((luck) => rootOf(TAKES[takeFor(asked('bandeja', 2.4, { from: { x: 0, z: 1.8 }, luck }))!]!, -EARLIER).z);
    const forward = [0.1, 0.3, 0.5, 0.7, 0.9].map((luck) => rootOf(TAKES[takeFor(asked('bandeja', 2.4, { from: { x: 0, z: -0.6 }, luck }))!]!, -EARLIER).z);
    expect(Math.min(...back)).toBeGreaterThan(Math.max(...forward));
    expect(LATER).toBeGreaterThan(0);
  });

  test('starts when the ball is on its way, and is whole at the hit', () => {
    for (const since of [0.3, 0.6, 1, 3]) {
      expect(muchOf(startOf(since), since)).toBe(0);
      expect(muchOf(0, since)).toBeCloseTo(1, 5);
      expect(muchOf(LASTS, since)).toBe(0);
      if (since > 0.4) expect(startOf(since)).toBeGreaterThanOrEqual(-since);
    }
  });
});

describe('a good player', () => {
  const films: Film[] = [];
  const troupe = new Troupe();
  beforeAll(() => {
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    for (let seed = 1; films.length < 24; seed++) {
      const s = new Session(newSave(setupFor(seed, 1), 0));
      while (!s.over && films.length < seed * 8) {
        s.skip();
        if (s.over) break;
        s.begin();
        while (stepOn(s));
        films.push(s.film!);
        s.finish();
      }
    }
  });
  const ballOf = (f: Film, t: number): P3 => {
    const [, x, y, z] = ballAt(f, t);
    return toScene(x, y, z);
  };
  const bone = (seat: number, b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(troupe.actors[seat]!.figure.bones[b]!.matrixWorld);
  const watch = (f: Film, from: number, to: number, each: (t: number) => void): void => {
    for (let t = from; t <= to; t += 1 / 60) {
      troupe.update(f, t, 1 / 60, ballOf(f, t));
      each(t);
    }
  };

  test('holds the ball in the free hand until it is dropped for the serve', () => {
    let seen = 0;
    for (const f of films) {
      const s = f.strokes[0]!;
      let was: P3 | null = null;
      watch(f, s.at - 0.9, s.at, (t) => {
        const ball = troupe.held(f, t, ballOf(f, t));
        const hand = bone(s.hitter, f.left[s.hitter] ? B.handR : B.handL);
        if (s.at - t > 0.7) expect(hand.distanceTo(new THREE.Vector3(ball.x, ball.y, ball.z))).toBeLessThan(0.14);
        if (was) expect(Math.hypot(ball.x - was.x, ball.y - was.y, ball.z - was.z) * 60).toBeLessThan(9);
        was = ball;
        seen++;
      });
      // At the hit it is the ball of the engine.
      const at = ballOf(f, s.at);
      expect(troupe.held(f, s.at, at)).toEqual(at);
    }
    expect(seen).toBeGreaterThan(500);
  });

  test('comes down in a split step after the other pair hits, wider than before', () => {
    const [high, low, narrow, wide]: number[][] = [[], [], [], []];
    for (const f of films) {
      f.strokes.forEach((s, i) => {
        const next = f.strokes[i + 1];
        if (!next || next.at - s.at < 0.9 || s.shot === 'serve') return;
        const seat = [0, 1, 2, 3].find((k) => teamOf(k) !== teamOf(s.hitter) && k !== next.hitter)!;
        const spot = { x: 0, y: 0, vx: 0, vy: 0 };
        if ([-0.6, -0.4, -0.2, 0, 0.2, 0.34].some((u) => { const p = place(f, seat, s.at + u, spot); return Math.hypot(p.vx, p.vy) > 0.8; })) return;
        if (f.strokes.some((x) => x.hitter === seat && Math.abs(x.at - s.at) < 1.6)) return;
        const hips = (): number => (bone(seat, B.thighL).y + bone(seat, B.thighR).y) / 2;
        const apart = (): number => { const [l, r] = [bone(seat, B.footL), bone(seat, B.footR)]; return Math.hypot(l.x - r.x, l.z - r.z); };
        watch(f, s.at - 0.7, s.at + 0.36, (t) => {
          const u = t - s.at;
          if (Math.abs(u + 0.4) < 1 / 120) { high!.push(hips()); narrow!.push(apart()); }
          if (Math.abs(u - 0.34) < 1 / 120) { low!.push(hips()); wide!.push(apart()); }
        });
      });
    }
    const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
    expect(low!.length).toBeGreaterThan(10);
    expect(mean(high!) - mean(low!)).toBeGreaterThan(0.03);
    // The one in the middle: somebody who has only just stopped running still has their feet far apart.
    const wider = wide!.map((w, i) => w - narrow![i]!).sort((a, b) => a - b);
    expect(wider[Math.floor(wider.length / 2)]).toBeGreaterThan(0.02);
  });

  test('is where a camera was told it would be at the hit', () => {
    let seen = 0;
    for (const f of films.slice(0, 12)) {
      for (const s of f.strokes) {
        if (s.trick) continue;
        const told = standsAt(f, s.hitter, s.at);
        watch(f, s.at - 0.5, s.at, () => {});
        const { x, z } = troupe.steps()[s.hitter]!;
        expect(Math.hypot(x - told.x, z - told.z)).toBeLessThan(0.12);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(40);
  });
});
