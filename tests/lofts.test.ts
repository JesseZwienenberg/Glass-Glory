/** Good players at the back lob more often when both of the others are at the net, as professionals do on television (`Rules.Lofts`). */
import { describe, expect, test } from 'vitest';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { startChoice } from '../src/match/read.ts';

const fourOf = (seed: number, rating: number, rules: Rules): PointContext => {
  const p = (k: number) => makePlayer({ id: `l${seed >> 3}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};

/** What they do from the back with both of the others at the net: how many balls in 100 are a lob, off a strong volley and off any other ball. */
function lobs(rating: number, rules: Rules, points = 700): { strong: number; other: number } {
  const n = { strong: [0, 0], other: [0, 0] };
  const ch = newChoice();
  for (let seed = 1; seed <= points; seed++) {
    const r = new Rally(fourOf(seed, rating, rules)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      const c = r.contacts[ch.contact]!;
      const there = [0, 1, 2, 3].every((i) => teamOf(i) === teamOf(r.hitter) || Math.abs(r.bodyOf(i, c.t).ty) < 4.5);
      if (there && r.strokes > 1 && Math.abs(c.y) > 6.5 && (ch.contact === Kind.Ground || ch.contact === Kind.Glass)) {
        const some = c.pressed > 0.9 ? n.strong : n.other;
        some[0]!++;
        if (ch.shot === 'lob') some[1]!++;
      }
      r.play(ch);
    }
  }
  const share = ([all, up]: number[]): number => {
    expect(all).toBeGreaterThan(150);
    return (100 * up!) / all!;
  };
  return { strong: share(n.strong), other: share(n.other) };
}

describe('somebody at the back with both of the others at the net', () => {
  for (const rating of [0, 3])
    test(`lobs more often than before at level ${rating}, but not off a strong volley`, () => {
      const now = lobs(rating, NOW);
      const before = lobs(rating, Rules.Braves);
      expect(now.other).toBeGreaterThan(before.other + 12);
      // Not always the same answer: the others must not be able to walk back before it.
      expect(now.other).toBeLessThan(70);
      expect(now.strong).toBeLessThan(before.strong + 8);
    });
});

test('a high ball from far back has a calm shot ready for me at level 0, and across the court', () => {
  let [hard, calm, across] = [0, 0, 0];
  const ch = newChoice();
  for (let seed = 1; seed <= 900; seed++) {
    const r = new Rally(fourOf(seed, 0, NOW)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      const c = r.contacts[Kind.Overhead]!;
      if (ch.contact === Kind.Overhead && Math.abs(c.y) > 7) {
        const mine = startChoice(r, [c]);
        if (mine.shot === 'smash' || mine.shot === 'kick') hard++;
        else if (mine.contact === Kind.Overhead) calm++;
        if (mine.shot === 'vibora' && mine.tx * c.x < 0 && Math.abs(mine.tx) > 3) across++;
      }
      r.play(ch);
    }
  }
  expect(hard).toBeLessThan(0.15 * calm);
  expect(across).toBeGreaterThan(0.5 * calm);
});
