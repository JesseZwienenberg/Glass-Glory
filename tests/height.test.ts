import { describe, expect, test } from 'vitest';
import { newFilm, shoot } from '../src/match/film.ts';
import { waysOf } from '../src/match/options.ts';
import { ARM, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import type { Shot } from '../src/sim/types.ts';

const OVERHEADS: readonly Shot[] = ['bandeja', 'vibora', 'smash', 'kick', 'rulo'];

/** Every moment in these rallies at which somebody can hit a ball over their head. */
function highs(rating: number, seeds: number, rules: Rules | null = null): Rally[] {
  const all: Rally[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const p = (k: number) => makePlayer({ id: `h${seed}-${k}`, rating });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    if (rules !== null) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      if (r.contacts[Kind.Overhead]!.ok) all.push(new Rally(ctx).copyFrom(r));
      r.play(decide(r, newChoice()));
    }
  }
  return all;
}
const heights = (list: readonly Rally[]): number[] => list.map((r) => r.contacts[Kind.Overhead]!.z).sort((a, b) => a - b);
const at = (list: readonly number[], share: number): number => list[Math.floor(share * (list.length - 1))]!;

describe('how high an overhead is hit', () => {
  test.each([7.6, 4, 0.5])('where a stretched arm gets to it, at level %s', (rating) => {
    const z = heights(highs(rating, 250));
    expect(z.length).toBeGreaterThan(60);
    expect(at(z, 0.5)).toBeGreaterThan(2.15);
    expect(at(z, 0.5)).toBeLessThan(ARM.best);
    // Now and then it takes a jump, because the ball would be gone.
    expect(at(z, 0.8)).toBeLessThan(ARM.best + 0.1);
    expect(z.at(-1)).toBeLessThanOrEqual(ARM.reach);
  });

  test('was a lot higher in points from before that, and those stay as they were', () => {
    expect(at(heights(highs(0.5, 200, Rules.Strewn)), 0.5)).toBeGreaterThan(2.55);
  });

  test('is where the line on the screen begins, for every one of them', () => {
    let seen = 0;
    for (const r of highs(3, 60)) {
      const { z } = r.contacts[Kind.Overhead]!;
      for (const shot of waysOf(r).find((w) => w.kind === Kind.Overhead)!.shots.filter((s) => OVERHEADS.includes(s))) {
        const ch = { ...decide(r, newChoice()), contact: Kind.Overhead, shot, risk: 'normal' as const, power: 0, tx: 0, ty: Math.sign(-r.contacts[Kind.Overhead]!.y) * 6, px: NaN, py: NaN };
        expect(previewShot(r, ch).flight.z[0]).toBeCloseTo(z, 3);
        const q = new Rally(r.ctx).copyFrom(r);
        q.history = [];
        expect(shoot(newFilm(q), q, ch).path.keys[3]).toBeCloseTo(z, 3);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(60);
  });

  test('is too high for a víbora when it takes a real jump', () => {
    let jumps = 0;
    for (const r of [3, 0.5].flatMap((rating) => highs(rating, 300))) {
      const way = waysOf(r).find((w) => w.kind === Kind.Overhead)!;
      const jump = way.contact.z > ARM.side;
      if (jump) jumps++;
      // Whoever has not had the time to get ready for more only has the smash: see `PREPARED`.
      expect(way.shots.includes('vibora')).toBe(!jump && way.shots.length > 1);
      expect(way.shots).toContain('smash');
    }
    expect(jumps).toBeGreaterThan(2);
  });
});
