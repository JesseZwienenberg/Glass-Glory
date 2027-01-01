/** What the four on court do between two points: the walk to their places, or off the court to change ends. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { overFor, place, type Film, wander } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { HALF_WIDTH, teamOf } from '../src/sim/court.ts';
import { endsSwapped } from '../src/sim/score.ts';
import { closes, outOf, pauseAfter, walkAfter, walkTo, type Step } from '../src/view/between.ts';
import { fiveOf } from '../src/view/five.ts';
import { looks } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const SEATS = [0, 1, 2, 3];
/** Seconds that a point of mine stays in the picture. */
const LINGER = 1.5;
/** Every point of a match, in order. */
function films(seed: number): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setupFor(seed), 0));
  for (;;) {
    out.push(...s.skip().map((p) => p.film));
    if (s.over) return out;
    s.begin();
    expect(s.film!.swapped).toBe(endsSwapped(s.score));
    while (stepOn(s));
    s.settle();
    out.push(s.film!);
    s.finish();
  }
}
const matches = [3, 4, 5].map(films);
const pairs = matches.flatMap((m) => m.slice(1).map((f, i) => [m[i]!, f] as const));
/** How fast somebody goes at the most who fetches the ball, in m/s. */
const FETCHES = 3.7;
const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const step = (): Step => ({ x: 0, z: 0, vx: 0, vz: 0 });

describe('what a film knows about the next point', () => {
  test('is where everybody is going to stand, and whether the pairs change ends', () => {
    let changes = 0;
    for (const [f, g] of pairs) {
      expect(f.next!.change).toBe(f.swapped !== g.swapped);
      if (f.next!.change) changes++;
      f.next!.places.forEach((p, seat) => {
        // What a pair has learned from that point may still move them half a step.
        expect(Math.hypot(p.x - g.start[seat]!.x, p.y - g.start[seat]!.y)).toBeLessThan(0.4);
      });
    }
    expect(changes).toBeGreaterThan(6);
  });

  test('is nothing after the last one', () => {
    for (const m of matches) {
      expect(m.at(-1)!.next).toBe(null);
      expect(walkAfter(m.at(-1)!)).toBe(null);
    }
  });
});

describe('the walk after a point', () => {
  const walks = pairs.map(([f]) => ({ f, walk: walkAfter(f)!, five: fiveOf(f)!, fetches: pauseAfter(f)!.bring?.seat }));

  test('starts after the high five, or when the pair that lost has seen it', () => {
    for (const { f, walk, five, fetches } of walks) for (const seat of SEATS) {
      expect(walk.begins(seat)).toBeGreaterThan(teamOf(seat) === f.over!.winner ? five.at + (seat === fetches ? 0.1 : 0.2) : f.over!.at + 0.6);
    }
  });

  test('is a walk: nobody hurries but whoever fetches the ball, and nobody walks through a partner', () => {
    const [a, b] = [step(), step()];
    for (const { walk, fetches } of walks) {
      const from = Math.min(...SEATS.map((s) => walk.begins(s)));
      const until = Math.max(...SEATS.map((s) => walk.ends(s)));
      for (const pair of [0, 2]) {
        const near = Math.hypot(walk.at(pair, from, a).x - walk.at(pair + 1, from, b).x, a.z - b.z);
        for (let t = from; t < until; t += 0.1) {
          walk.at(pair, t, a);
          walk.at(pair + 1, t, b);
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(Math.min(near - 0.05, 0.42));
          // Whoever was still running has a moment to slow down.
          if (t > from + 1.5) [a, b].forEach((p, i) => expect(Math.hypot(p.vx, p.vz)).toBeLessThan(pair + i === fetches ? FETCHES : 2.5));
        }
      }
    }
  });

  test('takes two partners apart after their high five, and not through each other', () => {
    const [a, b] = [step(), step()];
    let [close, all] = [0, 0];
    for (const { f, walk, five } of walks) {
      if (f.next!.change) continue;
      const pair = f.over!.winner * 2;
      let least = Infinity;
      for (let t = five.at + 0.3; t < five.at + 2; t += 1 / 30) {
        walk.at(pair, t, a);
        walk.at(pair + 1, t, b);
        least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z));
      }
      all++;
      // Nearer than this a racket touches the other one.
      if (least < 0.78) close++;
    }
    expect(all).toBeGreaterThan(150);
    // Over twelve matches it is 7 in 1000, but one match can have five of them.
    expect(close / all).toBeLessThan(0.03);
  });

  test('never goes through the fence, also when somebody was still running towards it', () => {
    const p = step();
    for (const { walk } of walks) for (const seat of SEATS) {
      let inside = Math.abs(walk.at(seat, walk.begins(seat), p).x) < HALF_WIDTH;
      for (let t = walk.begins(seat); t < walk.ends(seat); t += 1 / 30) {
        walk.at(seat, t, p);
        const out = Math.abs(p.x) > HALF_WIDTH;
        if (out && inside) expect(Math.abs(p.z)).toBeLessThan(0.95);
        inside = !out;
      }
    }
  });

  test('goes to the next places, or through the opening beside the net to the benches', () => {
    const p = step();
    for (const { f, walk } of walks) for (const seat of SEATS) {
      walk.at(seat, walk.ends(seat) + 1, p);
      if (!f.next!.change) {
        expect(Math.hypot(p.x - f.next!.places[seat]!.x, p.z + f.next!.places[seat]!.y)).toBeLessThan(0.08);
        continue;
      }
      expect(p.x * outOf(f)).toBeGreaterThan(HALF_WIDTH + 0.4);
      const out = walk.passes(seat, HALF_WIDTH);
      expect(Math.abs(walk.at(seat, out, p).z)).toBeLessThan(0.95);
      expect(Math.sign(p.z)).toBe(-looks(seat));
    }
  });

  test('to the benches never goes along right beside the net, with the racket in it', () => {
    const at = step();
    let walks = 0;
    for (const film of matches.flatMap((m) => m.slice(0, -1))) {
      const { walk, bring } = pauseAfter({ ...film, next: { ...film.next!, change: true } })!;
      for (const seat of SEATS) {
        const from = walk.begins(seat);
        walk.at(seat, from, at);
        // Whoever stands there has to get away from it first, and the ball can lie there.
        if (Math.abs(at.z) < 0.7 || bring?.seat === seat) continue;
        walks++;
        for (let t = from; t < from + 6; t += 1 / 30) {
          walk.at(seat, t, at);
          if (Math.abs(at.x) < 3.8) expect(Math.abs(at.z)).toBeGreaterThan(0.6);
        }
      }
    }
    expect(walks).toBeGreaterThan(500);
  });

  test('is seen for a while, but does not hold up the match', () => {
    for (const { f, five } of walks) {
      const end = closes(f, LINGER);
      // Their hands have met, and somebody is on the way.
      expect(end).toBeGreaterThan(five.at + 0.5);
      // Two partners who end up far apart take the longest there is, and that is 5 seconds. Whoever says sorry for a ball off the tape first needs a second for that.
      expect(end - f.over!.at).toBeLessThan((f.next!.change ? 5.01 : 2.7) + (five.sorry ? 1 : 0));
    }
  });
});

describe('from one point to the next', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
  const ball = { x: 0, y: 1, z: 0 };
  const dt = 1 / 60;

  test('nobody jumps, and everybody is in place for the serve', () => {
    for (const [f, g] of pairs.filter(([f], i) => i % 4 === 0 && !f.next!.change)) {
      let t = f.over!.at - 0.5;
      for (; t < closes(f, LINGER); t += dt) troupe.update(f, t, dt, ball);
      let was = troupe.steps();
      const walk = walkTo(troupe.places(g), was, g);
      const takes = troupe.needs(g, walk);
      expect(takes).toBeLessThan(6);
      const fetches = pauseAfter(f)!.bring?.seat;
      walk.starting(-takes);
      troupe.enter(g, walk, -takes, true);
      const serve = g.strokes[0]!;
      for (t = -takes + dt; t < serve.at; t += dt) {
        troupe.update(g, t, dt, ball);
        const now = troupe.steps();
        // Whoever still ran behind their last ball slows down first.
        const slows = Math.max(0, 1 - (t + takes) / 0.25);
        now.forEach((p, seat) => expect(Math.hypot(p.x - was[seat]!.x, p.z - was[seat]!.z) / dt, `seat ${seat} at ${t}`).toBeLessThan(seat === fetches ? FETCHES + 0.3 : 2.6 + 0.9 * slows));
        was = now;
        // The ball is not in play yet, so whoever walks stands still in time for it.
        if (t > 1.2) for (const p of now) expect(Math.hypot(p.vx, p.vz)).toBeLessThan(0.9);
      }
      was.forEach((p, seat) => {
        if (seat === serve.hitter) return;
        place(g, seat, serve.at, spot);
        expect(Math.hypot(p.x - spot.x, p.z + spot.y)).toBeLessThan(0.1);
      });
    }
  });

  test('whoever runs into the opening beside the net after the ball comes back in through it, and not through the fence', () => {
    const [f, g] = pairs.find(([a]) => !a.next!.change)!;
    const places = troupe.places(g);
    const p = step();
    for (const seat of SEATS) for (const side of [-1, 1]) for (const [x, z, vx] of [[3.8, 1.2, 2.6], [4.4, 0.8, 2], [4.2, 0.6, 3.5]] as const) {
      const was = f.next!.places.map((q, i) => (i === seat ? { x: side * x, z: -z * looks(seat), vx: side * vx, vz: 0.8 * looks(seat) } : { x: q.x, z: -q.y, vx: 0, vz: 0 }));
      const walk = walkTo(places, was, g);
      const starts = walk.begins(seat);
      for (let t = starts; t < walk.ends(seat); t += dt) {
        walk.at(seat, t, p);
        if (Math.abs(p.z) > 0.95) expect(Math.abs(p.x), `seat ${seat}, ${t - starts} s after they were at ${side * x}`).toBeLessThan(HALF_WIDTH - 0.3);
        expect(Math.hypot(p.vx, p.vz)).toBeLessThan(FETCHES + 0.3);
      }
    }
  });

  test('after a cut they are nearly there, at both ends', () => {
    for (const [, g] of pairs.filter((_, i) => i % 9 === 0)) {
      const places = troupe.places(g);
      const walk = walkTo(places, null, g);
      const p = step();
      for (const seat of SEATS) {
        walk.at(seat, walk.begins(seat), p);
        expect(Math.hypot(p.x - places[seat]!.x, p.z - places[seat]!.z)).toBeLessThan(3.2);
        expect(Math.abs(p.z)).toBeGreaterThan(0.5);
      }
      expect(troupe.needs(g, walk)).toBeLessThan(3.6);
    }
  });
});

describe('after the ball that decides the point', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
  const ball = { x: 0, y: 1, z: 0 };
  const dt = 1 / 60;

  test('nobody jumps when I go on calling, and once the ball is dead or the point is clearly ours nobody listens', () => {
    let called = 0;
    for (const seed of [3, 4, 5]) {
      const s = new Session(newSave(setupFor(seed), 0));
      for (let n = 0; ; n++) {
        s.skip();
        if (s.over) break;
        s.begin();
        while (stepOn(s));
        s.settle();
        const film = s.film!;
        const over = film.over!.at;
        const from = film.strokes.at(-1)!.at + 0.1;
        const whats = n % 3 ? (['up', 'swap'] as const) : (['back', 'up'] as const);
        let next = from + 0.1;
        let was: Step[] | null = null;
        let dead: object | null = null;
        for (let t = from; t < closes(s.film!, LINGER); t += dt) {
          if (t >= next) {
            const heard = s.call(t, whats[Math.floor(t * 3) % 2]!);
            expect(heard).toBe(t < overFor(film, s.me));
            if (heard) called++;
            next += 0.3;
          }
          if (t >= over) expect((dead ??= film.over!)).toBe(film.over);
          troupe.update(film, t, dt, ball);
          const now = troupe.steps();
          if (was && t > from + 0.2) now.forEach((p, seat) => {
            const speed = Math.hypot(p.x - was![seat]!.x, p.z - was![seat]!.z) / dt;
            expect(speed, `match ${seed}, point ${n}, seat ${seat}, ${(t - over).toFixed(2)} s after the ball`).toBeLessThan(seat === 0 ? 9 : 11);
          });
          was = now;
        }
        s.finish();
      }
    }
    expect(called).toBeGreaterThan(20);
  });

  test('where I was sent is where I walk from', () => {
    const s = new Session(newSave(setupFor(6), 0));
    s.skip();
    s.begin();
    while (stepOn(s));
    s.settle();
    const film = s.film!;
    const before = { five: fiveOf(film)!, walk: walkAfter(film)! };
    const t = film.strokes.at(-1)!.at + 0.05;
    wander(film, 0, t, film.strokes.at(-1)!.after[0]!.x > 0 ? -4 : 4, -5);
    expect(fiveOf(film)).not.toBe(before.five);
    expect(walkAfter(film)).not.toBe(before.walk);
    expect(fiveOf(film)!.at).toBeGreaterThan(film.over!.at);
  });

  test('somebody who stands against the fence walks away from it, and is not put beside the net', () => {
    const p = step();
    let near = 0;
    for (const f of pairs.map(([x]) => x).filter((x) => x.next!.change)) {
      const g: Film = { ...f, over: { ...f.over! }, next: { ...f.next! }, strokes: f.strokes.map((x) => ({ ...x, turns: [...x.turns] })) };
      const loser = f.over!.winner === 0 ? 2 : 0;
      const last = g.strokes.at(-1)!;
      place(g, loser, last.at, spot);
      // Stands there since the last hit.
      last.turns = last.turns.filter((x) => x.seat !== loser);
      const still = f.strokes.flatMap((x) => x.turns).find((x) => x.seat === loser)?.body;
      if (!still) continue;
      const [x, y] = [HALF_WIDTH - 0.2, loser ? 6 : -6];
      last.turns.push({ seat: loser, body: { ...still, x, y, vx: 0, vy: 0, tx: x, ty: y, since: 0, delay: 0 } });
      const walk = walkAfter(g)!;
      let was: Step | null = null;
      for (let t = walk.begins(loser); t < walk.ends(loser); t += dt) {
        walk.at(loser, t, p);
        if (was) expect(Math.hypot(p.x - was.x, p.z - was.z) / dt).toBeLessThan(pauseAfter(g)!.bring?.seat === loser ? FETCHES : 2.6);
        else near += Math.abs(p.x) > HALF_WIDTH - 0.35 ? 1 : 0;
        was = { ...p };
      }
    }
    expect(near).toBeGreaterThan(2);
  });
});
