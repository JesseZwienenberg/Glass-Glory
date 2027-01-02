/** Some low volleys are played with the knee at the back on the floor. */
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Kind } from '../src/sim/contact.ts';
import { B } from '../src/view/figure.ts';
import { kneelsIn } from '../src/view/take.ts';
import { TAKES } from '../src/view/takes.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

test('a knee goes down to the floor for some low volleys, without a jerk, and comes up again', () => {
  const troupe = new Troupe();
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
  let [low, down] = [0, 0];
  const lows: number[] = [];
  for (let seed = 1; seed < 12 && (down < 4 || low < 20); seed++) {
    const s = new Session(newSave(setupFor(seed, 0), 0));
    for (const { film } of s.skip()) {
      film.strokes.forEach((q) => {
        if (q.trick || q.contact.kind !== Kind.Volley || q.contact.lunge > 0 || q.contact.z > 0.4) return;
        const { figure: { bones }, puppet, cue } = troupe.actors[q.hitter]!;
        const at = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld);
        const [back, front] = puppet.left ? [B.shinR, B.shinL] : [B.shinL, B.shinR];
        let was: THREE.Vector3 | null = null;
        let [lowest, other, jerk, kneels] = [9, 9, 0, false];
        for (let k = -60; k <= 40; k++) {
          const t = q.at + k / 60;
          const [, x, y, z] = ballAt(film, t);
          troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
          const swing = cue.swings.find((w) => Math.abs(w.t - q.at) < 0.02);
          kneels ||= swing?.take !== undefined && kneelsIn(TAKES[swing.take]!, 0) > 0;
          const knee = at(back).sub(at(B.pelvis));
          if (was && k > -45) jerk = Math.max(jerk, knee.distanceTo(was));
          was = knee;
          if (k < -4 || k > 10) continue;
          lowest = Math.min(lowest, at(back).y);
          other = Math.min(other, at(front).y);
        }
        low++;
        if (!kneels) return;
        down++;
        expect(lowest, `${film.strokes.length} strokes, at ${q.at.toFixed(2)}`).toBeLessThan(0.19);
        lows.push(lowest);
        // Only that one: the other leg stands on its foot.
        expect(other).toBeGreaterThan(0.05);
        // Metres in a picture, seen from the hips.
        expect(jerk).toBeLessThan(0.18);
        expect(at(back).y).toBeGreaterThan(0.3);
      });
    }
  }
  console.log(`low volleys ${low}, on a knee ${down}`);
  expect(down).toBeGreaterThanOrEqual(4);
  // A knee is some six centimetres thick from its middle.
  expect(lows.reduce((a, b) => a + b, 0) / down).toBeLessThan(0.12);
  // Most of them are still played on two feet.
  expect(down / low).toBeLessThan(0.45);
});
