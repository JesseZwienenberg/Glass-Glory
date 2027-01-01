/** A smash without topspin goes a lot faster, and from close to the net it flies back off the glass (`Rules.Bullet`). */
import { describe, expect, test } from 'vitest';
import { fliesFlat } from '../src/match/options.ts';
import { punishes } from '../src/match/smash.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { RICOCHET, ricochet, ricochetOf } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { SHARP, decide } from '../src/sim/policy.ts';
import { perfectFlight } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { SPINS, paceOf, strokeAt, strokeOf } from '../src/sim/shots.ts';

interface Hit { shot: string; power: number; pace: number; kmh: number; from: number; won: boolean; once: boolean }
/** High balls that somebody has the time for, from `from` to `to` metres from the net, and what computer players do with them. `own` sees them before that. */
function chances(rating: number, points: number, from: number, to: number, rules: Rules = NOW, own?: (r: Rally) => void): Hit[] {
  const out: Hit[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `b${seed >> 2}-${k}`, rating });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    const mine: { hit: Hit; team: number; stroke: number }[] = [];
    while (!r.over) {
      const ch = { ...decide(r, newChoice()) };
      const c = r.contacts[ch.contact]!;
      const far = Math.abs(c.y);
      const team = teamOf(r.hitter);
      const chance = c.kind === Kind.Overhead && c.unready < 0.3 && far >= from && far < to;
      if (chance) own?.(r);
      const { vx, vy, vz } = perfectFlight(r, ch);
      if (chance) mine.push({ hit: { shot: ch.shot, power: ch.power ?? 0, pace: paceOf(strokeAt(ctx.seats[r.hitter]!.skills, ch, c), c), kmh: 3.6 * Math.hypot(vx[0]!, vy[0]!, vz[0]!), from: far, won: false, once: false }, team, stroke: r.strokes });
      r.play(ch);
    }
    for (const { hit, team, stroke } of mine) {
      hit.won = r.winner === team;
      hit.once = hit.won && r.strokes === stroke + 1;
      out.push(hit);
    }
  }
  return out;
}
const mean = (all: number[]): number => all.reduce((a, b) => a + b, 0) / all.length;
const share = (all: Hit[], is: (one: Hit) => boolean): number => all.filter(is).length / all.length;
const flat = (all: Hit[]): Hit[] => all.filter((h) => h.shot === 'smash');
const hard = (r: Rally, o: Partial<Choice>): Choice => ({ ...newChoice(), contact: Kind.Overhead, shot: 'smash', risk: 'normal', power: 1, spin: SPINS.smash.usual, px: NaN, py: NaN, ty: 5.6 * facing(teamOf(r.hitter)), ...o });

describe('a level 0 really close to the net', () => {
  const [now, before] = [chances(0, 1500, 0, 3), chances(0, 1500, 0, 3, Rules.Crossed)];

  test('mostly smashes flat and hard, and hardly ever did before', () => {
    expect(now.length).toBeGreaterThan(30);
    expect(share(now, (h) => h.shot === 'smash')).toBeGreaterThan(0.5);
    expect(share(before, (h) => h.shot === 'smash')).toBeLessThan(0.2);
    expect(mean(flat(now).map((h) => h.power))).toBeGreaterThan(0.9);
  });

  test('hits it a lot faster than any kick, and nearly always wins with it', () => {
    const kicks = before.filter((h) => h.shot === 'kick');
    expect(mean(flat(now).map((h) => h.kmh))).toBeGreaterThan(1.15 * mean(kicks.map((h) => h.kmh)));
    expect(mean(flat(now).map((h) => h.kmh))).toBeGreaterThan(180);
    // Nobody hits one harder than the best in the world do.
    expect(Math.max(...flat(now).map((h) => h.kmh))).toBeLessThan(235);
    expect(share(flat(now), (h) => h.won)).toBeGreaterThan(0.8);
    expect(share(flat(now), (h) => h.once)).toBeGreaterThan(0.7);
  });

  test('has the same one ready on my screen, and it flies back over everybody', () => {
    let seen = 0;
    chances(0, 700, 0, 3, NOW, (r) => {
      if (!fliesFlat(r, Kind.Overhead)) return;
      const c = punishes(r, Kind.Overhead);
      if (c?.shot !== 'smash') return;
      seen++;
      const { backT, leftT, t, y, z, n } = perfectFlight(r, c);
      expect(Math.min(backT, leftT)).toBeLessThan(Infinity);
      if (!(backT < Infinity)) return;
      // Over whoever runs in, and it comes down in front of our own back glass: Jesse said that one into it "should almost never happen".
      const over = t.subarray(0, n).findIndex((at) => at >= backT);
      // Mostly over 3, and 1 in 180 is a little under 2.6.
      expect(z[over]!).toBeGreaterThan(2.5);
      const lands = t.subarray(0, n).findIndex((_, i) => i > over && z[i]! < 0.05);
      if (lands > 0) expect(Math.abs(y[lands]!)).toBeLessThan(8.5);
    });
    expect(seen).toBeGreaterThan(12);
  });
});

test('further back a kick is still the one to choose', () => {
  const all = chances(0, 900, 4.5, 6);
  expect(all.filter((h) => h.shot === 'kick').length).toBeGreaterThan(flat(all).filter((h) => h.power > 0.5).length * 2);
});

test('who cannot hit it hard enough to fly home plays a kick, since `Rules.Knows`', () => {
  const [now, before] = [Rules.Knows, Rules.Everywhere].map((rules) => chances(2, 1100, 0, 3, rules)) as [Hit[], Hit[]];
  const hards = (all: Hit[]): Hit[] => flat(all).filter((h) => h.power > 0.6);
  // Between these two a flat one comes off the glass too low to fly over anybody, and too high to drop dead.
  const half = (all: Hit[]): number => share(hards(all), (h) => h.pace > SHARP.flat.slow[1]! && h.pace < SHARP.flat.fast[0]!) * hards(all).length / all.length;
  expect(half(before)).toBeGreaterThan(0.08);
  expect(half(now)).toBeLessThan(0.4 * half(before));
  expect(share(now, (h) => h.shot === 'kick')).toBeGreaterThan(share(before, (h) => h.shot === 'kick') + 0.1);
  // And whoever can, still does.
  expect(share(now, (h) => h.shot === 'smash')).toBeGreaterThan(0.2);
});

test('is faster for everybody, but only flies back for who hits it hard enough from close enough', () => {
  const back = (rating: number, from: number, to: number, rules: Rules = NOW, points = 400): number => {
    let [n, home] = [0, 0];
    chances(rating, points, from, to, rules, (r) => {
      n++;
      const { backT, leftT } = perfectFlight(r, hard(r, { tx: 2.8 * (Math.sign(r.contacts[Kind.Overhead]!.x) || 1) }));
      if (Math.min(backT, leftT) < Infinity) home++;
    });
    expect(n).toBeGreaterThan(5);
    return home / n;
  };
  expect(back(0, 0, 3)).toBeGreaterThan(0.8);
  expect(back(0, 0, 3, Rules.Crossed)).toBe(0);
  expect(back(0, 7, 9, NOW, 900)).toBe(0);
  expect(back(6, 0, 3)).toBeLessThan(0.1);
});

test('the glass gives it back bit by bit: nothing below `from`, and higher and faster the harder it goes in', () => {
  const off = (into: number): [number, number] => {
    const v = { along: 0, back: 6, up: 1 };
    ricochet(ricochetOf(into), into, v);
    return [v.back, v.up];
  };
  expect(off(RICOCHET.from)).toEqual([6, 1]);
  let last = off(RICOCHET.from);
  for (let into = RICOCHET.from + 0.5; into < 34; into += 0.5) {
    const next = off(into);
    expect(next[0]).toBeGreaterThanOrEqual(last[0]);
    expect(next[1]).toBeGreaterThanOrEqual(last[1]);
    expect(next[0] - last[0]).toBeLessThan(1.5);
    last = next;
  }
  expect(last[0]).toBeGreaterThan(RICOCHET.back);
});

test('a smash in a point from before that is as fast as it was', () => {
  const ctx = contextOf([{ players: [makePlayer({ id: 'x', rating: 0 }), makePlayer({ id: 'y', rating: 0 })], chemistry: 0.5, tactic: 'balanced' }, { players: [makePlayer({ id: 'z', rating: 0 }), makePlayer({ id: 'w', rating: 0 })], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  const pace = (rules: Rules): number => {
    playBy(ctx, rules);
    return strokeOf(ctx.seats[0]!.skills, { shot: 'smash', risk: 'normal', power: 1, spin: SPINS.smash.usual }).pace;
  };
  expect(pace(Rules.Crossed)).toBe(pace(Rules.Returns));
  expect(pace(NOW) / pace(Rules.Crossed)).toBeGreaterThan(1.15);
});
