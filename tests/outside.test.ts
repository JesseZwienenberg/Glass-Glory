/** Balls that leave the court over the side or beside the net, and whoever runs after them. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { shotText } from '../src/data/shots.ts';
import { ballOn, comingUp, finishOf, newFilm, place, riseOf, shoot, trace, type Film, type Finish } from '../src/match/film.ts';
import { clampTarget, plainTarget, waysOf } from '../src/match/options.ts';
import { endingOf } from '../src/match/story.ts';
import { Contact, KINDS, Kind, SLAM, awaits, findContacts, standAt } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { GATE, GATE_HEIGHT, HALF_WIDTH, OUTER_LENGTH, OUTER_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { OUT_THERE, bodyAt, isOutside, legsOf, timeToReach, type Body, type Spot } from '../src/sim/movement.ts';
import { End, Flight, NORMAL_CONDITIONS, losesPoint, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimateIn } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { SLAM_TO, flightTime, gateAim, intoNet, legalShots, newStroke, spreadFactor, spreadOf, strokeOf } from '../src/sim/shots.ts';
import type { Shot, SimPlayer } from '../src/sim/types.ts';
import { closes, type Step } from '../src/view/between.ts';
import { pastPost } from '../src/view/dash.ts';
import { clear, doorstep } from '../src/view/gate.ts';
import { wrap } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const player = (id: string, rating = 0): SimPlayer => makePlayer({ id, rating });
const context = (seed: number, rating = 0): ReturnType<typeof contextOf> => {
  const p = (k: number): SimPlayer => player(`o${seed}-${k}`, rating);
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
const ph = physicsOf(NORMAL_CONDITIONS);
/** As it was before. */
const before = { ...ph, outside: false };
type P3 = [number, number, number];
/** A ball through the air from one place to another, which it comes near to. */
const throwIt = ([x, y, z]: P3, [tx, ty, tz]: P3, time: number): Launch => ({ x, y, z, vx: (tx - x) / time, vy: (ty - y) / time, vz: (tz - z) / time + 4.905 * time, wx: 0, wy: 0, wz: 0 });
const fly = (l: Launch, team = 0, physics = ph): Flight => simulate(new Flight(), physics, team, l, new Rng(1));

/** Moments in rallies of good players in which the hitter could take a ball outside the court at the hip, and those in which it still hangs above their head. */
const moments: Rally[] = [];
const hung: Rally[] = [];
for (let seed = 1; (moments.length < 40 || hung.length < 4) && seed < 4000; seed++) {
  const r = new Rally(context(seed)).start(seed, seed % 4, seed % 2 === 0);
  while (!r.over) {
    const c = r.contacts[Kind.Outside]!;
    if (c.ok && (c.slam ? hung : moments).length < 40) (c.slam ? hung : moments).push(new Rally(r.ctx).copyFrom(r));
    r.play(decide(r, newChoice()));
  }
}

describe('a ball that leaves the court', () => {
  /** A smash from the net that bounces close to it, and goes on over the fence. */
  const porTres = throwIt([2, -1, 2.8], [3, 1.5, 0], 0.15);

  test('is still in play when it goes out over the side, until it bounces', () => {
    const f = fly(porTres);
    expect(f.bounced).toBe(true);
    expect(f.leftT).toBeGreaterThan(f.bounceT);
    expect(f.end).toBe(End.LeftCourt);
    expect(f.endT).toBeGreaterThan(f.leftT + 0.3);
    expect(losesPoint(f.end)).toBe(false);
    const last = f.n - 1;
    expect(isOutside(f.x[last]!)).toBe(true);
    expect(f.z[last]! < 0.05 || Math.abs(f.x[last]!) > OUTER_WIDTH - 0.6 || Math.abs(f.y[last]!) > OUTER_LENGTH - 0.6).toBe(true);
  });

  test('was over at once in points from before', () => {
    const f = fly(porTres, 0, before);
    expect(f.end).toBe(End.LeftCourt);
    expect(f.leftT).toBe(Infinity);
    expect(Math.abs(f.x[f.n - 1]!)).toBeLessThanOrEqual(HALF_WIDTH + 0.01);
  });

  test('is out when it leaves before it bounces, and lost over the back', () => {
    expect(fly(throwIt([0, -3, 2], [8, 3, 4], 0.4)).end).toBe(End.Out);
    const back = fly(throwIt([0, -1, 2.9], [0, 6.5, 0], 0.13));
    if (back.end === End.LeftCourt) expect(back.leftT).toBe(Infinity);
  });
});

describe('what a ball that left the court is called', () => {
  const over = fly(throwIt([2, -1, 2.8], [3, 1.5, 0], 0.15));
  const low = fly(throwIt([1, -0.3, 1.6], [4.2, 0.5, 0], 0.3));
  /** The last ball of a point, as far as the words about it go. */
  const film = (f: Flight, shot: Shot, kind: number = Kind.Volley): Film =>
    ({ strokes: [{ shot, hitter: 1, path: trace(f), contact: { kind }, trick: null }], over: { reason: 'leftCourt', winner: 0 } }) as unknown as Film;
  const words = (f: Film): string => Object.values(endingOf(f, { me: 0, names: ['You', 'B', 'C', 'D'] })).join(' ');

  test('goes over the fence, or through the gate below it', () => {
    for (const f of [over, low]) expect(f.end).toBe(End.LeftCourt);
    expect(trace(over).out!.gate).toBe(false);
    expect(trace(low).out!.gate).toBe(true);
    expect(Math.abs(trace(low).out!.y)).toBeLessThan(GATE);
    expect(riseOf(over).at).toBe('over');
    expect(riseOf(low).at).toBe('gate');
  });

  test('is only a por tres when it was hit down from above and went over the side', () => {
    const calls: [Shot, Finish][] = [['kick', 'porTres'], ['smash', 'porTres'], ['bajada', 'porTres'], ['volley', 'overSide'], ['ground', 'overSide'], ['tapout', 'overSide']];
    for (const [shot, finish] of calls) {
      expect(finishOf(film(over, shot))).toBe(finish);
      expect(/por tres/i.test(words(film(over, shot)))).toBe(finish === 'porTres');
      expect(words(film(over, shot))).toContain('over the side');
      expect(finishOf(film(low, shot))).toBe('byGate');
      expect(words(film(low, shot))).not.toMatch(/por tres|over the side/i);
      expect(words(film(low, shot))).toContain('through the gate');
    }
    expect(words(film(low, 'tapout'))).toContain('Tapped out!');
    expect(words(film(low, 'ground', Kind.Outside))).toBe("In and out! B's ball goes in through one gate and out through the other");
  });
});

describe('a ball from outside the court', () => {
  test('comes in through the gate, over the fence, or not at all', () => {
    expect(fly(throwIt([7, -1.5, 0.8], [1, 4, 0], 0.6)).bounced).toBe(true);
    expect(fly(throwIt([7, -4, 0.8], [0, 5, 0], 0.6)).end).toBe(End.OwnMesh);
    const lob = fly(throwIt([7, -4, 0.8], [0, 6, 0], 1.8));
    expect(lob.bounced).toBe(true);
    expect(losesPoint(lob.end)).toBe(false);
  });

  test('may be hit beside the half of the opponents, and still has to land there', () => {
    const good = fly(throwIt([8, 3, 0.8], [0, 6, 0], 1.8));
    expect(good.bounced).toBe(true);
    expect(good.bounceY).toBeGreaterThan(0);
    expect(losesPoint(good.end)).toBe(false);
    expect(fly(throwIt([8, 3, 0.8], [0, -4, 0], 1.8)).end).toBe(End.OwnFloor);
    expect(fly(throwIt([8, 3, 0.8], [0, 5, 0.5], 0.6)).end).toBe(End.OwnMesh);
  });

  test('is a lob or a straight one through the gate, and from far past the net no longer that', () => {
    expect(moments.length).toBeGreaterThanOrEqual(14);
    for (const r of moments) {
      const c = r.contacts[Kind.Outside]!;
      expect(isOutside(c.x)).toBe(true);
      expect(c.past).toBe(c.y * facing(teamOf(r.hitter)) > 0);
      if (!c.past) expect(legalShots(c, false).map((s) => s.name)).toEqual(['ground', 'lob']);
      expect(waysOf(r).some((w) => w.kind === Kind.Outside)).toBe(true);
      // The same ball on the other side of the net, where the gate is behind them.
      const beyond = new Contact();
      beyond.copy(c);
      beyond.y = 2 * -Math.sign(c.y);
      beyond.past = true;
      expect(legalShots(beyond, false).map((s) => s.name)).not.toContain('ground');
    }
  });

  test('only goes where a straight line through the gate leads', () => {
    for (const x of [-9, -6.2, 5.6, 7, 10]) for (const y of [-8, -3, -0.6, 0.6, 3, 8]) {
      const dir = -Math.sign(y);
      for (const [wx, wy] of [[-4, 9], [0, 4], [4, 2], [3, 8]] as const) {
        const [tx, ty] = gateAim({ x, y }, wx, wy * dir);
        const at = y + ((ty - y) * (Math.abs(x) - HALF_WIDTH)) / (Math.abs(x) - tx * Math.sign(x));
        expect(Math.abs(at)).toBeLessThan(GATE);
        expect(ty * dir).toBeGreaterThan(1);
        expect(Math.abs(tx)).toBeLessThan(HALF_WIDTH);
      }
    }
  });

  test('has about the chance that the computer players give it', () => {
    const off: number[] = [];
    for (const r of moments) {
      const c = r.contacts[Kind.Outside]!;
      for (const { name } of legalShots(c, false)) {
        // That one has a chance of its own, see tests/their-net.test.ts.
        if (intoNet(c, name)) continue;
        const [tx, ty] = clampTarget(r, name, 1, 6 * facing(teamOf(r.hitter)), Kind.Outside);
        const ch: Choice = { contact: Kind.Outside, shot: name, risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN };
        const real = previewShot(r, ch).chanceIn;
        const s = strokeOf(r.ctx.seats[r.hitter]!.skills, ch, newStroke());
        off.push(estimateIn(c, tx, ty, flightTime(c, s, tx, ty), spreadOf(spreadFactor(s, c, 0), { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity }, s), s.top * s.spin) - real);
      }
    }
    const mean = off.reduce((a, b) => a + b, 0) / off.length;
    expect(Math.abs(mean)).toBeLessThan(0.12);
  });
});

describe('a ball outside that still hangs above their head', () => {
  /** Where a straight line from there to the target goes through the line of the fence: how far along it, and how high. */
  const through = (c: { x: number; y: number; z: number }, [tx, ty]: [number, number]): [number, number] => {
    const on = (Math.abs(c.x) - HALF_WIDTH) / (Math.abs(c.x) - Math.abs(tx));
    return [c.y + (ty - c.y) * on, c.z * (1 - on)];
  };

  test('can be smashed down through the gate, or lobbed back in', () => {
    expect(hung.length).toBeGreaterThanOrEqual(4);
    for (const r of hung) {
      const c = r.contacts[Kind.Outside]!;
      expect(c.past).toBe(true);
      expect(c.z).toBeLessThan(SLAM.to);
      expect(legalShots(c, false).map((s) => s.name)).toContain('lob');
      const way = waysOf(r).find((w) => w.kind === Kind.Outside)!;
      expect(way.shots).toEqual(legalShots(c, false).map((s) => s.name));
      if (!way.shots.includes('ground')) continue;
      expect(shotText('ground', Kind.Outside, false, c.slam).name).toBe('Smash through the gate');
      for (const [x, y] of [[0, 4], [4, 1], [-4, 9]] as const) {
        const [tx, ty] = clampTarget(r, 'ground', x, y * facing(teamOf(r.hitter)), Kind.Outside);
        const [along, high] = through(c, [tx, ty]);
        expect(Math.abs(along)).toBeLessThan(GATE);
        expect(high).toBeLessThan(GATE_HEIGHT);
        expect(ty * facing(teamOf(r.hitter))).toBeGreaterThan(0);
        expect(Math.abs(tx)).toBeLessThan(HALF_WIDTH);
      }
    }
    expect(hung.filter((r) => legalShots(r.contacts[Kind.Outside]!, false).some((s) => s.name === 'ground')).length).toBeGreaterThan(hung.length / 2);
  });

  test('goes in most of the time, and fast', () => {
    const chances: number[] = [];
    for (const r of hung) {
      const c = r.contacts[Kind.Outside]!;
      if (!legalShots(c, false).some((s) => s.name === 'ground')) continue;
      const [tx, ty] = plainTarget(r, Kind.Outside, 'ground');
      const ch: Choice = { contact: Kind.Outside, shot: 'ground', risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN };
      chances.push(previewShot(r, ch).chanceIn);
      const s = strokeOf(r.ctx.seats[r.hitter]!.skills, ch, newStroke());
      expect(Math.hypot(tx - c.x, ty - c.y, c.z) / flightTime(c, s, tx, ty)).toBeGreaterThan(14);
    }
    const mean = chances.reduce((a, b) => a + b, 0) / chances.length;
    expect(mean).toBeGreaterThan(0.7);
    expect(mean).toBeLessThan(0.99);
  });

  test('stands ready to go down right behind the net, and not further on, to whoever waits there', () => {
    let seen = 0;
    for (const r of hung) {
      const c = r.contacts[Kind.Outside]!;
      if (!legalShots(c, false).some((s) => s.name === 'ground')) continue;
      const [tx, ty] = plainTarget(r, Kind.Outside, 'ground');
      const nearest = clampTarget(r, 'ground', tx, 0, Kind.Outside);
      expect(Math.abs(ty)).toBeLessThanOrEqual(Math.max(SLAM_TO[0][1], Math.abs(nearest[1])) + 1e-9);
      expect(ty * facing(teamOf(r.hitter))).toBeGreaterThan(0);
      seen++;
    }
    expect(seen).toBeGreaterThan(2);
  });

  test('is never tapped by a computer player, and in points from before it is', () => {
    const softest = (rules: Rules): number => {
      let least = 9;
      for (const from of hung) {
        const r = new Rally(from.ctx).copyFrom(from);
        const now = r.ctx.rules;
        playBy(r.ctx, rules);
        for (const spec of legalShots(r.contacts[Kind.Outside]!, false)) {
          if (spec.name !== 'ground') continue;
          const ch = decide(r, newChoice(), { shots: [spec] });
          if (ch.contact === Kind.Outside && ch.shot === 'ground') least = Math.min(least, ch.power!);
        }
        playBy(r.ctx, now);
      }
      return least;
    };
    expect(softest(NOW)).toBeGreaterThanOrEqual(0);
    expect(softest(Rules.Televised)).toBeLessThan(0);
  });

  test('was only for the hip in points from before', () => {
    for (const r of hung.slice(0, 4)) {
      const old = context(1);
      playBy(old, Rules.Slams - 1 as Rules);
      const out = Array.from({ length: KINDS }, () => new Contact());
      const f = new Flight();
      simulate(f, old.physics, 0, throwIt([0, 3, 2.6], [8, -0.5, 3], 0.5), new Rng(1));
      findContacts(f, 0, { ...r.bodies[r.hitter]!, x: 6.6, y: -0.4, out: true }, legsOf(player('legs', 0).attributes), false, 0, 0, out);
      expect(out[Kind.Outside]!.slam).toBe(false);
    }
  });
});

describe('the run', () => {
  const legs = legsOf(player('legs', 3).attributes);
  const at = (o: Partial<Body>): Body => ({ x: 0, y: -4, vx: 0, vy: 0, delay: 0.2, tx: 0, ty: 0, since: 0, steered: false, pace: 1, out: false, ...o });
  const spot = (): Spot => ({ x: 0, y: 0, vx: 0, vy: 0 });
  const runs: [string, Partial<Body>][] = [
    ['out to a ball beside their own half', { x: 3, y: -3, tx: 7.5, ty: -4 }],
    ['out and on past the net', { x: 2, y: -2.5, vx: 1, vy: 1, tx: 9, ty: 4 }],
    ['from the other side of the court', { x: -3, y: -6, tx: 6, ty: -1 }],
    ['outside, along the fence', { x: 7, y: -5, tx: 6, ty: 3, out: true }],
    ['back in from past the net', { x: 8, y: 4, vx: 0, vy: 2, tx: -2, ty: -4, out: true }],
    ['back in from behind the service line', { x: 6, y: -8, tx: 2, ty: -8, out: true }],
  ];

  test.each(runs)('%s goes through the gate, takes as long as it should, and never jumps', (_name, o) => {
    const b = at(o);
    const need = timeToReach(b, legs, b.tx, b.ty);
    const [p, q] = [spot(), spot()];
    bodyAt(b, legs, 0, p);
    expect(p.x).toBeCloseTo(b.x, 6);
    let through = 0;
    for (let t = 0.02; t < need + 0.4; t += 0.02) {
      bodyAt(b, legs, t, q);
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.02 * 9 + 0.01);
      if (Math.abs(p.x) > HALF_WIDTH !== Math.abs(q.x) > HALF_WIDTH) {
        through++;
        expect(Math.abs(q.y)).toBeLessThan(GATE);
        // Their own gate, not the one of the opponents.
        expect(q.y).toBeLessThan(0);
      }
      if (t < need - 0.1) expect(Math.hypot(q.x - b.tx, q.y - b.ty)).toBeGreaterThan(0.02);
      Object.assign(p, q);
    }
    expect(through).toBe((o.out ?? false) === isOutside(b.tx) ? 0 : 1);
    expect(Math.hypot(p.x - b.tx, p.y - b.ty)).toBeLessThan(0.02);
    expect(p.out).toBe(isOutside(b.tx));
  });

  test('to the other side of the court is one that nobody makes', () => {
    expect(timeToReach(at({ x: 7, y: -3, out: true }), legs, -7, -3)).toBeGreaterThan(20);
  });

  test('is a faster one than on court, and was not before', () => {
    const was = legsOf(player('legs', 3).attributes, 0, null, Rules.Sprints - 1 as Rules);
    for (const [, o] of runs) {
      const b = at(o);
      const [then, now] = [was, legs].map((l) => timeToReach(b, l, b.tx, b.ty) - b.delay);
      expect(now! / then!).toBeLessThan(0.93);
      expect(now! / then!).toBeGreaterThan(0.8);
    }
    const inside = at({ x: 2, y: -6, tx: -3, ty: -1 });
    expect(timeToReach(inside, legs, inside.tx, inside.ty)).toBe(timeToReach(inside, was, inside.tx, inside.ty));
  });

  test('is never faster than people can run, for the very best either, and was before', () => {
    // Somebody who is faster than that on court already, if there ever is one, only gets nothing extra.
    const fastest = (l: ReturnType<typeof legsOf>): [number, number] => [l.topSpeed * l.sprint, l.acceleration * l.bursts];
    const best = { ...player('fast', 0).attributes, speed: 99 };
    for (const a of [best, ...[0, 2, 4, 8].map((rating) => player('legs', rating).attributes)]) {
      const now = legsOf(a);
      const [speed, start] = fastest(now);
      expect(speed).toBeLessThanOrEqual(Math.max(now.topSpeed, OUT_THERE.most.speed) + 1e-9);
      expect(start).toBeLessThanOrEqual(Math.max(now.acceleration, OUT_THERE.most.start) + 1e-9);
      expect(Math.min(now.sprint, now.bursts)).toBeGreaterThanOrEqual(1);
    }
    const [speed, start] = fastest(legsOf(best, 0, null, Rules.Human - 1 as Rules));
    expect(speed).toBeGreaterThan(6.5);
    expect(start).toBeGreaterThan(8);
  });

  test('ends beside the ball, on the free floor', () => {
    for (const r of moments) {
      const c = r.contacts[Kind.Outside]!;
      const b: Body = { ...r.bodies[r.hitter]! };
      standAt(b, r.ctx.seats[r.hitter]!.legs, c);
      expect(b.out).toBe(true);
      expect(Math.abs(b.x)).toBeGreaterThan(HALF_WIDTH + 0.3);
      expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeLessThan(1.8);
    }
  });

  test('is only for a ball that has bounced and comes down to the hip', () => {
    const out = Array.from({ length: KINDS }, () => new Contact());
    const f = fly(throwIt([0, -3, 2], [8, 3, 4], 0.6));
    findContacts(f, 1, at({ x: 6.5, y: 1, out: true }), legs, false, 0, 0, out);
    expect(out[Kind.Outside]!.ok).toBe(false);
    for (const r of moments) {
      const c = r.contacts[Kind.Outside]!;
      expect(c.z).toBeLessThan(GATE_HEIGHT);
      expect(c.slack).toBeGreaterThan(0);
    }
  });
});

describe('who goes after it', () => {
  /** Rallies of computer players, and of each the stroke that left the court and what came of it. */
  const left = (): { film: Film; at: number; fetched: boolean }[] => {
    const list: { film: Film; at: number; fetched: boolean }[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const m = new Match(setupFor(seed, 0));
      while (!m.over) {
        const r = m.rally;
        r.history = [];
        m.startPoint();
        const film = newFilm(r, m.turned);
        while (r.winner === -1) shoot(film, r, decide(r, newChoice()));
        m.finishPoint();
        film.strokes.forEach((s, at) => {
          const fetched = film.strokes[at + 1]?.contact.kind === Kind.Outside;
          // Whoever ran out before it was hit is in `venture.test.ts`, and one in some 500 is still on the way back in.
          if (s.after.some((b, i) => teamOf(i) !== teamOf(s.hitter) && (b.out || isOutside(b.tx)))) return;
          if (s.path.out && (fetched || (at === film.strokes.length - 1 && film.over!.reason === 'leftCourt'))) list.push({ film, at, fetched });
        });
      }
    }
    return list;
  };
  const spot = (): Spot => ({ x: 0, y: 0, vx: 0, vy: 0 });
  const now = left();
  test('nobody stands next to a ball that they let go by, or runs out for one that they cannot reach', () => {
    const gone = now.filter((x) => !x.fetched);
    expect(gone.length).toBeGreaterThan(40);
    const beside = new Set<Film>();
    for (const { film, at } of gone) {
      const s = film.strokes[at]!;
      for (let t = s.path.out!.t; t < s.path.dead + 0.5; t += 0.02) {
        const [, x, y, z] = ballOn(s.path, Math.min(t, s.path.dead));
        for (const seat of s.hitter < 2 ? [2, 3] : [0, 1]) {
          const b = place(film, seat, s.at + t, spot());
          // Whoever had run in for it does go after it and is just too late, see `Rules.Follow`.
          const follows = awaits(true, s.after[seat]!);
          if (!s.after[seat]!.out && !follows) expect(b.out ?? false).toBe(false);
          // Once it is dead they may run on to it, and the others walk away past it.
          // One in 1,000 that they follow is right beside them when they get there, on its way down.
          const away = Math.hypot(b.x - x, b.y - y);
          if (follows && t < s.path.dead && z < 1.8 && away < 0.7) beside.add(film);
          // In 1,000 of them one comes down right behind the fence with somebody at a metre in front of it.
          if (z < 1.8 && !follows) expect(away).toBeGreaterThan(1.2);
        }
      }
    }
    // In 120 matches it is 1 to 2 in 1,000, and nearly all of those still run at full speed then.
    expect(beside.size).toBeLessThan(0.006 * gone.length);
  });

  test('they go along with the ball until it comes up off the glass, and are in time without running faster than they can', () => {
    const fetched = now.filter((x) => x.fetched);
    expect(fetched.length).toBeGreaterThan(25);
    let [quick, quicker] = [0, 0];
    for (const { film, at } of fetched) {
      const s = film.strokes[at]!;
      const next = film.strokes[at + 1]!;
      const c = next.contact;
      expect(c.off).toBeGreaterThan(ph.doubts);
      expect(place(film, next.hitter, s.at + c.off, spot()).out ?? false).toBe(s.after[next.hitter]!.out ?? false);
      const there = place(film, next.hitter, next.at, spot());
      expect(Math.hypot(there.x - c.x, there.y - c.y)).toBeLessThan(1.8);
      const top = film.legs[next.hitter]!.topSpeed;
      let p = place(film, next.hitter, s.at, spot());
      let most = 0;
      for (let t = 0.05; s.at + t < next.at; t += 0.05) {
        const q = place(film, next.hitter, s.at + t, spot());
        most = Math.max(most, Math.hypot(q.x - p.x, q.y - p.y) / 0.05 / top);
        p = q;
      }
      // The picture catches up a little as they set off. Over 1.35 that is 1 in 180, and 1 in 40 with a Wall among them, who still gets to the last ones.
      expect(most).toBeLessThan(1.7);
      if (most > 1.35) quick++;
      if (most > 1.45) quicker++;
    }
    // One in 700, and one in 300 since `Rules.Gains`: somebody right at the net who only sees after more than a second where it goes, and then has to be outside.
    expect(quicker).toBeLessThan(4);
    // Of 480 it is 8 in 100, and 9 before `Rules.Lively`.
    expect(quick / fetched.length).toBeLessThan(0.13);
  });

  test('most of those that are fetched come back in, and the lob over the fence is the usual way', () => {
    const shots = now.filter((x) => x.fetched).map(({ film, at }) => ({ next: film.strokes[at + 1]!, last: at + 1 === film.strokes.length - 1, film }));
    const lost = shots.filter((x) => x.last && teamOf(x.next.hitter) !== x.film.over!.winner);
    expect(lost.length).toBeLessThan(0.3 * shots.length);
    const lobs = shots.filter((x) => x.next.shot === 'lob').length;
    const net = shots.filter((x) => x.next.shot === 'drop').length;
    const gate = shots.length - lobs - net;
    // Of 100 by all kinds of people 51 are a lob, 28 go into the net of the others and 21 through the gate. These four play it into the net about as often as they lob it.
    expect(lobs).toBeGreaterThan(gate);
    expect(lobs).toBeGreaterThan(0.3 * shots.length);
    expect(net + gate).toBeGreaterThan(shots.length / 8);
  });

  test('whoever is steered sets off when they like, and gets to more of them', () => {
    let [alone, own, points] = [0, 0, 0];
    for (let seed = 1; seed <= 650; seed++) {
      const r = new Rally(context(seed)).start(seed, seed % 4, true);
      while (!r.over) {
        const was = new Rally(r.ctx).copyFrom(r);
        const ch = { ...decide(r, newChoice()) };
        r.play(ch);
        if (r.over ? r.reason !== 'leftCourt' : r.hitter < 0 || !r.contacts[Kind.Outside]!.ok) continue;
        points++;
        const reach = (seat: number): boolean => {
          const q = new Rally(was.ctx).copyFrom(was);
          q.steerable = seat;
          q.play(ch);
          return !q.over && q.contacts[Kind.Outside]!.ok;
        };
        if (reach(-1)) alone++;
        if (teamOf(was.hitter) === 0 ? reach(2) || reach(3) : reach(0) || reach(1)) own++;
      }
    }
    expect(points).toBeGreaterThan(60);
    expect(own).toBeGreaterThan(1.4 * alone);
  });
});

test('a point from before this does not know any of it', () => {
  expect(NOW).toBeGreaterThanOrEqual(Rules.Outside);
  expect(ph.outside).toBe(true);
  const old = context(1);
  expect(old.physics.outside).toBe(true);
  playBy(old, Rules.Jam);
  expect(old.physics.outside).toBe(false);
});

describe('the bodies on screen', () => {
  test('go back in through their own gate, with steps and not with jumps', () => {
    for (const end of [1, -1]) for (const from of [{ x: 7, z: 4 * end }, { x: -9, z: -3 * end }, { x: 6, z: 9 * end }]) {
      const to = { x: 1, z: 5 * end };
      const way = [from, ...pastPost(from, to, end, false)];
      expect(way.at(-1)).toEqual(to);
      way.slice(1).forEach((q, i) => {
        const p = way[i]!;
        expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.5);
        if (Math.abs(p.x) > HALF_WIDTH !== Math.abs(q.x) > HALF_WIDTH) {
          expect(Math.abs(q.z)).toBeLessThan(GATE);
          expect(q.z * end).toBeGreaterThan(0);
        }
        // And nowhere a corner.
        const o = way[i - 1];
        if (o) expect(Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - Math.atan2(p.x - o.x, p.z - o.z)))).toBeLessThan(0.8);
      });
    }
  });

  test('stay clear of the fence and of the post, on their side of it', () => {
    let last = clear({ x: 5.5, z: -9 }, true);
    for (let z = -9; z <= 9; z += 0.05) {
      const p = clear({ x: 5.5, z }, true);
      expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.15);
      last = p;
      if (Math.abs(z) < 1.5) continue;
      expect(clear({ x: 5, z }, true).x).toBeGreaterThan(5.3);
      expect(clear({ x: 5, z }, false).x).toBeLessThan(4.8);
    }
    expect(clear({ x: 5.2, z: 0 }, true).x).toBeGreaterThan(5.22);
    for (const side of [1, -1]) for (const end of [1, -1]) {
      const p = doorstep(side, end);
      expect(clear(p, false)).toEqual(p);
    }
  });

  test('never jump and never go through the fence, from the smash to the walk after the point', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    // Eight in which somebody hits it out there, and four in which nobody gets to it.
    const films: Film[] = [];
    const left = { hit: 8, gone: 4 };
    for (let seed = 1; left.hit + left.gone > 0; seed++) {
      const m = new Match(setupFor(seed, 0));
      while (!m.over && left.hit + left.gone > 0) {
        const r = m.rally;
        r.history = [];
        m.startPoint();
        const film = newFilm(r, m.turned);
        while (r.winner === -1) shoot(film, r, decide(r, newChoice()));
        m.finishPoint();
        film.next = comingUp(m, film, m.score);
        const hit = film.strokes.some((x) => x.contact.kind === Kind.Outside);
        if (!hit && !(film.strokes.at(-1)!.path.out && film.over!.reason === 'leftCourt')) continue;
        if (left[hit ? 'hit' : 'gone']-- > 0) films.push(film);
        else left[hit ? 'hit' : 'gone'] = 0;
      }
    }
    const ball = { x: 0, y: 1, z: 0 };
    let [outside, wide] = [0, 0];
    for (const film of films) {
      const last = film.strokes.findIndex((x) => x.path.out);
      const from = film.strokes[last]!.at;
      let was: Step[] | null = null;
      for (let t = from; t < closes(film, 1.5); t += 1 / 60) {
        troupe.update(film, t, 1 / 60, ball);
        const now = troupe.steps();
        if (was && t > from + 0.2) now.forEach((p, seat) => {
          const q = was![seat]!;
          expect(Math.hypot(p.x - q.x, p.z - q.z) * 60).toBeLessThan(11);
          if (isOutside(p.x)) outside++;
          if (isOutside(p.x) === isOutside(q.x)) return;
          // Where they pass the line of the fence, and not where they are a picture later: that is up to 13 centimetres further.
          const share = (HALF_WIDTH - Math.abs(q.x)) / (Math.abs(p.x) - Math.abs(q.x));
          const deep = Math.abs(q.z + (p.z - q.z) * share);
          expect(deep).toBeLessThan(GATE - 0.1);
          if (deep > 0.7) wide++;
        });
        was = now;
      }
    }
    expect(outside).toBeGreaterThan(400);
    // Over 720 points somebody brushes the post in 1 of 200, when their picture is still catching up with where they are.
    expect(wide).toBeLessThan(2);
  });
});
