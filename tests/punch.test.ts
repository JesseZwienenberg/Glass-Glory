/** A hard volley looks hard, a soft one soft, and a block is quiet. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film, type Stroke } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { B } from '../src/view/figure.ts';
import { swingOf, type Cue, type SwingKind } from '../src/view/motion.ts';
import { poseFigure } from '../src/view/pose.ts';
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
      // In 16 matches it is 0.41 to 0.45, and in 8 of them it can be 0.36.
      expect(mean(hard.map((h) => h.back))).toBeGreaterThan(0.33);
      // A soft volley on a slow ball asks a bit more of the racket than one on a fast ball, and which of them there are depends on the points: over 32 matches it is 0.53 to 0.59 of a hard one.
      expect(mean(soft.map((h) => h.into))).toBeLessThan(0.65 * mean(hard.map((h) => h.into)));
      // Over 24 matches it was 0.72, but with 14 of them it went from 0.5 to 1.1. Over 10 matches it is 0.91 since `Rules.Steps`, and here 1.4: more of the soft ones are on a slow ball. Over 16 matches it is 1.15.
      expect(mean(soft.map((h) => h.back))).toBeLessThan(1.6 * mean(hard.map((h) => h.back)));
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

  test('chops a ball with a lot of slice from above, also when it is high or when there is hardly time for it', () => {
    const cut = strokes.filter(({ s }) => ['vol', 'bhvol'].includes(swingOf(s.shot, s.contact, s.trick)) && s.top < -170 && Math.abs(s.contact.y) > 1.5);
    const high = cut.filter(({ s }) => s.contact.z > 1.75).slice(0, 20).map(({ f, s }) => hit(f, s, false));
    expect(high.length).toBeGreaterThan(5);
    // It was 7 centimetres, and then a racket can only push. Nobody jumps for these any more: they stretch their legs towards the ball, and the racket rises with them.
    expect(mean(high.map((h) => h.above))).toBeGreaterThan(0.15);
    expect(mean(high.map((h) => h.down))).toBeGreaterThan(4.5);
    // The same volleys as a reflex: the picture shows a block then. Whoever takes one at full stretch only reaches for it.
    const quick = cut.filter(({ s }) => s.contact.z > 1 && !s.contact.lunge).slice(0, 60).map(({ f, s }) => {
      const reflex: Stroke = { ...s, contact: Object.assign(Object.create(Object.getPrototypeOf(s.contact) as object) as Stroke['contact'], s.contact, { reflex: 1 }) };
      return hit({ ...f, strokes: f.strokes.map((q) => (q === s ? reflex : q)) }, reflex, false);
    });
    expect(quick.every((h) => h.kind === 'block' || h.kind === 'bhblock')).toBe(true);
    expect(quick.length).toBeGreaterThan(40);
    // Over 32 matches it is 3.6, and it was 0.1 when a block was only held out.
    expect(mean(quick.map((h) => h.down))).toBeGreaterThan(3.3);
  });

  test('moves both hands smoothly in a chop: neither changes its speed from one picture to the next', () => {
    const cut = strokes.filter(({ s }) => ['vol', 'bhvol'].includes(swingOf(s.shot, s.contact, s.trick)) && s.top < -170 && s.contact.z > 0.8 && Math.abs(s.contact.y) > 1.5).slice(0, 50);
    const most = cut.map(({ f, s }) => {
      const { figure: { bones } } = troupe.actors[s.hitter]!;
      const was = [B.racket, B.handL].map(() => ({ at: new THREE.Vector3(), v: new THREE.Vector3() }));
      const worst = [0, 0];
      for (let n = -54; n <= 24; n++) {
        const [, x, y, z] = ballAt(f, s.at + n / 60);
        troupe.update(f, s.at + n / 60, 1 / 60, { x, y: z, z: -y });
        // In somebody with the racket in the left hand the other one is free.
        [B.racket, f.left[s.hitter] ? B.handR : B.handL].forEach((b, i) => {
          const at = new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld);
          const v = at.clone().sub(was[i]!.at).multiplyScalar(60);
          if (n > -20) worst[i] = Math.max(worst[i]!, v.distanceTo(was[i]!.v));
          Object.assign(was[i]!, { at, v });
        });
      }
      return worst;
    });
    // In metres per second. The free hand was at 10.6 and the one with the racket at 14.6 for a high ball: at the hit they stood still or turned around.
    expect(mean(most.map((m) => m[1]!))).toBeLessThan(4.5);
    expect(mean(most.map((m) => m[0]!))).toBeLessThan(6.5);
  });

  test('stops the racket before the net when somebody volleys from right behind it', () => {
    for (const seat of [0, 1, 2, 3]) for (const kind of ['vol', 'bhvol'] as const) for (const from of [0.35, 0.6]) {
      const { figure, puppet } = troupe.actors[seat]!;
      /** The ball is beside them, so the body is as close to the net as that is. */
      const beside = (seat < 2 ? 1 : -1) * (kind === 'vol' ? -0.5 : 0.5) * (puppet.left ? -1 : 1);
      const own = seat < 2 ? 1 : -1;
      const swing = { t: 1, kind, at: { x: 0, y: 0.65, z: own * from }, pace: 9, to: { x: 0, z: -own * 10 }, since: 1 };
      let [most, jump, was] = [0, 0, NaN];
      for (let n = 0; n <= 110; n++) {
        const t = n / 60;
        const cue: Cue = {
          t, x: beside, z: own * (from + 0.1), vx: 0, vz: 0, swings: [swing], skill: 1, splits: [], mood: 0, endAt: Infinity, ball: { x: 0, y: 1, z: own * from - 9 * own * Math.abs(1 - t) }, keen: true,
          them: { x: 0, z: -own * 7 }, relaxed: false,
        };
        puppet.advance(cue, n ? 1 / 60 : 0, 1 / 60);
        poseFigure(figure, puppet, cue);
        const racket = figure.bones[B.racket]!.matrixWorld;
        const over = [0, 1, 1.5].map((u) => new THREE.Vector3(0, u * figure.dims.sweet, 0).applyMatrix4(racket)).map(({ y, z }) => (y < 0.88 ? -z * own : -9));
        if (n > 60) most = Math.max(most, ...over);
        const hand = new THREE.Vector3().setFromMatrixPosition(racket).z;
        if (n > 66) jump = Math.max(jump, Math.abs(hand - was));
        was = hand;
      }
      // It went through it by 15 to 20 centimetres here, and by up to half a metre in a match. And it stops, but it isn't thrown back.
      expect(most, `${seat} ${kind} ${from}`).toBeLessThan(0.05);
      expect(jump, `${seat} ${kind} ${from}`).toBeLessThan(0.1);
    }
  });

  test('ends a volley right at the net early: the racket comes up again, and the arm is not pushed back through the body', () => {
    // There are hardly any of them, so these are from 24 more matches.
    const close = Array.from({ length: 24 }, (_, i) => films(20 + i, 0, 40)).flat().flatMap((f) => f.strokes.map((s) => ({ f, s })))
      .filter(({ s }) => ['vol', 'bhvol', 'block', 'bhblock'].includes(swingOf(s.shot, s.contact, s.trick)) && !s.contact.lunge && Math.abs(s.contact.y) < 0.9 && s.contact.z < 1.5);
    expect(close.length).toBeGreaterThan(20);
    const [trunk, on, at] = [new THREE.Line3(), new THREE.Vector3(), new THREE.Vector3()];
    const seen = close.map(({ f, s }) => {
      const { figure: { bones, dims } } = troupe.actors[s.hitter]!;
      const where = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld);
      const [hand, elbow] = f.left[s.hitter] ? [B.handL, B.foreAL] : [B.handR, B.foreAR];
      /** How close the arm comes to the middle of the body after the ball, how high the racket is a third of a second after it, and how suddenly the hand moves when it goes over into how they stand ready. */
      let [room, up, jump, was, went] = [9, 0, 0, where(hand), 0];
      for (let n = -30; n <= 54; n++) {
        const [, x, y, z] = ballAt(f, s.at + n / 60);
        troupe.update(f, s.at + n / 60, 1 / 60, { x, y: z, z: -y });
        const [h, e, hips, chest] = [where(hand), where(elbow), where(B.pelvis), where(B.chest)];
        trunk.set(hips.lerp(chest, 0.2), chest);
        if (n > 2) for (const k of [0.2, 0.5, 0.9]) room = Math.min(room, trunk.closestPointToPoint(at.lerpVectors(e, h, k), true, on).distanceTo(at));
        const goes = h.distanceTo(was);
        if (n > 24) jump = Math.max(jump, Math.abs(goes - went));
        [was, went] = [h, goes];
        if (n === 20) up = new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld).y;
      }
      return { room, up, jump };
    });
    const part = (bad: (k: (typeof seen)[number]) => boolean): number => seen.filter(bad).length / seen.length;
    // It was 6 in 38, and now it is the one with the ball 33 centimetres from the net.
    expect(part(({ room }) => room < 0.07)).toBeLessThan(0.1);
    // Of half of them it was still below the tape by then. It is 1.08 to 1.35 metres now.
    expect(part(({ up }) => up < 0.95)).toBeLessThan(0.05);
    expect(part(({ jump }) => jump > 0.05)).toBeLessThan(0.05);
  }, 120_000);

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
