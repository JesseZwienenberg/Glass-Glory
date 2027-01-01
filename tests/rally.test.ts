import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot } from '../src/match/film.ts';
import { BEHIND, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { SERVICE_LINE, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { BACK, NET, lineDepth } from '../src/sim/formation.ts';
import { JOG, STRETCH, bodyAt, jog, legsOf, timeToReach, type Body, type Spot } from '../src/sim/movement.ts';
import { End, Ev, Flight, losesPoint, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { FENCE_ROWS, arrival, bodiesAfter, fenceEdge, previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, readiness, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { listOptions, rollOnce, search } from '../src/sim/rollout.ts';
import { dropsFrom, legalShots } from '../src/sim/shots.ts';
import type { SimPair, SimPlayer } from '../src/sim/types.ts';

const pairOf = (a: SimPlayer, b: SimPlayer): SimPair => ({ players: [a, b], chemistry: 0.5, tactic: 'balanced' });
/** `plain` is for people without traits, as everybody was in points by older rules. */
const contextAt = (rating: number, seed: number, plain = false): PointContext => {
  const p = (k: number): SimPlayer => makePlayer({ id: `t${seed}-${k}`, rating, ...(plain && { traits: null }) });
  return contextOf([pairOf(p(0), p(1)), pairOf(p(2), p(3))], mindOf);
};
const play = (r: Rally): Choice[] => {
  const list: Choice[] = [];
  while (!r.over) {
    const ch = decide(r, newChoice());
    list.push(ch);
    r.play(ch);
  }
  return list;
};
/** Positions from AI rallies in which somebody has to decide. */
const positions = function* (n: number, rating = 4.5): Generator<Rally> {
  for (let seed = 1; n > 0; seed++) {
    const r = new Rally(contextAt(rating, seed)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over && n > 0) {
      if ((r.strokes + seed) % 3 === 0) {
        n--;
        yield r;
      }
      r.play(decide(r, newChoice()));
    }
  }
};

describe('reach', () => {
  const legs = legsOf(plainPlayer('a', 4).attributes);
  const body = (o: Partial<Body>): Body => ({ x: 0, y: -4, vx: 0, vy: 0, delay: 0.25, tx: 0, ty: 0, since: 0, ...o });

  test('a player is at the target exactly when the reach function says so', () => {
    const rng = new Rng(9);
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let i = 0; i < 500; i++) {
      const b = body({
        x: rng.range(-4, 4),
        y: rng.range(-9, -1),
        vx: rng.range(-3, 3),
        vy: rng.range(-3, 3),
        delay: rng.range(0, 0.5),
        tx: rng.range(-4.5, 4.5),
        ty: rng.range(-9.5, -0.5),
      });
      const t = timeToReach(b, legs, b.tx, b.ty);
      bodyAt(b, legs, t + 1e-6, spot);
      expect(Math.hypot(spot.x - b.tx, spot.y - b.ty)).toBeLessThan(0.02);
      if (t > b.delay + 0.2) {
        bodyAt(b, legs, t - 0.1, spot);
        expect(Math.hypot(spot.x - b.tx, spot.y - b.ty)).toBeGreaterThan(0.02);
      }
    }
  });

  test('nobody jumps, and standing on the spot takes no time', () => {
    expect(timeToReach(body({ tx: 0, ty: -4, delay: 0 }), legs, 0, -4)).toBe(0);
    const rng = new Rng(2);
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let i = 0; i < 300; i++) {
      const b = body({ vx: rng.range(-4, 4), vy: rng.range(-4, 4), delay: rng.range(0, 0.4), tx: rng.range(-1, 1), ty: rng.range(-5, -3) });
      let x = b.x;
      let y = b.y;
      for (let t = 0.01; t < 2.2; t += 0.01) {
        bodyAt(b, legs, t, spot);
        expect(Math.hypot(spot.x - x, spot.y - y)).toBeLessThan(0.12);
        x = spot.x;
        y = spot.y;
      }
      expect(Math.hypot(x - b.tx, y - b.ty)).toBeLessThan(0.02);
    }
  });

  test('grows with speed, anticipation and time, and shrinks with fatigue', () => {
    const p = plainPlayer('a', 5).attributes;
    const time = (a: typeof p, f = 0): number => {
      const l = legsOf(a, f);
      return timeToReach(body({ delay: l.reaction }), l, 3.5, -8);
    };
    const base = time(p);
    expect(time({ ...p, speed: p.speed + 20 })).toBeLessThan(base);
    expect(time({ ...p, anticipation: p.anticipation + 20 })).toBeLessThan(base);
    expect(time(p, 0.6)).toBeGreaterThan(base);
  });

  test('running back takes longer than running in', () => {
    expect(timeToReach(body({}), legs, 0, -7)).toBeGreaterThan(timeToReach(body({}), legs, 0, -1));
  });

  test('momentum helps in its own direction', () => {
    expect(timeToReach(body({ vx: 2 }), legs, 3, -4)).toBeLessThan(timeToReach(body({ vx: -2 }), legs, 3, -4));
  });

  test('the engine only lets players hit balls that the reach map gives them', () => {
    let checked = 0;
    const late: number[] = [];
    for (const r of positions(150)) {
      if (r.shots === 0) continue;
      // Play the ball, and compare the next contact with the map drawn before the stroke.
      const ch = decide(r, newChoice());
      const bodies = bodiesAfter(r, ch);
      const next = new Rally(r.ctx).copyFrom(r);
      const hitters = teamOf(r.hitter);
      next.play(ch);
      if (next.over || teamOf(next.hitter) === hitters) continue;
      for (const c of next.contacts) {
        // The map is for whoever gets there in time: a last long step goes further.
        if (!c.ok || c.lunge > 0) continue;
        checked++;
        // A boast is played from a bit further away.
        const b = bodies[next.hitter]!;
        const near = c.kind === Kind.Behind ? BEHIND.reach / Math.hypot(c.x - b.x, c.y - b.y) : 0;
        const t = arrival(r, bodies, next.hitter, c.x + (b.x - c.x) * near, c.y + (b.y - c.y) * near);
        if (t > c.t + (near ? 0.02 : 1e-9)) late.push(t - c.t);
      }
    }
    expect(checked).toBeGreaterThan(80);
    // Over 55,000 balls the map is a moment too late for one in 2,000 to 4,000, with these rules and with the ones before, and 0.22 seconds at the most.
    expect(late.length / checked).toBeLessThan(0.01);
    expect(Math.max(0, ...late)).toBeLessThan(0.25);
  });
});

describe('the preview', () => {
  test('shows the spread and the chance that the stroke really has', () => {
    let gap = 0;
    let n = 0;
    let off = 0;
    for (const r of positions(300)) {
      const ch = decide(r, newChoice());
      const p = previewShot(r, ch);
      if (r.hitter === -1 || ch.shot === 'serve') continue;
      const N = 300;
      let good = 0;
      const xs: number[] = [];
      for (let i = 0; i < N; i++) {
        const trial = new Rally(r.ctx).copyFrom(r);
        trial.history = [];
        trial.seed = i * 7919 + 13;
        trial.play(ch);
        const s = trial.history[0]!;
        if (!losesPoint(s.end)) good++;
        const f = simulate(new Flight(), r.ctx.physics, teamOf(s.hitter), s.launch, new Rng(s.seed));
        if (f.bounced) xs.push(f.bounceX);
      }
      // For a ball right above the turf, taken late, it can be further off. That is one stroke in a few hundred.
      expect(Math.abs(p.chanceIn - good / N)).toBeLessThan(0.2);
      if (Math.abs(p.chanceIn - good / N) > 0.1) off++;
      gap += p.chanceIn - good / N;
      n++;
    }
    expect(n).toBeGreaterThan(100);
    expect(off / n).toBeLessThan(0.02);
    expect(Math.abs(gap / n)).toBeLessThan(0.013);
  });

  test('says where on the net a low ball gets stuck', () => {
    let seen = 0;
    for (const r of positions(60)) {
      const ch = { ...decide(r, newChoice()), power: 1 };
      if (ch.shot === 'serve' || ch.shot === 'boast') continue;
      const { flight: f, net, low } = previewShot(r, ch);
      if (net < 0.1) continue;
      seen++;
      let i = 0;
      while (f.y[i]! * f.y[0]! > 0 && i < f.n - 1) i++;
      // Around the place where the plan crosses it.
      expect(Math.abs(low.x - f.x[i]!)).toBeLessThan(0.3 + low.wide);
      // For 3 in 900 balls right above the turf it is between 4 and 4.4.
      expect(low.wide).toBeLessThan(4.5);
    }
    expect(seen).toBeGreaterThan(5);
  });

  test('says why a serve can miss that lands in the box', () => {
    // Aimed near the side: the box holds nearly all of the spread, but the fence is right behind it.
    const r = new Rally(contextAt(8.5, 1, true)).start(5, 0, false);
    const ch: Choice = { ...newChoice(), contact: 5, shot: 'serve', power: 0, spin: 0.4, tx: 3.7, ty: 4.6 };
    const p = previewShot(r, ch);
    const edge = fenceEdge(r, ch);
    const N = 6000;
    const seen = { good: 0, net: 0, fence: 0 };
    let red = 0;
    for (let i = 0; i < N; i++) {
      const trial = new Rally(r.ctx).copyFrom(r);
      trial.history = [];
      trial.seed = i * 7919 + 13;
      trial.play(ch);
      const s = trial.history[0]!;
      const f = simulate(new Flight(), r.ctx.physics, 0, s.launch, new Rng(s.seed), { side: 1 });
      if (!losesPoint(f.end)) seen.good++;
      else if (f.end === End.Net) seen.net++;
      const fenced = f.end === End.Fault && f.bounced && f.evKind[f.events - 1] === Ev.Mesh;
      if (fenced) seen.fence++;
      // What is drawn red is what goes wrong.
      if (!f.bounced || f.bounceY > SERVICE_LINE || f.bounceX > 5) continue;
      const row = (f.bounceY / SERVICE_LINE) * (FENCE_ROWS - 1);
      const k = Math.min(FENCE_ROWS - 2, Math.floor(row));
      if (f.bounceX > edge[k]! + (edge[k + 1]! - edge[k]!) * (row - k) === fenced) red++;
      else red--;
    }
    expect(Math.abs(p.chanceIn - seen.good / N)).toBeLessThan(0.015);
    expect(Math.abs(p.net - seen.net / N)).toBeLessThan(0.015);
    expect(Math.abs(p.fence - seen.fence / N)).toBeLessThan(0.015);
    expect(p.fence).toBeGreaterThan(0.04);
    expect(red / N).toBeGreaterThan(0.85);
  });

  test('draws an ellipse that matches where balls land', () => {
    for (const r of positions(30, 3)) {
      const ch: Choice = { ...listOptions(r).find((o) => o.risk === 'safe')!, px: NaN, py: NaN };
      if (ch.shot === 'serve') continue;
      ch.tx = 0;
      ch.ty = 5 * facing(teamOf(r.hitter));
      const { ellipse: e } = previewShot(r, ch);
      if (e.long > 1.6) continue;
      let inside = 0;
      let n = 0;
      for (let i = 0; i < 300; i++) {
        const trial = new Rally(r.ctx).copyFrom(r);
        trial.history = [];
        trial.seed = i * 31 + 5;
        trial.play(ch);
        const s = trial.history[0]!;
        const f = simulate(new Flight(), r.ctx.physics, teamOf(s.hitter), s.launch, new Rng(s.seed));
        if (!f.bounced) continue;
        const dx = f.bounceX - e.x;
        const dy = f.bounceY - e.y;
        const a = dx * Math.cos(e.angle) + dy * Math.sin(e.angle);
        const b = -dx * Math.sin(e.angle) + dy * Math.cos(e.angle);
        n++;
        if ((a / e.long) ** 2 + (b / e.short) ** 2 <= 4) inside++;
      }
      // Two standard deviations hold 86% of a flat bell curve.
      if (n > 200) expect(inside / n).toBeGreaterThan(0.76);
    }
  });

  test('bold is faster and less certain than safe', () => {
    let slower = 0;
    let n = 0;
    for (const r of positions(40)) {
      const ch = decide(r, newChoice());
      const safe = previewShot(r, { ...ch, risk: 'safe' });
      const bold = previewShot(r, { ...ch, risk: 'bold' });
      expect(bold.ellipse.long).toBeGreaterThan(safe.ellipse.long * 0.95);
      n++;
      if (bold.time <= safe.time + 1e-6 && bold.chanceIn <= safe.chanceIn + 0.02) slower++;
    }
    expect(slower / n).toBeGreaterThan(0.85);
  });

  test('every notch of power is faster and less accurate, apart from a lob, where a soft one is a high one, and a volley or a drive from close by, where it is a drop shot', () => {
    const speed = [0, 0, 0, 0, 0];
    const chance = [0, 0, 0, 0, 0];
    const wide: number[][] = [[], [], [], [], []];
    for (const r of positions(80)) {
      const ch = decide(r, newChoice());
      // The softest volley is a drop volley, and that takes good hands. So does the softest drive.
      if (ch.shot === 'lob' || ch.shot === 'volley' || (ch.shot === 'ground' && dropsFrom(r.contacts[ch.contact]!))) continue;
      [-1, -0.5, 0, 0.5, 1].forEach((power, i) => {
        const p = previewShot(r, { ...ch, power });
        speed[i]! += p.time;
        chance[i]! += p.chanceIn;
        wide[i]!.push(p.ellipse.long * p.ellipse.short);
      });
    }
    for (let i = 1; i < 5; i++) {
      expect(speed[i]!).toBeLessThan(speed[i - 1]!);
      expect(chance[i]!).toBeLessThan(chance[i - 1]!);
    }
    // Halfway the list: a single wild one is as big as all the others together.
    const middle = (all: number[]): number => all.sort((p, q) => p - q)[all.length >> 1]!;
    expect(middle(wide[4]!)).toBeGreaterThan(middle(wide[2]!) * 1.3);
  });
});

describe('a rally', () => {
  test('is the same every time for the same seed and choices', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const ctx = contextAt(4, seed);
      const a = new Rally(ctx).start(seed, 0, true);
      a.history = [];
      const choices = play(a);
      const b = new Rally(contextAt(4, seed)).start(seed, 0, true);
      b.history = [];
      for (const ch of choices) b.play(ch);
      expect(b.winner).toBe(a.winner);
      expect(b.reason).toBe(a.reason);
      expect(b.history).toEqual(a.history);
    }
  });

  test('is different with another seed', () => {
    const ends = new Set(Array.from({ length: 30 }, (_, s) => { const r = new Rally(contextAt(4, 1)).start(s, 0, true); play(r); return `${r.winner}/${r.shots}`; }));
    expect(ends.size).toBeGreaterThan(5);
  });

  test('alternates between the pairs and always ends', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = new Rally(contextAt(1.5 + (seed % 7), seed)).start(seed, seed % 4, seed % 2 === 0);
      let last = -1;
      while (!r.over) {
        if (r.shots > 0) expect(teamOf(r.hitter)).not.toBe(last);
        const shots = r.shots;
        last = teamOf(r.hitter);
        r.play(decide(r, newChoice()));
        if (r.shots === shots) last = -1;
        expect(r.strokes).toBeLessThan(400);
      }
    }
  });

  test('the serve is returned by the player on the diagonal, after the bounce', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = new Rally(contextAt(4, seed)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over && r.shots === 0) r.play(decide(r, newChoice()));
      if (r.over) continue;
      expect(r.hitter).toBe(r.receiver);
      expect(r.contacts[0]!.ok || r.contacts[1]!.ok).toBe(false);
    }
  });

  test('two faults lose the point', () => {
    const r = new Rally(contextAt(8, 3)).start(1, 0, true);
    const wild: Choice = { ...listOptions(r)[0]!, tx: 4.9, ty: 9.5 };
    r.play(wild);
    expect(r.second).toBe(true);
    expect(r.over).toBe(false);
    r.play(wild);
    expect(r.winner).toBe(1);
    expect(r.reason).toBe('doubleFault');
  });

  test('a stroke can be replayed from its record', () => {
    const r = new Rally(contextAt(3, 8)).start(8, 2, true);
    r.history = [];
    play(r);
    for (const s of r.history) {
      const f = simulate(new Flight(), r.ctx.physics, teamOf(s.hitter), s.launch, new Rng(s.seed), s.serveSide ? { side: s.serveSide } : null);
      expect(f.end).toBe(s.end);
    }
  });

  test('the hitter goes where they are told, and a partner can be sent somewhere too', () => {
    let seen = 0;
    for (const r of positions(60)) {
      const ch = { ...decide(r, newChoice()), px: 1.5, py: -3 * facing(teamOf(r.hitter)) };
      const next = new Rally(r.ctx).copyFrom(r);
      const mate = r.hitter ^ 1;
      next.wish[2 * mate] = -2;
      next.wish[2 * mate + 1] = -5 * facing(teamOf(r.hitter));
      next.play(ch);
      if (next.over || next.shots === r.shots) continue;
      seen++;
      // Or on the way there, when they can't be there before the others hit (see `FOOTWORK`), and nobody stops on the spot: with less than a second, whoever runs is a quarter of a second further by then.
      const goes = (seat: number, x: number): boolean => Math.abs(next.bodies[seat]!.tx - x) < Math.abs(next.bodies[seat]!.x - x) + 0.5 + 0.25 * Math.abs(next.bodies[seat]!.vx);
      expect(goes(mate, -2)).toBe(true);
      expect(next.wish[2 * mate]).toBeNaN();
      // Whoever has lunged for it takes a while to be on their feet again. And nobody stays at the net behind a ball that came off the racket as a short lob.
      expect(goes(r.hitter, 1.5) || next.incoming === 'lob' || ch.shot === 'boast' || r.contacts[ch.contact]!.lunge > 0).toBe(true);
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('calling out to a partner', () => {
  const start = (seed: number, rules: Rules = NOW): Rally => {
    const ctx = contextAt(4.5, seed, rules !== NOW);
    playBy(ctx, rules);
    return new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
  };
  const theirs = (r: Rally): boolean => r.hitter > 1 && !r.contacts[Kind.Serve]!.ok;
  const NONE = { line: null, crossed: false, waits: false, covers: -1 };
  /** Where player `i` is and how fast they go, `t` seconds after the last hit. */
  const at = (r: Rally, i: number, t: number): { depth: number; speed: number; x: number } => {
    const s = bodyAt(r.bodyOf(i, t), r.ctx.seats[i]!.legs, t, { x: 0, y: 0, vx: 0, vy: 0 });
    return { depth: Math.abs(s.y), speed: Math.hypot(s.vx, s.vy), x: s.x };
  };
  /** When they are going to hit it, at the earliest. */
  const first = (r: Rally): number => Math.min(...r.contacts.filter((c) => c.ok).map((c) => c.t));

  test('up is a wish: they get there ball by ball, and never faster than a jog', () => {
    const steps: number[] = [];
    let far = 0;
    let there = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const r = start(seed);
      const ch = newChoice();
      let called = 0;
      while (!r.over) {
        const { crossed } = r.called[0]!;
        r.play(decide(r, ch));
        if (r.over || !theirs(r)) continue;
        const t = first(r);
        const now = called ? 0 : t * 0.4;
        const was = [0, 1].map((i) => at(r, i, now));
        if (!called) r.call(0, now, 'up');
        called++;
        if (r.later[0] || r.later[1] || r.line !== NET) continue;
        // Whoever fills the side that their partner just left open doesn't take their time, and changing back goes at its own pace.
        if (r.called[0]!.crossed !== crossed) continue;
        for (const i of [0, 1]) {
          // No jolt at the moment that I call.
          expect(at(r, i, now + 0.02).speed).toBeLessThan(was[i]!.speed + 0.25);
          // Whoever is up there already runs sideways as fast as they have to, to close the middle or to get back onto the court.
          for (let u = now + 0.5; was[i]!.depth > 4 && u < t; u += 0.05) expect(at(r, i, u).speed).toBeLessThan(JOG.speed + 0.1);
          if (called === 1 && was[i]!.depth > 7) steps.push(was[i]!.depth - at(r, i, t).depth);
          if (called > 3) {
            far++;
            if (at(r, i, t).depth < 4.6) there++;
          }
        }
      }
      r.start(seed, 0, true);
      expect(r.called[0]).toEqual(NONE);
    }
    expect(steps.length).toBeGreaterThan(20);
    // One ball doesn't bring them from the glass to the net, but three do.
    expect(steps.reduce((a, b) => a + b) / steps.length).toBeGreaterThan(0.6);
    expect(steps.reduce((a, b) => a + b) / steps.length).toBeLessThan(2.5);
    expect(there / far).toBeGreaterThan(0.8);
  });

  test('whoever is running already keeps the speed they have, and loses hardly any ground', () => {
    const n = { runs: 0, slow: 0 };
    const lost: number[] = [];
    for (let seed = 1; seed <= 600; seed++) {
      const r = start(seed);
      const ch = newChoice();
      while (!r.over) {
        r.play(decide(r, ch));
        if (r.over || !theirs(r) || r.line !== NET || r.later[0] || r.later[1]) continue;
        const t = first(r);
        const best = r.contacts.reduce((a, c) => (c.ok && (!a.ok || c.comfort > a.comfort) ? c : a)).t;
        const now = t * 0.6;
        const called = new Rally(r.ctx).copyFrom(r);
        called.call(0, now, 'up');
        for (const i of [0, 1]) {
          const was = at(r, i, now);
          if (was.speed < 3 || was.depth - at(r, i, best).depth < 0.8) continue;
          n.runs++;
          // The most in 3,000 points is 0.45, and 4 in 900 lose more than 0.35.
          expect(at(called, i, now + 0.02).speed).toBeGreaterThan(was.speed - 0.5);
          if (at(called, i, now + 0.25).speed < 1.5) n.slow++;
          lost.push(at(called, i, best).depth - at(r, i, best).depth);
        }
      }
    }
    expect(n.runs).toBeGreaterThan(50);
    expect(n.slow / n.runs).toBeLessThan(0.1);
    expect(lost.reduce((a, b) => a + b) / lost.length).toBeLessThan(0.4);
  });

  test('a calm run goes on from the speed that they had, never jumps and ends where it should', () => {
    const rng = new Rng(8);
    const { legs } = start(1).ctx.seats[0]!;
    const [p, q] = [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }];
    let off = 0;
    for (let k = 0; k < 400; k++) {
      const [speed, way] = [rng.next() * 4.8, rng.next() * 2 * Math.PI];
      const b: Body = { x: 0, y: -8 + 5 * rng.next(), vx: speed * Math.cos(way), vy: speed * Math.sin(way), delay: 0, tx: -3 + 6 * rng.next(), ty: -9 + 7 * rng.next(), since: 0, keeps: true };
      jog(b, legs, 0.1 + 2.4 * rng.next(), JOG);
      bodyAt(b, legs, 1e-9, p);
      if (Math.hypot(p.vx - b.vx, p.vy - b.vy) > 0.3) off++;
      const h = 0.01;
      for (let t = 1e-9; t < b.over! + 0.05; t += h) {
        bodyAt(b, legs, t + h, q);
        expect(Math.hypot(q.x - p.x - (h * (q.vx + p.vx)) / 2, q.y - p.y - (h * (q.vy + p.vy)) / 2)).toBeLessThan(0.003);
        Object.assign(p, q);
      }
      expect(p.x).toBeCloseTo(b.tx, 6);
      expect(p.y).toBeCloseTo(b.ty, 6);
    }
    expect(off).toBeLessThan(8);
  });

  test('who called back does not come forward because the partner has to', () => {
    let seen = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = start(seed);
      const ch = newChoice();
      while (!r.over) {
        r.play(decide(r, ch));
        if (r.over || r.hitter > 1 || r.contacts[Kind.Serve]!.ok) continue;
        const mate = r.hitter ^ 1;
        const t = first(r);
        const now = t * 0.3;
        const { depth } = at(r, mate, now);
        const called = new Rally(r.ctx).copyFrom(r);
        if (!called.call(0, now, 'back').length || depth > 7) continue;
        seen++;
        // Whoever was still running needs a step to stop.
        if (at(r, mate, now).speed < 0.4) expect(at(called, mate, t).depth).toBeGreaterThan(depth - 0.1);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  /** Rallies in which I have just played a lob that came down short, with somebody ready to smash it. */
  const shortLobs = function* (rules: Rules): Generator<Rally> {
    for (let seed = 1; seed <= 400; seed++) {
      const r = start(seed);
      playBy(r.ctx, rules);
      const ch = newChoice();
      while (!r.over && !(r.hitter < 2 && Math.abs(r.contacts.find((c) => c.ok)!.y) > 6 && r.shots > 2)) r.play(decide(r, ch));
      if (r.over || !legalShots(r.contacts.find((c) => c.ok)!, false).some((x) => x.name === 'lob')) continue;
      const c = r.contacts.find((k) => k.ok)!;
      r.play({ ...newChoice(), contact: c.kind, shot: 'lob', risk: 'normal', tx: 0, ty: 4.6 });
      if (!r.over) yield r;
    }
  };

  test('nobody went up into a smash: behind a short lob they waited for the next ball, in points from before `Rules.Home`', () => {
    let seen = 0;
    for (const r of shortLobs(Rules.Blunt)) {
      // It may have gone further than it was meant to.
      if (!(r as unknown as { exposed: boolean }).exposed) continue;
      seen++;
      r.call(0, 0.2, 'up');
      expect(r.line).not.toBe(NET);
      expect(r.called[0].line).toBe(NET);
    }
    expect(seen).toBeGreaterThan(20);
  });

  test('behind a short lob they can all go up, or stay back, when somebody calls that', () => {
    let [seen, went, held] = [0, 0, 0];
    for (const r of shortLobs(NOW)) {
      const c = r.contacts[Kind.Overhead]!;
      if (!c.ok || Math.abs(c.y) > 4) continue;
      seen++;
      const deep = (k: Rally): number[] => [0, 1].map((i) => Math.abs(k.bodyOf(i, c.t).ty));
      const up = new Rally(r.ctx).copyFrom(r);
      up.call(0, 0.2, 'up');
      if (Math.max(...deep(up)) < 5) went++;
      const back = new Rally(r.ctx).copyFrom(r);
      back.call(0, 0.2, 'back');
      if (Math.min(...deep(back)) > 6.5) held++;
    }
    expect(seen).toBeGreaterThan(20);
    // Now and then one of them is too far away for it.
    expect(went / seen).toBeGreaterThan(0.75);
    expect(held / seen).toBeGreaterThan(0.9);
  });

  test('they change sides as soon as there is time for it, and not before', () => {
    const n = { called: 0, now: 0, later: 0, went: 0, past: 0, near: 0 };
    for (let seed = 1; seed <= 200; seed++) {
      const r = start(seed);
      const ch = newChoice();
      let asked = false;
      while (!r.over) {
        r.play(decide(r, ch));
        if (r.over || !theirs(r)) continue;
        const t = first(r);
        const had = asked && !r.called[0].waits;
        if (!asked && r.shots > 2) {
          // They may be on the side of the other already, because one of them covers.
          const { crossed } = r.called[0];
          r.call(0, 0.1, 'swap');
          asked = true;
          n.called++;
          const now = r.called[0].crossed !== crossed;
          expect(r.called[0].waits).toBe(!now);
          if (now) n.now++;
        } else if (asked && !had) expect(r.called[0].waits).toBe(true);
        else if (had) n.later++;
        if (!r.called[0].crossed || had || r.later[0] || r.later[1]) continue;
        n.went++;
        // They are past each other when the ball is played.
        const best = r.contacts.reduce((a, c) => (c.ok && (!a.ok || c.comfort > a.comfort) ? c : a));
        const homes = [0, 1].map((i) => r.ctx.seats[i]!.homeX);
        let near = 9;
        for (let u = 0; u < best.t; u += 0.04) {
          const [p, q] = [0, 1].map((i) => at(r, i, u)) as [ReturnType<typeof at>, ReturnType<typeof at>];
          near = Math.min(near, Math.hypot(p.x - q.x, p.depth - q.depth));
        }
        if (near < 0.7) n.near++;
        const [a, b] = [0, 1].map((i) => at(r, i, Math.max(t, best.t) + 0.3).x) as [number, number];
        if (Math.sign(a - b) === Math.sign(homes[1]! - homes[0]!)) n.past++;
      }
    }
    expect(n.called).toBeGreaterThan(80);
    expect(n.now).toBeGreaterThan(10);
    expect(n.now).toBeLessThan(n.called * 0.8);
    expect(n.later).toBeGreaterThan(20);
    expect(n.past / n.went).toBeGreaterThan(0.9);
    // They go around each other, one in front and one behind.
    expect(n.near / n.went).toBeLessThan(0.1);
  });

  test('a second swap before they have set off takes it back', () => {
    const r = start(3);
    r.call(0, 0, 'swap');
    expect(r.called[0]).toEqual({ ...NONE, waits: true });
    r.call(0, 0, 'swap');
    expect(r.called[0]).toEqual(NONE);
  });

  test('without a call every point is the same as before there were wishes', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const [a, b] = [start(seed, Rules.Stride), start(seed, Rules.Between)];
      while (!a.over) {
        a.play(decide(a, newChoice()));
        b.play(decide(b, newChoice()));
        expect(a.bodies.map((q) => [q.x, q.y, q.vx, q.vy, q.tx, q.ty])).toEqual(b.bodies.map((q) => [q.x, q.y, q.vx, q.vy, q.tx, q.ty]));
      }
      expect([b.winner, b.reason, ...b.run]).toEqual([a.winner, a.reason, ...a.run]);
    }
  });

  // Until `Rules.Wish` they dropped everything and ran.
  test('before that, up and back sent both of them to that line, and it stays like that until the next point', () => {
    for (const [what, line] of [['up', NET], ['back', BACK]] as const) for (let seed = 1; seed <= 40; seed++) {
      const r = start(seed, Rules.Between);
      const ch = newChoice();
      let called = false;
      while (!r.over) {
        r.play(decide(r, ch));
        if (r.over || !theirs(r)) continue;
        if (!called) r.call(0, 0, what);
        called = true;
        expect(r.line).toBe(line);
        if (r.later[0] || r.later[1]) continue;
        for (const i of [0, 1]) expect(-r.bodies[i]!.ty).toBeCloseTo(lineDepth(r.ctx, i, line), 5);
      }
      r.start(seed, 0, true);
      expect(r.called[0]).toEqual(NONE);
    }
  });

  test('and swap sent each of them to the side of the other at once, and a second one back again', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = start(seed, Rules.Between);
      const ch = newChoice();
      while (!r.over && !(theirs(r) && r.shots > 2)) r.play(decide(r, ch));
      if (r.over || r.later[0] || r.later[1]) continue;
      seen++;
      const homes = [0, 1].map((i) => r.ctx.seats[i]!.homeX);
      r.call(0, 0.1, 'swap');
      for (const i of [0, 1]) expect(Math.sign(r.bodies[i]!.tx)).toBe(-Math.sign(homes[i]!));
      r.call(0, 0.4, 'swap');
      for (const i of [0, 1]) expect(Math.sign(r.bodies[i]!.tx)).toBe(Math.sign(homes[i]!));
    }
    expect(seen).toBeGreaterThan(20);
  });

  test('while the ball comes to one of them only the other one goes, and the ball stays whose it is', () => {
    let seen = 0;
    let went = 0;
    for (let seed = 1; seed <= 60; seed++) for (const what of ['up', 'back', 'swap'] as const) {
      const r = start(seed);
      const ch = newChoice();
      while (!r.over && !(r.hitter < 2 && r.shots > 2)) r.play(decide(r, ch));
      if (r.over || r.contacts[Kind.Behind]!.ok) continue;
      seen++;
      const { hitter } = r;
      const was = { ...r.bodies[hitter]! };
      const ways = r.contacts.map((c) => c.ok && c.t);
      const goes = r.call(0, 0.1, what);
      if (goes.length) expect(goes).toEqual([hitter ^ 1]);
      went += goes.length;
      expect(r.hitter).toBe(hitter);
      expect({ ...r.bodies[hitter]! }).toEqual(was);
      expect(r.contacts.map((c) => c.ok && c.t)).toEqual(ways);
      expect(r.play(decide(r, ch))).not.toBeNull();
    }
    expect(seen).toBeGreaterThan(60);
    expect(went).toBeGreaterThan(20);
  });

  test('a copy agrees on the same, and the other pair on nothing', () => {
    const r = start(3);
    r.call(0, 0, 'up');
    r.call(0, 0, 'swap');
    const copy = new Rally(r.ctx);
    copy.copyFrom(r);
    expect(copy.called).toEqual([{ ...NONE, line: NET, waits: true }, NONE]);
    copy.call(0, 0, 'back');
    expect(r.called[0].line).toBe(NET);
  });
});

describe('playing together', () => {
  /** Share of points won by a pair against a natural pair, over many rallies, and how often in a hundred points they both wait for each other. */
  const results = (left: 'left' | 'right', right: 'left' | 'right', chemistry: number): { won: number; doubts: number } => {
    const p = (id: string, side: 'left' | 'right'): SimPlayer => plainPlayer(id, 5, side);
    const ctx = contextOf(
      [
        { players: [p('a', left), p('b', right)], chemistry, tactic: 'balanced' },
        { players: [p('c', 'left'), p('d', 'right')], chemistry: 1, tactic: 'balanced' },
      ],
      mindOf,
    );
    const r = new Rally(ctx);
    let won = 0;
    let doubts = 0;
    const N = 5000;
    for (let i = 0; i < N; i++) {
      r.start(i, i % 4, (i >> 2) % 2 === 0);
      while (!r.over) {
        const theirs = teamOf(r.hitter) === 1;
        r.play(decide(r, newChoice()));
        if (theirs && r.doubt > 0) doubts++;
      }
      if (r.winner === 0) won++;
    }
    return { won: won / N, doubts: (100 * doubts) / N };
  };

  test('strangers get in each other\'s way, two of a kind even more', () => {
    const settled = results('left', 'right', 1);
    const strangers = results('left', 'right', 0);
    const twoOfAKind = results('left', 'left', 0);
    expect(strangers.doubts).toBeGreaterThan(3 * settled.doubts);
    expect(twoOfAKind.doubts).toBeGreaterThan(1.1 * strangers.doubts);
    expect(twoOfAKind.won).toBeLessThan(settled.won);
  });

  test('when whoever goes for it after a moment of "yours or mine?" is too late, the partner takes the ball if they can', () => {
    const stranger = (seed: number, k: number): SimPlayer => makePlayer({ id: `u${seed}-${k}`, rating: 1 });
    const of = (seed: number): PointContext => {
      const [a, b] = [pairOf(stranger(seed, 0), stranger(seed, 1)), pairOf(stranger(seed, 2), stranger(seed, 3))];
      return contextOf([{ ...a, chemistry: 0 }, { ...b, chemistry: 0 }], mindOf);
    };
    let left = 0;
    let taken = 0;
    let other = 0;
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let seed = 1; left < 24; seed++) {
      // The last ball of points that ended with nobody going for it, once more with the rules of today.
      const ctx = of(seed);
      playBy(ctx, Rules.Astray);
      const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
      const before = new Rally(ctx);
      let last = newChoice();
      while (!r.over) {
        before.copyFrom(r);
        last = { ...decide(r, newChoice()) };
        r.play(last);
      }
      // A kick comes off the glass another way since then.
      if (r.reason !== 'confusion' || last.shot === 'kick') continue;
      expect(r.hitter).toBe(before.hitter);
      playBy(ctx, NOW);
      const now = new Rally(ctx).copyFrom(before);
      now.history = [];
      const film = newFilm(now);
      shoot(film, now, last);
      // A style can be worth a little more or less since then, and now and then the same stroke is another ball because of that.
      if (now.doubt === 0) {
        other++;
        continue;
      }
      left++;
      expect(now.doubt).toBeGreaterThan(0.13);
      expect(now.doubt).toBeLessThan(0.45);
      const others = teamOf(before.hitter) === 0 ? [2, 3] : [0, 1];
      if (!now.over) {
        taken++;
        expect(others).toContain(now.hitter);
        continue;
      }
      // Too late for both of them, and in the picture that is what they are: they wait as long as they doubted.
      expect(now.reason).toBe('confusion');
      const s = film.strokes.at(-1)!;
      for (const i of others) {
        const goes = s.after[i]!.since + s.after[i]!.delay + now.doubt - 1e-6;
        // Unless they had something else to go to before that.
        if (s.turns.some((q) => q.seat === i && q.body.since < goes)) continue;
        const then = place(film, i, s.at + goes, { ...spot });
        const went = bodyAt(s.after[i]!, film.legs[i]!, goes, { ...spot });
        expect(Math.hypot(then.x - went.x, then.y - went.y)).toBeLessThan(1e-3);
      }
    }
    expect(other).toBeLessThan(8);
    expect(taken).toBeGreaterThan(left / 2);
    expect(taken).toBeLessThan(left);
  });

  test('holding the net is worth more than defending at the back', () => {
    // The same rallies, seen by who stands where when the ball is hit.
    const count = { net: 0, netWon: 0, back: 0, backWon: 0 };
    for (let seed = 1; seed <= 5000; seed++) {
      const r = new Rally(contextAt(4.5, seed % 50)).start(seed, seed % 4, seed % 2 === 0);
      const seen: { team: number; place: 'net' | 'back' }[] = [];
      while (!r.over) {
        const team = teamOf(r.hitter);
        const depth = (t: number): number => (Math.abs(r.bodies[2 * t]!.y) + Math.abs(r.bodies[2 * t + 1]!.y)) / 2;
        if (r.shots > 1 && depth(team) < 4.8 && depth(1 - team) > 7) seen.push({ team, place: 'net' });
        if (r.shots > 1 && depth(team) > 7 && depth(1 - team) < 4.8) seen.push({ team, place: 'back' });
        r.play(decide(r, newChoice()));
      }
      for (const s of seen) {
        count[s.place]++;
        if (r.winner === s.team) count[s.place === 'net' ? 'netWon' : 'backWon']++;
      }
    }
    expect(count.net).toBeGreaterThan(500);
    expect(count.netWon / count.net - count.backWon / count.back).toBeGreaterThan(0.03);
  });
});

describe('reading each other', () => {
  test('somebody who always aims at the same side is read, and a change of side surprises', () => {
    const r = new Rally(contextAt(4, 3));
    const quiet = r.start(0, 0, true).aims.slice();
    for (const share of quiet) expect(share).toBeCloseTo(1 / 3);
    for (let seed = 1; r.shots < 12; seed++) {
      r.start(seed, 0, true);
      while (!r.over) {
        const ch = decide(r, newChoice());
        r.play(ch.shot === 'serve' ? ch : { ...ch, tx: 0 });
      }
    }
    const often = [0, 1, 2, 3].reduce((a, b) => (r.hits[b]! > r.hits[a]! ? b : a));
    const at = (x: number, vx = 0): Spot => ({ x, y: 4, vx, vy: 0 });
    const inPlace = (aims: Float64Array): Float64Array => readiness(aims, often, at(-2.4), at(2.4), new Float64Array(3));
    expect([...inPlace(quiet)].every((f) => Math.abs(f - 1) < 0.01)).toBe(true);
    const [left, middle, right] = inPlace(r.aims);
    expect(middle!).toBeLessThan(0.85);
    expect(left!).toBeGreaterThan(1);
    expect(right!).toBeGreaterThan(1);
    // A hole on one side: they start there early, and the ball behind them comes as a surprise.
    const hole = readiness(quiet, 0, at(-2.4), at(-0.4), new Float64Array(3));
    expect(hole[2]!).toBeLessThan(0.9);
    expect(hole[0]!).toBeGreaterThan(1.03);
    for (let p = 0; p < 4; p++) expect(r.aims[3 * p]! + r.aims[3 * p + 1]! + r.aims[3 * p + 2]!).toBeCloseTo(1);
  });
});

describe('looking ahead', () => {
  test('rollouts leave the real point alone and repeat exactly', () => {
    for (const r of positions(20)) {
      const before = JSON.stringify([r.bodies, r.contacts, r.seed, r.strokes, r.winner]);
      const o = listOptions(r)[0]!;
      const a = Array.from({ length: 20 }, (_, i) => rollOnce(r, o, i));
      const b = Array.from({ length: 20 }, (_, i) => rollOnce(r, o, i));
      expect(b).toEqual(a);
      expect(JSON.stringify([r.bodies, r.contacts, r.seed, r.strokes, r.winner])).toBe(before);
    }
  });

  test('a search is repeatable and puts the most tested option first', () => {
    const [r] = [...positions(1)];
    const plan = { rounds: [8, 16], keep: [4, 1], lines: true };
    const one = search(r!, listOptions(r!), 5, plan);
    const two = search(r!, listOptions(r!), 5, plan);
    expect(two[0]!.choice).toEqual(one[0]!.choice);
    expect(one[0]!.n).toBe(24);
    expect(one[0]!.wins).toBe(one[0]!.results.reduce((a, b) => a + b, 0));
  });

  test('there is always something to play, and every option is on the other side', () => {
    for (const r of positions(150)) {
      const options = listOptions(r);
      expect(options.length).toBeGreaterThan(2);
      for (const o of options) expect(o.ty * facing(teamOf(r.hitter))).toBeGreaterThan(0);
    }
  });
});

test('stretch is the only extra reach a racket gives', () => {
  const legs = legsOf(plainPlayer('a', 4).attributes);
  const b: Body = { x: 0, y: -5, vx: 0, vy: 0, delay: 0.2, tx: 0, ty: -5, since: 0 };
  expect(timeToReach(b, legs, STRETCH * 0.9, -5, STRETCH)).toBeLessThanOrEqual(0.2);
  expect(timeToReach(b, legs, STRETCH + 1, -5, STRETCH)).toBeCloseTo(timeToReach(b, legs, 1, -5), 1);
});
