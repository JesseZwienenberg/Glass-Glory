/** How high a ball comes over the net after a hard one, at the feet or on the run (`Rules.Rise`), and what walking up behind a lob is worth. */
import { describe, expect, test } from 'vitest';
import { heightSays, highOf, overNet } from '../src/match/height.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { netHeight, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { BACK, NET, lineAfter } from '../src/sim/formation.ts';
import { OVERHEADS } from '../src/sim/overheadWeights.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { decide, playOut } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { QUALITIES } from '../src/sim/qualities.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { comesUp, floatOf, flightTime, gauge, legalShots, raised, strokeOf } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';

const context = (seed: number, rating: number): PointContext => {
  const p = (k: number): SimPlayer => makePlayer({ id: `h${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Somebody who is ordinary for their level in everything, except for how well they block. */
const blocker = (rating: number, blocking = 0): SimPlayer => ({ ...makePlayer({ id: 'b', rating }), qualities: { ...Object.fromEntries(QUALITIES.map((q) => [q, 0])), blocking } as SimPlayer['qualities'] });
/** A volley at the net: an easy one, unless `ball` says so. */
const volley = (ball: Partial<Contact> = {}): Contact => Object.assign(new Contact(), { ok: true, kind: Kind.Volley, t: 0.6, x: 1, y: -2.5, z: 1.2, vy: -9, vz: -1, slack: 0.5, comfort: 0.8, beside: 0.5 }, ball);
const rise = (p: SimPlayer, ball: Partial<Contact>, rules?: Rules): number => gauge(p, volley(ball), rules).rise;
const SMASH = { vy: -21, slack: 0.15 };

describe('how high a ball may come up', () => {
  test('is as low as they like after an easy ball, and more after a fast one, a low one, one full of spin, or on the run', () => {
    for (const level of [0, 3, 6]) {
      const p = blocker(level);
      expect(rise(p, {})).toBeLessThan(0.03);
      for (const hard of [{ vy: -20 }, { z: 0.3 }, { heavy: 0.4 }, { walk: 1, z: 0.6 }]) expect(rise(p, hard), JSON.stringify(hard)).toBeGreaterThan(rise(p, {}) + 0.1);
      expect(rise(p, { ...SMASH, z: 0.3 })).toBeGreaterThan(rise(p, { z: 0.3 }));
      expect(rise(p, { ...SMASH, beside: 1.5 })).toBeGreaterThan(rise(p, SMASH));
    }
  });

  test('makes a really fast ball hard to block even straight at the racket, above all for a poor blocker and at a low level', () => {
    const [good, usual, poor] = [12, 0, -12].map((q) => rise(blocker(0, q), SMASH)) as [number, number, number];
    expect(good).toBeGreaterThan(0.1);
    expect(good).toBeLessThan(0.35);
    expect(usual).toBeGreaterThan(1.3 * good);
    expect(poor).toBeGreaterThan(1.3 * usual);
    expect(rise(blocker(5), SMASH)).toBeGreaterThan(1.3 * usual);
  });

  test('is up and never out: half of the time it is as low as it was meant, and it always lands in the same place', () => {
    for (const ball of [SMASH, { ...SMASH, z: 0.3 }]) {
      const p = blocker(0);
      const c = gauge(p, volley(ball));
      const s = strokeOf(context(1, 0).seats[0]!.skills, { shot: 'volley', risk: 'normal', power: 0, spin: 0 });
      const time = flightTime(c, s, 2, 6);
      // A level 0 gives a hard ball a bit of height in any case, see `CALM`.
      const always = floatOf(c, s);
      expect(always).toBeLessThan(0.45);
      for (const luck of [-2, -1, 0]) expect(comesUp(c, s, luck)).toBe(always);
      const [one, two] = [comesUp(c, s, 1), comesUp(c, s, 2)];
      expect(one - always).toBeCloseTo(c.rise, 5);
      expect(two).toBeGreaterThan(one);
      expect(raised(time, c, s, 6, one)).toBeGreaterThan(time);
      expect(raised(time, c, s, 6, two)).toBeGreaterThan(raised(time, c, s, 6, one));
      // Whoever swings right through it keeps it lower, and pays with accuracy.
      expect(comesUp(c, strokeOf(context(1, 0).seats[0]!.skills, { shot: 'volley', risk: 'bold', power: 1, spin: 0 }), 1) - always).toBeLessThan(0.6 * (one - always));
    }
  });

  test('costs no more balls than before, and gives the others a high one', () => {
    const count = (rules: Rules): { gone: number; high: number; n: number } => {
      const out = { gone: 0, high: 0, n: 0 };
      for (let seed = 1; seed <= 1500; seed++) {
        const ctx = context(seed, 1);
        playBy(ctx, rules);
        const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
        r.history = [];
        while (!r.over) r.play(decide(r, newChoice()));
        r.history.forEach((s, i) => {
          if (s.contact.kind !== Kind.Volley || s.contact.speed < 14) return;
          out.n++;
          if (r.over && i === r.history!.length - 1 && r.winner !== teamOf(s.hitter)) out.gone += r.reason === 'net' || r.reason === 'out' ? 1 : 0;
          const over = Math.abs(s.contact.y / s.launch.vy);
          if (s.contact.z + s.launch.vz * over - 4.9 * over * over > netHeight(0) + 1) out.high++;
        });
      }
      return out;
    };
    const [before, now] = [count(Rules.Post), count(Rules.Rise)];
    expect(before.n).toBeGreaterThan(150);
    expect(now.n).toBeGreaterThan(150);
    expect(now.gone / now.n).toBeLessThan(before.gone / before.n + 0.03);
    expect(now.high / now.n).toBeGreaterThan(before.high / before.n + 0.05);
  });

  test('is not there in points from before', () => {
    expect(rise(blocker(0), { ...SMASH, z: 0.3 }, Rules.Post)).toBe(0);
    expect(rise(blocker(0), { ...SMASH, z: 0.3 }, Rules.Rise)).toBeGreaterThan(0);
  });
});

describe('a pair behind its own lob', () => {
  const goes = (level: number, lands: number, rules: Rules = Rules.Rise): number => {
    const ctx = context(1, level);
    playBy(ctx, rules);
    return lineAfter(ctx, 0, 'lob', 8, lands, 1.8, true);
  };

  test('walks up against weak players whenever it is over their heads, and against good ones only when it is deep', () => {
    for (const level of [0, 2, 5, 8]) {
      expect(goes(level, 6)).toBe(BACK);
      expect(goes(level, 8.7)).toBe(NET);
    }
    expect([goes(0, 7.5), goes(2, 7.2), goes(5, 7.2), goes(8, 6.7)]).toEqual([BACK, BACK, NET, NET]);
    expect(goes(0, 7.5, Rules.Post)).toBe(NET);
  });

  // What walking up is worth is measured with many more balls: `docs/ENGINE.md`, "Walking up behind a lob".
  test('gets something else than a kick from too far back', () => {
    expect(OVERHEADS.back[0]).toBeLessThan(-0.02);
    expect(OVERHEADS.long[0] + OVERHEADS.long[1]).toBeLessThan(0);
  });
});

describe('a lob with a pair that walks up behind it (`Rules.Between`)', () => {
  type Spot = { x: number; y: number; vx: number; vy: number };
  /** Lobs that land `lands` metres from the net and a pair that walks up behind them: what the others play, by the rules of before and by those of now, and how often they win the same point with it. */
  const answers = (lands: number, points: number): { n: number; smashed: number; gap: [number, number]; won: [number, number] } => {
    const out = { n: 0, smashed: 0, gap: [0, 0] as [number, number], won: [0, 0] as [number, number] };
    const w = newChoice();
    for (let seed = 1; seed <= points; seed++) {
      const r = new Rally(context(seed, 1)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      while (!r.over) {
        const own = { ...decide(r, newChoice()) };
        const c = r.contacts[own.contact]!;
        const team = teamOf(r.hitter);
        const [a, b] = [2 - 2 * team, 3 - 2 * team].map((k) => {
          const spot = { x: 0, y: 0, vx: 0, vy: 0 };
          bodyAt(r.bodyOf(k, c.t), r.ctx.seats[k]!.legs, c.t, spot);
          return spot;
        }) as [Spot, Spot];
        const up = Math.abs(a.y) < 5 && Math.abs(b.y) < 5;
        const high = (c.kind === Kind.Overhead || c.kind === Kind.High) && c.walls === 0;
        // One that only just came back falls short, wherever it was meant to go.
        if (up && high && r.incoming === 'lob' && !r.history!.at(-1)?.weak) {
          out.n++;
          playBy(r.ctx, Rules.Skim);
          const then = { ...decide(r, newChoice()) };
          playBy(r.ctx, NOW);
          if (own.shot === 'kick' || own.shot === 'smash') out.smashed++;
          for (const [k, o] of [then, own].entries()) {
            if (['bandeja', 'vibora'].includes(o.shot) && Math.abs(o.tx - (a.x + b.x) / 2) < 0.3 && Math.abs(o.ty) < 5.8) out.gap[k]!++;
            for (let i = 0; i < 6; i++) {
              const t = new Rally(r.ctx).copyFrom(r);
              t.seed = hash(seed, i, 3);
              t.play({ ...o });
              if (playOut(t, w).winner === team) out.won[k]! += 1 / 6;
            }
          }
        }
        // Every ball from the back at two people at the net is a lob, and up they go.
        const lob = up && Math.abs(c.y) > 6 && r.strokes > 1 && legalShots(c, r.isReturn).some((x) => x.name === 'lob');
        r.play(lob ? { ...own, shot: 'lob', risk: 'normal', power: 0, spin: 0, tx: 0, ty: -Math.sign(c.y) * lands } : own);
        if (lob && !r.over) {
          // Since `Rules.Wish` nobody does that any more behind such a short one.
          playBy(r.ctx, Rules.Between);
          r.call(team, 0.4, 'up');
          playBy(r.ctx, NOW);
        }
      }
    }
    return out;
  };

  test('is smashed or gets a calm ball between the two when it is short, and that wins more than what the others played before', () => {
    const { n, gap, won, smashed } = answers(5.4, 500);
    expect(n).toBeGreaterThan(150);
    // One in twenty, in these points.
    expect(gap[0] / n).toBeLessThan(0.07);
    // Since `Rules.Hammer` whoever has the time for it smashes it, and that leaves one in twelve for the calm ball, and one in thirty since `Rules.Returns`.
    expect(gap[1] / n).toBeGreaterThan(0.015);
    expect(smashed / n).toBeGreaterThan(0.5);
    expect(won[1] / n).toBeGreaterThan(won[0] / n + 0.03);
  });

  test('and hardly ever when it is deep: nobody sees that from far back', () => {
    const { n, gap } = answers(8.8, 250);
    expect(n).toBeGreaterThan(20);
    // Since `Rules.Patient` some of these lobs fall short: 7 in 100 of them, and 9 over other points.
    expect(gap[1] / n).toBeLessThan(0.13);
  });
});

describe('what I see of it before I choose', () => {
  const seen = (() => {
    const all: { r: Rally; c: Contact; high: number; says: string; net: { x: number; z: number } | null; rise: number }[] = [];
    for (let seed = 1; seed <= 150; seed++) {
      const r = new Rally(context(seed, 0)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const own = { ...decide(r, newChoice()) };
        const c = new Contact();
        c.copy(r.contacts[own.contact]!);
        const p = previewShot(r, own);
        all.push({ r, c, high: highOf(p), says: heightSays(c, p), net: overNet(p.flight), rise: p.rise });
        r.play(own);
      }
    }
    return all;
  })();

  test('arrows only for a ball that may come up for real, and most balls have none', () => {
    const marked = seen.filter((s) => s.high > 0);
    expect(marked.length).toBeGreaterThan(20);
    // It was 0.17 before `Rules.Patient`: now a soft ball off a good volley has them too. And the best volley better since `Rules.Sharp`.
    expect(marked.length / seen.length).toBeLessThan(0.36);
    // One in five thousand is hit so hard and so flat that it takes the tape with it, and then there is nothing to put them on.
    expect(marked.filter((s) => !s.net).length).toBeLessThan(3);
    for (const { rise, net } of marked) {
      expect(rise).toBeGreaterThan(0.3);
      if (!net) continue;
      // They stand on the net, right above the tape or higher.
      expect(net.z).toBeGreaterThan(netHeight(net.x) - 0.1);
      expect(Math.abs(net.x)).toBeLessThan(6);
    }
    expect(new Set(marked.map((s) => s.high)).size).toBeGreaterThan(1);
  });

  test('and one short line that says why', () => {
    for (const s of seen) {
      expect(s.says === '').toBe(s.high === 0);
      expect(s.says.length).toBeLessThan(75);
    }
    expect(new Set(seen.map((s) => s.says)).size).toBeGreaterThan(4);
  });
});
