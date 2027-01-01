import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { teamOf } from '../src/sim/court.ts';
import { B } from '../src/view/figure.ts';
import { clapAt, fiveOf } from '../src/view/five.ts';
import { toScene } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

/** What the arm of one of the two does at a moment, in metres and degrees. */
interface Arm { palm: THREE.Vector3; shoulder: number; elbow: number; wrist: number; pace: number }

describe('a high five', () => {
  const films: Film[] = [];
  const session = new Session(newSave(setupFor(8, 1), 0));
  const given = (f: Film): boolean => teamOf(f.strokes.at(-1)!.hitter) !== f.over!.winner;
  // Enough of both kinds: most points end with a ball that goes wrong, or with one that nobody gets to.
  while ((films.length < 14 || films.filter(given).length < 3 || films.filter((f) => !given(f)).length < 3) && !session.over) {
    session.begin();
    while (stepOn(session));
    session.settle();
    const film = session.film;
    // At level 1 only one point in eight ends with a miss since `Rules.Surer`: no more than 11 of the others while it waits for those.
    if (film && (given(film) || films.filter((f) => !given(f)).length < 11)) films.push(film);
    session.finish();
  }

  /** Plays the high five of these films for people who are this tall and hold their racket on that side, and looks at both of them. */
  const watch = (some: readonly Film[], heights: readonly number[], lefts: readonly boolean[], see: (u: number, arms: readonly [Arm, Arm], apart: number, f: Film) => void): void => {
    const troupe = new Troupe();
    troupe.cast(heights.map((height, i) => ({ ...dress('abcd'[i]!, bodyOf('abcd'[i]!), i < 2), height })), [...lefts], () => ({ group: new THREE.Group(), leave: () => {} }));
    const at = new THREE.Vector3();
    for (const film of some) {
      const f = { ...film, left: [...lefts] };
      const five = fiveOf(f)!;
      for (let k = -90; k <= 36; k++) {
        const t = five.at + k / 60;
        const [, x, y, z] = ballAt(f, t);
        troupe.update(f, t, 1 / 60, toScene(x, y, z));
        if (k < -36) continue;
        const pair = [0, 1].map((i) => troupe.actors[f.over!.winner * 2 + i]!);
        const arms = pair.map(({ figure: { bones, dims }, puppet, cue }): Arm => {
          const bone = (l: number, r: number): THREE.Matrix4 => bones[puppet.left ? r : l]!.matrixWorld;
          const shoulder = at.setFromMatrixPosition(bone(B.armAL, B.armAR)).y;
          const elbow = new THREE.Vector3().setFromMatrixPosition(bone(B.foreAL, B.foreAR));
          const wrist = new THREE.Vector3().setFromMatrixPosition(bone(B.handL, B.handR));
          const palm = new THREE.Vector3(0, -dims.palm, 0).applyMatrix4(bone(B.handL, B.handR));
          return { palm, shoulder, elbow: elbow.y, wrist: THREE.MathUtils.radToDeg(palm.clone().sub(wrist).angleTo(wrist.clone().sub(elbow))), pace: Math.hypot(cue.vx, cue.vz) };
        }) as [Arm, Arm];
        see(k / 60, arms, Math.hypot(pair[0]!.cue.x - pair[1]!.cue.x, pair[0]!.cue.z - pair[1]!.cue.z), f);
      }
    }
  };
  const near = (u: number, to: number): boolean => Math.abs(u - to) < 0.004;

  test('is one short slap: the hands meet, and come off each other at once', () => {
    let met = 0;
    const hangs: number[] = [];
    watch(films, [1.86, 1.78, 1.74, 1.83], [false, false, false, false], (u, [a, b], apart) => {
      const gap = a.palm.distanceTo(b.palm);
      if (near(u, -0.15)) expect(gap).toBeGreaterThan(0.3);
      if (near(u, 0)) {
        met++;
        expect(gap).toBeLessThan(0.1);
        // They still walk, and are an arm away from each other.
        for (const { pace } of [a, b]) expect(pace).toBeGreaterThan(0.2);
        expect(apart).toBeGreaterThan(0.85);
        expect(apart).toBeLessThan(1.2);
      }
      if (near(u, 0.2)) expect(gap).toBeGreaterThan(0.25);
      // By then the arms hang again.
      if (near(u, 0.4)) for (const { palm, shoulder } of [a, b]) hangs.push(shoulder - palm.y);
    });
    expect(met).toBe(films.length);
    // One in a hundred is a bit later with that, still with a bent elbow.
    hangs.sort((a, b) => a - b);
    expect(hangs[0]).toBeGreaterThan(0.2);
    expect(hangs[2]).toBeGreaterThan(0.35);
  });

  test('has a low elbow and a wrist that doesn\'t break, for everybody', () => {
    for (const [heights, lefts] of [[[1.86, 1.78, 1.74, 1.83], [false, false, false, false]], [[1.8, 1.8, 1.8, 1.8], [true, false, false, true]], [[1.8, 1.7, 1.7, 1.8], [true, true, true, true]]] as const) {
      const was: (THREE.Vector3 | null)[] = [null, null];
      watch(films.slice(0, 5), heights, lefts, (u, arms) => {
        arms.forEach(({ palm, shoulder, elbow, wrist }, i) => {
          if (Math.abs(u) < 0.25) {
            // Two pictures in 870 are a centimetre over 5.
            expect(elbow).toBeLessThan(shoulder + 0.08);
            expect(wrist).toBeLessThan(80);
          }
          // And no hand turns over in one picture.
          if (was[i] && u > -0.55) expect(palm.distanceTo(was[i]!) * 60).toBeLessThan(11);
          was[i] = palm;
        });
      });
    }
  });

  test('meets somebody small lower than somebody tall', () => {
    const high: number[][] = [[], []];
    [[1.95, 1.95, 1.95, 1.95], [1.95, 1.6, 1.6, 1.95]].forEach((heights, i) => watch(films.slice(0, 4), heights, [false, false, false, false], (u, [a, b]) => {
      if (!near(u, 0)) return;
      expect(a.palm.distanceTo(b.palm)).toBeLessThan(0.12);
      high[i]!.push(a.palm.y);
    }));
    high[0]!.forEach((y, i) => expect(y).toBeGreaterThan(high[1]![i]! + 0.1));
  });

  test('is in front of the face after a ball they won, and at the chest after a gift', () => {
    // After a ball off the tape that they say sorry for it is the short slap too: see `sorry.test.ts`.
    const [won, gifts] = [films.filter((f) => !given(f) && !fiveOf(f)!.sorry), films.filter(given)];
    expect(won.length).toBeGreaterThan(1);
    // Only one point in four ends with a miss since `Rules.Kept`.
    expect(gifts.length).toBeGreaterThan(0);
    expect(Math.min(...won.map((f) => fiveOf(f)!.rise))).toBeGreaterThan(Math.max(...gifts.map((f) => fiveOf(f)!.rise)) + 0.08);
    // Whoever hit it holds up a hand, and their partner slaps it.
    for (const f of won) expect(fiveOf(f)!.first).toBe(f.strokes.at(-1)!.hitter);
  });

  test('starts and ends with an arm that hangs', () => {
    for (const first of [true, false]) {
      expect(clapAt(-0.61, first).much).toBe(0);
      expect(clapAt(0, first)).toMatchObject({ much: 1, meets: 1, falls: 0 });
      expect(clapAt(0.6, first).much).toBe(0);
    }
    // One of them is there a little sooner.
    expect(clapAt(-0.4, true).much).toBeGreaterThan(clapAt(-0.4, false).much + 0.2);
  });

  test('keeps the rackets out of the own leg, and off the partner when they walk away from each other', () => {
    // The face of a racket, seen from the hand.
    const face = [0.16, 0.22, 0.28, 0.34, 0.4].flatMap((y) => [-0.12, -0.06, 0, 0.06, 0.12].map((x) => [x, y] as const));
    const [p, a, b] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const line = new THREE.Line3(a, b);
    const on = new THREE.Vector3();
    let [seen, inLeg, touched, times] = [0, 0, 0, 0];
    for (const lefts of [[false, false, false, false], [false, true, true, false]]) {
      const troupe = new Troupe();
      troupe.cast([0, 1, 2, 3].map((i) => dress('abcd'[i]!, bodyOf('abcd'[i]!), i < 2)), lefts, () => ({ group: new THREE.Group(), leave: () => {} }));
      for (const film of films.filter((f) => f.next && !f.next.change)) {
        const f = { ...film, left: lefts };
        const { at } = fiveOf(f)!;
        let hits = 0;
        for (let k = -90; k <= 80; k++) {
          const [, x, y, z] = ballAt(f, at + k / 60);
          troupe.update(f, at + k / 60, 1 / 60, toScene(x, y, z));
          if (k < -20) continue;
          const pair = [0, 1].map((i) => troupe.actors[f.over!.winner * 2 + i]!.figure);
          /** How deep the racket of `mine` is in something of `whose`, in metres. */
          const deep = (mine: number, whose: number, from: number, to: number, thick: number): number => {
            const { bones } = pair[whose]!;
            a.setFromMatrixPosition(bones[from]!.matrixWorld);
            b.setFromMatrixPosition(bones[to]!.matrixWorld);
            return Math.max(...face.map(([x, y]) => {
              p.set(x, y, 0).applyMatrix4(pair[mine]!.bones[B.racket]!.matrixWorld);
              return thick - line.closestPointToPoint(p, true, on).distanceTo(p);
            }));
          };
          for (const i of [0, 1]) {
            seen++;
            if (Math.max(deep(i, i, B.thighL, B.shinL, 0.07), deep(i, i, B.thighR, B.shinR, 0.07)) > 0.01) inLeg++;
            if (Math.max(deep(i, 1 - i, B.thighL, B.shinL, 0.07), deep(i, 1 - i, B.thighR, B.shinR, 0.07), deep(i, 1 - i, B.pelvis, B.chest, 0.11)) > 0.02) hits++;
          }
        }
        times++;
        if (hits > 0) touched++;
      }
    }
    // The racket hangs beside the leg, and not in it.
    expect(times).toBeGreaterThan(15);
    expect(inLeg / seen).toBeLessThan(0.01);
    expect(touched / times).toBeLessThan(0.08);
  });
});
