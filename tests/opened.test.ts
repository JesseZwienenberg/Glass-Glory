/** Going up behind a ball that the two at the net let through, and how far back a pair waits (`Rules.Opened`). */
import { beforeAll, describe, expect, test } from 'vitest';
import { Kind, type ContactKind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { BACK, BACK_DEPTH, NET, WAITS, lineDepth } from '../src/sim/formation.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, playOut } from '../src/sim/policy.ts';
import { OPENED, Rally, newChoice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';

/** Two pairs, the first of them of level `us` and the other one of level `them`. */
const context = (us: number, them = us, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `o${seed}-${k}`, rating: k < 2 ? us : them });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const depth = (r: Rally, i: number, t: number): number => Math.abs(bodyAt(r.bodyOf(i, t), r.ctx.seats[i]!.legs, t, spot).y);
const pairOf = (r: Rally): [number, number] => [2 * teamOf(r.hitter), 2 * teamOf(r.hitter) + 1];
/** The two who have just hit the ball. */
const hitters = (r: Rally): [number, number] => (pairOf(r)[0] === 0 ? [2, 3] : [0, 1]);
const behind: readonly ContactKind[] = [Kind.Ground, Kind.Glass, Kind.Behind, Kind.Legs];

interface Moment {
  r: Rally;
  /** When the first of the pair that has just hit sets off. */
  at: number;
  /** When the others hit it, and whether they let it bounce first. */
  t: number;
  through: boolean;
}
/** Every moment in `n` points at which a pair that stays back is ready to go up. */
const moments = (rating: number, n: number, rules: Rules = NOW): Moment[] => {
  const out: Moment[] = [];
  const ch = newChoice();
  for (let g = 0; g < n; g++) {
    const ctx = context(rating, rating, g, rules);
    const r = new Rally(ctx).start(hash(g, 58), g % 4, g % 2 === 0);
    while (!r.over) {
      r.play(decide(r, ch));
      if (r.over) break;
      const two = hitters(r);
      if (r.line === NET || !two.every((i) => r.later[i] && Math.abs(r.later[i]!.ty) > 2 && Math.abs(r.later[i]!.ty) < BACK_DEPTH - 2)) continue;
      const kept = new Rally(ctx).copyFrom(r);
      decide(r, ch);
      const c = r.contacts[ch.contact]!;
      out.push({ r: kept, at: Math.min(...two.map((i) => r.later[i]!.since)), t: c.t, through: behind.includes(c.kind) });
    }
  }
  return out;
};

describe('a ball that gets past the two at the net', () => {
  let seen: Moment[] = [];
  beforeAll(() => {
    seen = moments(0, 260);
  });

  test('brings the pair at the back up, and not before it has bounced', () => {
    const went = seen.filter((m) => m.through && Math.abs(m.r.contacts[Kind.Glass]!.y) >= OPENED.from && m.t > m.at + 0.6);
    expect(went.length).toBeGreaterThan(25);
    let closer = 0;
    for (const { r, at, t } of went) for (const i of hitters(r)) closer += (depth(r, i, at) - depth(r, i, t)) / (2 * went.length);
    expect(closer).toBeGreaterThan(0.7);
    // Out of the air it is hit before they go: they are where they would have been.
    const volleys = seen.filter((m) => !m.through && m.t < m.at);
    expect(volleys.length).toBeGreaterThan(50);
    for (const { r, t } of volleys) for (const i of hitters(r)) expect(r.bodyOf(i, t)).toBe(r.bodies[i]);
  });

  test('is worth going up behind', () => {
    const went = seen.filter((m) => m.through);
    let more = 0;
    for (const { r } of went)
      for (let k = 0; k < 6; k++) {
        const won = [true, false].map((goes) => {
          const q = new Rally(r.ctx).copyFrom(r);
          q.seed = hash(r.seed, 58, k);
          if (!goes) for (const i of hitters(r)) q.later[i] = null;
          playOut(q, newChoice());
          return q.winner === teamOf(hitters(r)[0]) ? 1 : 0;
        });
        more += (won[0]! - won[1]!) / (6 * went.length);
      }
    expect(more).toBeGreaterThan(0.02);
  });

  test('does nothing for a pair that has called that it stays back, and nothing in older points', () => {
    for (const { r } of seen.slice(0, 40)) {
      const q = new Rally(r.ctx).copyFrom(r);
      const two = hitters(q);
      q.call(teamOf(two[0]), 0.15, 'back');
      expect(two.every((i) => q.later[i] === null)).toBe(true);
    }
    expect(moments(0, 40, Rules.Settled).length).toBeLessThan(0.1 * moments(0, 40).length);
  });
});

describe('where a pair waits', () => {
  const back = (us: number, them: number, rules: Rules = NOW): number => lineDepth(context(us, them, 1, rules), 0, BACK);

  test('is closer to the net against weak players than against good ones, and always behind the service line', () => {
    for (const them of [0, 1.5]) expect(back(6, them)).toBeCloseTo(BACK_DEPTH - WAITS.least, 1);
    expect(back(3, 3)).toBeLessThan(back(3, 0) - 0.2);
    for (const them of [4.5, 7]) expect(back(0, them)).toBeCloseTo(BACK_DEPTH - WAITS.most, 5);
    expect(back(0, 8)).toBeGreaterThan(6.95);
  });

  test('was further back in points from before', () => {
    for (const them of [0, 1.5]) expect(back(6, them, Rules.Eager)).toBeCloseTo(BACK_DEPTH, 1);
    expect(back(3, 3, Rules.Eager)).toBeGreaterThan(back(3, 4.5, Rules.Eager) + 0.2);
    expect(back(0, 7, Rules.Eager)).toBeCloseTo(BACK_DEPTH - WAITS.most, 5);
    expect(back(3, 7, Rules.Settled)).toBe(BACK_DEPTH);
  });
});

test('"up" at every ball after a return is no trick', () => {
  const ch = newChoice();
  let more = 0;
  const n = 900;
  for (let k = 0; k < n; k++) {
    const ctx = context(0, 0, k >> 2);
    // The other pair serves.
    const won = [false, true].map((calls) => {
      const r = new Rally(ctx).start(hash(k, 59), 2 + (k % 2), k % 4 < 2);
      for (let called = !calls; !r.over; ) {
        const ours = teamOf(r.hitter) === 0;
        r.play(decide(r, ch));
        if (called || !ours || r.over) continue;
        r.call(0, 0.15, 'up');
        called = true;
      }
      return r.winner === 0 ? 1 : 0;
    });
    more += (won[1]! - won[0]!) / n;
  }
  expect(more).toBeLessThan(0.055);
});
