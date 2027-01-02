/** Strong volleys that tell (`Rules.Tapped`): the pair at the net steps in behind them, taps a weak ball out over the side, and every next one in a row is harder to get back. */
import * as THREE from 'three';
import { beforeAll, describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, newFilm, shoot } from '../src/match/film.ts';
import { lessonFor } from '../src/match/lessons.ts';
import { chancesOf, clampTarget, describeContact, dialsOn, easiestOf, plainTarget, whenOf, worthWaiting } from '../src/match/options.ts';
import { dangerOf, isSafe, startChoice, takenBy } from '../src/match/read.ts';
import { momentsOf } from '../src/match/replay.ts';
import { endingOf } from '../src/match/story.ts';
import { ARM, Contact, HANGS, Kind, SHORT_OF_NET, scrambled, spareFor } from '../src/sim/contact.ts';
import { contextOf, type PointContext } from '../src/sim/context.ts';
import { facing, netHeight, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { NET, lineDepth } from '../src/sim/formation.ts';
import { Match } from '../src/sim/match.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { CLOSES, Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { WORN, gauge, tapAim } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { B } from '../src/view/figure.ts';
import { swingOf } from '../src/view/motion.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const context = (rating: number): PointContext => {
  const p = (k: number) => makePlayer({ id: `t${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Every ball of `n` points out of matches, right before it is played. A pair at the net stands closer to it once they know how often the others lob. */
function balls(rating: number, n: number, see: (r: Rally, ch: Choice) => void, rules: Rules = NOW): void {
  const ch = newChoice();
  for (let [g, seed] = [0, 1]; g < n; seed++) {
    const m = new Match(setupFor(seed, rating));
    for (; !m.over && g < n; g++) {
      const r = m.startPoint({ ...m.plan(), rules });
      while (!r.over) {
        decide(r, ch);
        see(r, ch);
        r.play(ch);
      }
      m.finishPoint();
    }
  }
}
const tapOf = (r: Rally): Contact => r.contacts[Kind.Tap]!;
/** The tap as it stands ready for me. */
const tap = (r: Rally): Choice => {
  const [tx, ty] = plainTarget(r, Kind.Tap, 'tapout');
  return { ...newChoice(), contact: Kind.Tap, shot: 'tapout', tx, ty, px: NaN, py: NaN };
};

describe('a weak ball that hangs above the net', () => {
  const weak: Rally[] = [];
  beforeAll(() => {
    balls(0, 500, (r) => {
      if (tapOf(r).ok) weak.push(new Rally(r.ctx).copyFrom(r));
    });
  });

  test('is one to step in for: close behind the net, high, and with time to spare', () => {
    expect(weak.length).toBeGreaterThan(40);
    for (const r of weak) {
      const c = tapOf(r);
      const depth = -c.y * facing(teamOf(r.hitter));
      expect(depth).toBeGreaterThan(HANGS.nearest - 0.01);
      expect(depth).toBeLessThan(HANGS.far + 0.01);
      expect(c.z).toBeGreaterThan(HANGS.low - 0.01);
      expect(c.z).toBeLessThan(ARM.reach + 0.01);
      expect(c.slack).toBeGreaterThan(spareFor(r.ctx.seats[r.hitter]!.legs) - 0.01);
      expect(c.reflex).toBe(0);
      expect(c.walls).toBe(0);
    }
  });

  test('is tapped out over the side by the best, and that wins nearly every time', () => {
    let [won, out] = [0, 0];
    for (const r of weak) {
      const next = new Rally(r.ctx).copyFrom(r);
      const h = next.hitter;
      next.play(tap(next));
      expect(Math.abs(next.bodies[h]!.y)).toBeGreaterThan(SHORT_OF_NET - 0.01);
      if (next.over && next.reason === 'leftCourt') out++;
      while (!next.over) next.play(decide(next, newChoice()));
      if (next.winner === teamOf(h)) won++;
    }
    expect(won / weak.length).toBeGreaterThan(0.85);
    expect(out / weak.length).toBeGreaterThan(0.7);
  });

  test('is something for good players, and not from before there were rules for it', () => {
    const count = (rating: number, rules: Rules = NOW): number => {
      let n = 0;
      balls(rating, 600, (r, ch) => {
        if (ch.contact === Kind.Tap) n++;
        if (rules < Rules.Tapped) expect(tapOf(r).ok).toBe(false);
      }, rules);
      return n;
    };
    const [best, good, weaker] = [count(0), count(3), count(7)];
    expect(best).toBeGreaterThan(10);
    // The best have been sooner than that since they play as on television, but not as often as that first made them.
    expect(best).toBeGreaterThan(count(0, Rules.Lofts));
    expect(best).toBeLessThan(count(0, Rules.Televised));
    const [master, next, second, fourth] = [0, 1, 2, 4].map((rating) => context(rating).seats[0]!.legs.pounces);
    expect(master).toBeGreaterThan(0.9 * HANGS.choosy);
    expect(next).toBeGreaterThan(0.4 * HANGS.choosy);
    expect(second).toBeLessThan(0.25 * HANGS.choosy);
    expect(fourth).toBe(0);
    expect(good).toBeLessThan(best);
    expect(weaker).toBeLessThan(3);
    expect(count(0, Rules.Sharp)).toBe(0);
  });

  test('is never called safe when it is mine that they can tap out, and that is a warning', () => {
    let [warned, tapped, quiet, missed] = [0, 0, 0, 0];
    let said: boolean | null = null;
    balls(0, 300, (r, ch) => {
      const taps = ch.contact === Kind.Tap;
      if (said !== null) {
        if (said) [warned, tapped] = [warned + 1, tapped + +taps];
        else [quiet, missed] = [quiet + 1, missed + +taps];
      }
      said = null;
      if (ch.shot === 'serve') return;
      const take = takenBy(r, ch, previewShot(r, ch).flight);
      said = take?.contact.kind === Kind.Tap;
      if (!said) return;
      expect(dangerOf(take)).toBe('Easy tap out');
      if (ch.contact !== Kind.Outside) expect(isSafe(r, ch)).toBe(false);
    });
    expect(warned).toBeGreaterThan(20);
    // The ball itself seldom goes exactly where it was meant to, so it is a chance and no promise.
    expect(tapped / warned).toBeGreaterThan(0.08);
    expect(missed / quiet).toBeLessThan(0.02);
  });

  test('stands ready for me, with words that fit, and is not shown again every time', () => {
    for (const r of weak.slice(0, 25)) {
      const c = tapOf(r);
      expect(whenOf(c)).toBe('air');
      const [now] = chancesOf(r);
      expect(now!.best.kind).toBe(Kind.Tap);
      expect(startChoice(r, now!.ways.map((w) => w.contact))).toMatchObject({ contact: Kind.Tap, shot: 'tapout' });
      expect(describeContact(c)).toMatch(/^Above the net, /);
      expect(dialsOn('tapout')).toBe(false);
      const [, y] = clampTarget(r, 'tapout', 0, 9 * facing(teamOf(r.hitter)), Kind.Tap);
      expect(Math.abs(y)).toBeLessThan(5.01);
      const mine = new Rally(r.ctx).copyFrom(r);
      mine.history = [];
      const film = newFilm(mine);
      shoot(film, mine, tap(mine));
      if (!mine.over || mine.reason !== 'leftCourt') continue;
      expect(momentsOf(film)).toEqual([]);
      const { shout, line } = endingOf(film, { me: r.hitter, names: ['A', 'B', 'C', 'D'] } as Parameters<typeof endingOf>[1]);
      // Now and then one leaves over the back.
      if (shout === 'Por cuatro!') continue;
      expect(shout).toBe('Tapped out!');
      expect(line).toContain('step in');
    }
  });
});

/** Jesse, 31 December: "he is doing a backhand tapout yet the ball is going the way as if he is doing a forehand tapout". */
describe('the stroke of a tap out', () => {
  /** Ways to hit it, by where the ball goes for whoever hits it: to the side of the free hand or to that of the racket, out of a jump or with a step. */
  const sorts = { 'jump free': 0, 'jump racket': 0, 'step free': 0, 'step racket': 0 };

  test('goes the same way as the ball, for right-handers and left-handers, and not through the net', () => {
    const troupe = new Troupe();
    const lefts = [false, true, false, true];
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), lefts, () => ({ group: new THREE.Group(), leave: () => {} }));
    const p = (k: number): SimPlayer => ({ ...makePlayer({ id: `t${k}`, rating: 0 }), leftHanded: lefts[k]! });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    for (let seed = 1; Math.min(...Object.values(sorts)) < 4; seed++) {
      expect(seed).toBeLessThan(8000);
      const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
      for (const s of film.strokes) {
        if (s.shot !== 'tapout') continue;
        const c = s.contact;
        const [own, left] = [facing(teamOf(s.hitter)), lefts[s.hitter]!];
        // Along the scene's x axis, from the net to where it comes down.
        const goes = Math.sign(s.path.marks[0]!.x - c.x);
        // One that goes nearly straight on can end up on the other side of them than they meant.
        if (Math.abs(s.path.marks[0]!.x - c.x) < 0.3) continue;
        const free = goes * own < 0 !== left;
        const sort = `${c.kind === Kind.Tap ? 'step' : 'jump'} ${free ? 'free' : 'racket'}` as keyof typeof sorts;
        if (sorts[sort]++ >= 8) continue;
        // Nearly always over the nearest side. By hand, and with somebody waiting out there, it can be sent to the other one as well.
        if (goes > 0 === tapAim(c)[0] > c.x) expect(swingOf('tapout', c, null, left)).toBe(free ? 'fhtap' : 'tapout');
        expect(swingOf('tapout', c, null, left, goes)).toBe(free ? 'fhtap' : 'tapout');
        expect(swingOf('tapout', c, null, left, -goes)).toBe(free ? 'tapout' : 'fhtap');
        const { bones, dims } = troupe.actors[s.hitter]!.figure;
        const on = (much: number): THREE.Vector3 => new THREE.Vector3(0, dims.sweet * much, 0).applyMatrix4(bones[B.racket]!.matrixWorld);
        const from = new THREE.Vector3();
        for (let k = -50; k <= 30; k++) {
          const [, x, y, z] = ballAt(film, s.at + k / 60);
          troupe.update(film, s.at + k / 60, 1 / 60, { x, y: z, z: -y });
          // Whoever reaches as far up as they can has the ball a little above the middle of the racket.
          if (k === 0) expect(new THREE.Line3(from.copy(on(1)).clone(), on(1.27)).closestPointToPoint(new THREE.Vector3(c.x, c.z, -c.y), true, new THREE.Vector3()).distanceTo(new THREE.Vector3(c.x, c.z, -c.y))).toBeLessThan(0.02);
          if (k === 15) expect((on(1).x - from.x) * goes, `${sort} ${seed}`).toBeGreaterThan(0.05);
          for (const end of [on(0), on(1), on(1.45)]) if (end.y < netHeight(end.x)) expect(end.z * own, `${sort} ${seed}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

/** Jesse, 2 January: "when the ball was low enough for a tap out without jumping, I want players to do it without jumping". */
test('nobody jumps for a tap out that they reach from the floor, and no higher than they have to for the others', () => {
  const troupe = new Troupe();
  troupe.loose = false;
  // All four as tall as the men of the tour: about 1.85 metres.
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, { ...bodyOf('a'), height: 1.94 }, i < 2)), [false, false, false, false], () => ({ group: new THREE.Group(), leave: () => {} }));
  const p = (k: number): SimPlayer => ({ ...makePlayer({ id: `t${k}`, rating: 0 }), leftHanded: false });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  const [low, high]: [number[], number[]] = [[], []];
  for (let seed = 1; low.length < 8 || high.length < 8; seed++) {
    expect(seed).toBeLessThan(6000);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    for (const s of film.strokes) {
      const { z } = s.contact;
      const list = z < 2.5 ? low : z > 2.6 ? high : null;
      if (s.shot !== 'tapout' || !list || list.length >= 8) continue;
      const { bones } = troupe.actors[s.hitter]!.figure;
      const at = new THREE.Vector3();
      const foot = (): number => Math.min(...[B.toeL, B.toeR].map((b) => at.setFromMatrixPosition(bones[b]!.matrixWorld).y));
      let [floor, up] = [Infinity, 0];
      for (let k = -50; k <= 40; k++) {
        const [, x, y, h] = ballAt(film, s.at + k / 60);
        troupe.update(film, s.at + k / 60, 1 / 60, { x, y: h, z: -y });
        floor = Math.min(floor, foot());
        if (k === 0) up = foot();
      }
      // Of a ball that is too high: how far the racket is above the feet.
      list.push(list === low ? up - floor : z - (up - floor));
    }
  }
  // The middle one of these was 0.3 metres up before this. A few centimetres is a foot on its way down from the run to the ball.
  expect(Math.max(...low)).toBeLessThan(0.12);
  expect(Math.min(...high)).toBeGreaterThan(2.3);
});

/** Test 27: one in six was never offered, because there is little time for it and the same ball is easier off my own back glass. */
test('time always stops for it, also with hardly any time, and nobody is told to wait then', () => {
  let [seen, hasty] = [0, 0];
  for (const [rating, n] of [[0, 700], [3, 900]] as const) {
    balls(rating, n, (r) => {
      if (!tapOf(r).ok || r.isReturn) return;
      const all = chancesOf(r);
      const worth = worthWaiting(all);
      expect(worth[0]!.best.kind).toBe(Kind.Tap);
      expect(easiestOf(all).best.kind).toBe(Kind.Tap);
      seen++;
      if (tapOf(r).comfort < 0.25 && all.some((c) => c.best.comfort > tapOf(r).comfort + 0.15)) hasty++;
      const { ways } = worth[0]!;
      const lesson = lessonFor({ rally: r, ways, choice: startChoice(r, ways.map((w) => w.contact)), later: true, quiz: false }, ['serve', 'aim', 'shot', 'danger', 'power']);
      expect(lesson?.id).not.toBe('later');
    });
  }
  expect(seen).toBeGreaterThan(80);
  expect(hasty).toBeGreaterThan(10);
});

describe('behind a strong volley', () => {
  test('the pair at the net steps in, and only then', () => {
    let [closer, usual, n, m] = [0, 0, 0, 0];
    balls(0, 300, (r, ch) => {
      if (ch.shot !== 'volley' || Math.abs(r.contacts[ch.contact]!.y) > 4) return;
      const us = teamOf(r.hitter);
      const next = new Rally(r.ctx).copyFrom(r);
      next.play(ch);
      if (next.over || next.line !== NET) return;
      const o = next.contacts.reduce((best, k) => (k.ok && (!best.ok || k.comfort > best.comfort) ? k : best));
      const at = (i: number): number => Math.abs(next.spotOf(i)[1]) - lineDepth(next.ctx, i, NET, 0);
      const by = at(2 * us) + at(2 * us + 1);
      if (scrambled(o) >= CLOSES.to) [closer, n] = [closer + by / 2, n + 1];
      else if (scrambled(o) <= CLOSES.from) [usual, m] = [usual + by / 2, m + 1];
    });
    expect(n).toBeGreaterThan(20);
    expect(m).toBeGreaterThan(20);
    expect(closer / n).toBeLessThan(usual / m - 0.5);
  });

  test('the third one in a row is a lot harder to get back', () => {
    const ctx = context(0);
    const ball = (worn: number, z = 0.4): Contact => gauge(ctx.seats[2]!.player, Object.assign(new Contact(), { ok: true, kind: Kind.Glass, x: 1, y: 8, z, vy: -7, heavy: 0.2, slack: 0.6, time: 1.6, worn }), ctx.rules);
    const [first, second, third, fourth] = [ball(0), ball(1), ball(2), ball(3)] as [Contact, Contact, Contact, Contact];
    expect(second.trouble).toBe(first.trouble);
    expect(third.trouble).toBeGreaterThan(1.5 * second.trouble);
    expect(third.floats).toBeGreaterThan(second.floats + 0.2);
    expect(third.pressed).toBeGreaterThan(second.pressed);
    expect(fourth.trouble).toBeGreaterThan(third.trouble);
    // An easy ball is as easy as ever.
    expect(ball(2, 1).trouble).toBe(ball(0, 1).trouble);
  });

  test('that count starts all over after a ball that they have the time for', () => {
    let [most, before] = [0, [0, 0]];
    balls(0, 200, (r, ch) => {
      const c = r.contacts[ch.contact]!;
      const us = teamOf(r.hitter);
      if (r.shots === 0) before = [0, 0];
      expect(r.worn[us]).toBeCloseTo(before[us]!, 9);
      expect(ch.shot === 'serve' ? 0 : c.worn).toBe(ch.shot === 'serve' ? 0 : r.worn[us]);
      before[us] = scrambled(c) <= WORN.from ? 0 : Math.min(WORN.most, (before[us]! + 1) * Math.min(1, (scrambled(c) - WORN.from) / (WORN.to - WORN.from)));
      most = Math.max(most, before[us]!);
    });
    expect(most).toBeGreaterThan(1.5);
  });
});
