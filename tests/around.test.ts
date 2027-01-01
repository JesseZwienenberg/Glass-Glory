/** What stands around the courts is solid: a ball bounces off exactly what is drawn there, at every place to play. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { ballAt, ballOn, finishOf, newFilm, shoot, touchesOf, type Film, type Path } from '../src/match/film.ts';
import { inPlay, meets, type Around } from '../src/match/loose.ts';
import { HALF_LENGTH, HALF_WIDTH } from '../src/sim/court.ts';
import { Match } from '../src/sim/match.ts';
import { BALL_RADIUS } from '../src/sim/physics.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { endBit, lampBit, surround } from '../src/view/solids.ts';
import { VENUES } from '../src/view/venues/index.ts';
import { givesWay } from '../src/view/venues/next-door.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';
import './page.ts';

/** A ball that flies away from here and meets nothing, in court coordinates. */
function flight(x: number, y: number, z: number, vx: number, vy: number, vz: number): Path {
  const keys: number[] = [];
  let dead = 0;
  for (let t = 0; dead === 0; t += 1 / 60) {
    const high = z + vz * t - 4.905 * t * t;
    if (high <= BALL_RADIUS) dead = t;
    keys.push(t, x + vx * t, y + vy * t, Math.max(BALL_RADIUS, high));
  }
  return { keys: Float32Array.from(keys), marks: [], dead, out: null };
}
/** Balls that leave the court over the fence in every direction. */
function flights(n: number, seed: number): Path[] {
  const rng = new Rng(seed);
  return Array.from({ length: n }, () => {
    const side = rng.next() < 0.5 ? -1 : 1;
    const way = Math.PI * (rng.next() - 0.5);
    const fast = 6 + 12 * rng.next();
    return flight(side * (HALF_WIDTH + 0.1), 18 * rng.next() - 9, 4 + 2 * rng.next(), side * fast * Math.cos(way), fast * Math.sin(way), 4 * rng.next() - 1);
  });
}

/** Everything of a place that is drawn and that a ball can meet: not the light that falls from the lamps, and not the people, who are blocks for a ball. */
function drawn(venue: ReturnType<(typeof VENUES)[keyof typeof VENUES]>): THREE.Mesh[] {
  const all: THREE.Mesh[] = [];
  const look = (o: THREE.Object3D): void => {
    if (o.name === 'people') return;
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.ShaderMaterial)) {
      o.material.side = THREE.DoubleSide;
      all.push(o);
    }
    o.children.forEach(look);
  };
  venue.group.updateMatrixWorld(true);
  look(venue.group);
  return all;
}
const eye = new THREE.Raycaster();
eye.layers.enableAll();
/** How far it is from `a` to the first thing that is drawn on the way to `b`, in the coordinates of the place, or null. What lies on the floor doesn't count. */
function sees(things: THREE.Mesh[], a: THREE.Vector3, b: THREE.Vector3): number | null {
  eye.far = a.distanceTo(b);
  eye.set(a, b.clone().sub(a).normalize());
  return eye.intersectObjects(things, false).find(({ point: p }) => p.y > 0.1 && p.y < 12 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 35)?.distance ?? null;
}

/** Most arenas are the same stands in other colours as the Ahoy or as one of these. All of them were looked at when they were made (1 January), which takes a minute. */
const ALIKE = ['asuncion', 'barcelona', 'bordeaux', 'buenosaires', 'dubai', 'durban', 'germany', 'gijon', 'italy', 'london', 'madrid', 'malaga', 'miami', 'milano', 'munich', 'pretoria', 'qatar', 'riyadh', 'valencia'];
const places = Object.entries(VENUES).filter(([id]) => !ALIKE.includes(id)).map(([id, build]) => ({ id, venue: build() }));

describe.each(places)('$id', ({ venue }) => {
  const things = drawn(venue);
  const side = venue.solids.around(false);

  test('has nothing that a ball goes through, and nothing that cannot be seen', () => {
    const rng = new Rng(5);
    let [seen, same] = [0, 0];
    for (let i = 0; i < 200; i++) {
      const s = rng.next() < 0.5 ? -1 : 1;
      const way = Math.PI * (rng.next() - 0.5);
      const a = new THREE.Vector3(s * 5.6, 1 + 5 * rng.next(), 20 * rng.next() - 10);
      const b = new THREE.Vector3(s * Math.cos(way), 0.5 * rng.next() - 0.35, Math.sin(way)).setLength(30).add(a);
      const far = sees(things, a, b);
      if (far === null) continue;
      seen++;
      const met = venue.solids.first(a.x, a.y, a.z, b.x, b.y, b.z, 0);
      // A ball touches it a little earlier, and also what the eye just looks past.
      expect(met && met.share * 30).toBeLessThan(far + 0.4);
      if (met!.share * 30 > far - 0.4) same++;
    }
    expect(seen).toBeGreaterThan(60);
    expect(same / seen).toBeGreaterThan(0.85);
  });

  test('a ball bounces off it, never ends up behind it and comes to rest', () => {
    let hits = 0;
    for (const [i, path] of flights(60, 3).entries()) {
      const then = meets(path, side);
      if (!then) continue;
      hits++;
      const { keys } = then;
      const end = keys.length - 4;
      expect(keys[0]).toBeCloseTo(then.t, 4);
      const at = ballOn({ ...path, then }, then.t - 1e-4).slice();
      const next = ballOn({ ...path, then }, then.t + 1e-4);
      expect(Math.hypot(at[1]! - next[1], at[2]! - next[2], at[3]! - next[3])).toBeLessThan(0.02);
      const lasts = keys[end]! - path.dead;
      expect(lasts).toBeLessThan(12.1);
      // Only one that got the whole floor to itself still rolls a little by then.
      const pace = Math.hypot(keys[end + 1]! - keys[end - 3]!, keys[end + 2]! - keys[end - 2]!, keys[end + 3]! - keys[end - 1]!) / (keys[end]! - keys[end - 4]!);
      expect(pace).toBeLessThan(lasts > 12 ? 2 : 0.1);
      if (i % 5) continue;
      // Looked at with other eyes: the triangles of the picture itself.
      for (let k = 4; k < keys.length; k += 4) {
        const [ax, ay, az, bx, by, bz] = [keys[k - 3]!, keys[k - 2]!, keys[k - 1]!, keys[k + 1]!, keys[k + 2]!, keys[k + 3]!];
        if (Math.hypot(bx - ax, by - ay, bz - az) < 1e-3 || side.meets(ax, ay, az, bx, by, bz)?.stuff === 'leaves') continue;
        expect(sees(things, new THREE.Vector3(ax, az, -ay), new THREE.Vector3(bx, bz, -by))).toBeNull();
      }
    }
    expect(hits).toBeGreaterThan(15);
  });

  test('is the same place after a change of ends, turned around', () => {
    const turned = venue.solids.around(true);
    for (const path of flights(30, 8)) {
      const [a, b] = [meets(path, side), meets({ ...path, keys: path.keys.map((v, i) => (i % 4 === 1 || i % 4 === 2 ? -v : v)) }, turned)];
      expect(b?.t).toBe(a?.t);
      if (a && b) expect(b.keys.at(-3)).toBeCloseTo(-a.keys.at(-3)!, 5);
    }
  });
});

test('an end that is not drawn stops no ball', () => {
  const { solids } = places.find(({ id }) => id === 'padelcasa')!.venue;
  // Over the glass behind us, to the wall there.
  const long = flight(0, -HALF_LENGTH - 0.5, 4, 0, -14, 2);
  expect(meets(long, solids.around(false))).not.toBeNull();
  expect(meets(long, solids.around(false, endBit(1)))).toBeNull();
  expect(meets(long, solids.around(false, endBit(-1)))).not.toBeNull();
  // And not the other end after a change of ends.
  expect(meets(long, solids.around(true))).not.toBeNull();
  expect(meets(long, solids.around(true, endBit(-1)))).toBeNull();
});

test('the lamps over our court are solid as long as they can be seen', () => {
  for (const { id, venue: { solids, heads } } of places) {
    // Every lamp has a bit of its own.
    expect(heads.length).toBeLessThan(28);
    if (id !== 'floodlight') continue;
    // Along the glass outside, against the post at the corner.
    const low = flight(5.2, 0, 1, 0, 12, 3);
    const met = meets(low, solids.around(false))!;
    expect(ballOn(low, met.t)[2]).toBeCloseTo(6.34 - BALL_RADIUS, 1);
    const all = heads.map((_, i) => i).filter((i) => !meets(low, solids.around(false, lampBit(i))));
    expect(all).toHaveLength(1);
  }
});

test('a ball bounces off the roof from below, unless it still has to come down on our court', () => {
  const { solids } = places.find(({ id }) => id === 'padelcasa')!.venue;
  const side = solids.around(false);
  const high = flight(0, 0, 2, 1, 2, 16);
  const met = meets({ ...high, dead: 0.1 }, side)!;
  expect(ballOn(high, met.t)[3]).toBeCloseTo(12.3 - BALL_RADIUS, 1);
  for (let k = 3; k < met.keys.length; k += 4) expect(met.keys[k]).toBeLessThan(12.3);
  // A lob that lands in, whatever the roof says.
  const [, x, y] = ballOn(high, high.dead);
  expect(meets({ ...high, marks: [{ t: high.dead, on: 'turf', x, y, z: BALL_RADIUS, speed: 16 }] }, side)).toBeNull();
});

test('a wall next door gives way to a camera that looks through it at somebody beside our court', () => {
  // From our side, and from high above it, nothing is in the way.
  expect(givesWay(7.5, 6, 3)).toBe(0);
  expect(givesWay(7.5, 7.6, 14)).toBe(0);
  for (const [aside, high] of [[8, 2], [12, 6], [14, 11], [16, 13]] as const) expect(givesWay(7.5, aside, high)).toBeGreaterThan(0.6);
  // Also when they run far out, nearly up to the wall: nobody has a post in front of them.
  for (const [aside, high] of [[8.6, 4], [9, 6], [11, 8]] as const) expect(givesWay(8.2, aside, high)).toBeGreaterThan(0.6);
  // Something of it can always be seen, because a ball bounces off it.
  expect(givesWay(7.5, 20, 1.5)).toBeLessThan(0.8);
});

describe('in a match', () => {
  /** Points in which a ball leaves over the side and nobody gets to it. */
  const films: Film[] = [];
  for (let seed = 1; films.length < 12; seed++) {
    const m = new Match(setupFor(seed, 0));
    while (!m.over && films.length < 12) {
      const r = m.rally;
      r.history = [];
      m.startPoint();
      const film = newFilm(r, m.turned);
      while (r.winner === -1) shoot(film, r, decide(r, newChoice()));
      m.finishPoint();
      if (film.strokes.at(-1)!.path.out) films.push(film);
    }
  }
  const { solids } = places.find(({ id }) => id === 'padelcasa')!.venue;
  const last = (f: Film): Path => f.strokes.at(-1)!.path;
  /** A place that is full of glass from half a metre beside the court on. */
  const close: Around = { meets: (ax, _ay, _az, bx) => {
    const s = Math.sign(bx);
    const wall = HALF_WIDTH + 0.5;
    return s * bx > wall && s * bx > s * ax ? { share: Math.max(0, (wall - s * ax) / (s * (bx - ax))), nx: -s, ny: 0, nz: 0, stuff: 'glass' } : null;
  } };

  test('only a ball that nobody plays any more bounces off it, and the point ends as it did', () => {
    let [met, heard] = [0, 0];
    for (const film of films) {
      const [was, over] = [finishOf(film), { ...film.over! }];
      surround(film, solids.around(film.swapped), 0);
      // Nor does anybody play a serve that has to be hit again.
      film.strokes.slice(0, -1).forEach((s, i) => film.strokes[i + 1]!.shot === 'serve' || expect(s.path.then).toBeUndefined());
      const path = last(film);
      if (path.then) met++;
      path.then = meets(path, close);
      expect(path.then).not.toBeNull();
      expect(Math.abs(ballOn(path, path.dead + 4)[1])).toBeLessThan(HALF_WIDTH + 0.6);
      expect(finishOf(film)).toBe(was);
      expect(film.over).toEqual(over);
      // The sound of it too, and nothing of where it would have gone.
      if (touchesOf(path).some((m) => m.thing)) heard++;
      expect(touchesOf(path).every((m) => Math.abs(m.x) < HALF_WIDTH + 0.6)).toBe(true);
    }
    expect(met).toBeGreaterThan(3);
    expect(heard).toBeGreaterThan(8);
  });

  test('the line of a shot that I aim stops at the first thing it meets', () => {
    let stops = 0;
    for (const film of films) {
      const path = last(film);
      const t = inPlay(path, close);
      expect(t).toBeLessThanOrEqual(path.dead);
      if (t < path.dead) stops++;
      if (t < path.dead) expect(Math.abs(ballOn({ ...path, then: null }, t)[1])).toBeCloseTo(HALF_WIDTH + 0.5, 2);
      expect(inPlay(path, { meets: () => null })).toBe(path.dead);
    }
    expect(stops).toBeGreaterThan(8);
  });

  test('a ball on its way back does not jump when the camera sees the other end again', () => {
    const film = films[0]!;
    const path: Path = flight(0, -HALF_LENGTH - 0.5, 4, 0, -14, 2);
    film.strokes.at(-1)!.path = path;
    const { at } = film.strokes.at(-1)!;
    const k = film.swapped ? -1 : 1;
    const [all, less] = [solids.around(film.swapped), solids.around(film.swapped, endBit(k as 1 | -1))];
    surround(film, all, at);
    const { t } = path.then!;
    const there = [...ballAt(film, at + t + 0.3)];
    surround(film, less, at + t + 0.3);
    expect([...ballAt(film, at + t + 0.3)]).toEqual(there);
    // Seen again from the start it is right from the start.
    surround(film, less, at);
    expect(path.then).toBeNull();
  });
});
