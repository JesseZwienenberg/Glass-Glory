import { describe, expect, test } from 'vitest';
import { fenceSays, wildOf, wireSpot } from '../src/match/wire.ts';
import { finishOf, newFilm, offFence, place, shoot } from '../src/match/film.ts';
import { plainTarget } from '../src/match/options.ts';
import { endingOf } from '../src/match/story.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { Contact, KINDS, STRAY, findContacts } from '../src/sim/contact.ts';
import { HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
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
    expect(won / n).toBeGreaterThan(0.42);
  });

  test('nobody knows what it does before it does it', () => {
    const list = Array.from({ length: KINDS + 1 }, () => new Contact());
    let after = 0;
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
          expect((late - legs.reaction) * legs.topSpeed + STRAY.arm).toBeGreaterThan(late * f.stray);
          expect(c.turnT).toBeCloseTo(f.wireT + legs.reaction, 9);
        }
      }
    }
    expect(after).toBeGreaterThan(50);
  });

  test('on the film they go where they expect it, until they see where it goes', () => {
    let n = 0;
    let fooled = 0;
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let seed = 1; seed < 260; seed++) {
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
    expect(n).toBeGreaterThan(15);
    expect(fooled / n).toBeGreaterThan(0.6);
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

  test('what the screen says about it is true', () => {
    let helped = 0;
    let often = 0;
    for (const { r, ch } of rulos(30, 0.3))
      for (const [power, spin] of [[-0.8, 0.2], [0, 0.2], [0.6, 0.2], [0.4, 0.8]] as const) {
        const mine = { ...ch, power, spin };
        const p = previewShot(r, mine);
        const says = fenceSays(r, mine, p);
        expect(says.length, says).toBeLessThan(100);
        if (wildOf(p) === 3) {
          often++;
          expect(p.into / p.chanceIn).toBeGreaterThan(8);
        }
        const change = /More power/.test(says) ? { power: Math.min(1, power + 0.5) } : /More topspin/.test(says) ? { spin: Math.min(1, spin + 0.5) } : null;
        if (!change) continue;
        helped++;
        expect(perfectFlight(r, { ...mine, ...change }).into, says).toBeGreaterThan(p.flight.into);
      }
    expect(helped).toBeGreaterThan(10);
    expect(often).toBeGreaterThan(3);
  });

  test('it knows a better place to aim at when I aim at the wrong one', () => {
    const said = { here: 0, there: 0, none: 0 };
    for (const { r, ch } of rulos(16, 0.6))
      for (const side of [1, -1])
        for (const [tx, ty] of [[1, 3.4], [2.5, 7.5], [4.2, 6]] as const) {
          const mine = { ...ch, power: 0, spin: 0.6, tx: side * tx, ty: ty * facing(teamOf(r.hitter)) };
          const p = previewShot(r, mine);
          const says = fenceSays(r, mine, p);
          expect(says.length, says).toBeLessThan(110);
          /** The best of a few places near the net, on this side or on the other, with the swing it talks about. */
          const best = (where: number, swing: Partial<Choice>): number =>
            Math.max(...[3.3, 3.9, 4.5].flatMap((x) => [2.6, 3.4, 4.4].map((y) => {
              const f = perfectFlight(r, { ...mine, ...swing, tx: where * side * x, ty: y * facing(teamOf(r.hitter)) });
              return losesPoint(f.end) ? 0 : f.into;
            })));
          const swing = /more power/.test(says) ? { power: 0.5, spin: 1 } : /more topspin/.test(says) ? { spin: 1 } : {};
          if (/short and wide/.test(says)) {
            said.here++;
            expect(best(1, swing), says).toBeGreaterThan(p.flight.into + 1);
          } else if (/other fence/.test(says)) {
            said.there++;
            expect(best(-1, swing), says).toBeGreaterThan(p.flight.into + 1);
          } else if (/wider angle/.test(says)) {
            said.none++;
            for (const where of [1, -1]) for (const s of [{}, { power: 0.5, spin: 1 }]) expect(best(where, s)).toBeLessThan(5.6);
          }
        }
    expect(said.here).toBeGreaterThan(5);
    expect(said.there).toBeGreaterThan(5);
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
  for (const at of rulos(12, 2))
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
