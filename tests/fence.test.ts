import { describe, expect, test } from 'vitest';
import { fenceSays, wildOf, wireSpot } from '../src/match/wire.ts';
import { ballOn, finishOf, newFilm, offFence, place, shoot } from '../src/match/film.ts';
import { plainTarget, powerOf, withPower } from '../src/match/options.ts';
import { endingOf } from '../src/match/story.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { Contact, KINDS, STRAY, findContacts } from '../src/sim/contact.ts';
import { HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { DEAD, Flight, NORMAL_CONDITIONS, deadOf, losesPoint, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight, previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { legalShots } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { setupFor } from './helpers.ts';

const ph = physicsOf(NORMAL_CONDITIONS);
const context = (seed: number, rating = 2): ReturnType<typeof contextOf> => {
  const p = (k: number): SimPlayer => makePlayer({ id: `f${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Balls that can be played as a rulo across the court, from at least this far to the side. */
function rulos(count: number, aside = 1.5): { r: Rally; ch: Choice }[] {
  const out: { r: Rally; ch: Choice }[] = [];
  for (let seed = 1; out.length < count; seed++) {
    const r = new Rally(context(seed)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over && out.length < count) {
      const c = r.contacts.find((o) => o.ok && Math.abs(o.x) > aside && Math.abs(o.y) < 5 && legalShots(o, r.isReturn).some((s) => s.name === 'rulo'));
      if (c) {
        const [tx, ty] = plainTarget(r, c.kind, 'rulo');
        out.push({ r: new Rally(r.ctx).copyFrom(r), ch: { contact: c.kind, shot: 'rulo', risk: 'normal', power: 0.4, spin: 0.7, tx, ty, px: NaN, py: NaN } });
      }
      r.play(decide(r, newChoice()));
    }
  }
  return out;
}
/** The flight of every try to play this, with the errors and the luck of a real one. */
function* tries({ r, ch }: { r: Rally; ch: Choice }, n: number): Generator<{ f: Flight; after: Rally }> {
  for (let i = 0; i < n; i++) {
    const after = new Rally(r.ctx).copyFrom(r);
    after.history = [];
    after.seed = hash(i, 77);
    after.play(ch);
    const s = after.history[0]!;
    yield { f: simulate(new Flight(), r.ctx.physics, teamOf(r.hitter), s.launch, new Rng(s.seed)), after };
  }
}
/** One and the same ball that goes into the side fence with about this speed and this much topspin, many times: how it comes off. */
function offWire(into: number, spin: number, n = 600): { turn: number; up: number; back: number; held: boolean }[] {
  const [vx, vy] = [into * 1.25, into * 0.7];
  const k = spin / Math.hypot(vx, vy);
  const l: Launch = { x: 4.1 - vx * 0.6, y: -1, z: 2.8, vx, vy, vz: -1.5, wx: -vy * k, wy: vx * k, wz: 0 };
  const f = new Flight();
  const at = (t: number): number => f.t.subarray(0, f.n).findIndex((v) => v > t);
  return Array.from({ length: n }, (_, i) => {
    simulate(f, ph, 0, l, new Rng(hash(i, 5)));
    const j = at(f.wireT);
    const e = f.evT.subarray(0, f.events).indexOf(f.wireT);
    expect(e, `${into} m/s gets to the wire`).toBeGreaterThanOrEqual(0);
    return { turn: (Math.atan2(f.vy[j]!, -f.vx[j]!) * 180) / Math.PI, up: f.vz[j]!, back: -f.vx[j]!, held: f.held };
  });
}
const sorted = (a: number[]): number[] => [...a].sort((x, y) => x - y);
const at = (a: number[], share: number): number => sorted(a)[Math.floor(share * (a.length - 1))]!;

/** Furthest from the fence that the ball gets after it touched it. */
const backInto = (f: Flight): number => {
  let far = 0;
  for (let i = 0; i < f.n; i++) if (f.t[i]! > f.wireT) far = Math.max(far, HALF_WIDTH - Math.abs(f.x[i]!));
  return far;
};

describe('the side fence', () => {
  test('sends every ball its own way: to the left or the right, up or down, faster or slower', () => {
    const all = offWire(6, 60).filter((o) => !o.held);
    const middle = at(all.map((o) => o.turn), 0.5);
    const off = all.map((o) => o.turn - middle);
    expect(at(off, 0.9)).toBeGreaterThan(12);
    expect(at(off, 0.1)).toBeLessThan(-12);
    // But it comes back into the court, and not straight at the net or the glass.
    expect(at(off.map(Math.abs), 0.5)).toBeLessThan(25);
    const up = all.map((o) => o.up);
    expect(at(up, 0.9)).toBeGreaterThan(at(up, 0.5) + 0.9);
    expect(at(up, 0.1)).toBeLessThan(at(up, 0.5) - 0.9);
    const back = all.map((o) => o.back);
    expect(at(back, 0.9)).toBeGreaterThan(1.4 * at(back, 0.1));
    expect(Math.min(...back)).toBeGreaterThan(0.8);
  });

  test('does more to a ball that goes in hard, and to one with a lot of spin', () => {
    /** Metres per second between a tenth of the balls and the ninth tenth, along the fence. */
    const wide = (into: number, spin: number): number => {
      const along = offWire(into, spin).filter((o) => !o.held).map((o) => Math.tan((o.turn * Math.PI) / 180) * o.back);
      return at(along, 0.9) - at(along, 0.1);
    };
    expect(wide(7, 60)).toBeGreaterThan(1.4 * wide(4, 60));
    expect(wide(6, 320)).toBeGreaterThan(1.2 * wide(6, 60));
  });

  test('hardly any ball drops straight down, whatever the shot', () => {
    expect(deadOf(ph, 60, 6, 4)).toBeCloseTo(DEAD.any, 9);
    expect(deadOf(ph, 320, 7, 5)).toBeGreaterThan(2 * DEAD.any);
    expect(deadOf(ph, 320, 7, 5)).toBeLessThanOrEqual(DEAD.most);
    expect(DEAD.most).toBeLessThanOrEqual(0.1);
    const flat = offWire(6, 60, 3000).filter((o) => o.held).length / 3000;
    expect(flat).toBeGreaterThan(0.01);
    expect(flat).toBeLessThan(0.05);
  });

  test('a ball that it holds drops straight down, and any other one comes back into the court', () => {
    let far = 0;
    let n = 0;
    for (const at of rulos(12)) {
      const f = perfectFlight(at.r, at.ch, new Flight(), true);
      if (f.wireT === Infinity) continue;
      n++;
      expect(f.held).toBe(true);
      expect(backInto(f)).toBeLessThan(0.8);
      const g = perfectFlight(at.r, at.ch);
      expect(g.held).toBe(false);
      // Without any luck it is what everybody expects.
      expect(g.stray).toBeCloseTo(0, 9);
      far += backInto(g);
    }
    expect(n).toBeGreaterThan(8);
    expect(far / n).toBeGreaterThan(1.5);
  });

  test('a good rulo seldom drops, comes off another way than they thought, and is worth it', () => {
    let wire = 0;
    let dropped = 0;
    let thrown = 0;
    let won = 0;
    let n = 0;
    for (const at of rulos(150, 2))
      for (const { f, after } of tries(at, 6)) {
        n++;
        while (!after.over) after.play(decide(after, newChoice()));
        if (after.winner === teamOf(at.r.hitter)) won++;
        if (losesPoint(f.end) || f.wireT === Infinity) continue;
        wire++;
        if (f.held) dropped++;
        else if (f.stray > 1.5) thrown++;
      }
    expect(wire / n).toBeGreaterThan(0.6);
    expect(dropped / wire).toBeGreaterThan(0.02);
    expect(dropped / wire).toBeLessThan(0.11);
    expect(thrown / wire).toBeGreaterThan(0.5);
    // Since `Rules.Rushes` somebody nearly always stands under it at the net, where it goes by: over 6,000 of them it wins 36 in 100, it was 46.
    expect(won / n).toBeGreaterThan(0.3);
  });

  test('nobody knows what it does before it does it', () => {
    const list = Array.from({ length: KINDS + 1 }, () => new Contact());
    let [after, early] = [0, 0];
    for (const at of rulos(12)) {
      const { legs } = at.r.ctx.seats[0]!;
      const team = teamOf(at.r.hitter);
      for (const { f } of tries(at, 12)) {
        if (f.wireT === Infinity) continue;
        // Even somebody who stands there already.
        const e = wireSpot(f)!;
        const body = { x: e.x * 0.8, y: e.y, vx: 0, vy: 0, delay: 0, tx: e.x * 0.8, ty: e.y, since: 0 };
        findContacts(f, team === 0 ? 1 : 0, body, legs, false, 0, 0, list);
        for (const c of list) if (c.ok && c.t > f.wireT) {
          // Either it is still where they expected it, or they have seen that it isn't, and had the time to get to the other place.
          const late = c.t - f.wireT;
          if (late * f.stray < STRAY.blink) continue;
          after++;
          expect(late).toBeGreaterThan(legs.reaction);
          const way = Math.min(late * f.stray, Math.hypot(c.x - body.x, c.y - body.y) - 0.7);
          if ((late - legs.reaction) * legs.topSpeed + STRAY.arm <= way) early++;
          expect(c.turnT).toBeCloseTo(f.wireT + legs.reaction, 9);
        }
      }
    }
    expect(after).toBeGreaterThan(50);
    // Two or three in a thousand are a few centimetres further away than that, with any rules.
    expect(early / after).toBeLessThan(0.02);
  });

  test('a ball that it throws right at somebody can be played, also when that comes off the back glass', () => {
    const list = Array.from({ length: KINDS + 1 }, () => new Contact());
    const old = context(1).physics;
    old.astray = false;
    let n = 0;
    let glass = 0;
    let gone = 0;
    for (const at of rulos(60)) {
      const { legs } = at.r.ctx.seats[0]!;
      const team = teamOf(at.r.hitter);
      const them = team === 0 ? 1 : 0;
      for (const { f, after } of tries(at, 10)) {
        if (f.wireT === Infinity || losesPoint(f.end)) continue;
        // They stand still, and it comes down to them long after it left the fence.
        const i = f.t.subarray(0, f.n).findIndex((t, k) => t > f.wireT + 0.7 && f.stage[k]! > 1 && f.z[k]! < 1.2 && f.z[k]! > 0.5 && Math.abs(f.x[k]!) < 4.2 && Math.abs(f.y[k]!) > 1 && Math.abs(f.y[k]!) < 9);
        if (i < 0) continue;
        n++;
        const [x, y] = [f.x[i]!, f.y[i]! - 0.5 * Math.sign(f.y[i]!)];
        const body = { x, y, vx: 0, vy: 0, delay: legs.reaction, tx: x, ty: y, since: 0 };
        expect(findContacts(f, them, body, legs, false, 0, 0, list)).toBeGreaterThan(0);
        if (f.evT.subarray(0, f.events).some((t, e) => t > f.wireT && t < f.t[i]! && Math.abs(f.evY[e]!) > 9.8)) glass++;
        // Before `Rules.Astray` they let many of those go by.
        const s = after.history![0]!;
        const g = simulate(new Flight(), old, team, s.launch, new Rng(s.seed));
        if (findContacts(g, them, body, legs, false, 0, 0, list) === 0) gone++;
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(glass).toBeGreaterThan(5);
    expect(gone).toBeGreaterThan(5);
  });

  test('nobody on the film stands and watches a ball that comes right at them after the fence, or runs to it before they can know', () => {
    let missed = 0;
    let watched = 0;
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let seed = 1; seed < 1500; seed++) {
      const r = new Rally(context(seed, 1)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
      const s = film.strokes.at(-1)!;
      if (r.reason !== 'winner' || !offFence(s)) continue;
      missed++;
      const wire = s.path.marks.find((m) => m.strays !== undefined)!.t;
      for (const i of teamOf(s.hitter) ? [0, 1] : [2, 3]) {
        const sees = wire + film.legs[i]!.reaction;
        // Until then they go where they were going when it was hit, unless they have seen something else in the meantime, such as opponents who let it go by.
        const then = place(film, i, s.at + sees - 1e-6, { ...spot });
        const went = bodyAt(s.after[i]!, film.legs[i]!, sees - 1e-6, { ...spot });
        if (s.after[i]!.delay < sees && !s.turns.some((q) => q.seat === i && q.body.since < sees)) expect(Math.hypot(then.x - went.x, then.y - went.y)).toBeLessThan(1e-3);
        let near = 0;
        for (let t = wire + 0.45; t < s.path.dead; t += 0.02) {
          const [, x, y, z] = ballOn(s.path, t);
          const at = place(film, i, s.at + t, { ...spot });
          if (z > 0.25 && z < 2.2 && Math.hypot(at.x - x, at.y - y) < 1) near += 0.02;
        }
        if (near > 0.12) watched++;
      }
    }
    expect(missed).toBeGreaterThan(60);
    // It was one in fifty.
    expect(watched).toBe(0);
  });

  test('on the film they go where they expect it, until they see where it goes', () => {
    let n = 0;
    let fooled = 0;
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let seed = 1; seed < 1200; seed++) {
      const r = new Rally(context(seed, 1)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
      film.strokes.forEach((s, i) => {
        const c = s.contact;
        const was = film.strokes[i - 1];
        if (!was || !(c.turnT > 0) || Math.hypot(c.turnX, c.turnY) < 0.9) return;
        n++;
        const end = place(film, s.hitter, s.at - 1e-6, { ...spot });
        const then = place(film, s.hitter, was.at + c.turnT, { ...spot });
        // From there to the ball is the way that the wire sent it.
        if ((end.x - then.x) * c.turnX + (end.y - then.y) * c.turnY > 0.1) fooled++;
        // And nobody jumps.
        const next = place(film, s.hitter, was.at + c.turnT + 0.02, { ...spot });
        expect(Math.hypot(next.x - then.x, next.y - then.y)).toBeLessThan(0.02 * 9);
      });
    }
    // The others were on their way to that side already, or could reach it from where they stood.
    expect(n).toBeGreaterThan(80);
    expect(fooled / n).toBeGreaterThan(0.42);
  });

  test('points from before `Rules.Rattle` keep the wire they had: a slow mirror that held a good rulo', () => {
    let held = 0;
    for (const { r, ch } of rulos(12)) {
      const ctx = context(1);
      playBy(ctx, Rules.Angle);
      const was = { ...r, ctx: { ...r.ctx, physics: ctx.physics } } as Rally;
      const f = perfectFlight(was, ch);
      expect([f.stray, f.into]).toEqual([0, 0]);
      if (f.hold > 0.2) held++;
    }
    expect(held).toBeGreaterThan(4);
  });

  test('points from before it could hold a ball end the way they did', () => {
    const match = new Match(setupFor(3));
    const { rules, ...old } = match.plan();
    expect(rules).toBe(NOW);
    match.startPoint(old as PointPlan);
    const { physics } = match.ctx;
    expect(physics.holds).toBe(false);
    for (const { r, ch } of rulos(8)) {
      const f = perfectFlight({ ...r, ctx: { ...r.ctx, physics } } as Rally, ch);
      expect([f.hold, f.held]).toEqual([0, false]);
    }
    match.startPoint({ ...old, holds: true });
    expect([physics.holds, physics.rattles]).toEqual([true, false]);
  });

  test('what the screen says about it is true, and what it advises wins points', () => {
    /** What each piece of advice asks for. */
    const follow: readonly (readonly [RegExp, (c: Choice) => Choice])[] = [
      [/More power/, (c) => withPower(c, Math.min(1, powerOf(c) + 0.5))],
      [/closer to the net/, (c) => ({ ...c, ty: c.ty * 0.75 })],
      [/closer to the side line/, (c) => ({ ...c, tx: Math.sign(c.tx) * Math.min(4.5, Math.abs(c.tx) + 0.6) })],
      [/short and wide/, (c) => ({ ...c, tx: Math.sign(c.tx) * 4, ty: Math.sign(c.ty) * 3.5 })],
      [/other fence/, (c) => ({ ...c, tx: -Math.sign(c.tx) * 4, ty: Math.sign(c.ty) * 3.5 })],
    ];
    /** How often this one wins the point, over the same rallies for every choice. */
    const wins = (r: Rally, c: Choice): number => {
      let won = 0;
      for (let i = 0; i < 24; i++) {
        const a = new Rally(r.ctx).copyFrom(r);
        a.seed = hash(i, 5);
        a.play({ ...c });
        while (!a.over) a.play(decide(a, newChoice()));
        if (a.winner === teamOf(r.hitter)) won++;
      }
      return won / 24;
    };
    const said = new Set<number>();
    let often = 0;
    let quiet = 0;
    let gain = 0;
    let n = 0;
    for (const { r, ch } of rulos(120, 0.3))
      for (const [power, spin, tx, ty] of [[0, 0, 1, 1], [0.6, 0.6, 1, 1], [0, 0.4, 0.4, 2], [0, 0.4, -0.8, 1.6], [0.6, 0.5, 0.85, 1.2]] as const) {
        const mine = { ...withPower(ch, power), spin, tx: ch.tx * tx, ty: ch.ty * ty };
        const p = previewShot(r, mine);
        const says = fenceSays(r, mine, p);
        expect(says.length, says).toBeLessThan(100);
        if (wildOf(p) === 3) {
          often++;
          expect(p.into / (p.chanceIn - p.weak)).toBeGreaterThan(8);
        }
        const help = follow.findIndex(([about]) => about.test(says));
        // A puzzle doesn't get any, and what the fence does to the ball is the same line.
        const without = fenceSays(r, mine, p, false);
        expect(says.startsWith(without)).toBe(true);
        expect(says === without, says).toBe(help < 0);
        if (help < 0) {
          quiet++;
          continue;
        }
        said.add(help);
        n++;
        gain += wins(r, follow[help]![1](mine)) - wins(r, mine);
      }
    expect(often).toBeGreaterThan(3);
    expect(quiet).toBeGreaterThan(5);
    expect(n).toBeGreaterThan(20);
    expect(said.size).toBeGreaterThan(3);
    // Over 589 of them it is 0.045, and it was 0.10 with other balls before `Rules.Patient`: each one differs by 0.25.
    expect(gain / n).toBeGreaterThan(0.01);
  });

  test('says nothing about a shot that has no business there', () => {
    const [{ r, ch }] = rulos(1) as [{ r: Rally; ch: Choice }];
    const deep = { ...ch, shot: 'bandeja' as const, spin: 0.5, power: 0, tx: 0, ty: 8 * facing(teamOf(r.hitter)) };
    expect(fenceSays(r, deep, previewShot(r, deep))).toBe('');
  });
});

test('a point that ends down the fence has its own name, and one that jumps off it as well', () => {
  let seen = 0;
  let off = 0;
  const names = { names: ['You', 'B', 'C', 'D'], me: 0 } as Parameters<typeof endingOf>[1];
  for (const at of rulos(90, 2))
    for (let i = 0; i < 40; i++) {
      const r = new Rally(at.r.ctx).copyFrom(at.r);
      r.history = [];
      r.seed = hash(i, 77);
      const film = newFilm(r);
      const { path } = shoot(film, r, at.ch);
      if (r.over && r.reason === 'winner' && path.marks.some((m) => m.held)) {
        seen++;
        expect(finishOf(film)).toBe('dropped');
        continue;
      }
      if (!r.over) continue;
      expect(finishOf(film)).not.toBe('dropped');
      if (finishOf(film) !== 'winner' || film.strokes[0]!.trick) continue;
      expect(/off the fence/.test(endingOf(film, names).line)).toBe(offFence(film.strokes.at(-1)!));
      if (offFence(film.strokes.at(-1)!)) off++;
    }
  expect(seen).toBeGreaterThan(8);
  expect(off).toBeGreaterThan(20);
});
