/** Overheads that are no real chance to score (`Rules.Crossed`): most often a víbora across the court, past whoever runs in, and never twice to the same spot (`Rules.Varied`). */
import { describe, expect, test } from 'vitest';
import { CHANCE, Kind, awaits, chanceOf } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { ANGLED, VARIED, decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { rollOnce } from '../src/sim/rollout.ts';
import { legalShots } from '../src/sim/shots.ts';
import type { Shot } from '../src/sim/types.ts';

interface Overhead {
  shot: Shot;
  /** Metres from the net, and how real a chance it is. */
  from: number;
  chance: number;
  /** Metres that it is aimed to the other side of the court. */
  across: number;
  /** And metres from the net. */
  deep: number;
  /** Which side of the court it is hit from, seen by whoever hits it. */
  right: boolean;
}

const fourOf = (seed: number, rating: number): PointContext => {
  const p = (k: number) => makePlayer({ id: `v${seed >> 3}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Whether somebody of the others is on the way to the net to wait for this ball. */
const runner = (r: Rally): boolean => (teamOf(r.hitter) === 0 ? [2, 3] : [0, 1]).some((i) => r.later[i] && awaits(true, r.later[i]!));

function overheads(rating: number, points: number, rules: Rules = NOW): Overhead[] {
  const out: Overhead[] = [];
  const ch = newChoice();
  for (let seed = 1; seed <= points; seed++) {
    const ctx = fourOf(seed, rating);
    if (rules !== NOW) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      const c = r.contacts[ch.contact]!;
      if (ch.contact === Kind.Overhead) {
        out.push({
          shot: ch.shot, from: Math.abs(c.y), chance: chanceOf(c, ctx.seats[r.hitter]!.green), across: -ch.tx * Math.sign(c.x), deep: Math.abs(ch.ty), right: c.x * c.y > 0,
        });
      }
      r.play(ch);
    }
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
const crossed = (o: Overhead): boolean => o.shot === 'vibora' && o.across > 1.5;
const smashed = (o: Overhead): boolean => o.shot === 'smash' || o.shot === 'kick';
/** The share of the víboras that go to the spot that is chosen most often, in centimetres. */
const same = (all: Overhead[]): number => {
  const spots = new Map<string, number>();
  for (const o of all) {
    const spot = `${o.across.toFixed(2)} ${o.deep.toFixed(2)}`;
    spots.set(spot, (spots.get(spot) ?? 0) + 1);
  }
  return Math.max(...spots.values()) / all.length;
};
const calm = (all: Overhead[]): Overhead[] => all.filter((o) => o.chance < 0.25);
const real = (all: Overhead[]): Overhead[] => all.filter((o) => o.chance > 0.5);

describe('how real a chance to score is', () => {
  const at = (from: number, unready = 0, green = 0): number => chanceOf({ y: from, unready }, green);
  test('the closer to the net the better', () => {
    expect(at(3)).toBe(1);
    expect(at(5)).toBeLessThan(at(4));
    expect(at(8)).toBe(0);
  });
  test('and less for whoever is not ready, or plays at a lower level', () => {
    expect(at(4, 1)).toBeCloseTo((1 - CHANCE.unready) * at(4), 9);
    expect(at(4, 0, 0.4)).toBeLessThan(0.7 * at(4));
  });
});

describe.each([0, 1, 3])('an overhead that is no real chance at level %s', (rating) => {
  const now = overheads(rating, 700);
  const before = overheads(rating, 700, Rules.Rushes);
  test('is a víbora across the court two or three times in five', () => {
    expect(calm(now).length).toBeGreaterThan(200);
    // Over 1,500 to 2,200 of them 45, 40 and 39 in 100, and 65, 57 and 39 since good players leave the smash out there (`Rules.Measured`).
    expect(share(calm(now), crossed)).toBeGreaterThan(0.22);
    expect(share(calm(now), crossed)).toBeLessThan(0.78);
    expect(share(calm(before), crossed)).toBeLessThan(0.1);
  });
  test('from both sides of the court', () => {
    for (const right of [true, false]) expect(share(calm(now).filter((o) => o.right === right), crossed)).toBeGreaterThan(0.12);
  });
  test('and nearly every time to another spot, all of them short and wide', () => {
    const fixed = overheads(rating, 700, Rules.Crossed).filter(crossed);
    const all = now.filter(crossed);
    // Over 3,500 overheads 86, 85 and 81 in 100 with one spot, and 6, 5 and 4 now.
    expect(same(fixed)).toBeGreaterThan(0.6);
    expect(same(all)).toBeLessThan(0.2);
    const short = all.filter((o) => o.deep < 5);
    expect(short.length).toBeGreaterThan(0.75 * all.length);
    // Once in 1,542 of them it is a flat one at somebody in the middle instead.
    expect(share(short, (o) => o.across > 2.9)).toBeGreaterThan(0.97);
    expect(Math.max(...short.map((o) => o.across)) - Math.min(...short.map((o) => o.across))).toBeGreaterThan(VARIED.x);
  });
  test('and less often a smash that leads nowhere', () => {
    // Over 2,500 of them at level 0 it is 40 in 100, and 59 by the old rules. Here it can be 5 off on either side.
    expect(share(calm(now), smashed)).toBeLessThan(share(calm(before), smashed) - 0.05);
  });
  test('and a real one is smashed as before', () => {
    // Over 3,000 points 92, 91 and 88 in 100, and with the old rules 93, 94 and 90.
    expect(share(real(now), smashed)).toBeGreaterThan(0.78);
    expect(share(real(now), smashed)).toBeGreaterThan(share(real(before), smashed) - 0.13);
  });
});

test('goes short and wide, past whoever runs in: a deep one they take out of the air', () => {
  const won = [0, 0];
  let n = 0;
  for (let seed = 1; n < 40; seed++) {
    const ctx = fourOf(seed, 0);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    const ch = newChoice();
    while (!r.over && n < 40) {
      decide(r, ch);
      const c = r.contacts[Kind.Overhead]!;
      if (ch.contact === Kind.Overhead && legalShots(c, false).some((q) => q.name === 'vibora') && chanceOf(c, 0) < 0.25 && runner(r)) {
        n++;
        const side = -Math.sign(c.x || 1);
        const dir = facing(teamOf(r.hitter));
        [[ANGLED.x, ANGLED.y], [4, 7.6]].forEach(([x, y], k) => {
          for (let roll = 0; roll < 12; roll++) won[k]! += rollOnce(r, { ...ch, shot: 'vibora', risk: 'normal', power: 0.5, spin: 0.8, tx: x! * side, ty: y! * dir, px: NaN, py: NaN }, hash(seed, r.strokes, roll)) / 12;
        });
      }
      r.play(ch);
    }
  }
  // Over 150 balls 54 against 33 in 100.
  expect(won[0]! / n).toBeGreaterThan(won[1]! / n + 0.08);
});

test('a beginner still seldom plays one', () => {
  expect(share(calm(overheads(7, 300)), crossed)).toBeLessThan(0.04);
});
