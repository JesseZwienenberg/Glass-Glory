/** A pair at the net stays together (`Rules.Together`): how far apart they are when the others hit, who closes the middle, and who goes along with whom. */
import { describe, expect, test } from 'vitest';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { BACK, NET, TOGETHER, coverSpot, homeOf, lineDepth, spotX } from '../src/sim/formation.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { usualLine } from '../src/match/options.ts';

const context = (seed: number, rating: number, rules: Rules = Rules.Together): ReturnType<typeof contextOf> => {
  const p = (k: number, side: 'left' | 'right') => makePlayer({ id: `together${seed}-${k}`, rating, side });
  const ctx = contextOf([{ players: [p(0, 'left'), p(1, 'right')], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2, 'left'), p(3, 'right')], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, rules);
  return ctx;
};
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

interface Moment {
  gap: number;
  /** How much further back whoever is far from the ball stands. */
  behind: number;
  /** Metres of the ball from the middle and from the net. */
  aside: number;
  depth: number;
}
/** A pair that stands at the net, every time that the others hit. */
function moments(rating: number, rules: Rules, points = 700): Moment[] {
  const out: Moment[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const r = new Rally(context(seed, rating, rules)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    while (!r.over) r.play(decide(r, newChoice()));
    for (const { hitter, contact, bodies } of r.history.slice(2)) {
      const them = (teamOf(hitter) === 0 ? [2, 3] : [0, 1]).map((i) => bodies[i]!);
      if (them.some((b) => Math.abs(b.y) > 5.5)) continue;
      const side = Math.sign(contact.x);
      const [far, near] = them.sort((a, b) => (a.x - b.x) * side) as [(typeof them)[0], (typeof them)[0]];
      out.push({ gap: (near.x - far.x) * side, behind: Math.abs(far.y) - Math.abs(near.y), aside: Math.abs(contact.x), depth: Math.abs(contact.y) });
    }
  }
  return out;
}

describe('a pair at the net', () => {
  for (const level of [0, 5])
    test(`leaves no big gap in the middle at level ${level}, as professionals do`, () => {
      const [before, now] = [Rules.Rolled, Rules.Together].map((rules) => moments(level, rules).filter((m) => m.depth < 4)) as [Moment[], Moment[]];
      expect(now.length).toBeGreaterThan(300);
      const gap = (list: Moment[]): number => mean(list.map((m) => m.gap));
      const big = (list: Moment[]): number => list.filter((m) => m.gap > 4.5).length / list.length;
      expect(gap(now)).toBeGreaterThan(3.2);
      expect(gap(now)).toBeLessThan(3.8);
      expect(gap(now)).toBeLessThan(gap(before) - 0.3);
      expect(big(now)).toBeLessThan(0.12);
      expect(big(now)).toBeLessThan(big(before) / 2);
    });

  test('stands with the one who is far from the ball a bit further back', () => {
    const wide = moments(0, Rules.Together).filter((m) => m.aside > 2);
    expect(mean(wide.map((m) => m.behind))).toBeGreaterThan(0.1);
    const ctx = context(1, 0);
    for (const i of [0, 1, 2, 3]) {
      const side = Math.sign(homeOf(ctx, i, false));
      expect(lineDepth(ctx, i, NET, -3 * side)).toBeCloseTo(lineDepth(ctx, i, NET) + 2 * TOGETHER.behind, 9);
      expect(lineDepth(ctx, i, NET, 3 * side)).toBe(lineDepth(ctx, i, NET));
      expect(lineDepth(ctx, i, BACK, -3 * side)).toBe(lineDepth(ctx, i, BACK));
    }
  });

  test('goes along when one of the two is pulled aside, but not far over the middle', () => {
    const at = { x: 0, y: 0 };
    for (const rules of [Rules.Rolled, Rules.Together]) {
      const ctx = context(2, 1, rules);
      for (const i of [0, 1, 2, 3]) {
        const side = Math.sign(homeOf(ctx, i, false));
        const depth = 3 * -facing(teamOf(i));
        coverSpot(ctx, i, -3 * side, depth, at);
        if (rules === Rules.Together) expect(Math.abs(at.x + 3 * side)).toBeLessThanOrEqual(TOGETHER.rope[NET]! + 1e-9);
        else expect(Math.abs(at.x + 3 * side)).toBeGreaterThan(4);
        coverSpot(ctx, i, -4.9 * side, depth, at);
        expect(at.x * side).toBeGreaterThanOrEqual(-TOGETHER.past - 1e-9);
      }
    }
  });

  test('stands at the back as it did, and by older rules everywhere', () => {
    const [then, now] = [context(3, 4, Rules.Rolled), context(3, 4)];
    for (const i of [0, 1, 2, 3])
      for (const x of [-3, 0, 2]) {
        expect(spotX(now, i, BACK, x)).toBe(spotX(then, i, BACK, x));
        expect(lineDepth(then, i, NET, x)).toBe(lineDepth(then, i, NET));
      }
  });

  test('closes the middle while one of them is still out at the side, and my own player does that too', () => {
    let helped = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const r = new Rally(context(seed, 0)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const h = r.hitter;
        r.play(decide(r, newChoice()));
        if (r.over || teamOf(r.hitter) === teamOf(h) || r.line !== NET || r.later.some(Boolean)) continue;
        for (const i of [h, h ^ 1]) {
          const plain = spotX(r.ctx, i, NET, r.landX);
          const [x] = usualLine(r, i);
          if (Math.abs(x - plain) < 0.05) continue;
          helped++;
          // Always inwards, only for whoever is far from the ball, and not past the middle.
          const side = Math.sign(homeOf(r.ctx, i, false));
          expect(x * side).toBeLessThan(plain * side);
          expect(x * side).toBeGreaterThanOrEqual(0);
          expect(r.landX * side).toBeLessThan(0);
        }
      }
    }
    expect(helped).toBeGreaterThan(20);
  });
});
