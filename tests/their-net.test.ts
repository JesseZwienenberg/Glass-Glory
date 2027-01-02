import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { ballOn, newFilm, riseOf, shoot, trace, type Film, type Path } from '../src/match/film.ts';
import { clampTarget, plainChoice, plainTarget, waysOf } from '../src/match/options.ts';
import { isSafe, theirReach, newField, startChoice } from '../src/match/read.ts';
import { endingOf } from '../src/match/story.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { GATE, HALF_LENGTH, HALF_WIDTH, facing, netHeight, pastFence, sideFenceHeight, teamOf } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { BALL_RADIUS, End, Ev, Flight, NORMAL_CONDITIONS, POST, glassOn, losesPoint, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimate } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { gateAim, intoNet, legalShots, netAim, netOpen } from '../src/sim/shots.ts';
import { STILL, giveAt, offNet } from '../src/view/netting.ts';

const context = (seed: number, rating = 0): ReturnType<typeof contextOf> => {
  const p = (k: number) => makePlayer({ id: `b${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
const ph = physicsOf(NORMAL_CONDITIONS);
type P3 = [number, number, number];
/** A ball through the air from one place to another, which it comes near to. */
const throwIt = ([x, y, z]: P3, [tx, ty, tz]: P3, time: number): Launch => ({ x, y, z, vx: (tx - x) / time, vy: (ty - y) / time, vz: (tz - z) / time + 4.905 * time, wx: 0, wy: 0, wz: 0 });
const fly = (l: Launch, team = 0, physics = ph): Flight => simulate(new Flight(), physics, team, l, new Rng(1));

/** Moments in rallies of good players in which the hitter could take a ball outside the court at the hip. One that still hangs above their head is smashed, see `outside.test.ts`. */
const collect = (rules: Rules | null, seeds: number): Rally[] => {
  const all: Rally[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const ctx = context(seed);
    if (rules !== null) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    // Somebody can be out there for a tap out before it is hit, and then it comes down elsewhere: see `venture.test.ts`.
    let tapped = false;
    while (!r.over) {
      if (r.contacts[Kind.Outside]!.ok && !r.contacts[Kind.Outside]!.slam && !tapped) all.push(new Rally(r.ctx).copyFrom(r));
      const choice = decide(r, newChoice());
      tapped = choice.shot === 'tapout';
      r.play(choice);
    }
  }
  return all;
};
const outside = collect(null, 7000);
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

  test('is never what the screen starts with, and neither is the gate: from outside only the lob is ready, and it is the one that is safe', () => {
    for (const r of outside) {
      const only = [r.contacts[Kind.Outside]!];
      const start = startChoice(r, only);
      expect(start.shot).toBe('lob');
      expect(isSafe(r, start)).toBe(true);
      expect(isSafe(r, { ...start, shot: 'ground' })).toBe(false);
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
    expect(good).toBeGreaterThan(0.8);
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

  test('is hard to place but as good as won when nobody waits for it, and the computer players know both', () => {
    let [sure, thought, good, dead] = [0, 0, 0, 0];
    for (const watched of moments) {
      const r = new Rally(watched.ctx).copyFrom(watched);
      r.later.fill(null);
      const ch = into(r);
      const { chanceIn, ellipse, flight } = previewShot(r, ch);
      expect(losesPoint(flight.end)).toBe(false);
      expect(Math.abs(ellipse.y)).toBeLessThan(1);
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
    expect(dead).toBeGreaterThan(0.4 * good);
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
    const names = ['You', 'Ann', 'Bob', 'Cas'];
    const seen = new Set<string>();
    for (const [k, r] of Array.from({ length: 10 }, () => moments).flat().entries()) {
      const q = new Rally(r.ctx).copyFrom(r);
      q.history = [];
      q.seed = hash(k, 52);
      const film: Film = newFilm(q);
      shoot(film, q, into(r));
      if (!q.over) continue;
      // For whoever hit it, and for the others.
      for (const me of [r.hitter, r.hitter ^ 2]) {
        const { shout, line } = endingOf(film, { names, me });
        // Now and then two of them leave it to each other, and that has its own name.
        // And one that is too hard comes home over the net.
        if (shout === 'Nobody\'s ball' || q.reason === 'cameBack') continue;
        if (q.winner === teamOf(r.hitter)) expect(shout).toBe(me === r.hitter ? 'Into their net!' : 'Into your net!');
        expect(line.length).toBeGreaterThan(10);
        seen.add(shout);
      }
    }
    expect(seen.has('Into their net!')).toBe(true);
    expect(seen.has('Into your net!')).toBe(true);
  });
});

describe('where a por tres comes down', () => {
  /** Metres past the net where it can be hit, less than 0 short of it. */
  const pastNet = (r: Rally): number => r.contacts[Kind.Outside]!.y * facing(teamOf(r.hitter));
  const besideFence = (r: Rally): number => Math.abs(r.contacts[Kind.Outside]!.x) - HALF_WIDTH;
  const all = collect(null, 5000);
  const shotsFrom = (r: Rally): string[] => waysOf(r).find((w) => w.kind === Kind.Outside)!.shots;

  test('is short of the gate, at it or past it, and not always at the gate', () => {
    const share = (from: number, to: number): number => all.filter((r) => pastNet(r) >= from && pastNet(r) < to).length / all.length;
    expect(share(-9, -GATE)).toBeGreaterThan(0.05);
    // Over more points it is one in four.
    expect(share(-GATE, GATE)).toBeGreaterThan(0.18);
    expect(share(GATE, 9)).toBeGreaterThan(0.1);
    const beside = all.map(besideFence).sort((a, b) => a - b);
    expect(beside[beside.length >> 1]).toBeGreaterThan(0.8);
    expect(beside[beside.length >> 1]).toBeLessThan(2);
  });

  test('from well past the gate only the lob is left, for everybody', () => {
    // From further out beside the fence more of the net is in sight.
    const far = all.filter((r) => pastNet(r) > GATE + 0.7 + Math.max(0, besideFence(r) - 2.5));
    expect(far.length).toBeGreaterThan(7);
    for (const r of far) {
      expect(shotsFrom(r)).toEqual(['lob']);
      expect(legalShots(r.contacts[Kind.Outside]!, false).map((s) => s.name)).toEqual(['lob']);
      const theirs = decide(r, newChoice());
      if (theirs.contact === Kind.Outside) expect(theirs.shot).toBe('lob');
    }
    const only = all.filter((r) => shotsFrom(r).length === 1).length / all.length;
    expect(only).toBeGreaterThan(0.08);
    // More of them since `Rules.Hammer`, because a harder smash flies further, and since `Rules.Follow`, because somebody gets there.
    // And since `Rules.Bolts`: 55 in 100 of 770 balls, and 42 of 630 before. They run faster and get to more that are far past the gate, and play as many through the gate as they did.
    expect(only).toBeLessThan(0.65);
  });

  test('was nearly always at the gate in points from before that, and those stay as they were', () => {
    const before = collect(Rules.Legs, 400);
    expect(before.length).toBeGreaterThan(20);
    for (const r of before) {
      expect(pastNet(r)).toBeLessThan(GATE + 1);
      expect(shotsFrom(r).length).toBeGreaterThan(1);
    }
  });

  test('depends on how hard it goes into the back glass, and only towards the corner', () => {
    // A ball that has climbed: on its way to the glass with topspin, across the court.
    const share = 1;
    const at = (into: number, x: number): number => glassOn(ph, into, share, x);
    expect(at(20, 4)).toBeGreaterThan(at(16, 4));
    expect(at(16, 4)).toBeGreaterThan(at(13, 4));
    expect(at(10, 4)).toBe(0);
    expect(at(16, -4)).toBe(at(16, 4));
    // Closer to the middle it would come back over the net with it.
    expect(at(20, 2)).toBe(0);
  });
});

describe('what the net and the fence stop, they also stop in the picture', () => {
  /** Whether the ball goes through the net, and through the fence or the post, anywhere on its path. */
  const through = (p: Path): { net: boolean; fence: boolean } => {
    const found = { net: false, fence: false };
    let [, x, y, z] = ballOn(p, 0);
    for (let t = 0.004; t < p.dead + 2.5; t += 0.004) {
      const [, x1, y1, z1] = ballOn(p, t);
      // As much as half a ball, because one that rolls on after the point takes larger steps than this over the tape: of 27,000 one went a centimetre below it.
      if (y * y1 < 0 && Math.abs(x) < HALF_WIDTH && z < netHeight(x) - BALL_RADIUS) found.net = true;
      const [far, far1] = [Math.abs(x) - HALF_WIDTH, Math.abs(x1) - HALF_WIDTH];
      // Only from the outside in, and over the top or right under the top of the gate it may be a few centimetres off, because the engine takes larger steps than this.
      // Behind the back glass there is no fence beside them any more: a ball that rolls on out there passes that line freely.
      const fits = [0.05, 0].some((off) => pastFence(Math.abs(y), Math.max(z, z1) + off));
      // Behind the back glass there is nothing to go through: there it rolls on.
      if (far > 0 && far1 <= 0 && Math.abs(y) < HALF_LENGTH && (!fits || (Math.abs(y) < 0.04 && z < 0.9))) found.fence = true;
      [x, y, z] = [x1, y1, z1];
    }
    return found;
  };

  test('a ball that touches the floor just before their net stays on their side', () => {
    for (const [team, dir] of [[0, 1], [1, -1]] as const) {
      const f = fly(throwIt([6.3, 1.2 * dir, 0.8], [3.4, 0.25 * dir, 0.02], 0.3), team);
      expect([...f.evKind.subarray(0, 2)]).toEqual([Ev.Bounce, Ev.NetCord]);
      expect(losesPoint(f.end)).toBe(false);
      const p = trace(f);
      expect(through(p).net).toBe(false);
      for (let t = 0; t < p.dead + 2.5; t += 0.01) expect(ballOn(p, t)[2] * dir).toBeGreaterThan(BALL_RADIUS - 1e-4);
    }
  });

  test('and one against the post or the fence stays outside', () => {
    for (const to of [[4.97, 0, 0.5], [4.97, 1.6, 0.8]] as P3[]) {
      const f = fly(throwIt([6.3, 1.2, 0.8], to, 0.12));
      expect(f.end).toBe(End.OwnMesh);
      const p = trace(f);
      expect(through(p).fence).toBe(false);
      expect(ballOn(p, p.dead + 2)[1]).toBeGreaterThan(HALF_WIDTH);
    }
  });

  test('in whole rallies too, for every ball from everybody', () => {
    let nets = 0;
    for (let seed = 1; seed <= 160; seed++) {
      const r = new Rally(context(seed)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, decide(r, newChoice()));
      for (const s of film.strokes) {
        nets += s.path.marks.some((m) => m.on === 'net') ? 1 : 0;
        expect(through(s.path)).toEqual({ net: false, fence: false });
      }
    }
    expect(nets).toBeGreaterThan(8);
  });

  test('the net gives where the ball is, away from it, and hangs still again after that', () => {
    for (const side of [1, -1]) {
      const at = (age: number, x = 2, y = 0.4): number => giveAt({ x: 2, y: 0.4, speed: 9, side, age }, x, y);
      expect(at(0.05) * side).toBeLessThan(-0.06);
      expect(Math.abs(at(0.05, 4))).toBeLessThan(0.001);
      for (const y of [0, 0.95]) expect(Math.abs(at(0.05, 2, y))).toBeLessThan(0.001);
      expect(at(STILL + 0.01)).toBe(0);
      // A ball that is drawn larger than it is doesn't stick out on the other side.
      const ball = new THREE.Vector3(2, 0.4, side * 0.01);
      offNet(ball, 0.09, null);
      expect(ball.z * side).toBeCloseTo(0.09);
      const over = new THREE.Vector3(2, 0.95, side * 0.01);
      offNet(over, 0.09, null);
      expect(over.z * side).toBeCloseTo(0.01);
    }
  });

  test('a ball that is as high as the edge of the net or the fence is only lifted over it right there', () => {
    for (const under of [0.001, 0.02, 0.034]) {
      for (const [x, z] of [[1, 5], [1, -0.2], [HALF_WIDTH - 0.3, 3], [HALF_WIDTH + 0.3, 3]] as const) {
        for (const high of [netHeight(x), sideFenceHeight(Math.abs(z))]) {
          const ball = new THREE.Vector3(x, high - under, z);
          offNet(ball, 0.09, null);
          expect([ball.x, ball.y, ball.z]).toEqual([x, high - under, z]);
        }
      }
      const there = new THREE.Vector3(1, netHeight(1) - under, 0.02);
      offNet(there, 0.09, null);
      expect(there.y).toBeGreaterThan(netHeight(1) + 0.08);
    }
  });
});

test('a por tres often flies on past the net now, and hardly ever did before', () => {
  const past = (all: readonly Rally[]): number => all.filter((r) => r.contacts[Kind.Outside]!.past).length / all.length;
  const then = collect(Rules.Chase, 300);
  expect(past(outside)).toBeGreaterThan(0.25);
  expect(past(then)).toBeLessThan(0.1);
  for (const r of then) expect(legalShots(r.contacts[Kind.Outside]!, false).map((s) => s.name)).not.toContain('drop');
});
