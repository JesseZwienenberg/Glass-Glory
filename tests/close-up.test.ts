/** What you only see from close by: wrists, hands around the handle, feet, and where somebody outside the court looks. */
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { HALF_WIDTH } from '../src/sim/court.ts';
import { B } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import { films } from './helpers.ts';
import './on-disk.ts';

const DEG = 180 / Math.PI;
/** Plays a film and looks at every player in every picture, from half a second after the first stroke. */
function watch(troupe: Troupe, film: Film, from: number, until: number, look: (t: number, seat: number, at: (b: number) => THREE.Vector3, axis: (b: number, i: number) => THREE.Vector3) => void): void {
  for (let t = Math.max(0, from - 1.5); t < until; t += 1 / 60) {
    const [, x, y, z] = ballAt(film, t);
    troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
    if (t < from) continue;
    troupe.actors.forEach((a, seat) => {
      const bone = (b: number): THREE.Matrix4 => a.figure.bones[b]!.matrixWorld;
      look(t, seat, (b) => new THREE.Vector3().setFromMatrixPosition(bone(b)), (b, i) => new THREE.Vector3().setFromMatrixColumn(bone(b), i).normalize());
    });
  }
}
const cast = (left: [boolean, boolean, boolean, boolean]): Troupe => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), left, () => ({ group: new THREE.Group(), leave() {} }));
  return troupe;
};
const LEFT = [false, true, false, true] as const;

test('a racket stays in the same place in the hand, no wrist bends too far, and no foot goes through the other', () => {
  const troupe = cast([...LEFT]);
  let [pictures, held, bent, most, feet, points, rests, through] = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const film of films(0)) {
    if (film.strokes.length < 6) continue;
    if (++points > 12) break;
    watch(troupe, film, film.strokes[0]!.at + 0.3, film.strokes.at(-1)!.at + 0.3, (t, seat, at, axis) => {
      pictures++;
      const side = LEFT[seat] ? 'L' : 'R';
      const hand = axis(B[`hand${side}`], 1).negate();
      const grip = hand.angleTo(axis(B.racket, 1)) * DEG;
      if (grip < 45 || grip > 75) held++;
      // On the ball the racket is where the stroke wants it.
      if (film.strokes.every((s) => s.hitter !== seat || Math.abs(s.at - t) > 0.1)) {
        const wrist = hand.angleTo(at(B[`hand${side}`]).sub(at(B[`foreA${side}`]))) * DEG;
        most = Math.max(most, wrist);
        if (wrist > 62) bent++;
      }
      // The free hand lies against the face of the racket: its palm is never in it.
      const { puppet, figure: { dims } } = troupe.actors[seat]!;
      if ((puppet.last?.hold ?? 0) === 1 && Math.abs(puppet.behind) === 1) {
        rests++;
        const free = B[`hand${LEFT[seat] ? 'R' : 'L'}`];
        const palm = at(free).addScaledVector(axis(free, 1), -dims.palm);
        if (Math.abs(palm.sub(at(B.racket)).dot(axis(B.racket, 2))) < 0.025) through++;
      }
      const between = (u: number, v: number): number => at(B.footL).lerp(at(B.toeL), u).distanceTo(at(B.footR).lerp(at(B.toeR), v));
      if (Math.min(...[0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => between(u, v)))) < 0.06) feet++;
    });
  }
  expect(pictures).toBeGreaterThan(20000);
  // It was wrong in a quarter of the pictures, with wrists that bent 150 degrees.
  expect(held / pictures).toBeLessThan(0.001);
  // Further than that only within a tenth of a second from the ball: it was 99 in other points, mostly in a jump at the net.
  expect(most).toBeLessThan(74);
  expect(bent / pictures).toBeLessThan(0.003);
  expect(rests).toBeGreaterThan(3000);
  expect(through / rests).toBeLessThan(0.02);
  // It was 1.1%.
  expect(feet / pictures).toBeLessThan(0.008);
});

test('whoever plays a ball from outside the court has it in front of them and looks at it', () => {
  const troupe = cast([...LEFT]);
  const out: string[] = [];
  const pushes: number[] = [];
  let [hits, seen, n, faced, lowest, runs, backwards] = [0, 0, 0, 0, 9, 0, 0];
  for (const film of films(0)) {
    const s = film.strokes.find((q) => Math.abs(ballAt(film, q.at)[1]) > HALF_WIDTH + 0.5);
    if (!s) continue;
    if (++hits > 60) break;
    let best = 9;
    const went: THREE.Vector3[] = [];
    let was: THREE.Vector3 | null = null;
    watch(troupe, film, s.at - 1.2, s.at + 0.02, (t, seat, at, axis) => {
      if (seat !== s.hitter) return;
      if (t < s.at - 0.6) {
        const here = at(B.pelvis).setY(0);
        const goes = was ? here.clone().sub(was) : null;
        was = here;
        if (!goes || goes.length() * 60 < 3.5) return;
        runs++;
        if (axis(B.pelvis, 2).setY(0).angleTo(goes) * DEG > 110) backwards++;
        return;
      }
      const [, x, y, z] = ballAt(film, t);
      const ball = new THREE.Vector3(x, z, -y);
      n++;
      went.push(at(B.pelvis).setY(0));
      if (s.contact.z > 1.1) lowest = Math.min(lowest, at(B.pelvis).y / troupe.actors[seat]!.figure.dims.hipY);
      if (axis(B.head, 2).angleTo(ball.clone().sub(at(B.head))) * DEG < 60) seen++;
      if (axis(B.pelvis, 2).setY(0).angleTo(ball.clone().sub(at(B.pelvis)).setY(0)) * DEG < 90) faced++;
      if (Math.abs(t - s.at) < 0.02) best = axis(B.pelvis, 2).setY(0).normalize().dot(ball.sub(at(B.pelvis)).setY(0));
    });
    for (let i = 2; i < went.length; i++) pushes.push(went[i]!.clone().sub(went[i - 1]!).sub(went[i - 1]!.clone().sub(went[i - 2]!)).length() * 3600);
    // Right beside them is fine: 2 of 60 are 2 to 4 cm behind the middle of the hips.
    if (best < -0.06) out.push(`${s.shot} ${best.toFixed(2)}`);
  }
  expect(hits).toBeGreaterThan(60);
  expect(out).toEqual([]);
  // Nobody sits down for a ball at the chest: it was 0.61. Whoever brakes hard for it bends a little: 0.68 once in 80 of these, and 0.74 to 0.8 in the next lowest.
  expect(lowest).toBeGreaterThan(0.65);
  expect(lowest).toBeLessThan(1);
  // Whoever sprints out there runs on forwards until half a second before the hit, and only then turns to the ball (`TURNS` in `troupe.ts`). Until then they look
  // over their shoulder as far as a neck goes, and they turn with their face to it: 97 to 98 in 100 pictures in 60 of these, and 76 to 81 for the hips, counted 4 times.
  // It was 92 and 68 to 74 when they turned with their back to it.
  expect(seen / n).toBeGreaterThan(0.94);
  expect(faced / n).toBeGreaterThan(0.7);
  // Who is still sprinting more than that long before the hit does it forwards, also to a ball deep outside: 0 to 2 in 100 pictures in 20 of these.
  expect(runs).toBeGreaterThan(200);
  expect(backwards / runs).toBeLessThan(0.04);
  // And nothing pushes the body aside on the way: now and then it was 240 metres per second squared. In 60 of these the most is 87, which is 2 centimetres in a sprint, and then 70 and 63.
  expect(Math.max(...pushes)).toBeLessThan(100);
});
