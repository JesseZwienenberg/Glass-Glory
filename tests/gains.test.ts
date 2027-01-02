/** Nobody who is up the court gives ground behind a ball that the others can't punish (`Rules.Gains`, `GAINS`). */
import { describe, expect, test } from 'vitest';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { partnerOf, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { GAINS, HOLDS, NET, SHORT_LOB } from '../src/sim/formation.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { Flight, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { SPINS, legalShots } from '../src/sim/shots.ts';
import type { Shot } from '../src/sim/types.ts';

/** The rules of the points from right before this. */
const BEFORE = Rules.Lively;
const LEVELS = [0, 3, 6];

interface Behind {
  shot: Shot;
  /** How far from the net the two were when one of them hit it, and how much further back one of them has been before the others play it. */
  from: [number, number];
  back: number;
  /** Whether both are on their way to the net. */
  comes: boolean;
  /** Whether the others can hit it above their head from close by, or get to it there at all, and whether it lands close to the net. */
  smash: boolean;
  close: boolean;
  short: boolean;
}

const contextAt = (rating: number, seed: number, rules: Rules): PointContext => {
  const p = (k: number) => makePlayer({ id: `g${seed >> 2}-${k}`, rating, traits: null });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};

const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const depthOf = (r: Rally, i: number, t: number): number => {
  bodyAt(r.bodyOf(i, t), r.ctx.seats[i]!.legs, t, spot);
  return Math.abs(spot.y);
};
const flight = new Flight();
function look(r: Rally, h: number, shot: Shot): Behind {
  const team = [h, partnerOf(h)];
  const from = team.map((i) => depthOf(r, i, 0)) as [number, number];
  const left = r.contacts.filter((k) => k.ok);
  const until = left.reduce((best, k) => (k.comfort > best.comfort ? k : best)).t;
  let back = 0;
  for (let t = 0.1; t < until; t += 0.1) team.forEach((i, k) => (back = Math.max(back, depthOf(r, i, t) - Math.max(from[k]!, 4.4))));
  const { launch, seed } = r.history!.at(-1)!;
  simulate(flight, r.ctx.physics, teamOf(h), launch, new Rng(seed), null);
  const high = left.filter((k) => k.kind === Kind.Overhead || k.kind === Kind.High);
  return {
    shot, from, back,
    comes: r.line === NET && team.every((i) => Math.abs(r.bodies[i]!.ty) < HOLDS.near),
    smash: high.some((k) => Math.abs(k.y) <= GAINS.smash),
    close: left.some((k) => Math.abs(k.y) <= GAINS.near),
    short: Math.abs(flight.bounceY) < SHORT_LOB,
  };
}

/** What pairs do behind their own strokes while the others are at the net, and behind a lob just past the service line (as in the clip of Jesse) and a short one in the place of each of them. `called` is for a pair that has agreed to stay back. */
function strokesAt(rating: number, points: number, rules: Rules, called = false): { lobs: Behind[]; own: Behind[] } {
  const out = { lobs: [] as Behind[], own: [] as Behind[] };
  const ch = newChoice();
  for (let seed = 1; seed <= points; seed++) {
    const ctx = contextAt(rating, seed, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    while (!r.over) {
      decide(r, ch);
      const h = r.hitter;
      const c = r.contacts[ch.contact]!;
      const dir = teamOf(h) ? -1 : 1;
      const others = [0, 1, 2, 3].filter((i) => teamOf(i) !== teamOf(h)).every((i) => Math.abs(r.bodies[i]!.y) < 5);
      if (ch.shot !== 'serve' && others && legalShots(c, r.isReturn).some((s) => s.name === 'lob')) {
        for (const ty of [7.6, 4.2]) {
          const other = new Rally(ctx).copyFrom(r);
          other.history = [];
          if (called) other.called[teamOf(h)].line = 2;
          other.play({ ...ch, shot: 'lob', power: 0.5, spin: SPINS.lob.usual, tx: -Math.sign(c.x || 1) * 2, ty: ty * dir });
          if (!other.over) out.lobs.push(look(other, h, 'lob'));
        }
      }
      const { shot } = ch;
      r.play(ch);
      if (!r.over && shot !== 'serve' && shot !== 'lob' && others) out.own.push(look(r, h, shot));
    }
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
/** Both up the court, but not both at the net yet, which is what `tests/holds.test.ts` is about. */
const upTheCourt = ({ from }: Behind): boolean => Math.max(...from) < GAINS.up && Math.max(...from) > HOLDS.near;
const oneAtTheNet = ({ from }: Behind): boolean => Math.max(...from) >= GAINS.up && Math.min(...from) < HOLDS.near;
const over = (l: Behind): boolean => !l.short && !l.smash;

const seen = new Map(LEVELS.map((level) => [level, { now: strokesAt(level, 1100, NOW), before: strokesAt(level, 500, BEFORE) }]));

describe.each(LEVELS)('a pair that is up the court, at level %s', (rating) => {
  const { now } = seen.get(rating)!;
  test('goes on to the net behind a lob that goes over the others', () => {
    const lobs = now.lobs.filter((l) => over(l) && upTheCourt(l));
    expect(lobs.length).toBeGreaterThan(20);
    expect(share(lobs, (l) => l.back > 0.8)).toBeLessThan(0.08);
    // Weak players walk off by mistake now and then.
    expect(share(lobs, (l) => l.comes)).toBeGreaterThan(rating === 6 ? 0.75 : 0.85);
  });
  // Weak players hardly ever stand like that, one at the net and one at the back.
  if (rating < 6) test('and so do two of whom one is at the net already', () => {
    const lobs = now.lobs.filter((l) => over(l) && oneAtTheNet(l));
    expect(lobs.length).toBeGreaterThan(20);
    expect(share(lobs, (l) => l.back > 0.8)).toBeLessThan(0.08);
  });
  test('but goes back behind a lob that is far too short', () => {
    const lobs = now.lobs.filter((l) => l.short && l.smash && upTheCourt(l));
    expect(lobs.length).toBeGreaterThan(20);
    expect(share(lobs, (l) => l.comes)).toBeLessThan(0.15);
  });
  test('and stays there behind any other ball that the others can only play from the back', () => {
    const balls = now.own.filter((l) => !l.smash && !l.close && upTheCourt(l));
    expect(balls.length).toBeGreaterThan(20);
    expect(share(balls, (l) => l.back > 0.8)).toBeLessThan(0.1);
  });
});

test('the best used to walk back behind most of those', () => {
  const lobs = seen.get(0)!.before.lobs.filter((l) => over(l) && upTheCourt(l));
  expect(lobs.length).toBeGreaterThan(20);
  expect(share(lobs, (l) => l.back > 0.8)).toBeGreaterThan(0.5);
});

test('two who are both at the back wait there as they did', () => {
  const [now, before] = (['now', 'before'] as const).map((when) => share(seen.get(0)![when].lobs.filter((l) => over(l) && Math.min(...l.from) >= GAINS.up), (l) => l.comes)) as [number, number];
  expect(Math.abs(now - before)).toBeLessThan(0.1);
});

test('and a pair that has called that they stay back does that', () => {
  const lobs = strokesAt(0, 120, NOW, true).lobs.filter((l) => over(l) && upTheCourt(l));
  expect(lobs.length).toBeGreaterThan(5);
  expect(share(lobs, (l) => l.comes)).toBe(0);
});
