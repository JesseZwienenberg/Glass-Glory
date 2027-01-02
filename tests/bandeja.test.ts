/** What a bandeja is for (`Rules.Pinned`): the others at their back glass, and an easier ball after it. Not the point itself. */
import { beforeAll, describe, expect, test } from 'vitest';
import { heightSays } from '../src/match/height.ts';
import { Contact, Kind, type ContactKind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import type { ShotPreview } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { SPINS, comesUp, gauge, legalShots, spreadFactor, strokeOf, type Swing } from '../src/sim/shots.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `b${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const swing = (shot: Swing['shot'], spin: number, power = 0): Swing => ({ shot, risk: 'normal', power, spin });

describe('all the slice there is', () => {
  const pace = (ctx: PointContext, spin: number, power = 0): number => strokeOf(ctx.seats[0]!.skills, swing('bandeja', spin, power)).pace;
  test.each([0, 3, 6])('makes a bandeja slower at level %s, and it used to cost next to nothing', (rating) => {
    const [now, then] = [context(rating), context(rating, 1, Rules.Dropping)];
    const { usual } = SPINS.bandeja;
    expect(pace(now, 1)).toBeLessThan(0.9 * pace(now, usual));
    expect(pace(then, 1)).toBeGreaterThan(0.93 * pace(then, usual));
    expect(pace(now, usual)).toBeCloseTo(pace(then, usual), 5);
  });

  test('and with everything behind it, it is still no smash', () => {
    const [now, then] = [context(0), context(0, 1, Rules.Dropping)];
    expect(pace(now, 0.5, 1)).toBeLessThan(0.9 * pace(then, 0.5, 1));
    expect(pace(now, 0.5, 1)).toBeLessThan(0.75 * strokeOf(now.seats[0]!.skills, swing('smash', SPINS.smash.usual, 1)).pace);
  });

  test('everybody sees it coming a bit earlier', () => {
    const read = (rules: Rules): number => strokeOf(context(0, 1, rules).seats[0]!.skills, swing('bandeja', 1)).read;
    expect(read(NOW)).toBeLessThan(0.9 * read(Rules.Dropping));
  });
});

describe('a ball that has to be dug out right in front of the back glass', () => {
  /** A calm ball that somebody at the back has to answer. */
  const ball = (ctx: PointContext, z: number, depth: number, kind: ContactKind = Kind.Glass): Contact => {
    const c = new Contact();
    Object.assign(c, { ok: true, kind, x: 1, y: depth, z, vy: 5, slack: 0.7, time: 1.6, walls: kind === Kind.Glass ? 1 : 0 });
    return gauge(ctx.seats[2]!.player, c, ctx.rules);
  };
  const up = (ctx: PointContext, c: Contact, luck = 1): number => comesUp(c, strokeOf(ctx.seats[2]!.skills, swing('ground', 0)), luck);
  const lob = (ctx: PointContext, c: Contact): number => spreadFactor(strokeOf(ctx.seats[2]!.skills, swing('lob', SPINS.lob.usual)), c, 1, 0, -8);

  test('comes back high, and a lob off it lands anywhere', () => {
    const [now, then] = [context(0), context(0, 1, Rules.Dropping)];
    const [low, before] = [ball(now, 0.35, 9), ball(then, 0.35, 9)];
    expect(low.pinned).toBeGreaterThan(0.5);
    expect(before.pinned).toBe(0);
    // Also without any luck: whoever holds the net gets something to hit.
    expect(up(now, low, 0)).toBeGreaterThan(0.25);
    expect(up(now, low)).toBeGreaterThan(up(then, before) + 0.4);
    expect(lob(now, low)).toBeGreaterThan(1.25 * lob(then, before));
  });

  test.each([['high enough', 0.8, 9], ['with room behind it', 0.35, 6]])('but not when it is %s', (_, z, depth) => {
    // Since `Rules.Patient` such a ball can come up for another reason: see `patient.test.ts`.
    const [now, then] = [context(0, 1, Rules.Prompt), context(0, 1, Rules.Dropping)];
    expect(ball(now, z, depth).pinned).toBe(0);
    expect(up(now, ball(now, z, depth))).toBeCloseTo(up(then, ball(then, z, depth)), 5);
  });

  test('and the arrows over the net say why', () => {
    expect(heightSays(ball(context(0), 0.35, 9), { rise: 0.9 } as ShotPreview)).toContain('right at your glass');
  });
});

describe('a deep one with all the slice, through the middle', () => {
  interface Seen { gone: number; high: number; n: number }
  /** The same balls at level 0, played by these rules: how many nobody gets to, and how often the next one is a high one for the hitter's own pair. */
  function played(rules: Rules): Seen {
    const seen: Seen = { gone: 0, high: 0, n: 0 };
    const [ch, next] = [newChoice(), newChoice()];
    for (let seed = 1; seen.n < 12000; seed++) {
      const ctx = context(0, seed);
      const other = context(0, seed, rules);
      // What the best make of it with the eye they have since `Rules.Sharp` is another matter.
      for (const s of other.seats) s.mind = { ...s.mind, sharp: 0 };
      for (let p = 0; p < 8; p++) {
        const r = new Rally(ctx).start(hash(seed, p), p % 4, p % 2 === 0);
        while (!r.over) {
          decide(r, ch);
          const c = r.contacts[Kind.Overhead]!;
          if (c.ok && c.comfort > 0.25 && legalShots(c, r.isReturn).some((s) => s.name === 'bandeja')) {
            const team = teamOf(r.hitter);
            for (let roll = 0; roll < 3; roll++) {
              const q = new Rally(ctx).copyFrom(r);
              // Everybody gets to the same balls by the same rules. Only the bandeja and what comes after it differ.
              q.ctx = other;
              q.seed = hash(seed, p, seen.n);
              seen.n++;
              q.play({ contact: Kind.Overhead, shot: 'bandeja', risk: 'normal', power: 1, spin: 1, tx: 0, ty: 8 * facing(team), px: NaN, py: NaN } as Choice);
              if (q.over) {
                seen.gone += q.winner === team ? 1 : 0;
                continue;
              }
              decide(q, next);
              q.play(next);
              if (!q.over && q.contacts.some((b) => b.ok && b.kind <= Kind.Volley && b.z > 1.35 && b.comfort > 0.3)) seen.high++;
            }
          }
          r.play(ch);
        }
      }
    }
    return seen;
  }
  let now: Seen;
  let then: Seen;
  beforeAll(() => {
    now = played(NOW);
    then = played(Rules.Dropping);
  });

  test('is hardly ever a winner by itself', () => {
    expect(now.gone / now.n).toBeLessThan(0.4 * (then.gone / then.n));
  });
  test('and brings an easy ball more often than it did', () => {
    // It was 1.2 times as often before `Rules.Steps`: whoever stands at the back has a foot under them now. Counted over 18,000 of them it is 1.05 times, and with 6,000 it goes from 1 to 1.09 by chance.
    expect(now.high / now.n).toBeGreaterThan(1.01 * (then.high / then.n));
  });
});
