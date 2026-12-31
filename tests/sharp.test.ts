/** How the very best judge a ball (`Rules.Sharp`, `insight.ts`). */
import { describe, expect, test } from 'vitest';
import { isSmash, punishes } from '../src/match/smash.ts';
import { STANDS, startChoice } from '../src/match/read.ts';
import { FULL_REVIEW, planFor } from '../src/match/review.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { LOOKS, insight, seen } from '../src/sim/insight.ts';
import { INSIGHT } from '../src/sim/insightWeights.ts';
import { makePlayer, mindOf, sharpnessOf } from '../src/sim/players.ts';
import { decide, notice } from '../src/sim/policy.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { rollOnce } from '../src/sim/rollout.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `e${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** Takes the eye away from one of the pairs. */
const dull = (ctx: PointContext, team: number): PointContext => {
  for (const s of ctx.seats) if (teamOf(s.index) === team) s.mind = { ...s.mind, sharp: 0 };
  return ctx;
};
/** Plays `n` points and shows every choice. */
const play = (n: number, rating: number, look: (r: Rally, ch: Choice) => void, of = (g: number) => context(rating, g >> 1)): Rally[] => {
  const ch = newChoice();
  return Array.from({ length: n }, (_, g) => {
    const r = new Rally(of(g)).start(hash(g, 60), g % 4, g % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      look(r, ch);
      r.play(ch);
    }
    return r;
  });
};
const nothing = (): void => undefined;

describe('a master\'s eye', () => {
  test('the best have all of it, and it fades with the level', () => {
    expect(sharpnessOf(0)).toBe(1);
    for (let level = 0; level < 8; level += 0.5) expect(sharpnessOf(level + 0.5)).toBeLessThanOrEqual(sharpnessOf(level));
    expect(sharpnessOf(8)).toBe(0);
    expect(mindOf(makePlayer({ id: 'x', rating: 0, traits: null })).sharp).toBe(1);
    // With traits some choose a little better or worse than that.
    for (let i = 0; i < 200; i++) expect(mindOf(makePlayer({ id: `x${i}`, rating: 0 })).sharp).toBeGreaterThan(0.75);
  });

  test('the network fits what it looks at', () => {
    const { sizes, layers } = INSIGHT;
    expect(sizes[0]).toBe(LOOKS);
    expect(sizes[sizes.length - 1]).toBe(1);
    layers.forEach((l, k) => expect(l).toHaveLength((sizes[k]! + 1) * sizes[k + 1]!));
    let looked = 0;
    play(8, 0, (r, ch) => {
      if (ch.shot === 'serve' || !notice(r, ch)) return;
      looked++;
      for (const v of seen) expect(Math.abs(v)).toBeLessThanOrEqual(3);
      expect(Number.isFinite(insight())).toBe(true);
    });
    expect(looked).toBeGreaterThan(20);
  });

  test('it wins a lot of points for a pair of level 0', () => {
    let won = 0;
    const n = 1200;
    // Every pair serves as often with it as without.
    play(n, 0, nothing, (g) => dull(context(0, g >> 3), (g >> 2) % 2)).forEach((r, g) => { if (r.winner !== (g >> 2) % 2) won++; });
    expect(won / n).toBeGreaterThan(0.6);
  });

  test('the same ball gives the same choice, and by the rules of before nobody has it', () => {
    const list = (rules: Rules, eye: boolean): string[] => {
      const out: string[] = [];
      play(12, 0, (_, ch) => out.push(JSON.stringify(ch)), (g) => (eye ? context(0, g, rules) : dull(dull(context(0, g, rules), 0), 1)));
      return out;
    };
    expect(list(NOW, true)).toEqual(list(NOW, true));
    expect(list(NOW, true)).not.toEqual(list(NOW, false));
    expect(list(Rules.Opened, true)).toEqual(list(Rules.Opened, false));
  });

  test('two at the net hardly ever let an easy volley go by', () => {
    let [easy, gone] = [0, 0];
    play(500, 0, (r, ch) => {
      const v = r.contacts[Kind.Volley]!;
      const near = [r.hitter, r.hitter ^ 1].every((i) => Math.abs(r.bodies[i]!.y) < 4.5);
      if (!near || !v.ok || v.comfort < 0.5 || v.z < 1 || Math.abs(v.y) > 5) return;
      easy++;
      if (ch.contact === Kind.Ground || ch.contact === Kind.Glass || ch.contact === Kind.High) gone++;
    });
    expect(easy).toBeGreaterThan(300);
    // It was 7 in 100 of them, 8 times in 100 points.
    expect(gone / easy).toBeLessThan(0.04);
  });
});

describe('for my own player', () => {
  test('a smash that can win the point stands ready when there is time for it', () => {
    let seen = 0;
    play(400, 0, (r) => {
      const c = r.contacts[Kind.Overhead]!;
      if (!c.ok || c.unready >= STANDS.time || Math.abs(c.y) >= STANDS.far || c.lunge > 0 || !punishes(r, c.kind)) return;
      seen++;
      expect(isSmash(startChoice(r, [c]).shot)).toBe(true);
    });
    expect(seen).toBeGreaterThan(20);
  });

  test('what stands ready is better for somebody with that eye', () => {
    let [n, gain] = [0, 0];
    play(60, 0, (r) => {
      if (r.shots === 0) return;
      const seat = r.ctx.seats[r.hitter]!;
      const { mind } = seat;
      const now = startChoice(r);
      seat.mind = { ...mind, sharp: 0 };
      const before = startChoice(r);
      seat.mind = mind;
      if (JSON.stringify(now) === JSON.stringify(before)) return;
      n++;
      for (let k = 0; k < 12; k++) gain += (rollOnce(r, now, hash(n, k)) - rollOnce(r, before, hash(n, k))) / 12;
    });
    expect(n).toBeGreaterThan(80);
    expect(gain / n).toBeGreaterThan(0.02);
  });

  test('the coach tries out less for a master, and as much as ever for a beginner', () => {
    const [best, weak] = [0, 8].map((rating) => planFor(new Rally(context(rating)).start(1, 0, true), FULL_REVIEW));
    expect(weak).toEqual(FULL_REVIEW);
    expect(best!.field).toBeLessThan(0.6 * FULL_REVIEW.field);
    best!.rounds.forEach((n, i) => expect(n).toBeLessThan(0.8 * FULL_REVIEW.rounds[i]!));
  });
});
