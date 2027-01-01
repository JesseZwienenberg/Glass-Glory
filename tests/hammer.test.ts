/** A lob that comes down close enough to the net is one to smash (`Rules.Hammer`): the best get more behind it when they have the time, and computer players choose it. */
import { describe, expect, test } from 'vitest';
import { Kind, awaits } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { DASH, dashedAt } from '../src/sim/formation.ts';
import { Flight, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { LOADED, legalShots, outOver, paceOf, strokeOf } from '../src/sim/shots.ts';

interface Ball {
  r: Rally;
  ch: Choice;
  /** Metres from the net at which they could take it out of the air. */
  from: number;
  won: boolean;
}

/** Every lob that somebody had the time to smash, in points between equals, with what they did and who won the point. */
function lobs(rating: number, points: number, rules: Rules = NOW, plain = false): Ball[] {
  const out: Ball[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating, ...(plain && { traits: null }) });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const here: Ball[] = [];
    while (!r.over) {
      const ch = { ...decide(r, newChoice()) };
      const c = r.contacts[Kind.Overhead]!;
      if (r.incoming === 'lob' && c.ok && c.unready < 0.25 && legalShots(c, r.isReturn).some((s) => s.name === 'kick')) here.push({ r: new Rally(ctx).copyFrom(r), ch, from: Math.abs(c.y), won: false });
      r.play(ch);
    }
    for (const b of here) out.push({ ...b, won: r.winner === teamOf(b.r.hitter) });
  }
  return out;
}
const between = (all: Ball[], from: number, to: number): Ball[] => all.filter((b) => b.from >= from && b.from < to);
const smashes = ({ ch }: Ball): boolean => ch.contact === Kind.Overhead && (ch.shot === 'smash' || ch.shot === 'kick');
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
/** How often this ball leaves over the side or flies home when nobody touches it. */
const leaves = (r: Rally, ch: Choice, n = 6): number =>
  share(Array.from({ length: n }, (_, k) => {
    const m = new Rally(r.ctx).copyFrom(r);
    m.history = [];
    m.seed = r.seed + 1000 * k + 7;
    m.play(ch);
    const s = m.history[0]!;
    return simulate(new Flight(), r.ctx.physics, teamOf(r.hitter), s.launch, new Rng(1).reseed(s.seed), null);
  }), (f) => f.leftT < Infinity || f.backT < Infinity);

// Since `Rules.Sharp` hardly any lob of theirs falls short, so it takes more points to see enough of them.
const best = lobs(0, 5400);

describe('a lob that a level 0 has time for', () => {
  test('is smashed nearly always close to the net, and mostly from halfway up the court', () => {
    // With both of the others on their way in it may also go behind them (`Rules.Fakes`).
    const all = best.filter(({ r }) => !(teamOf(r.hitter) === 0 ? [2, 3] : [0, 1]).every((k) => r.later[k] && awaits(true, r.later[k]!)));
    const [close, halfway] = [between(all, 0, 5), between(all, 5, 6)];
    expect(close.length).toBeGreaterThan(150);
    expect(halfway.length).toBeGreaterThan(100);
    // Over 14,000 points 82 in 100.
    expect(share(close, smashes)).toBeGreaterThan(0.78);
    expect(share(halfway, smashes)).toBeGreaterThan(0.65);
    // And with everything they have, or nearly.
    expect(share(close.filter(smashes), (b) => b.ch.power! >= 0.5)).toBeGreaterThan(0.77);
    // It was about half of them.
    const before = lobs(0, 1200, Rules.Patient);
    expect(share(between(before, 0, 5), smashes)).toBeLessThan(share(close, smashes) - 0.15);
    expect(share(between(before, 5, 6), smashes)).toBeLessThan(share(halfway, smashes) - 0.08);
  });

  test('then flies out or home: nearly always close to the net, and more often than not from halfway', () => {
    const gone = (all: Ball[]): number => all.filter(smashes).reduce((s, b) => s + leaves(b.r, b.ch), 0) / all.filter(smashes).length;
    expect(gone(between(best, 0, 5))).toBeGreaterThan(0.8);
    expect(gone(between(best, 5, 6))).toBeGreaterThan(0.55);
    // From behind the service line hardly half of the lobs is one to smash at all, and then it is far from sure.
    expect(gone(between(best, 7, 9))).toBeLessThan(0.75);
  });

  test('loses most points for whoever hit it too short, and a deep one doesn\'t', () => {
    expect(share(between(best, 0, 5), (b) => b.won)).toBeGreaterThan(0.76);
    expect(share(between(best, 0, 5), (b) => b.won)).toBeGreaterThan(share(between(best, 6, 9), (b) => b.won) + 0.08);
  });
});

describe('the extra behind a smash', () => {
  test('is for the best, for a ball that they are ready for, and not in older points', () => {
    // Of people without traits: a Smasher has the arm of somebody better.
    const loaded = (rating: number, rules: Rules = NOW, points = 80): number[] => between(lobs(rating, points, rules, true), 0, 7).map((b) => b.r.contacts[Kind.Overhead]!.loaded);
    expect(Math.max(...loaded(0))).toBeGreaterThan(0.9 * LOADED.more);
    expect(Math.max(...loaded(2))).toBeLessThan(0.6 * LOADED.more);
    expect(Math.max(...loaded(5))).toBe(0);
    expect(Math.max(...loaded(0, Rules.Patient))).toBe(0);
    expect(Math.max(...loaded(0, Rules.Opened, 400))).toBeCloseTo((Math.max(...loaded(0, NOW, 400)) * LOADED.before) / LOADED.more, 2);
    // From further back some of it is lost again.
    const { r } = between(best, 2.5, 3.8).find((b) => b.r.contacts[Kind.Overhead]!.loaded > 0.9 * LOADED.more)!;
    const c = r.contacts[Kind.Overhead]!;
    const [tx, deep] = outOver(c.x, 1);
    const hard = strokeOf(r.ctx.seats[r.hitter]!.skills, { shot: 'kick', risk: 'normal', power: 1, spin: 0.75, tx, ty: deep * facing(teamOf(r.hitter)) } as Choice);
    const much = c.loaded;
    const pace = paceOf(hard, c);
    c.loaded = 0;
    expect(pace / paceOf(hard, c)).toBeCloseTo(1 + much, 2);
  });
});

test('one of a pair also runs in for a smash from a bit further back since then, against the best', () => {
  expect(dashedAt(NOW, 0)).toBe(DASH.further);
  expect(dashedAt(Rules.Patient, 0)).toBe(DASH.near);
  expect(DASH.further).toBeGreaterThan(DASH.near);
  // Against a level 3 it stays as it was: theirs seldom leaves the court.
  expect(Math.abs(dashedAt(NOW, 0.375) - dashedAt(Rules.Patient, 0.375))).toBeLessThan(0.1);
});
