/** What a víbora is for (`Rules.Viper`): the sharper one of the two from close enough. From far back a bandeja is as good. */
import { describe, expect, test } from 'vitest';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { SPINS, gauge, paceOf, strokeOf, type Swing } from '../src/sim/shots.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `v${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** How fast somebody hits a high ball that drops at their ease, `far` metres from the net. */
const fast = (rating: number, rules: Rules, shot: Swing['shot'], power: number, spin: number, far: number): number => {
  const ctx = context(rating, 1, rules);
  const c = Object.assign(new Contact(), { ok: true, kind: Kind.Overhead, t: 1.5, time: 1.5, x: 1, y: -far, z: 2.35, vy: -4, vz: -8, slack: 0.8, comfort: 0.9, arm: true });
  return paceOf(strokeOf(ctx.seats[0]!.skills, { shot, risk: 'normal', power, spin }), gauge(ctx.seats[0]!.player, c, ctx.rules));
};
const USUAL = SPINS.vibora.usual;

describe('a víbora with everything in it', () => {
  test.each([0, 3])('is slower at level %s, from everywhere', (rating) => {
    for (const far of [3, 5, 7.5]) {
      const kept = fast(rating, NOW, 'vibora', 1, 1, far) / fast(rating, Rules.Earned, 'vibora', 1, 1, far);
      expect(kept).toBeLessThan(0.9);
      expect(kept).toBeGreaterThan(0.75);
    }
  });

  test('is still the sharper one of the two, above all from close to the net', () => {
    const sharper = (far: number): number => fast(0, NOW, 'vibora', 1, 1, far) / fast(0, NOW, 'bandeja', 1, 1, far);
    expect(sharper(3)).toBeGreaterThan(1.12);
    expect(sharper(7.5)).toBeGreaterThan(0.95);
    expect(sharper(7.5)).toBeLessThan(1.03);
  });

  test('and a calm one is what it was from close by, and a little slower from far back', () => {
    const kept = (far: number): number => fast(0, NOW, 'vibora', 0, USUAL, far) / fast(0, Rules.Earned, 'vibora', 0, USUAL, far);
    expect(kept(2.5)).toBeCloseTo(1, 5);
    expect(kept(7.5)).toBeLessThan(0.97);
  });
});

test('computer players hit a bandeja more often than they did, and until `Rules.Crossed` more often than a víbora', () => {
  const count = (rules: Rules): Record<string, number> => {
    const n: Record<string, number> = { bandeja: 0, vibora: 0, rulo: 0 };
    for (let s = 1; s <= 500; s++) {
      const r = new Rally(context(0, s % 40, rules)).start(s, s % 4, s % 2 === 0);
      while (!r.over) {
        const ch = decide(r, newChoice());
        if (ch.shot in n) n[ch.shot]!++;
        r.play(ch);
      }
    }
    return n;
  };
  const [now, last, before, then] = [count(NOW), count(Rules.Eager), count(Rules.Patient), count(Rules.Earned)];
  expect(before['bandeja']).toBeGreaterThan(1.2 * then['bandeja']!);
  expect(before['bandeja']).toBeGreaterThan(before['vibora']! + before['rulo']!);
  // Since `Rules.Hammer` whoever has time for it smashes a lob within reach of the net, and that takes away a good part of the bandejas.
  expect(last['bandeja']).toBeLessThan(0.75 * before['bandeja']!);
  expect(last['bandeja']).toBeGreaterThan(1.4 * last['vibora']!);
  // And since `Rules.Crossed` they play many more víboras, across the court (`crossed.test.ts`), and not in the place of all those bandejas.
  expect(now['vibora']).toBeGreaterThan(1.6 * last['vibora']!);
  expect(now['bandeja']).toBeGreaterThan(0.5 * last['bandeja']!);
});
