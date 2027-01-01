/** A ball that goes by goes past a body, not through it: on its way to the glass, back from it, and between the legs. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, ballOn, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Aways, DRAWN, asideAt, asidesFor, givesWay, roomAt, standsFor, straddles, type Parts } from '../src/view/dodge.ts';
import { B, type Figure } from '../src/view/figure.ts';
import type { P3 } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

/** Points of whole matches, one match after the other. */
function* films(rating: number, leftHanded: boolean): Generator<Film> {
  for (let seed = 1; ; seed++) {
    const setup = setupFor(seed, rating);
    // Somebody who plays with the left hand takes the ball on the other side, so the match has to be played like that too.
    setup.pairs.forEach((pair) => pair.players.forEach((p) => { p.leftHanded = leftHanded; }));
    const s = new Session(newSave(setup, 0));
    for (;;) {
      for (const p of s.skip()) yield p.film;
      if (s.over) break;
      s.begin();
      while (stepOn(s));
      yield s.film!;
      s.finish();
    }
  }
}

/** From bone to bone, and how thick somebody is there, in metres. */
const BODY: readonly [number, number, number][] = [
  [B.neck, B.head, 0.09], [B.pelvis, B.spine, 0.14], [B.spine, B.neck, 0.14],
  [B.armAL, B.foreAL, 0.05], [B.armAR, B.foreAR, 0.05], [B.foreAL, B.handL, 0.04], [B.foreAR, B.handR, 0.04],
  [B.thighL, B.shinL, 0.08], [B.thighR, B.shinR, 0.08], [B.shinL, B.footL, 0.055], [B.shinR, B.footR, 0.055],
];
const line = new THREE.Line3();
const near = new THREE.Vector3();
/** How far the ball is from the skin of a body, less than 0 when it touches it. */
function free({ bones }: Figure, ball: THREE.Vector3): number {
  let least = Infinity;
  for (const [a, b, thick] of BODY) {
    line.start.setFromMatrixPosition(bones[a]!.matrixWorld);
    line.end.setFromMatrixPosition(bones[b]!.matrixWorld);
    least = Math.min(least, line.closestPointToPoint(ball, true, near).distanceTo(ball) - thick - DRAWN);
  }
  return least;
}

/** How many balls that somebody takes after the glass are looked at. */
const MANY = 120;
/** The ball is drawn 2.9 cm larger all around than a real one: one that goes in less deep than this only grazes them. */
const GRAZES = 0.025;
/** Of each of them, how far it stays from the body of whoever takes it, from when it is hit until just before they do. */
function watched(level: number, left: boolean): number[] {
  const troupe = new Troupe();
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [left, left, left, left], () => ({ group: new THREE.Group(), leave: () => {} }));
  const out: number[] = [];
  for (const film of films(level, left)) {
    if (out.length >= MANY) break;
    film.strokes.forEach((s, i) => {
      const before = film.strokes[i - 1];
      if (!before || !(s.contact.walls > 0) || out.length >= MANY) return;
      let least = Infinity;
      const ball = new THREE.Vector3();
      for (let t = before.at - 0.3; t <= s.at - 0.02; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        if (t < before.at + 0.1) continue;
        // It flies up to half a metre in one picture.
        for (const u of [-1 / 180, 0, 1 / 180]) {
          const [, bx, by, bz] = ballOn(before.path, t + u - before.at);
          least = Math.min(least, free(troupe.actors[s.hitter]!.figure, ball.set(bx, bz, -by)));
        }
      }
      out.push(least);
    });
  }
  return out;
}

describe.each([['the right hand', false], ['the left hand', true]])('whoever lets a ball go to the glass and plays with %s', (_, left) => {
  test('is not in its way', () => {
    const all = watched(1, left);
    // It was 7 of 45, and 8 of 45 for left-handers. In 480 of them it is 2 to 4 in 100 now.
    expect(all.filter((d) => d < -GRAZES).length / all.length).toBeLessThan(0.09);
  });
});

/** How many points are looked at for a ball that is still on its way when they are over. */
const OVER = 300;
test('a ball that flies on after the point goes past everybody too', () => {
  const troupe = new Troupe();
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, false, false], () => ({ group: new THREE.Group(), leave: () => {} }));
  const ball = new THREE.Vector3();
  let points = 0;
  let through = 0;
  for (const film of films(0, false)) {
    if (points++ >= OVER) break;
    const last = film.strokes.at(-1)!;
    let least = Infinity;
    for (let t = last.at - 0.3; t < film.over!.at + 2; t += 1 / 60) {
      const [, x, y, z] = ballAt(film, t);
      troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
      if (t < last.at + 0.5) continue;
      for (const u of [-1 / 180, 0, 1 / 180]) {
        const [, bx, by, bz] = ballAt(film, t + u);
        // On the floor it may roll against a shoe.
        if (bz < 0.3) continue;
        ball.set(bx, bz, -by);
        for (const { figure, cue } of troupe.actors) if (Math.hypot(cue.x - bx, cue.z + by) < 1.3) least = Math.min(least, free(figure, ball));
      }
    }
    if (least < -GRAZES) through++;
  }
  // It was 5 in 150: a smash that comes back over the net to whoever hit it, and balls that bounce on through somebody's back. Now it is 9 in 2,700, mostly a lob that flies out, and up to 3 of those can come close together.
  expect(through).toBeLessThan(5);
});

/** A ball that flies along z at this height, right through somebody who stands at 0, `aside` metres from their middle. It is there after a second. */
const flies = (y: number, aside = 0) => (u: number): P3 => ({ x: aside, y, z: (u - 1) * 12 });
const still = (): { x: number; z: number } => ({ x: 0, z: 0 });

describe('a ball on its way to the glass', () => {
  test('makes them step aside a little, and back', () => {
    for (const aside of [0, 0.1, -0.25]) {
      const [a, ...more] = asidesFor({ ball: flies(1.1, aside), body: still, end: 2, hit: 3, may: true });
      expect(more).toEqual([]);
      expect(Math.abs(aside - a!.x)).toBeGreaterThan(roomAt(1.1) - 0.08);
      expect(Math.hypot(a!.x, a!.z)).toBeLessThan(0.5);
      expect(asideAt(a!, a!.t)).toBe(1);
      expect([a!.from, a!.to].map((t) => asideAt(a!, t))).toEqual([0, 0]);
    }
  });

  test('leaves them where they are when it goes past or over them', () => {
    expect(asidesFor({ ball: flies(1.1, 0.6), body: still, end: 2, hit: 3, may: true })).toEqual([]);
    expect(asidesFor({ ball: flies(2.3), body: still, end: 2, hit: 3, may: true })).toEqual([]);
  });

  test('goes between their legs when it is low, with a foot on each side of it', () => {
    const [a] = asidesFor({ ball: flies(0.3, 0.2), body: still, end: 2, hit: 3, may: true });
    expect(a!.legs).not.toBeNull();
    // The body comes above it.
    expect(a!.x).toBeCloseTo(0.2, 2);
    const feet = straddles(a!.legs!, 0, 1, 0, { x: 1, z: 0 })!;
    expect(feet.map((f) => f.k)).toEqual([-1, -1]);
    expect(feet[0].x - 0.2).toBeGreaterThan(0.3);
    expect(feet[1].x - 0.2).toBeLessThan(-0.3);
    expect(asidesFor({ ball: flies(0.3, 0.2), body: still, end: 2, hit: 3, may: false })[0]!.legs).toBeNull();
    expect(asidesFor({ ball: flies(0.8, 0.2), body: still, end: 2, hit: 3, may: true })[0]!.legs).toBeNull();
    // Not for somebody who comes running, also when they have stopped by then.
    const runs = (u: number): { x: number; z: number } => ({ x: Math.min(0, (u - 0.75) * 3), z: 0 });
    expect(asidesFor({ ball: flies(0.3, 0.2), body: runs, end: 2, hit: 3, may: true })[0]!.legs).toBeNull();
  });
});

describe('a ball that comes back from the glass', () => {
  /** Half a second before the hit it is behind them, and they hit it straight in front. */
  const ball = (left: number): P3 => ({ x: 0, y: 1, z: 0.6 - left * 8 });
  /** They stand 0.6 m from it, turned around it, and further away if they want to. */
  const body = ({ yaw, far }: { yaw: number; far: number }): { x: number; z: number } => ({ x: -(0.6 + far) * Math.sin(yaw), z: 0.6 - (0.6 + far) * Math.cos(yaw) });

  test('makes them stand beside its way, as little turned as that takes', () => {
    const stands = standsFor(ball, body, 1);
    expect(Math.abs(body(stands).x)).toBeGreaterThan(roomAt(1) - 0.06);
    expect(Math.abs(stands.yaw)).toBeLessThan(1);
    const past = standsFor((left) => ({ ...ball(left), x: 0.6 }), () => ({ x: 0, z: 0 }), 1);
    expect(past).toEqual({ yaw: 0, far: 0 });
  });
});

describe('arms and the back', () => {
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const parts: Parts = {
    r: [V(-0.2, 1.4, 0), V(-0.25, 1.15, 0.05), V(-0.1, 1.05, 0.25)], l: [V(0.2, 1.4, 0), V(0.25, 1.15, 0.05), V(0.05, 1.05, 0.3)],
    racket: { at: V(0, 1.2, 0.45), face: V(0, 0, 1) }, back: [V(0, 1, 0), V(0, 1.5, 0), V(0, 1.75, 0)],
  };
  /** Across in front of them, from the left to the right. */
  const across = (y: number, z: number): THREE.Vector3[] => [-0.15, 0, 0.15].map((x) => V(-x, y, z));

  test('go out of the way of a ball, just far enough', () => {
    const { l, trunk, r } = givesWay(parts, across(1.05, 0.28), 1, 1);
    expect(Math.min(...l)).toBeGreaterThan(0.05);
    expect(Math.min(...l)).toBeLessThan(0.2);
    expect(Math.min(...r)).toBeGreaterThan(0);
    expect(trunk).toEqual([0, 0, 0, 0]);
    expect(Math.max(...givesWay(parts, across(1.2, 0.15), 1, 1).trunk)).toBeGreaterThan(0.03);
    expect(givesWay(parts, across(1.05, 0.9), 1, 1)).toEqual({ r: [0, 0, 0, 0], l: [0, 0, 0, 0], trunk: [0, 0, 0, 0] });
  });

  test('do that bit by bit, one way for all of it, and come back', () => {
    const EVERY = 0.025;
    const aways = new Aways();
    const none = [0, 0, 0, 0];
    // At first up is easier, and then down: they don't go back through the ball.
    for (let n = 38; n <= 42; n++) aways.add(n, { r: n < 40 ? [0.1, 0.2, 0.3, 0.3] : [0.3, 0.12, 0.3, 0.3], l: none, trunk: none }, 0);
    const at: number[] = [];
    const fly = V(0, 0, 1);
    for (let t = 0.7; t < 1.4; t += 1 / 60) {
      aways.goOn(t, 1 / 60, EVERY);
      expect(aways.of('l', t, EVERY, fly, V(0, 0, 0)).length()).toBe(0);
      at.push(aways.of('r', t, EVERY, fly, V(0, 0, 0)).y);
    }
    expect(at[0]).toBeCloseTo(0, 5);
    expect(at.at(-1)).toBeCloseTo(0, 5);
    expect(Math.min(...at)).toBeLessThan(-0.18);
    expect(Math.max(...at)).toBeLessThan(0.01);
    at.forEach((y, i) => expect(Math.abs(y - (at[i - 1] ?? 0))).toBeLessThan(0.07));
  });

  test('stay on the same side of it when it turns around at the glass', () => {
    const passes = [V(0.1, 1.3, -0.15), V(0.1, 1.3, 0), V(0.1, 1.3, 0.15)];
    const [there, back] = [givesWay(parts, passes, 1, 1, false), givesWay(parts, [...passes].reverse(), 1, 1, true)];
    there.trunk.forEach((much, i) => expect(back.trunk[i]).toBeCloseTo(much, 5));
    const aways = new Aways();
    for (let n = 38; n <= 42; n++) aways.add(n, there, 0);
    let was = V(0, 0, 0);
    let most = 0;
    for (let t = 0.7; t < 1.4; t += 1 / 60) {
      aways.flies.set(0, 0, t < 1 ? 1 : -1);
      aways.goOn(t, 1 / 60, 0.025);
      const now = aways.of('trunk', t, 0.025, aways.flies, V(0, 0, 0));
      expect(now.distanceTo(was)).toBeLessThan(0.05);
      most = Math.max(most, now.length());
      was = now;
    }
    expect(most).toBeGreaterThan(0.05);
  });
});
