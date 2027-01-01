/** What is on the list of shots, and what is not. */
import { describe, expect, test } from 'vitest';
import { listed, waysOf } from '../src/match/options.ts';
import { Contact, Kind, atFoot } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_LENGTH } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { DROP_SLICE, SPINS, dropsFrom, legalShots } from '../src/sim/shots.ts';
import type { Shot } from '../src/sim/types.ts';

/** Every moment of some rallies, by the rules of `rules`. */
function* moments(level: number, rallies: number, rules?: Rules): Generator<Rally> {
  for (let seed = 1; seed <= rallies; seed++) {
    const p = (k: number) => makePlayer({ id: `l${seed}-${k}`, rating: level });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    if (rules !== undefined) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      yield r;
      r.play(decide(r, newChoice()));
    }
  }
}

describe('a bajada', () => {
  test('is only for a ball that comes high off the back glass, never for one off the side', () => {
    const seen = { back: 0, side: 0 };
    for (const r of moments(0, 250))
      for (const w of waysOf(r)) {
        const c = w.contact;
        // What to do with a smash on its way back over the net is a list of its own.
        if (!c.walls || w.kind === Kind.Leap || w.kind === Kind.Over) continue;
        if (c.aside) {
          seen.side++;
          expect(w.shots).not.toContain('bajada');
          // From outside, where the fence is too high for anything else, there is only the lob.
          expect(w.shots).toContain(w.kind === Kind.Outside ? 'lob' : w.kind === Kind.Legs ? 'tweener' : w.kind === Kind.Behind ? 'boast' : r.isReturn ? 'return' : 'ground');
        } else if (w.shots.includes('bajada')) {
          seen.back++;
          // It has just come from there, so it still moves away from it.
          expect(c.vy * Math.sign(c.y)).toBeLessThan(0);
        }
      }
    expect(seen.back).toBeGreaterThan(50);
    expect(seen.side).toBeGreaterThan(200);
  });
});

describe('a drop shot', () => {
  test('is not on the list, except right in front of my own net, and computer players still know it', () => {
    let known = 0;
    for (const r of moments(2, 120))
      for (const w of waysOf(r)) {
        if (w.kind === Kind.Outside || atFoot(w.contact)) continue;
        expect(w.shots).not.toContain('drop');
        if (legalShots(w.contact, r.isReturn).some((s) => s.name === 'drop')) known++;
      }
    expect(known).toBeGreaterThan(20);
  });

  test('is what a drive with hardly any power and some slice is, with every ball in between', () => {
    let n = 0;
    const times = [0, 0, 0, 0, 0];
    for (const r of moments(1, 200)) {
      const c = r.contacts[Kind.Ground]!;
      if (!c.ok || r.isReturn || !dropsFrom(c)) continue;
      const see = (shot: Shot, power: number, spin: number, deep = 2.4) => {
        const ch: Choice = { contact: Kind.Ground, shot, risk: 'normal', power, spin, tx: 1.5, ty: -deep * Math.sign(c.y), px: NaN, py: NaN };
        return previewShot(r, ch);
      };
      const [drop, soft] = [see('drop', 0, SPINS.drop.usual), see('ground', -1, DROP_SLICE)];
      expect(soft.speed).toBeCloseTo(drop.speed, 0);
      expect(soft.ellipse.long / drop.ellipse.long).toBeGreaterThan(0.85);
      expect(soft.ellipse.long / drop.ellipse.long).toBeLessThan(1.15);
      [-1, -0.83, -0.67, -0.5, 0].forEach((p, i) => (times[i]! += see('ground', p, 0, 7).time));
      if (++n >= 25) break;
    }
    expect(n).toBeGreaterThan(20);
    // Deep, where the net does not decide how fast it can go.
    for (let i = 1; i < times.length; i++) expect(times[i]!).toBeLessThan(0.99 * times[i - 1]!);
  });

  test('stays out of reach from the back, but not for somebody who is known for it', () => {
    const c = Object.assign(new Contact(), { kind: Kind.Ground, tidy: true, y: 7 });
    expect(dropsFrom(c)).toBe(false);
    expect(dropsFrom(Object.assign(new Contact(), c, { y: 5 }))).toBe(true);
    expect(dropsFrom(Object.assign(new Contact(), c, { flair: { dropFrom: 8 } }))).toBe(true);
    expect(dropsFrom(Object.assign(new Contact(), c, { y: HALF_LENGTH - 1, flair: { dropFrom: 8 } }))).toBe(false);
  });
});

test('points from before all this keep their list', () => {
  const seen = new Set<string>();
  for (const r of moments(1, 200, Rules.IntoNet))
    r.contacts.forEach((c) => {
      if (c.ok && c.kind !== Kind.Outside) for (const s of listed(c, r.isReturn)) seen.add(s);
      expect(c.ok && c.aside).toBe(false);
    });
  expect(seen).toContain('drop');
  expect(seen).toContain('bajada');
});
