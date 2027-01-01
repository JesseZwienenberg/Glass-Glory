/** A pair that is at the net only leaves it for a reason (`Rules.Holds`, `HOLDS`). */
import { describe, expect, test } from 'vitest';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { partnerOf, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { HOLDS, MID_DEPTH, NET } from '../src/sim/formation.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { SPINS, legalShots } from '../src/sim/shots.ts';

/** The rules of the points from right before this. */
const BEFORE = Rules.Crossed;
const LEVELS = [0, 3, 6];

interface Behind {
  /** Whether their pair keeps the net behind it, whether one of them walks away from it all the same, and whether one of them turns around a moment later because of a smash. */
  stays: boolean;
  strays: boolean;
  turns: boolean;
  /** How far from the net the others can hit it above their head, and 99 when they can't. */
  smash: number;
}
interface Seen {
  /** What they do behind a lob to the back glass, one that is far too short, and their own stroke that is no lob. */
  deep: Behind[];
  short: Behind[];
  own: Behind[];
  /** The most that somebody has to run on average to be in time for what they want, where 1 is their top speed. */
  fastest: number;
  won: number;
  points: number;
}

const contextAt = (rating: number, seed: number, rules: Rules): PointContext => {
  const p = (k: number) => makePlayer({ id: `n${seed >> 2}-${k}`, rating, traits: null });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};

/** Every stroke of somebody at the net whose partner is there too, and two lobs in its place when the others are at the net as well. */
function fromNet(rating: number, points: number, rules: Rules): Seen {
  const out: Seen = { deep: [], short: [], own: [], fastest: 0, won: 0, points };
  const ch = newChoice();
  const look = (r: Rally, h: number): Behind => {
    const team = [h, partnerOf(h)];
    for (const i of team) {
      const b = r.later[i];
      if (b?.over) out.fastest = Math.max(out.fastest, Math.hypot(b.tx - b.x, b.ty - b.y) / b.over / r.ctx.seats[i]!.legs.topSpeed);
    }
    return {
      stays: r.line === NET,
      strays: r.line === NET && team.some((i) => Math.abs(r.bodies[i]!.ty) > HOLDS.near),
      turns: team.some((i) => r.later[i] && Math.abs(r.later[i]!.ty) > MID_DEPTH),
      smash: r.contacts.filter((k) => k.ok && (k.kind === Kind.Overhead || k.kind === Kind.High)).reduce((y, k) => Math.min(y, Math.abs(k.y)), 99),
    };
  };
  for (let seed = 1; seed <= points; seed++) {
    const ctx = contextAt(rating, seed, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      const h = r.hitter;
      const c = r.contacts[ch.contact]!;
      const dir = teamOf(h) ? -1 : 1;
      const at = c.y * dir < 0 && Math.abs(c.y) < 4.6 && Math.abs(r.bodies[partnerOf(h)]!.y) < 4.6;
      if (at && [0, 1, 2, 3].every((i) => Math.abs(r.bodies[i]!.y) < 4.6) && legalShots(c, r.isReturn).some((s) => s.name === 'lob')) {
        for (const ty of [8.4, 4]) {
          const other = new Rally(ctx).copyFrom(r);
          other.play({ ...ch, shot: 'lob', power: 0.5, spin: SPINS.lob.usual, tx: -Math.sign(c.x || 1) * 2, ty: ty * dir });
          if (!other.over) (ty > 5 ? out.deep : out.short).push(look(other, h));
        }
      }
      const { shot } = ch;
      r.play(ch);
      if (at && !r.over && shot !== 'lob') out.own.push(look(r, h));
    }
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
const strokes = new Map(LEVELS.map((level) => [level, { now: fromNet(level, 700, NOW), before: fromNet(level, 700, BEFORE) }]));
/** A lob that the others can't hit down from close by. */
const good = (all: Seen): Behind[] => all.deep.filter((l) => l.smash > HOLDS.smash);

describe.each(LEVELS)('a pair at the net, at level %s', (rating) => {
  const { now, before } = strokes.get(rating)!;
  test('stays there behind a good lob of their own', () => {
    expect(good(now).length).toBeGreaterThan(20);
    // With weak players that is sometimes a lob that lands short, which nobody reaches above their head from close by.
    expect(share(good(now), (l) => l.stays)).toBeGreaterThan(rating === 6 ? 0.75 : 0.9);
    expect(share(good(now), (l) => l.turns)).toBeLessThan(0.1);
  });
  test('goes back behind a lob that is far too short', () => {
    const hit = now.short.filter((l) => l.smash < 4);
    expect(hit.length).toBeGreaterThan(20);
    expect(share(hit, (l) => l.stays)).toBeLessThan(0.15);
  });
  test('and hardly ever leaves it behind another ball of their own', () => {
    expect(share(now.own, (l) => l.stays)).toBeGreaterThan(0.97);
    expect(share(now.own.filter((l) => l.smash > HOLDS.smash), (l) => l.turns)).toBeLessThan(0.02);
  });
  test('and nobody who turns around after all has to run faster than they can', () => {
    expect(now.fastest).toBeLessThan(1);
    // They took the time that they had for the way to the net also for the way to the back glass, and flew there at 50 kilometres an hour.
    expect(before.fastest).toBeGreaterThan(1);
  });
});

test('the best used to leave it behind a good lob more often than not', () => {
  const { now, before } = strokes.get(0)!;
  expect(share(good(now), (l) => l.stays && !l.turns)).toBeGreaterThan(0.85);
  expect(share(good(before), (l) => l.stays && !l.turns)).toBeLessThan(0.6);
});

test('and good players never walk off to the middle line by mistake any more, weak ones still do', () => {
  const strays = (level: number, when: 'now' | 'before'): number => share(strokes.get(level)![when].own, (l) => l.strays);
  expect(strays(0, 'now')).toBeLessThan(0.02);
  expect(strays(0, 'before')).toBeGreaterThan(0.04);
  expect(strays(6, 'now')).toBeGreaterThan(0.05);
});
