/** A hard volley looks hard, a soft one soft, and a block is quiet. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film, type Stroke } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { B } from '../src/view/figure.ts';
import { swingOf, type SwingKind } from '../src/view/motion.ts';
import { cutFor, hurried, hurryFor, paceFor, punches } from '../src/view/punch.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

function films(seed: number, rating: number, most: number): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setupFor(seed, rating), 0));
  while (!s.over && out.length < most) {
    out.push(...s.skip().map((p) => p.film));
    if (s.over) break;
    s.begin();
    while (stepOn(s));
    out.push(s.film!);
    s.finish();
  }
  return out;
}
const speedOf = ({ path: { keys: k } }: Stroke): number => Math.hypot(k[5]! - k[1]!, k[6]! - k[2]!, k[7]! - k[3]!) / (k[4]! - k[0]!) * 3.6;

const troupe = new Troupe();
troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));

interface Hit { kind: SwingKind; go: number; into: number; back: number; off: number; down: number; above: number; below: number; open: number }
/** How the racket of whoever hits `s` goes the way of the ball: `into` it in metres per second, and how far `back` it was before it. With `late` the stroke is only chosen a third of a second before the ball. */
function hit(f: Film, s: Stroke, late: boolean): Hit {
  const all = f.strokes;
  const { keys: k } = s.path;
  const way = new THREE.Vector3(k[5]! - k[1]!, 0, k[2]! - k[6]!).normalize();
  const { figure: { bones, dims } } = troupe.actors[s.hitter]!;
  const [step, at] = [1 / 60, (n: number): number => s.at + n / 60];
  const rows: number[] = [];
  const high: number[] = [];
  let off = 9;
  let open = 0;
  for (let n = -54; n <= 3; n++) {
    const known = !late || n > -20;
    f.strokes = known ? all : all.slice(0, all.indexOf(s));
    f.pending = known ? null : { hitter: s.hitter, contact: s.contact };
    const [, x, y, z] = ballAt(f, at(n));
    troupe.update(f, at(n), step, { x, y: z, z: -y });
    const sweet = new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld);
    rows.push(sweet.dot(way));
    high.push(sweet.y);
    if (n !== 0) continue;
    off = sweet.distanceTo(new THREE.Vector3(x, z, -y));
    const face = new THREE.Vector3(0, 0, 1).transformDirection(bones[B.racket]!.matrixWorld);
    open = Math.asin(face.y) * Math.sign(face.dot(way));
  }
  const ball = rows[54]!;
  return { kind: swingOf(s.shot, s.contact, s.trick), go: speedOf(s), into: (rows[57]! - rows[51]!) * 10, back: ball - Math.min(...rows.slice(30, 54)), off, down: (high[51]! - high[57]!) * 10, above: Math.max(...high.slice(40, 54)) - high[54]!, below: high[54]! - high[57]!, open };
}
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

describe('how hard a ball is hit', () => {
  const points = [3, 8, 4, 9, 10, 11, 12, 13].flatMap((seed) => films(seed, 0, 40));
  const strokes = points.flatMap((f) => f.strokes.map((s, i) => ({ f, s, since: i ? s.at - f.strokes[i - 1]!.at : 9 })));
  const pick = (kinds: readonly SwingKind[], from: number, to: number, most: number): typeof strokes =>
    strokes.filter(({ s }) => !s.trick && kinds.includes(swingOf(s.shot, s.contact, s.trick)) && speedOf(s) >= from && speedOf(s) < to).slice(0, most);

  test('shows in a volley: the racket goes back and through a hard ball, and hardly moves for a soft one', () => {
    for (const late of [false, true]) {
      const hard = pick(['vol', 'bhvol'], 80, 999, 60).map(({ f, s }) => hit(f, s, late));
      // A soft one with a lot of slice is chopped, and that asks for more of the racket: see the next test. Sixty of them come from four matches, and then the racket goes back 0.9 to 1.5 times as far as for a hard one. Over 32 matches it is 1.1.
      const soft = pick(['vol', 'bhvol'], 0, 45, 140).filter(({ s }) => s.top > -120).map(({ f, s }) => hit(f, s, late));
      expect(Math.min(hard.length, soft.length)).toBeGreaterThan(6);
      expect(mean(hard.map((h) => h.into))).toBeGreaterThan(5.5);
      // In 12 matches it is 0.46 to 0.49, and in 4 of them it went from 0.35 to 0.54.
      expect(mean(hard.map((h) => h.back))).toBeGreaterThan(0.38);
      // A soft volley on a slow ball asks a bit more of the racket than one on a fast ball, and which of them there are depends on the points: over 32 matches it is 0.53 to 0.59 of a hard one.
      expect(mean(soft.map((h) => h.into))).toBeLessThan(0.65 * mean(hard.map((h) => h.into)));
      // Over 24 matches it was 0.72, but with 14 of them it went from 0.5 to 1.1. Over 10 matches it is 0.91 since `Rules.Steps`, and here 1.1: more of the soft ones are on a slow ball.
      expect(mean(soft.map((h) => h.back))).toBeLessThan(1.4 * mean(hard.map((h) => h.back)));
      // And the ball is in the middle of the racket, however fast that goes.
      for (const h of [...hard, ...soft]) expect(h.off).toBeLessThan(0.02);
    }
  });

  test('chops a volley with a lot of slice: from well above the ball down through it, with the face open', () => {
    const volleys = strokes.filter(({ s }) => ['vol', 'bhvol'].includes(swingOf(s.shot, s.contact, s.trick)) && s.contact.z > 0.8 && Math.abs(s.contact.y) > 1.5);
    const cut = volleys.filter(({ s }) => s.top < -170).slice(0, 40);
    const flat = volleys.filter(({ s }) => s.top > -30).slice(0, 40);
    expect(Math.min(cut.length, flat.length)).toBeGreaterThan(15);
    for (const late of [false, true]) {
      const [a, b] = [cut, flat].map((l) => l.map(({ f, s }) => hit(f, s, late))) as [Hit[], Hit[]];
      // Professionals who chop come down at 6 to 8 metres per second. It was 2.4 when nothing looked at the slice, no more than without any.
      expect(mean(a.map((h) => h.down))).toBeGreaterThan(5);
      expect(mean(a.map((h) => h.down))).toBeGreaterThan(mean(b.map((h) => h.down)) + 2);
      expect(mean(a.map((h) => h.above))).toBeGreaterThan(0.22);
      expect(mean(a.map((h) => h.below))).toBeGreaterThan(0.25);
      expect(mean(a.map((h) => h.open))).toBeGreaterThan(mean(b.map((h) => h.open)));
      for (const h of a) expect(h.off).toBeLessThan(0.02);
    }
  });

  test('leaves a block as quiet as it was, whatever comes back off it', () => {
    const blocks = pick(['block'], 0, 999, 14).map(({ f, s }) => hit(f, s, false));
    expect(blocks.length).toBeGreaterThan(4);
    expect(mean(blocks.map((h) => h.into))).toBeLessThan(1.5);
  });

  test('makes the arm of a drive faster through the ball, and never moves it at the ball itself', () => {
    const [hard, soft] = [pick(['fh', 'bh'], 80, 999, 30), pick(['fh', 'bh'], 0, 55, 30)].map((l) => mean(l.map(({ f, s }) => hit(f, s, false).into)));
    expect(hard!).toBeGreaterThan(soft! + 1.5);
    for (const times of [1, 1.5, 2.1]) {
      expect(hurried(0, times)).toBe(0);
      for (let u = -1; u < 1; u += 0.01) expect(hurried(u + 0.01, times), `${u}`).toBeGreaterThan(hurried(u, times) - 0.004);
    }
    expect([hurryFor(0), hurryFor(8)]).toEqual([1, 1]);
  });

  test('is worked out from both speeds: a ball that comes in fast needs less of the racket', () => {
    const stroke = (vx: number): Stroke => ({ contact: { vx, vy: 0, vz: 0 }, path: { keys: [0, 0, 0, 1, 0.1, 2.5, 0, 1] } }) as unknown as Stroke;
    expect(paceFor(stroke(0))).toBeCloseTo(18.5, 1);
    expect(paceFor(stroke(-20))).toBeCloseTo(13.3, 1);
    expect(paceFor(stroke(-90))).toBe(0);
    // And one with slice needs a racket that comes down, the more slice the faster.
    const sliced = (top: number): Stroke => ({ ...stroke(-14), top });
    expect(cutFor(sliced(0))).toBe(0);
    expect(cutFor(sliced(50))).toBe(0);
    expect(cutFor(sliced(-100))).toBeGreaterThan(2.5);
    expect(cutFor(sliced(-200))).toBeGreaterThan(cutFor(sliced(-100)) + 3);
    // Whatever a stroke is, it starts from nothing, and all of it is there at the ball.
    for (const since of [0.3, 0.5, 2]) expect([punches(-0.4, since), punches(0, since)]).toEqual([0, 1]);
  });
});
