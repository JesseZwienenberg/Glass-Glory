/** What is solid is solid in the picture: no body and no ball goes through the fence, the glass, the net or its posts. Everything as it is drawn, picture by picture. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, comingUp, newFilm, shoot, type Film } from '../src/match/film.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { GATE, GATE_HEIGHT, HALF_LENGTH, HALF_WIDTH, NET_POST, netHeight, sideFenceHeight } from '../src/sim/court.ts';
import { Match } from '../src/sim/match.ts';
import { BALL_RADIUS, End, Flight, NORMAL_CONDITIONS, POST, physicsOf, simulate, type Physics } from '../src/sim/physics.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { gateAim } from '../src/sim/shots.ts';
import { closes, walkTo, type Step } from '../src/view/between.ts';
import { B, type Figure } from '../src/view/figure.ts';
import { clear, towards } from '../src/view/gate.ts';
import { offNet } from '../src/view/netting.ts';
import { BENCH, type P2 } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const either = (rng: Rng): number => (rng.next() < 0.5 ? -1 : 1);

type Place = readonly [number, number, number];
type Wall = 'fence' | 'glass' | 'net' | 'back';

/** What a straight line from `a` to `b` goes through, in the measures of the picture: across, up, and along the court. A ball that rolls out right past the post of the gate touches the wire first, and is a few millimetres further in the middle of it; one that flies out at a slant up to a few centimetres. */
function through(a: Place, b: Place): Wall[] {
  const found: Wall[] = [];
  const where = (axis: 0 | 2, at: number): Place | null => {
    const [p, q] = [a[axis] - at, b[axis] - at];
    if (p * q >= 0) return null;
    const k = p / (p - q);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  };
  for (const side of [-HALF_WIDTH, HALF_WIDTH]) {
    const p = where(0, side);
    const deep = p ? Math.abs(p[2]) : Infinity;
    if (p && deep < HALF_LENGTH && p[1] < sideFenceHeight(deep) && !(deep < GATE + 0.04 && p[1] < GATE_HEIGHT + 0.03)) found.push(deep < 6 ? 'fence' : 'glass');
  }
  const net = where(2, 0);
  if (net && Math.abs(net[0]) < HALF_WIDTH && net[1] < netHeight(net[0])) found.push('net');
  for (const end of [-HALF_LENGTH, HALF_LENGTH]) {
    const p = where(2, end);
    if (p && Math.abs(p[0]) < HALF_WIDTH && p[1] < 4) found.push('back');
  }
  return found;
}

const TRUNK = [B.pelvis, B.spine, B.chest, B.neck, B.head];
const LIMBS = [[B.chest, B.armAL, B.foreAL, B.handL], [B.chest, B.armAR, B.foreAR, B.handR], [B.pelvis, B.thighL, B.shinL, B.footL, B.toeL], [B.pelvis, B.thighR, B.shinR, B.footR, B.toeR]];
const joint = (f: Figure, k: number): Place => {
  const e = f.bones[k]!.matrixWorld.elements;
  return [e[12]!, e[13]!, e[14]!];
};
const sticks = (f: Figure, chain: readonly number[]): boolean => chain.some((k, i) => i > 0 && through(joint(f, chain[i - 1]!), joint(f, k)).length > 0);

/** Points between computer players in which a ball leaves over the side: `hit` in which somebody hits it out there, and `gone` in which nobody gets to it. */
function points(hit: number, gone: number): Film[] {
  const films: Film[] = [];
  const left = { hit, gone };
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
      const kind = film.strokes.some((s) => s.contact.kind === Kind.Outside) ? 'hit' : film.strokes.some((s) => s.path.out) ? 'gone' : null;
      if (kind && left[kind]-- > 0) films.push(film);
      else if (kind) left[kind] = 0;
    }
  }
  return films;
}
const films = points(24, 6);

describe('the bodies', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));

  test('go out and come back in through the gate, and nothing of them sticks through the wire, the glass or the net', () => {
    let [pictures, outside, trunk, limbs, fastest] = [0, 0, 0, 0, 0];
    for (const film of films) {
      const from = film.strokes.find((s) => s.path.out)!.at - 0.5;
      let was: Step[] | null = null;
      for (let t = from; t < closes(film, 1.5); t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        const now = troupe.steps();
        troupe.actors.forEach(({ figure }, seat) => {
          const [p, q] = [now[seat]!, was?.[seat] ?? now[seat]!];
          for (const high of [0.2, 1, 1.6]) expect(through([q.x, high, q.z], [p.x, high, p.z])).toEqual([]);
          // Nobody stands still in the gate and then shoots on.
          if (Math.abs(Math.abs(q.x) - HALF_WIDTH) < 0.8 && Math.abs(q.z) < 1.8) fastest = Math.max(fastest, Math.hypot(p.x - q.x, p.z - q.z) * 60);
          pictures++;
          if (Math.abs(p.x) > HALF_WIDTH) outside++;
          if (sticks(figure, TRUNK)) trunk++;
          if (LIMBS.some((chain) => sticks(figure, chain))) limbs++;
        });
        was = now;
      }
    }
    expect(outside).toBeGreaterThan(1500);
    expect(fastest).toBeLessThan(8);
    // It takes a moment to see that an arm needs more room: that is a few pictures in a thousand, and never the body itself for long.
    expect(trunk / pictures).toBeLessThan(0.0005);
    expect(limbs / pictures).toBeLessThan(0.006);
  });

  test('take the gate wherever they are and wherever they want to go, step by step', () => {
    const rng = new Rng(5);
    for (let i = 0; i < 400; i++) {
      const end = i % 2 ? 1 : -1;
      // Nobody is in a bench to begin with, or wants to be.
      const spot = (out: boolean): P2 => clear({ x: either(rng) * (out ? rng.range(5.4, 9) : rng.range(0, 4.6)), z: end * (out ? rng.range(-3, 9) : rng.range(0.4, 9.6)) }, out, end);
      const [from, to] = [spot(i % 4 < 2), spot(i % 4 > 1)];
      if (Math.abs(from.x) > HALF_WIDTH && Math.abs(to.x) > HALF_WIDTH) continue;
      let p = { ...from, out: Math.abs(from.x) > HALF_WIDTH };
      for (let n = 0; n < 400; n++) {
        const q = towards(p, p.out, to, Math.abs(to.x) > HALF_WIDTH, end, 0.1);
        expect(through([p.x, 1, p.z], [q.x, 1, q.z])).toEqual([]);
        expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.2);
        p = q;
      }
      expect(Math.hypot(p.x - to.x, p.z - to.z)).toBeLessThan(0.02);
    }
  });

  test('go around the benches beside the court, and not through them', () => {
    for (const end of [1, -1]) {
      for (const x of [5.45, 5.8, -6]) {
        let p = { x, z: 3 * end, out: true };
        for (let n = 0; n < 120; n++) {
          const q = towards(p, true, { x, z: 10.2 * end }, true, end, 0.1);
          expect(Math.abs(q.x) > BENCH.x + BENCH.wide / 2 + 0.35 || Math.abs(Math.abs(q.z) - BENCH.z) > BENCH.long / 2).toBe(true);
          expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.15);
          p = q;
        }
        expect(Math.abs(p.z)).toBeCloseTo(10.2, 1);
      }
    }
  });

  test('walk back in through the gate when the next point begins', () => {
    const places = [{ x: 2, z: 7 }, { x: -2, z: 3 }, { x: 2, z: -7 }, { x: -2, z: -3 }];
    const now = places.map((p, i) => ({ x: i === 1 ? -7 : i === 2 ? 6 : p.x, z: i === 1 ? 5 : i === 2 ? -4 : p.z, vx: 0, vz: 0 }));
    const walk = walkTo(places, now, { swapped: false });
    const [a, b] = [{ ...now[0]! }, { ...now[0]! }];
    for (const seat of [1, 2]) for (let t = 0; t < walk.ends(seat); t += 0.05) {
      walk.at(seat, t, a);
      walk.at(seat, t + 0.05, b);
      expect(through([a.x, 1, a.z], [b.x, 1, b.z])).toEqual([]);
    }
  });
});

describe('the ball', () => {
  test('as large as it is drawn never goes through anything on its way', () => {
    const p = new THREE.Vector3();
    let crossed = 0;
    for (const radius of [BALL_RADIUS, 0.063, 0.088]) for (const film of films) {
      film.strokes.forEach((s, i) => {
        const end = film.strokes[i + 1]?.at ?? s.at + s.path.dead + 2;
        let was: Place | null = null;
        for (let t = s.at; t < end; t += 1 / 240) {
          const [, x, y, z] = ballAt(film, t);
          if (film.strokes[i + 1]?.shot === 'serve' && end - t < 0.96) break;
          offNet(p.set(x, z, -y), radius, null);
          const now: Place = [p.x, p.y, p.z];
          // Never in the net or its posts either. Between two pictures a straight line may cut a corner.
          if (Math.abs(p.x) <= HALF_WIDTH) expect(Math.hypot(p.z, Math.max(0, p.y - netHeight(p.x)))).toBeGreaterThan(radius - 0.002);
          expect(Math.hypot(Math.abs(p.x) - HALF_WIDTH, Math.max(0, p.y - 0.96), p.z)).toBeGreaterThan(0.044 + radius);
          if (was && was[2] * now[2] < 0) crossed++;
          const over = (q: Place): Place => [q[0], q[1] + 0.03, q[2]];
          if (was) expect(through(over(was), over(now))).toEqual([]);
          was = now;
        }
      });
    }
    expect(crossed).toBeGreaterThan(300);
  });

  const ph = physicsOf(NORMAL_CONDITIONS);
  /** Straight past the net on the outside, this far beside the line of the fence. */
  const past = (beside: number, high: number, how: Physics = ph): Flight => {
    const from = { x: HALF_WIDTH + beside, y: -1.5, z: high };
    return simulate(new Flight(), how, 0, { ...from, vx: 0, vy: 20, vz: 0.3, wx: 0, wy: 0, wz: 0 }, new Rng(1));
  };

  test('is stopped by the post of the net outside the court as well', () => {
    for (const high of [0.3, 0.6, 0.85]) {
      const f = past(0.03, high);
      expect(f.end).toBe(End.OwnMesh);
      expect(Math.abs(f.y[f.n - 1]!)).toBeLessThan(0.01);
      // Wide of it and over it there is nothing.
      expect(past(POST + 0.02, high).y[past(POST + 0.02, high).n - 1]!).toBeGreaterThan(1);
      // And in points from before this it flew on.
      const old = past(0.03, high, { ...ph, posts: false });
      expect(old.y[old.n - 1]!).toBeGreaterThan(1);
    }
    expect(past(0.03, NET_POST + 0.1).y[past(0.03, NET_POST + 0.1).n - 1]!).toBeGreaterThan(1);
  });

  test('is aimed wide of that post by whoever plays around the net', () => {
    const c = new Contact();
    const rng = new Rng(3);
    let around = 0;
    for (let i = 0; i < 3000; i++) {
      const side = either(rng);
      Object.assign(c, { kind: Kind.Outside, x: side * rng.range(5.35, 8.5), y: -rng.range(0.3, 4), z: 0.7, past: false, posts: true, netCounts: true, strewn: true });
      const [tx, ty] = gateAim(c, rng.range(-4.5, 4.5), rng.range(1, 9));
      const beside = Math.abs(c.x + ((tx - c.x) * -c.y) / (ty - c.y)) - HALF_WIDTH;
      expect(beside < 0 || beside > 0.299).toBe(true);
      if (beside > 0) around++;
    }
    expect(around).toBeGreaterThan(300);
  });
});
