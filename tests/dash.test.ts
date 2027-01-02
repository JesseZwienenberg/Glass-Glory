/** Runs that are made in one piece in the picture: after a smash, and through the gate beside the net. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, comingUp, newFilm, shoot, type Film } from '../src/match/film.ts';
import { GATE, HALF_WIDTH } from '../src/sim/court.ts';
import { Match } from '../src/sim/match.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { closes, walkAfter, type Step } from '../src/view/between.ts';
import { dash, throughs, type Flip, type Going } from '../src/view/dash.ts';
import { B } from '../src/view/figure.ts';
import { clear } from '../src/view/gate.ts';
import type { P2 } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const going = (x: number, z: number, vx = 0, vz = 0): Going => ({ x, z, vx, vz });
const apart = (a: P2, b: P2): number => Math.hypot(b.x - a.x, b.z - a.z);
/** How much somebody slows down on the way before they are faster again, in m/s. */
function dip(speeds: readonly number[]): number {
  let [top, most] = [0, 0];
  const after = speeds.map((_, i) => Math.max(...speeds.slice(i)));
  speeds.forEach((v, i) => {
    top = Math.max(top, v);
    most = Math.max(most, Math.min(top, after[i]!) - v);
  });
  return most;
}

describe('a run in one piece', () => {
  const runs: [string, Going, Going, number, number][] = [
    ['from the back of the court and on past the net', going(1, 6, 0, -2), going(5.7, -1.5, 0, -2), 2.6, 1],
    ['from beside the net', going(3, 1.5), going(6.5, 0.8), 1.6, 1],
    ['along their own side of the fence', going(3.5, 5, 0, -3), going(6, 3), 2.8, 1],
    ['back in', going(5.8, -1.2), going(3, 3, -2, 2), 2, -1],
  ];
  for (const [name, a, b, takes, way] of runs) for (const side of [1, -1]) for (const end of [1, -1]) {
    test(`${name}, at ${side} and ${end}, bends through the gate without a stop`, () => {
      const turn = (p: Going): Going => going(p.x * side, p.z * end, p.vx * side, p.vz * end);
      const run = dash(turn(a), 10, turn(b), 10 + takes, end, side, way > 0);
      expect(apart(run.at(10), turn(a))).toBeLessThan(1e-6);
      expect(apart(run.at(10 + takes), turn(b))).toBeLessThan(0.02);
      const gate = run.at(run.gate!);
      expect(Math.abs(gate.x)).toBeCloseTo(HALF_WIDTH, 1);
      expect(Math.abs(gate.z)).toBeLessThan(GATE - 0.35);
      const dt = 1 / 60;
      const speeds: number[] = [];
      for (let t = 10; t < 10 + takes; t += dt) {
        const [p, q] = [run.at(t), run.at(t + dt)];
        speeds.push(apart(p, q) / dt);
        // Clear of the net, the post and the wire, on the side where they are by then.
        if (Math.abs(t - run.gate!) > 0.05) expect(apart(p, clear(p, t < run.gate! ? way < 0 : way > 0, end))).toBeLessThan(0.03);
      }
      expect(Math.max(...speeds)).toBeLessThan(6);
      // Around the end of the wire and back along the other side is half a turn: that takes some speed out of anybody.
      expect(dip(speeds)).toBeLessThan(name.startsWith('along') ? 1.4 : 1);
    });
  }

  test('never goes faster than they have to', () => {
    const [a, b] = [going(1, 5), going(6, 0.5)];
    const top = (takes: number): number => {
      const run = dash(a, 0, b, takes, 1, 1, true);
      return Math.max(...Array.from({ length: Math.ceil(takes * 30) }, (_, i) => apart(run.at(i / 30), run.at((i + 1) / 30)) * 30));
    };
    expect(top(4)).toBeLessThan(top(2.4) - 1);
  });

  test('goes through the gate once for whoever slides along the wire', () => {
    const flip = (crosses: number, now: boolean): Flip => ({ k: 3, since: crosses, crosses, now });
    const [out, back] = [flip(10.3, true), flip(13, false)];
    expect(throughs([out, back])).toEqual([out, back]);
    // Turned around in the gate.
    expect(throughs([out, flip(10.6, false)])).toEqual([]);
    // In, out for a moment, and in again: once, and the run begins before the first time. They went out again for it, and came back at 12 m/s.
    expect(throughs([out, flip(12.6, false), flip(12.8, true), back])).toEqual([out, { ...back, since: 12.6 }]);
    // Somebody who only looked in was outside all the time.
    expect(throughs([out, flip(11.2, false), flip(11.4, true), back])).toEqual([out, back]);
  });
});

test('whoever runs to a ball behind them and has no time left turns to where they hit it, and not past that and back', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, false, false], () => ({ group: new THREE.Group(), leave: () => {} }));
  const { puppet, cue } = troupe.actors[0]!;
  const [hit, yaw, dt] = [2, 1.4, 1 / 60];
  /** They run to the gate with their back to the ball, which comes around behind them until they hit it. */
  const goes = { vx: 2.8, vz: -4.9 };
  const turns: number[] = [];
  for (let t = 0; t < hit; t += dt) {
    const u = hit - t;
    const around = (at: number): number => 1.5 + 2.3 * Math.min(1, (hit - at) / 0.5);
    const from = { x: 3 + goes.vx * t, z: 8 + goes.vz * t };
    const way = Math.PI + around(t);
    Object.assign(cue, {
      t, ...from, ...goes, splits: [], mood: 0, endAt: Infinity, keen: true, grab: null, does: null, strolls: false, small: 0, runs: 1, carry: 0, relaxed: false, skill: 1, fatigue: 0, idle: false, front: undefined,
      path: undefined, five: null, out: false, ball: { x: from.x + 5 * u * Math.sin(way), y: 1, z: from.z + 5 * u * Math.cos(way) },
      comes: { t: hit, from: 0, high: false, waits: 'bh', y: 1, wall: 1, around }, swings: [{ t: hit, kind: 'bh', take: 0, since: 2, from: hit - 0.62, yaw, at: { x: 0, y: 1, z: 0 } }],
    } satisfies Partial<typeof cue>);
    puppet.advance(cue, dt, dt);
    turns.push(puppet.turn);
  }
  expect(Math.abs(turns.at(-1)! - yaw)).toBeLessThan(0.1);
  // It was 0.9 further, and back again.
  expect(Math.max(...turns)).toBeLessThan(yaw + 0.1);
});

test('nobody stops in the gate, not after a smash, not on the way back in and not when they change ends, and a run for a smash looks like one', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
  const films: Film[] = [];
  const left = { smash: 64, change: 14 };
  for (let seed = 21; left.smash + left.change > 0; seed++) {
    const m = new Match(setupFor(seed, 0));
    while (!m.over && left.smash + left.change > 0) {
      const r = m.rally;
      r.history = [];
      m.startPoint();
      const film = newFilm(r, m.turned);
      while (r.winner === -1) shoot(film, r, decide(r, newChoice()));
      m.finishPoint();
      film.next = comingUp(m, film, m.score);
      const why = film.strokes.some((x) => x.path.out && x.path.smashed) ? 'smash' : film.next?.change ? 'change' : null;
      if (why && left[why]-- > 0) films.push(film);
      else if (why) left[why] = 0;
    }
  }
  // And everybody gets to their place after it, also when their partner stands in the way.
  for (const film of films) for (const takes of walkAfter(film)?.takes ?? []) expect(takes).toBeLessThan(15);
  const ball = { x: 0, y: 1, z: 0 };
  const dt = 1 / 60;
  const dips: number[] = [];
  /** How far forward somebody leans who runs out, in metres, and how high their feet come. */
  const [leans, lifts]: [number[], number[]] = [[], []];
  /** How fast everybody goes at the most who runs out after a smash, in metres per second over a fifth of a second. */
  const tops: number[] = [];
  /** How close whoever runs out for a smash in vain comes to it while it drops, in metres. */
  const beside: number[] = [];
  const at = (seat: number, bone: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(troupe.actors[seat]!.figure.bones[bone]!.matrixWorld);
  for (const film of films) {
    const first = film.strokes.find((x) => x.path.out && x.path.smashed);
    const ways: { p: P2; v: number }[][] = [[], [], [], []];
    let was: Step[] | null = null;
    const last = film.strokes.at(-1)!;
    const chaser = last.path.out && last.path.smashed ? film.over!.chaser : -1;
    let [near, left] = [Infinity, false];
    for (let t = (first?.at ?? film.over!.at) - 0.5; t < closes(film, 1.5); t += dt) {
      troupe.update(film, t, dt, ball);
      const now = troupe.steps();
      if (was) now.forEach((p, i) => ways[i]!.push({ p: { x: p.x, z: p.z }, v: apart(p, was![i]!) / dt }));
      was = now;
      if (chaser >= 0 && t > last.at && t < film.over!.at) {
        const [, x, y, z] = ballAt(film, t);
        left ||= Math.abs(now[chaser]!.x) > HALF_WIDTH;
        if (z < 1.8 && Math.abs(x) > HALF_WIDTH) near = Math.min(near, Math.hypot(now[chaser]!.x - x, now[chaser]!.z + y));
      }
      if (t < film.over!.at) troupe.actors.forEach(({ cue }, i) => {
        const v = Math.hypot(cue.vx, cue.vz);
        if (!film.strokes.some((x) => x.path.out) || (cue.runs ?? 0) < 1 || v < 3) return;
        const [hips, head] = [at(i, B.pelvis), at(i, B.head)];
        leans.push(((head.x - hips.x) * cue.vx + (head.z - hips.z) * cue.vz) / v);
        lifts.push(Math.max(at(i, B.footL).y, at(i, B.footR).y));
      });
    }
    if (left && near < Infinity) beside.push(near);
    film.strokes.forEach((x, k) => {
      if (!x.path.out || !x.path.smashed) return;
      const begins = (first?.at ?? film.over!.at) - 0.5;
      const at = (t: number): number => Math.round((t - begins) / dt);
      const until = film.strokes[k + 1]?.at ?? film.over!.at;
      for (const way of ways) {
        const run = way.slice(Math.max(0, at(x.at)), at(until));
        if (!run.some(({ p }, i) => i && Math.abs(p.x) > HALF_WIDTH && Math.abs(run[i - 1]!.p.x) <= HALF_WIDTH)) continue;
        tops.push(Math.max(...run.slice(12).map(({ p }, i) => apart(run[i]!.p, p) / (12 * dt))));
      }
    });
    for (const way of ways) way.forEach(({ p }, i) => {
      if (i < 30 || i > way.length - 20 || Math.abs(p.x) > HALF_WIDTH === Math.abs(way[i - 1]!.p.x) > HALF_WIDTH) return;
      dips.push(dip(way.slice(i - 24, i + 24).map((s) => s.v)));
    });
  }
  expect(dips.length).toBeGreaterThan(20);
  dips.sort((a, b) => a - b);
  // It was 1.6 for half of them, and 4 for the worst. Whoever turns back along the fence slows down for it, like above.
  expect(dips[Math.floor(dips.length * 0.5)]).toBeLessThan(0.6);
  expect(dips[Math.floor(dips.length * 0.9)]).toBeLessThan(1.4);
  // They were as good as upright (3 cm), and lifted their feet 33 cm, like somebody on a jog.
  for (const list of [leans, lifts]) list.sort((a, b) => a - b);
  expect(leans.length).toBeGreaterThan(1000);
  expect(leans[Math.floor(leans.length * 0.5)]).toBeGreaterThan(0.1);
  // In six lots of films it is 0.396 to 0.407.
  expect(lifts[Math.floor(lifts.length * 0.5)]).toBeGreaterThan(0.38);
  expect(lifts[Math.floor(lifts.length * 0.9)]).toBeGreaterThan(0.53);
  // Professionals reach 4 to 5.5 m/s in a match, and 10 metres from a standstill take the fastest 2 seconds. It was 6 for one in ten of these, and 7 for the fastest.
  tops.sort((a, b) => a - b);
  expect(tops.length).toBeGreaterThan(40);
  expect(tops[Math.floor(tops.length * 0.9)]).toBeLessThan(5.6);
  expect(tops.at(-1)).toBeLessThan(6.4);
  // Nobody stands beside a ball that they let drop. It was 8 of these 48, and 1 of 131 in other points.
  expect(beside.length).toBeGreaterThan(15);
  expect(beside.filter((d) => d < 1.2).length).toBeLessThan(beside.length * 0.08);
});

test('whoever runs out to a ball turns to it at the end, and does not run there backwards', () => {
  const troupe = new Troupe();
  const dt = 1 / 60;
  /** How many metres somebody runs backwards right before each of these strokes. */
  const behind: number[] = [];
  const at = (seat: number, bone: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(troupe.actors[seat]!.figure.bones[bone]!.matrixWorld);
  for (let seed = 101; behind.length < 60; seed++) {
    const m = new Match(setupFor(seed, 0));
    while (!m.over && behind.length < 60) {
      const r = m.rally;
      r.history = [];
      m.startPoint();
      const film = newFilm(r, m.turned);
      while (r.winner === -1) shoot(film, r, decide(r, newChoice()));
      m.finishPoint();
      film.next = comingUp(m, film, m.score);
      film.strokes.forEach((s, k) => {
        const smash = film.strokes[k - 1];
        if (!smash?.path.smashed || !smash.path.out || Math.abs(s.contact.x) < HALF_WIDTH) return;
        troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
        let [far, was] = [0, null as THREE.Vector3 | null];
        for (let t = s.at - 1.8; t < s.at; t += dt) {
          const [, x, y, z] = ballAt(film, t);
          troupe.update(film, t, dt, { x, y: z, z: -y });
          const now = at(s.hitter, B.pelvis);
          const [l, q] = [at(s.hitter, B.toeL).sub(at(s.hitter, B.footL)), at(s.hitter, B.toeR).sub(at(s.hitter, B.footR))];
          const [fx, fz] = [l.x + q.x, l.z + q.z];
          const step = was ? now.clone().sub(was).setY(0) : null;
          // More than 120 degrees away from where their feet point.
          if (step && t > s.at - 1.2 && step.x * fx + step.z * fz < -0.5 * step.length() * Math.hypot(fx, fz)) far += step.length();
          was = now;
        }
        behind.push(far);
      });
    }
  }
  // It was 23 of 60, up to 2.5 metres at 4 to 5 metres per second. Now it is 24 of 240 in ten lots of films, and 1 to 6 in each 24 of them: too few to judge by.
  expect(behind.filter((far) => far > 1).length).toBeLessThan(15);
});
