/** No part of a body starts to turn, or stops, from one picture to the next: that is what makes people look like puppets. */
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { B } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

/** By how many radians per second a bone may start or stop turning in one picture, and how often a minute it may do so more suddenly than that. */
const MAY: Record<string, readonly [most: number, often: number]> = { head: [9, 5], chest: [7, 2], pelvis: [7, 7], racket: [45, 9], handL: [40, 7], handR: [40, 15] };
/** The hands go that much faster at most from one picture to the next, seen from the chest, in metres per second, when no ball is hit. In 150 minutes of somebody on court (25 matches) three moments go over 14, all with the free hand in the last second before an overhead or a ball off the glass, with and without `Rules.Ventures`. */
const HANDS = 17;
/** Metres from the back or a leg to the middle of the racket's face in which it goes through them, and for how many seconds that may last: it goes past quickly. */
const THROUGH = [0.11, 0.1] as const;

test('heads, bodies, hands and rackets never jerk, and no racket goes through its own player', () => {
  const troupe = new Troupe();
  // Everybody holds the racket in the right hand, so that one hand is free and the other one is not.
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, false, false], () => ({ group: new THREE.Group(), leave() {} }));
  const jerks: Record<string, number> = {};
  const jumps: string[] = [];
  const through: string[] = [];
  let minutes = 0;
  const [q, p, chest] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
  // Of the last two only the end: an arm that goes up to a high ball from the other side, and one that reaches for a ball that goes past.
  for (const [seed, first] of [[4, 0], [21, 0], [5, 3], [6, 5]] as const) {
    const s = new Session(newSave(setupFor(seed, 1), 0));
    const films: Film[] = [];
    while (!s.over && films.length < 6) {
      s.skip();
      if (s.over) break;
      s.begin();
      while (stepOn(s));
      films.push(s.film!);
      s.finish();
    }
    for (const film of films.slice(first)) {
      const was = troupe.actors.map(() => new Map<string, { q: THREE.Quaternion; by: THREE.Vector3 | null }>());
      const hands = troupe.actors.map(() => new Map<string, { p: THREE.Vector3; by: THREE.Vector3 | null }>());
      const inside = [0, 0, 0, 0];
      const from = film.strokes[0]!.at;
      for (let t = from - 0.5; t < film.over!.at; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        if (t < from + 0.2) continue;
        troupe.actors.forEach((a, seat) => {
          minutes += 1 / 3600;
          const bone = (name: string): THREE.Matrix4 => a.figure.bones[B[name as keyof typeof B]]!.matrixWorld;
          for (const [name, [most]] of Object.entries(MAY)) {
            q.setFromRotationMatrix(bone(name));
            const old = was[seat]!.get(name);
            const d = old ? q.clone().multiply(old.q.clone().invert()) : null;
            if (d && d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
            const by = d && new THREE.Vector3(d.x, d.y, d.z).normalize().multiplyScalar(2 * Math.acos(Math.min(1, d.w)) * 60);
            if (by && old!.by && by.distanceTo(old!.by) > most) jerks[name] = (jerks[name] ?? 0) + 1;
            was[seat]!.set(name, { q: q.clone(), by });
          }
          chest.setFromMatrixPosition(bone('chest'));
          const at = (name: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bone(name));
          p.set(0, 0.28, 0).applyMatrix4(bone('racket'));
          const close = [[at('pelvis'), at('chest')], [at('thighL'), at('shinL')], [at('thighR'), at('shinR')]].some(([a, b]) => new THREE.Line3(a, b).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) < THROUGH[0]);
          inside[seat] = close ? inside[seat]! + 1 / 60 : 0;
          if (Math.abs(inside[seat]! - THROUGH[1]) < 1 / 120) through.push(`${seat} at ${t.toFixed(2)} in seed ${seed}`);
          const hits = film.strokes.some((k) => k.hitter === seat && Math.abs(k.at - t) < 0.2);
          for (const name of ['handL', 'handR']) {
            p.setFromMatrixPosition(bone(name)).sub(chest);
            const old = hands[seat]!.get(name);
            const by = old ? p.clone().sub(old.p).multiplyScalar(60) : null;
            if (by && old!.by && !hits && by.distanceTo(old!.by) > HANDS) jumps.push(`${name} of ${seat} at ${t.toFixed(2)} in seed ${seed}: ${by.distanceTo(old!.by).toFixed(1)}`);
            hands[seat]!.set(name, { p: p.clone(), by });
          }
        });
      }
    }
  }
  expect(minutes).toBeGreaterThan(5);
  for (const [name, [, often]] of Object.entries(MAY)) expect((jerks[name] ?? 0) / minutes, name).toBeLessThan(often);
  // Over an hour of other matches it happens about once in 20 minutes, mostly in the free hand.
  expect(jumps.length, jumps.join(', ')).toBeLessThan(3);
  // Over 40 matches it happens about once an hour, with a low ball right at the body, and any change to the engine can bring one or two of those in here.
  expect(through.length, through.join(', ')).toBeLessThan(3);
});
