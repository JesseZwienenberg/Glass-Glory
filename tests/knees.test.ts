/** At a low ball the arms and the racket come down beside the knees: a knee makes room for them, just before they are there. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { B } from '../src/view/figure.ts';
import { between, tooNear, turnsFor, type Bent, type Near } from '../src/view/knees.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** A right leg with a knee that is bent, to the front. */
const leg: Bent = [V(-0.1, 0.7, 0), V(-0.12, 0.45, 0.32), V(-0.12, 0.1, 0.05)];
/** That leg when its knee has turned so far around the line from the hip to the ankle. */
const turned = ([hip, knee, ankle]: Bent, by: number): Bent => [hip, knee.clone().sub(hip).applyAxisAngle(ankle.clone().sub(hip).normalize(), by).add(hip), ankle];
const off = ([hip, knee, ankle]: Bent, { from, to }: Near): number => Math.min(between(hip, knee, from, to), between(knee, ankle, from, to));

describe('the knees make room for the arms', () => {
  test('the distance between two lines', () => {
    expect(between(V(), V(1, 0, 0), V(0.5, 0.2, -1), V(0.5, 0.2, 1))).toBeCloseTo(0.2, 6);
    expect(between(V(), V(1, 0, 0), V(2, 0, 0), V(3, 1, 0))).toBeCloseTo(1, 6);
    expect(between(V(), V(1, 0, 0), V(0, 0.3, 0), V(1, 0.3, 0))).toBeCloseTo(0.3, 6);
    expect(between(V(1, 1, 1), V(1, 1, 1), V(0, 1, 1), V(0, 1, 1))).toBeCloseTo(1, 6);
  });

  test('no arm, no turn; and an arm right through a knee: it goes aside as far as it has to, in time and only once', () => {
    const away: Near = { from: V(-0.6, 0.8, 0), to: V(-0.6, 0.5, 0.2), room: 0.12 };
    expect(turnsFor(Array.from({ length: 6 }, () => tooNear(leg, [away])), 0, 1)).toEqual([0, 0, 0, 0, 0, 0]);
    const arm: Near = { from: V(-0.15, 0.75, 0.25), to: V(-0.15, 0.3, 0.3), room: 0.12 };
    expect(off(leg, arm)).toBeLessThan(0.04);
    const coming = [away, away, away, arm, arm, away, away, away].map((n) => tooNear(leg, [n]));
    const turns = turnsFor(coming, 0, 1);
    expect(off(turned(leg, turns[3]!), arm)).toBeGreaterThan(0.1);
    // On its way there before that, and back after it, and never to the other side.
    expect(Math.abs(turns[2]!)).toBeGreaterThan(0);
    expect(Math.abs(turns[2]!)).toBeLessThan(Math.abs(turns[3]!));
    expect(Math.abs(turns[7]!)).toBeLessThan(Math.abs(turns[4]!));
    expect(Math.min(...turns) * Math.max(...turns)).toBeCloseTo(0, 6);
  });

  test('in whole points: hardly ever an arm or a racket in the middle of a leg, and no knee jerks', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave() {} }));
    troupe.loose = false;
    const deep: string[] = [];
    let low = 0;
    let fastest = 0;
    const s = new Session(newSave(setupFor(22, 0), 0));
    for (let n = 0; n < 12 && !s.over; n++) {
      s.begin();
      while (stepOn(s));
      const film = s.film!;
      const near = film.strokes.map(() => 9);
      const were: (number[] | null)[] = [null, null, null, null];
      for (let t = 0; t < film.over!.at + 1; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        troupe.actors.forEach(({ figure: { bones }, puppet }, seat) => {
          const now = puppet.opens.map((o) => o.is);
          were[seat]?.forEach((is, i) => { fastest = Math.max(fastest, Math.abs(now[i]! - is) * 60); });
          were[seat] = now;
          const i = film.strokes.findIndex((q) => q.hitter === seat && q.contact.z < 0.8 && Math.abs(q.at - t) < 0.3);
          if (i < 0) return;
          const at = (b: number): THREE.Vector3 => V().setFromMatrixPosition(bones[b]!.matrixWorld);
          const face = V(0, 0.27, 0).applyMatrix4(bones[B.racket]!.matrixWorld);
          const hand = at(B.racket);
          for (const [a, b] of [[at(B.foreAL), at(B.handL)], [at(B.foreAR), at(B.handR)], [hand, face]] as const) {
            for (const [hip, knee, foot] of [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]] as const) near[i] = Math.min(near[i]!, between(at(hip), at(knee), a, b), between(at(knee), at(foot), a, b));
          }
        });
      }
      near.forEach((far, i) => {
        if (far === 9) return;
        low++;
        if (far < 0.04) deep.push(`point ${n}, stroke ${i + 1}: ${(100 * far).toFixed(1)} cm`);
      });
      s.finish();
    }
    console.log(`low balls ${low}, in a leg ${deep.length}, a knee turns ${fastest.toFixed(1)} rad/s at most`, deep.join('; '));
    expect(low).toBeGreaterThan(20);
    expect(deep.length / low).toBeLessThan(0.1);
    expect(fastest).toBeLessThan(10);
  });
});
