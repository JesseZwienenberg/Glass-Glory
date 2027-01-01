/** Where the pair that waits goes when the others let the ball go by instead of hitting it, above all a smash that somebody ran in for (`Rules.Onward`). */
import { beforeAll, describe, expect, test } from 'vitest';
import { newFilm, place, shoot } from '../src/match/film.ts';
import { Kind, awaits } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { DASH, NET, RUSH, SOONER, spotX } from '../src/sim/formation.ts';
import { bodyAt, type Body } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { ONWARD, Rally, newChoice } from '../src/sim/rally.ts';

const context = (seed: number, rating: number, rules: Rules = NOW): ReturnType<typeof contextOf> => {
  const p = (k: number, side: 'left' | 'right') => makePlayer({ id: `onward${seed}-${k}`, rating, side });
  const ctx = contextOf([{ players: [p(0, 'left'), p(1, 'right')], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2, 'left'), p(3, 'right')], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const spot = (): { x: number; y: number; vx: number; vy: number } => ({ x: 0, y: 0, vx: 0, vy: 0 });
const at = (r: Rally, i: number, t: number): { x: number; y: number } => {
  const { x, y } = bodyAt(r.bodyOf(i, t), r.ctx.seats[i]!.legs, t, spot());
  return { x, y };
};
/** The two who have just hit the ball. */
const waiting = (r: Rally): [number, number] => (teamOf(r.hitter) === 0 ? [2, 3] : [0, 1]);
const chances = (r: Rally): number[] => r.contacts.flatMap((c) => (c.ok ? [c.t] : [])).sort((a, b) => a - b);

/** Every ball in `n` points on which one of the pair that waits runs in for a smash, or on which nobody does. */
function balls(rating: number, n: number, ran: boolean, rules: Rules = NOW): Rally[] {
  const out: Rally[] = [];
  for (let seed = 1; seed <= n; seed++) {
    const r = new Rally(context(seed, rating, rules)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      r.play(decide(r, newChoice()));
      if (r.over || r.contacts[Kind.Serve]!.ok || r.contacts[Kind.Outside]!.ok) continue;
      const later = waiting(r).map((i) => r.later[i]!);
      if (ran ? later.some((b) => b && awaits(true, b)) : r.line === NET && !later.some(Boolean)) out.push(new Rally(r.ctx).copyFrom(r));
    }
  }
  return out;
}
/** The smash that they ran in for: when the one out of the air is too hurried, that is the one after the bounce. */
const smash = (r: Rally): number => {
  const [air, bounced] = [r.contacts[Kind.Overhead]!, r.contacts[Kind.High]!];
  const easy = r.ctx.rules >= Rules.Eager && Math.abs(air.y) < SOONER.near ? SOONER.comfort : DASH.comfort;
  const sees = r.ctx.rules >= Rules.Rushes && air.t >= RUSH.slow ? Math.min(easy, RUSH.comfort) : easy;
  return (air.ok && (air.comfort >= sees || !bounced.ok) ? air : bounced).t;
};

describe('a smash that somebody ran in for and that does not come', () => {
  let [now, before]: Rally[][] = [[], []];
  beforeAll(() => {
    [now, before] = [NOW, Rules.Tapped].map((rules) => balls(0, 500, true, rules));
  }, 60_000);

  test('leaves nobody standing in the middle of the net', () => {
    /** Metres that whoever is on the side of the ball is too far inside when it is hit long after the smash that didn't come, from out at the side. */
    const inside = (list: Rally[] | undefined): number[] =>
      list!.flatMap((r) => {
        const c = r.contacts[Kind.Glass]!;
        if (!c.ok || c.t - smash(r) < 1.2 || Math.abs(c.x) < 2.5) return [];
        const side = Math.sign(c.x);
        const two = waiting(r);
        const { crossed } = r.called[teamOf(two[0])]!;
        return [Math.max(...two.map((i) => side * spotX(r.ctx, i, NET, c.x, crossed))) - Math.max(...two.map((i) => side * at(r, i, c.t).x))];
      });
    const [late, was] = [inside(now), inside(before)];
    expect(late.length).toBeGreaterThan(30);
    const far = (list: number[]): number => list.filter((m) => m > 0.8).length / list.length;
    expect(far(was)).toBeGreaterThan(0.5);
    expect(far(late)).toBeLessThan(0.1);
  });

  test('is one that they still wait for until it has gone by', () => {
    let gone = 0;
    for (const r of now!) {
      for (const i of waiting(r)) {
        for (const b of r.onward[i]!) {
          gone++;
          expect(b.since).toBeGreaterThan(smash(r));
        }
        if (r.later[i]!.since < smash(r)) expect(r.bodyOf(i, smash(r))).toBe(r.later[i]);
      }
    }
    expect(gone).toBeGreaterThan(300);
  });

  test('brings the one who stayed back up as well', () => {
    let [up, short] = [0, 0];
    for (const r of now!) {
      const [c, i] = [r.contacts[Kind.Glass]!, waiting(r).find((k) => !awaits(true, r.later[k]!))];
      if (i === undefined || !c.ok || c.t - smash(r) < 1.3 || r.onward[i]!.length === 0) continue;
      // Some people never leave the back.
      const { manner } = r.ctx.seats[i]!;
      if (manner?.still || (manner?.stays ?? 0) > 0) continue;
      up++;
      // Behind a lob that goes over the others they stay where they are instead, see `GAINS`.
      expect(Math.abs(r.later[i]!.ty)).toBeLessThanOrEqual(DASH.stays.y);
      if (Math.abs(at(r, i, c.t).y) > DASH.stays.y - 2) short++;
    }
    expect(up).toBeGreaterThan(20);
    // A few have only just set off, because the others let two chances go by, or because they see it late.
    expect(short / up).toBeLessThan(0.05);
  });

  test('finds them as far apart as always when both ran in', () => {
    const apart = (list: Rally[] | undefined): number[] => list!.flatMap((r) => {
      const [a, b] = waiting(r).map((i) => r.later[i]) as [Body, Body];
      return Math.abs(a.ty) < 2 && Math.abs(b.ty) < 2 ? [Math.abs(a.tx - b.tx)] : [];
    });
    // Since `Rules.Rushes` only one of them goes.
    expect(apart(now).length).toBeLessThan(5);
    const [both, was] = [apart(balls(0, 500, true, Rules.Fakes)), apart(before)];
    expect(both.length).toBeGreaterThan(10);
    for (const m of was) expect(m).toBeCloseTo(2 * DASH.runs.x, 6);
    // Of 250 pairs the closest is at 2.7.
    for (const m of both) expect(m).toBeGreaterThan(2.6);
    for (const m of both) expect(m).toBeLessThan(4.2);
  });
});

describe('a pair at the net whose ball the others let go by', () => {
  test('goes on to where it should be for what is left', () => {
    const off = (list: Rally[]): number[] =>
      list.flatMap((r) => {
        const all = chances(r);
        const c = r.contacts[Kind.Glass]!;
        if (!c.ok || c.t < all[0]! + 0.8 || Math.abs(c.x - r.landX) < 1) return [];
        const two = waiting(r);
        const { crossed } = r.called[teamOf(two[0])]!;
        return two.map((i) => Math.abs(at(r, i, c.t).x - spotX(r.ctx, i, NET, c.x, crossed)));
      });
    const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
    const [now, before] = [off(balls(0, 500, false)), off(balls(0, 500, false, Rules.Tapped))];
    expect(now.length).toBeGreaterThan(40);
    expect(mean(now)).toBeLessThan(mean(before));
  });

  test('sees that only after it has happened, and good players a little sooner', () => {
    for (const rating of [0, 7]) {
      let seen = 0;
      for (const r of balls(rating, 60, false))
        for (const i of waiting(r)) {
          const wait = ONWARD.sees + ONWARD.slower * (1 - r.ctx.seats[i]!.alert);
          for (const b of r.onward[i]!) {
            seen++;
            expect(chances(r).some((t) => b.since >= t + wait - 1e-9)).toBe(true);
            // They are not somewhere else all of a sudden.
            const [p, q] = [at(r, i, b.since - 1e-6), at(r, i, b.since + 1e-6)];
            expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(0.001);
          }
        }
      expect(seen).toBeGreaterThan(10);
    }
  });

  test('goes where one of them calls instead', () => {
    let called = 0;
    for (const r of balls(0, 120, false)) {
      const two = waiting(r);
      const first = Math.min(...two.flatMap((i) => r.onward[i]!.map((b) => b.since)));
      if (first === Infinity) continue;
      called++;
      const were = two.map((i) => Math.abs(at(r, i, first + 0.05).y));
      r.call(teamOf(two[0]), first + 0.05, 'back');
      // At a jog, so not all the way, after a step to come to a stop for whoever was running. And nothing takes them to the net again.
      const end = chances(r).at(-1)!;
      two.forEach((i, k) => {
        expect(Math.abs(r.bodyOf(i, end).ty)).toBeGreaterThanOrEqual(were[k]! - 0.7);
        for (const b of r.onward[i]!) expect(Math.abs(b.ty)).toBeGreaterThanOrEqual(Math.abs(b.y) - 0.7);
      });
    }
    expect(called).toBeGreaterThan(20);
  });

  test('is in the picture where the engine has it', () => {
    let seen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const r = new Rally(context(seed, 0)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) {
        const ch = decide(r, newChoice());
        const { t } = r.contacts[ch.contact]!;
        const two = r.shots > 0 ? waiting(r) : [];
        const since = film.strokes.at(-1)?.at ?? 0;
        const last = two.map((i) => ({ i, on: r.onward[i]!.some((b) => b.since < t), ...at(r, i, t - 0.001) }));
        shoot(film, r, ch);
        for (const { i, on, x, y } of last) {
          if (!on) continue;
          seen++;
          const p = place(film, i, since + t - 0.001, spot());
          expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(0.02);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
  });
});

test('points from before it have none of this', () => {
  for (const r of [...balls(0, 40, true, Rules.Tapped), ...balls(0, 40, false, Rules.Tapped)]) expect(r.onward.every((on) => on.length === 0)).toBe(true);
});
