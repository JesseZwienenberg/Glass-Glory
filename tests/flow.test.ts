/** In a long rally everybody gets a little better and a little more daring, and nothing else changes. */
import { describe, expect, test } from 'vitest';
import { trickFor, type Occasion } from '../src/match/tricks.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, playOut } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { FLOW, Rally, daringIn, flowOf, newChoice, strainOf } from '../src/sim/rally.ts';
import type { SimPair } from '../src/sim/types.ts';

const pair = (id: string, rating: number): SimPair => ({ players: [makePlayer({ id: `${id}1`, rating, traits: null }), makePlayer({ id: `${id}2`, rating, traits: null })], chemistry: 0.5, tactic: 'balanced' });
/** The rules as they were right before this. */
const BEFORE = Math.max(...Object.values(Rules).filter((n) => n < Rules.Flow)) as Rules;
function court(rating: number, rules: Rules = NOW): PointContext {
  const ctx = contextOf([pair('a', rating), pair('b', rating)], mindOf);
  playBy(ctx, rules);
  return ctx;
}

describe('a long rally', () => {
  const ctx = court(3);
  const after = (shots: number, c = ctx): number => flowOf({ ctx: c, shots });

  test('counts from ten strokes on, grows with every stroke and is there in full at twenty', () => {
    expect([0, 1, 5, 9].map((n) => after(n))).toEqual([0, 0, 0, 0]);
    for (let n = 10; n <= 20; n++) expect(after(n)).toBeGreaterThan(after(n - 1));
    expect(after(20)).toBe(1);
    expect(after(60)).toBe(1);
  });

  test('is nothing special in points that were played before this was there', () => {
    const old = court(3, BEFORE);
    expect(after(40, old)).toBe(0);
    expect(daringIn({ ctx: old, shots: 40 })).toBe(1);
  });

  test('makes all four as much more accurate, and only a little', () => {
    const r = new Rally(ctx).start(5, 0, true);
    const strains = (shots: number): number[] => ctx.seats.map((s) => ((r.shots = shots), strainOf(r, s, 0)));
    const [early, late] = [strains(4), strains(25)];
    late.forEach((v, i) => expect(v / early[i]!).toBeCloseTo(1 - FLOW.sure, 10));
    expect(FLOW.sure).toBeGreaterThan(0.05);
    expect(FLOW.sure).toBeLessThan(0.2);
  });

  test('the ring on the floor is the real one: a little smaller, and never more than an eighth', () => {
    const r = new Rally(ctx).start(5, 0, true);
    const ch = newChoice();
    for (let seed = 1, seen = 0; seen < 12; seed++) {
      r.start(seed, seed % 4, seed % 2 === 0);
      while (!r.over && r.shots < 4) r.play(decide(r, ch));
      if (r.over) continue;
      seen++;
      decide(r, ch);
      const ring = (shots: number): { long: number; good: number } => {
        r.shots = shots;
        const { ellipse, chanceIn } = previewShot(r, ch);
        return { long: ellipse.long, good: chanceIn };
      };
      const [early, late] = [ring(4), ring(25)];
      expect(late.long).toBeLessThan(early.long);
      expect(late.long).toBeGreaterThan(0.875 * early.long);
      expect(late.good).toBeGreaterThanOrEqual(early.good - 0.02);
    }
  });

  test('changes nothing about a point that is over by then', () => {
    const [now, old] = [court(3, Rules.Flow), court(3, BEFORE)];
    let short = 0;
    let other = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const [a, b] = [now, old].map((c) => playOut(new Rally(c).start(seed, seed % 4, seed % 2 === 0), newChoice())) as [Rally, Rally];
      if (b.shots <= FLOW.from) {
        short++;
        expect([a.winner, a.reason, a.shots, a.time]).toEqual([b.winner, b.reason, b.shots, b.time]);
      } else if (a.time !== b.time) other++;
    }
    expect(short).toBeGreaterThan(50);
    expect(other).toBeGreaterThan(20);
  });

  test('somebody with flair shows off a little more often then, with every ball that they would have done it with anyway', () => {
    let [usual, late] = [0, 0];
    for (let i = 0; i < 6000; i++) {
      const o: Occasion = { contact: { kind: Kind.Ground, t: 1 + i / 1e3, x: (i % 7) - 3, y: -8, z: 0.45, forehand: true, slack: 0.6, speed: 12 }, shot: 'ground', back: 0 };
      const [a, b] = [trickFor(1, o, false), trickFor(1, { ...o, daring: daringIn({ ctx, shots: 30 }) }, false)];
      if (a) {
        usual++;
        expect(b).toBe(a);
      }
      if (b) late++;
    }
    expect(usual).toBeGreaterThan(200);
    expect(late / usual).toBeGreaterThan(1.25);
    expect(late / usual).toBeLessThan(1.75);
  });
});
