/** Partners cover for each other (`Rules.Cover`): whose ball it is when it comes on the side of one of them, and who goes where when the other one takes it. */
import { describe, expect, test } from 'vitest';
import { contextOf, playBy } from '../src/sim/context.ts';
import { partnerOf, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { AS_USUAL, COVER, hasCalled, homeOf, hunterOf } from '../src/sim/formation.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import type { Tactic } from '../src/sim/types.ts';

const start = (seed: number, rating: number, rules: Rules = NOW, tactic: Tactic = 'balanced', better = 0): Rally => {
  const p = (k: number, side: 'left' | 'right') => makePlayer({ id: `cover${seed}-${k}`, rating: rating - (k === 0 ? better : 0), side });
  const ctx = contextOf([{ players: [p(0, 'left'), p(1, 'right')], chemistry: 0.5, tactic }, { players: [p(2, 'left'), p(3, 'right')], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, rules);
  const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
  r.history = [];
  return r;
};
/** Metres that the ball which is on its way to `r.hitter` comes on the side of their partner, going by the sides that they had before it was hit. */
const best = (r: Rally) => r.contacts.reduce((a, b) => (b.ok && (!a.ok || b.comfort > a.comfort) ? b : a));

interface Count {
  strokes: number;
  /** Balls that somebody plays more than a metre on the side of the partner, and how often half of the court is open when the others hit after that. */
  over: number;
  open: number;
  /** Partners who are within half a metre of each other. */
  bumps: number;
}
function count(rating: number, rules: Rules, points: number): Count {
  const n: Count = { strokes: 0, over: 0, open: 0, bumps: 0 };
  const at = [0, 1].map(() => ({ x: 0, y: 0, vx: 0, vy: 0 })) as [{ x: number; y: number; vx: number; vy: number }, { x: number; y: number; vx: number; vy: number }];
  for (let seed = 1; seed <= points; seed++) {
    const r = start(seed, rating, rules);
    while (!r.over) {
      r.play(decide(r, newChoice()));
      if (r.over || r.shots < 2) continue;
      const o = best(r);
      const a = 2 * (1 - teamOf(r.hitter));
      let near = Infinity;
      for (let t = 0.1; t < o.t; t += 0.05) {
        for (const k of [0, 1] as const) bodyAt(r.bodyOf(a + k, t), r.ctx.seats[a + k]!.legs, t, at[k]);
        near = Math.min(near, Math.hypot(at[0].x - at[1].x, at[0].y - at[1].y));
      }
      if (near < 0.5) n.bumps++;
    }
    const h = r.history!;
    n.strokes += h.length;
    for (let j = 2; j < h.length - 1; j++) {
      const [was, now, then] = [h[j - 1]!, h[j]!, h[j + 1]!];
      const mate = partnerOf(now.hitter);
      const side = Math.sign(was.bodies[mate]!.x - was.bodies[now.hitter]!.x);
      // Nor whoever throws themselves at one: that is there only because nobody could reach it.
      if (now.contact.dive > 0 || now.contact.x * side < 1 || teamOf(then.hitter) === teamOf(now.hitter)) continue;
      n.over++;
      if ([now.hitter, mate].every((i) => then.bodies[i]!.x * side > 0.3)) n.open++;
    }
  }
  return n;
}

describe('partners cover for each other', () => {
  for (const level of [0, 4])
    test(`they no longer both stand in one corner at level ${level}`, () => {
      const [before, now] = [count(level, Rules.Patient, 2000), count(level, NOW, 2000)];
      expect(before.open).toBeGreaterThan(30);
      // Longer points have more of everything.
      const more = now.strokes / before.strokes;
      // A bit more of it since `Rules.Everywhere`: while one runs in for a smash the other one has the whole back, at level 4 too.
      // And a bit more at level 0 since `Rules.Surer`: more balls come back from the back of the court (0.89 of it, 0.81 before).
      expect(now.over).toBeLessThan(before.over * more * 0.95);
      expect(now.over).toBeGreaterThan(before.over * more * 0.2);
      expect(now.open).toBeLessThan(before.open * more * 0.5);
      expect(now.bumps).toBeLessThan(before.bumps * more * 0.5 + 2);
    });

  test('whoever takes a ball in the corner of the partner has that side from then on, until there is time to go back', () => {
    const n = { over: 0, covers: 0, back: 0, short: 0 };
    // Going back is rare: three times in 1,000 points.
    for (let seed = 1; seed <= 1600; seed++) {
      const r = start(seed, 1);
      const homes = [0, 1, 2, 3].map((i) => Math.sign(r.ctx.seats[i]!.homeX));
      while (!r.over) {
        const was = r.called.map((c) => ({ ...c }));
        const { hitter: h } = r;
        r.play(decide(r, newChoice()));
        if (r.over || r.shots < 2 || r.hitter === h) continue;
        const [own, theirs] = [teamOf(h), teamOf(r.hitter)];
        const mate = partnerOf(r.hitter);
        for (const c of r.called) expect(hasCalled(c)).toBe(false);
        // A Lob Hunter goes across sooner, and not for the ball that is the easiest: `traits.test.ts` is about that.
        if (hunterOf(r.ctx, theirs) === r.hitter) continue;
        // The pair that gets the ball.
        const c = r.called[theirs];
        const o = best(r);
        const side = was[theirs]!.crossed ? homes[mate]! : homes[r.hitter]!;
        if (-side * o.x > COVER.over) n.over++;
        if (c.crossed !== was[theirs]!.crossed) {
          n.covers++;
          expect(-side * o.x).toBeGreaterThanOrEqual(COVER.over);
          expect(c.covers).toBe(c.crossed ? r.strokes : -1);
          // They go to the side that is open. Two in 1,000 end up a bit short of it, with the older rules as well: one of 1,500 was still running to the other side, for a partner who came back in through the gate (1.9).
          if (r.bodies[mate]!.tx * side < -0.9) n.short++;
          expect(r.bodies[mate]!.tx * side).toBeGreaterThan(-2.1);
          expect(Math.sign(homeOf(r.ctx, r.hitter, c.crossed))).toBe(Math.sign(o.x));
        }
        // And the pair that has just hit it goes back when it can, but not right after the ball for which they changed.
        if (r.called[own].crossed !== was[own]!.crossed) {
          n.back++;
          expect(r.called[own]).toEqual(AS_USUAL);
          expect(r.strokes).toBeGreaterThan(was[own]!.covers + 1);
          for (const i of [own * 2, own * 2 + 1]) if (Math.abs(r.landX) < 2) expect(r.bodies[i]!.tx * homes[i]!, 'or as good as there, when that is as far as they get').toBeGreaterThan(-0.3);
        }
      }
    }
    expect(n.covers).toBeGreaterThan(25);
    expect(n.covers / n.over).toBeGreaterThan(0.6);
    expect(n.back).toBeGreaterThan(0);
    expect(n.short).toBeLessThan(0.01 * n.covers + 1);
  });

  test('they only go back when they can both be there before the others hit it, and stay where they are until then', () => {
    /** Of the times that a pair goes back: how often one of them is still on the wrong half when the others hit. */
    const late = (rules: Rules, times: number): number => {
      let [n, wrong] = [0, 0];
      for (let seed = 1; seed <= 4000 && n < times; seed++) {
        const r = start(seed, 0, rules);
        let back = -1;
        while (!r.over) {
          const was = r.called.map((c) => c.covers);
          const { hitter } = r;
          r.play(decide(r, newChoice()));
          const { bodies } = r.history!.at(-1)!;
          if (back >= 0) {
            n++;
            if ([back * 2, back * 2 + 1].some((i) => bodies[i]!.x * r.ctx.seats[i]!.homeX < 0)) wrong++;
          }
          back = -1;
          const own = teamOf(hitter);
          if (!r.over && r.hitter !== hitter && was[own]! >= 0 && r.called[own].covers < 0) back = own;
        }
      }
      expect(n).toBeGreaterThanOrEqual(times);
      return wrong / n;
    };
    expect(late(Rules.Cover, 25)).toBeGreaterThan(0.3);
    expect(late(NOW, 12)).toBeLessThan(0.17);
  });

  test('a stronger player who has agreed to take every ball still does', () => {
    const taken = (rules: Rules): number => {
      let [mine, all] = [0, 0];
      for (let seed = 1; seed <= 400; seed++) {
        const r = start(seed, 4, rules, 'protectPartner', 2);
        while (!r.over) {
          r.play(decide(r, newChoice()));
          if (r.over || r.hitter > 1 || r.shots < 2) continue;
          all++;
          if (r.hitter === 0) mine++;
        }
      }
      return mine / all;
    };
    expect(Math.abs(taken(NOW) - taken(Rules.Patient))).toBeLessThan(0.06);
  });

  test('changing sides by a call goes before what they do for each other', () => {
    let seen = 0;
    for (let seed = 1; seed <= 1500 && seen < 12; seed++) {
      const r = start(seed, 1);
      while (!r.over && !(r.called[0].covers >= 0 && r.hitter > 1)) r.play(decide(r, newChoice()));
      if (r.over) continue;
      seen++;
      expect(r.called[0].crossed).toBe(true);
      r.call(0, 0.05, 'swap');
      if (r.called[0].waits) expect(hasCalled(r.called[0])).toBe(true);
      else expect(r.called[0]).toEqual(AS_USUAL);
    }
    expect(seen).toBe(12);
  });

  test('by older rules nobody does this', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = start(seed, 0, Rules.Patient);
      while (!r.over) {
        r.play(decide(r, newChoice()));
        expect(r.called).toEqual([AS_USUAL, AS_USUAL]);
      }
    }
  });
});
