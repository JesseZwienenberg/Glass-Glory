import { describe, expect, test } from 'vitest';
import { fenceSays, dropsOf, wireSpot } from '../src/match/wire.ts';
import { finishOf, newFilm, shoot } from '../src/match/film.ts';
import { plainTarget } from '../src/match/options.ts';
import { contextOf } from '../src/sim/context.ts';
import { Contact, KINDS, findContacts } from '../src/sim/contact.ts';
import { HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW } from '../src/sim/craft.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { Flight, NORMAL_CONDITIONS, holdOf, losesPoint, physicsOf, simulate } from '../src/sim/physics.ts';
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
/** Furthest from the fence that the ball gets after it touched it. */
const backInto = (f: Flight): number => {
  let far = 0;
  for (let i = 0; i < f.n; i++) if (f.t[i]! > f.wireT) far = Math.max(far, HALF_WIDTH - Math.abs(f.x[i]!));
  return far;
};

describe('the side fence', () => {
  test('holds a ball with spin that goes in firm and straight', () => {
    const good = holdOf(ph, 320, 7, 5);
    expect(good).toBeGreaterThan(0.4);
    expect(holdOf(ph, 150, 7, 5)).toBeLessThan(good / 2);
    expect(holdOf(ph, 320, 4.5, 3)).toBeLessThan(good / 2);
    // That is why a rulo at full power is not the best ball there is.
    expect(holdOf(ph, 320, 9, 6)).toBeLessThan(good / 2);
    expect(holdOf(ph, 320, 4, 12)).toBeLessThan(good / 2);
    expect(holdOf(ph, 60, 7, 5)).toBe(0);
  });

  test('a ball that it holds drops straight down, and any other one comes back into the court', () => {
    let held = 0;
    let sprung = 0;
    let far = 0;
    for (const at of rulos(12)) {
      const f = perfectFlight(at.r, at.ch, new Flight(), true);
      if (f.hold === 0) continue;
      held++;
      expect(f.held).toBe(true);
      expect(backInto(f)).toBeLessThan(0.8);
      const g = perfectFlight(at.r, at.ch);
      expect(g.held).toBe(false);
      expect(g.hold).toBeCloseTo(f.hold, 9);
      sprung++;
      far += backInto(g);
    }
    expect(held).toBeGreaterThan(8);
    expect(far / sprung).toBeGreaterThan(1.5);
  });

  test('a good rulo drops a decent part of the time, as often as the picture says, and most of those win the point', () => {
    let said = 0;
    let dropped = 0;
    let won = 0;
    let n = 0;
    // Many different balls: from one to the next this goes from nearly never to half of the time.
    const list = rulos(400, 2);
    for (const at of list) {
      said += previewShot(at.r, at.ch).drops;
      for (const { f, after } of tries(at, 12)) {
        n++;
        if (losesPoint(f.end) || !f.held) continue;
        dropped++;
        // Now and then somebody who has been passed boasts it before it gets to the fence, and that is a ball to smash.
        while (!after.over) after.play(decide(after, newChoice()));
        if (after.winner === teamOf(at.r.hitter)) won++;
      }
    }
    // Over a thousand of them it is 0.27.
    expect(dropped / n).toBeGreaterThan(0.23);
    expect(dropped / n).toBeLessThan(0.7);
    expect(Math.abs(dropped / n - said / list.length)).toBeLessThan(0.04);
    expect(won / dropped).toBeGreaterThan(0.6);
  });

  test('nobody knows that it drops before it does', () => {
    const list = Array.from({ length: KINDS + 1 }, () => new Contact());
    let after = 0;
    for (const at of rulos(12)) {
      const f = perfectFlight(at.r, at.ch, new Flight(), true);
      if (!f.held) continue;
      const { legs } = at.r.ctx.seats[0]!;
      const team = teamOf(at.r.hitter);
      // Even somebody who stands there already.
      const e = wireSpot(f)!;
      const body = { x: e.x * 0.9, y: e.y, vx: 0, vy: 0, delay: 0, tx: e.x * 0.9, ty: e.y, since: 0 };
      findContacts(f, team === 0 ? 1 : 0, body, legs, false, 0, 0, list);
      for (const c of list) if (c.ok && c.t > f.wireT) {
        after++;
        expect(c.t - f.wireT).toBeGreaterThan(legs.reaction);
      }
    }
    expect(after).toBeGreaterThan(0);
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
    expect(physics.holds).toBe(true);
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
        if (dropsOf(p) === 3) {
          often++;
          expect(p.drops / p.chanceIn).toBeGreaterThan(0.35);
        }
        const change = /More power/.test(says) ? { power: Math.min(1, power + 0.5) } : /Less power/.test(says) ? { power: power - 0.5 } : /More topspin/.test(says) ? { spin: Math.min(1, spin + 0.5) } : null;
        if (!change) continue;
        helped++;
        expect(perfectFlight(r, { ...mine, ...change }).hold, says).toBeGreaterThan(p.flight.hold);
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
              return losesPoint(f.end) ? 0 : f.hold;
            })));
          const swing = /more power/.test(says) ? { power: 0.5, spin: 1 } : /more topspin/.test(says) ? { spin: 1 } : {};
          if (/short and wide/.test(says)) {
            said.here++;
            expect(best(1, swing), says).toBeGreaterThan(p.flight.hold + 0.1);
          } else if (/other fence/.test(says)) {
            said.there++;
            expect(best(-1, swing), says).toBeGreaterThan(p.flight.hold + 0.1);
          } else if (/wider angle/.test(says)) {
            said.none++;
            for (const where of [1, -1]) for (const s of [{}, { power: 0.5, spin: 1 }]) expect(best(where, s)).toBeLessThan(0.36);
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

test('a point that ends down the fence has its own name', () => {
  let seen = 0;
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
      } else if (r.over) expect(finishOf(film)).not.toBe('dropped');
    }
  expect(seen).toBeGreaterThan(20);
});
