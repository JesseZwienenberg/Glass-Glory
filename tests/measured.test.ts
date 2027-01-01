/** What was measured in real rallies (`Rules.Measured`): good players leave the smash out from far back, and a pair at the net stands a little further from it. */
import { describe, expect, test } from 'vitest';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { BACK, FURTHER, NET, lineDepth } from '../src/sim/formation.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';

const BEFORE = Rules.Flow;
const fourOf = (seed: number, rating: number, rules: Rules): PointContext => {
  const p = (k: number) => makePlayer({ id: `m${seed >> 3}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};

/** How many of the overheads from this far are a smash or a kick. */
function smashed(rating: number, rules: Rules, points = 900): (from: number, to: number) => number {
  const all: [from: number, hard: boolean][] = [];
  const ch = newChoice();
  for (let seed = 1; seed <= points; seed++) {
    const r = new Rally(fourOf(seed, rating, rules)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      if (ch.contact === Kind.Overhead) all.push([Math.abs(r.contacts[ch.contact]!.y), ch.shot === 'smash' || ch.shot === 'kick']);
      r.play(ch);
    }
  }
  return (from, to) => {
    const some = all.filter(([y]) => y >= from && y < to);
    expect(some.length).toBeGreaterThan(40);
    return some.filter(([, hard]) => hard).length / some.length;
  };
}

describe('a professional', () => {
  const now = smashed(0, NOW);
  const before = smashed(0, BEFORE);
  test('smashes a lot less from 6 metres and further', () => {
    // Over 6,000 points 12 in 100 from 6 to 7 metres, and 31 before.
    expect(now(6, 10)).toBeLessThan(0.18);
    expect(now(6, 10)).toBeLessThan(before(6, 10) - 0.06);
  });
  test('and still punishes a short lob', () => {
    expect(now(0, 4)).toBeGreaterThan(0.88);
    expect(now(4, 5)).toBeGreaterThan(before(4, 5) - 0.1);
  });
});

test('at level 3, where a smash from far back still wins points, they play on as before', () => {
  expect(Math.abs(smashed(3, NOW)(5, 10) - smashed(3, BEFORE)(5, 10))).toBeLessThan(0.12);
});

test('a pair at the net stands half a metre further from it, and at the back where it stood', () => {
  const [now, before] = [fourOf(8, 0, NOW), fourOf(8, 0, BEFORE)];
  for (const i of [0, 1, 2, 3]) {
    expect(lineDepth(now, i, NET) - lineDepth(before, i, NET)).toBeCloseTo(FURTHER, 9);
    expect(lineDepth(now, i, BACK)).toBe(lineDepth(before, i, BACK));
  }
});
