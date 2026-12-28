import { describe, expect, test } from 'vitest';
import { newFilm, riseOf, shoot, type Film } from '../src/match/film.ts';
import { clampTarget, plainChoice, plainTarget, waysOf } from '../src/match/options.ts';
import { theirReach, newField, startChoice } from '../src/match/read.ts';
import { endingOf } from '../src/match/story.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { GATE, HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { End, Ev, Flight, NORMAL_CONDITIONS, POST, losesPoint, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimate } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { gateAim, intoNet, legalShots, netAim, netOpen } from '../src/sim/shots.ts';

const context = (seed: number, rating = 0): ReturnType<typeof contextOf> => {
  const p = (k: number) => makePlayer({ id: `b${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
const ph = physicsOf(NORMAL_CONDITIONS);
type P3 = [number, number, number];
/** A ball through the air from one place to another, which it comes near to. */
const throwIt = ([x, y, z]: P3, [tx, ty, tz]: P3, time: number): Launch => ({ x, y, z, vx: (tx - x) / time, vy: (ty - y) / time, vz: (tz - z) / time + 4.905 * time, wx: 0, wy: 0, wz: 0 });
const fly = (l: Launch, team = 0, physics = ph): Flight => simulate(new Flight(), physics, team, l, new Rng(1));

/** Moments in rallies of good players in which the hitter could take a ball outside the court, and how many of those are past the net. */
const collect = (rules: Rules | null, seeds: number): Rally[] => {
  const all: Rally[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const ctx = context(seed);
    if (rules !== null) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      if (r.contacts[Kind.Outside]!.ok) all.push(new Rally(r.ctx).copyFrom(r));
      r.play(decide(r, newChoice()));
    }
  }
  return all;
};
const outside = collect(null, 500);
const moments = outside.filter((r) => netOpen(r.contacts[Kind.Outside]!));
const into = (r: Rally): Choice => {
  const [tx, ty] = plainTarget(r, Kind.Outside, 'drop');
  return { contact: Kind.Outside, shot: 'drop', risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN };
};

describe('a ball into the net from the side of the opponents', () => {
  test('drops down on their side, and that is a good ball', () => {
    for (const [team, dir] of [[0, 1], [1, -1]] as const) {
      const f = fly(throwIt([6.3, 1.2 * dir, 0.8], [3, 0, 0.4], 0.35), team);
      expect(f.evKind[0]).toBe(Ev.NetCord);
      expect(f.evKind[1]).toBe(Ev.Bounce);
      expect(f.bounced).toBe(true);
      expect(f.bounceY * dir).toBeGreaterThan(0);
      expect(Math.abs(f.bounceY)).toBeLessThan(0.3);
      expect(losesPoint(f.end)).toBe(false);
      expect(riseOf(f).at).toBe('net');
    }
  });

  test('is lost against the post, over the net, and in points from before this', () => {
    expect(fly(throwIt([6.3, 0.1, 0.8], [3, 0, 0.4], 0.35)).end).toBe(End.OwnMesh);
    expect(fly(throwIt([6.3, 1.2, 0.8], [3, 0, 1.6], 0.35)).end).toBe(End.OwnFloor);
    expect(fly(throwIt([6.3, 1.2, 0.8], [3, 0, 0.4], 0.35), 0, { ...ph, netCounts: false }).end).toBe(End.Net);
    // A ball into the net from our own side still is one into the net.
    expect(fly(throwIt([1, -4, 0.8], [1, 0, 0.4], 0.35)).end).toBe(End.Net);
  });

  test('can be played from past the net, and only there', () => {
    expect(moments.length).toBeGreaterThan(12);
    for (const r of outside) {
      const c = r.contacts[Kind.Outside]!;
      const shots = legalShots(c, false).map((s) => s.name);
      expect(shots.includes('drop')).toBe(netOpen(c));
      expect(shots).toContain('lob');
      if (netOpen(c)) expect(c.y * facing(teamOf(r.hitter))).toBeGreaterThan(0.2);
      // From there a ball through the gate hardly ever wins: the list leaves it out.
      const list = waysOf(r).find((w) => w.kind === Kind.Outside)!.shots;
      expect(list).toEqual(netOpen(c) ? shots.filter((s) => s !== 'ground') : shots);
      if (netOpen(c)) expect(list).toEqual(expect.arrayContaining(['drop', 'lob']));
    }
  });

  test('is never what the screen starts with, because one in five loses the point at once', () => {
    for (const r of moments) {
      const only = [r.contacts[Kind.Outside]!];
      expect(startChoice(r, only).shot).toBe('lob');
      expect(plainChoice(r, only).shot).toBe('lob');
    }
  });

  test('and short of the net a ball through the gate starts down my own side, away from whoever stands at the net', () => {
    const short = outside.filter((r) => !netOpen(r.contacts[Kind.Outside]!) && waysOf(r).some((w) => w.kind === Kind.Outside && w.shots.includes('ground')));
    expect(short.length).toBeGreaterThan(12);
    let good = 0;
    for (const r of short) {
      const c = r.contacts[Kind.Outside]!;
      const [tx, ty] = plainTarget(r, Kind.Outside, 'ground');
      // From well short of the net the gate only lets a ball through across the court.
      expect(tx * Math.sign(c.x)).toBeGreaterThan(gateAim(c, 0, 6 * facing(teamOf(r.hitter)))[0] * Math.sign(c.x) - 1e-6);
      expect(ty * facing(teamOf(r.hitter))).toBeGreaterThan(0);
      good += previewShot(r, { ...into(r), shot: 'ground', tx, ty }).chanceIn / short.length;
    }
    expect(good).toBeGreaterThan(0.85);
  });

  test('goes past the post and through the gate wherever it is aimed', () => {
    for (const r of moments) {
      const c = r.contacts[Kind.Outside]!;
      for (const x of [-9, -2, 0, 2, 9]) {
        const [tx, ty] = clampTarget(r, 'drop', x, 5, Kind.Outside);
        expect([tx, ty]).toEqual(netAim(c, x));
        expect(ty * facing(teamOf(r.hitter))).toBeGreaterThan(0);
        expect(Math.abs(ty)).toBeLessThan(0.2);
        const at = Math.abs(c.y + ((0 - c.y) * (Math.abs(c.x) - HALF_WIDTH)) / (Math.abs(c.x) - tx * Math.sign(c.x)));
        expect(at).toBeGreaterThan(POST);
        expect(at).toBeLessThan(GATE);
      }
    }
  });

  test('is hard to place but as good as won, and the computer players know both', () => {
    let [sure, thought, good, dead] = [0, 0, 0, 0];
    for (const r of moments) {
      const ch = into(r);
      const { chanceIn, ellipse, flight } = previewShot(r, ch);
      expect(losesPoint(flight.end)).toBe(false);
      expect(Math.abs(ellipse.y)).toBeLessThan(0.7);
      expect(ellipse.long).toBeGreaterThan(0);
      sure += chanceIn / moments.length;
      thought += estimate(r, ch) / 0.78 / moments.length;
      const after = new Rally(r.ctx).copyFrom(r);
      after.play(ch);
      if (after.over && after.winner !== teamOf(r.hitter)) continue;
      good++;
      if (after.over) dead++;
    }
    expect(sure).toBeGreaterThan(0.55);
    expect(sure).toBeLessThan(0.95);
    expect(Math.abs(sure - thought)).toBeLessThan(0.15);
    expect(dead).toBeGreaterThan(0.5 * good);
  });

  test('is something they play now and then, and shows nothing open on the floor', () => {
    let played = 0;
    for (const r of moments) {
      const ch = decide(r, newChoice());
      if (intoNet(r.contacts[ch.contact]!, ch.shot)) played++;
      const [a, b] = theirReach(r, into(r), [newField(), newField()]);
      expect(Math.min(...a, ...b)).toBe(1);
    }
    expect(played).toBeGreaterThan(moments.length / 3);
  });

  test('ends the point with words of its own, for them and for us', () => {
    const names = { names: ['You', 'Ann', 'Bob', 'Cas'], me: 0 };
    const seen = new Set<string>();
    for (const r of moments) {
      const q = new Rally(r.ctx).copyFrom(r);
      q.history = [];
      const film: Film = newFilm(q);
      shoot(film, q, into(r));
      if (!q.over) continue;
      const { shout, line } = endingOf(film, names);
      if (q.winner === teamOf(r.hitter)) expect(shout).toBe(r.hitter < 2 ? 'Into their net!' : 'Into your net!');
      expect(line.length).toBeGreaterThan(10);
      seen.add(shout);
    }
    expect(seen.has('Into their net!')).toBe(true);
    expect(seen.has('Into your net!')).toBe(true);
  });
});

test('a por tres often flies on past the net now, and hardly ever did before', () => {
  const past = (all: readonly Rally[]): number => all.filter((r) => r.contacts[Kind.Outside]!.past).length / all.length;
  const then = collect(Rules.Chase, 300);
  expect(past(outside)).toBeGreaterThan(0.25);
  expect(past(then)).toBeLessThan(0.1);
  for (const r of then) expect(legalShots(r.contacts[Kind.Outside]!, false).map((s) => s.name)).not.toContain('drop');
});
