/** Between two points the one who is nearest to the ball picks it up, and gives it to whoever serves next. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { RIVALS, bodyOf, dress } from '../src/data/cast.ts';
import { playPoint } from '../src/match/auto.ts';
import { ballAt, place, type Film } from '../src/match/film.ts';
import { friendly } from '../src/match/friendly.ts';
import { meets, type Around } from '../src/match/loose.ts';
import { GATE, HALF_LENGTH, HALF_WIDTH, netHeight, teamOf } from '../src/sim/court.ts';
import { Match } from '../src/sim/match.ts';
import { isOutside } from '../src/sim/movement.ts';
import { closes, pauseAfter, pauseTo } from '../src/view/between.ts';
import { hasIt, knocks, lies, liesAt, liftOf, shifted, through, type Bring } from '../src/view/bring.ts';
import { B } from '../src/view/figure.ts';
import { footAt, wayFor } from '../src/view/pickup.ts';
import { toScene, type P3 } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

const SEATS = [0, 1, 2, 3];
const LINGER = 1.5;
/** The hand of everybody on court, and that of the people who are looked at. */
const LEFT = [false, true, true, false];
/** Every point of a match, in order. */
function films(seed: number, level: number): Film[] {
  const setup = friendly(RIVALS[seed % RIVALS.length]!, [], 'balanced', seed * 77, level);
  setup.pairs.forEach((pair, i) => pair.players.forEach((p, k) => (p.leftHanded = LEFT[i * 2 + k]!)));
  const m = new Match(setup);
  const out: Film[] = [];
  while (!m.over) out.push(playPoint(m));
  return out;
}
const matches = [films(1, 4), films(2, 0), films(3, 7)];
const points = matches.flat().filter((f) => f.next);
/** High glass all around, right behind the cage: many balls that leave the court bounce back onto it, as they do now and then from a lamp post. */
const WALLS: Around = { meets: (ax, ay, _az, bx, by) => {
  for (const [a, b, wall, nx, ny] of [[ax, bx, HALF_WIDTH + 0.6, 1, 0], [ay, by, HALF_LENGTH + 0.6, 0, 1]] as const) {
    const s = Math.sign(b);
    if (s * b > wall && s * b > s * a) return { share: Math.max(0, (wall - s * a) / (s * (b - a))), nx: -s * nx, ny: -s * ny, nz: 0, stuff: 'glass' };
  }
  return null;
} };
const walled = [films(4, 0), films(5, 2), films(6, 0)];
for (const f of walled.flat()) {
  const { path } = f.strokes.at(-1)!;
  if (path.out) path.then = meets(path, WALLS);
}
const bouncedBack = walled.flat().filter((f) => f.next && f.strokes.at(-1)!.path.then && liesAt(f));
const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const ballOf = (f: Film, t: number): P3 => {
  const [, x, y, z] = ballAt(f, t);
  return toScene(x, y, z);
};
const apart = (a: P3, b: P3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('who brings the ball', () => {
  test('is the nearest of the two on whose side it lies, and nobody goes after a ball outside', () => {
    let [brought, left] = [0, 0];
    for (const f of [...points, ...bouncedBack]) {
      const b = pauseAfter(f)!.bring;
      const isOut = ({ x, z }: P3): boolean => Math.abs(x) > HALF_WIDTH || Math.abs(z) > HALF_LENGTH;
      if (isOut(ballOf(f, 1e6))) expect(liesAt(f)).toBe(null);
      // One that only comes back onto the court after that is brought all the same.
      if (isOut(ballOf(f, f.over!.at + 1)) && !liesAt(f)) {
        expect(b).toBe(null);
        left++;
      }
      if (!b) continue;
      brought++;
      // Where it is when they stop it, and until then nobody has touched it.
      const end = ballOf(f, b.rests);
      expect(isOut(end)).toBe(false);
      expect(end.y).toBeLessThan(0.08);
      expect(Math.hypot(b.ball.x - end.x, b.ball.z - end.z)).toBeLessThan(0.02);
      expect(teamOf(b.seat)).toBe(end.z > 0 ? 0 : 1);
      const far = (seat: number): number => {
        const { x, y } = place(f, seat, f.over!.at + 0.6, spot);
        return Math.hypot(x - end.x, -y - end.z);
      };
      if (!isOutside(place(f, b.seat ^ 1, f.over!.at + 0.6, spot).x)) expect(far(b.seat)).toBeLessThanOrEqual(far(b.seat ^ 1));
    }
    expect(brought / points.length).toBeGreaterThan(0.7);
    expect(left).toBeGreaterThan(10);
  });

  test('stops one that still rolls, and it never stops before somebody is there', () => {
    let [rolling, alone, feet] = [0, 0, 0];
    for (const f of points) {
      const { walk, bring: b } = pauseAfter(f)!;
      if (!b || b.rolls < 0.3) continue;
      rolling++;
      expect(b.rolls).toBeLessThan(2.3);
      if (b.touches - b.rests > 0.1) alone++;
      // It comes past them on its way there, and not through them.
      const at = { x: 0, z: 0, vx: 0, vz: 0 };
      for (let t = b.touches - 0.8; t < b.touches; t += 0.02) {
        const ball = lies(b, t);
        walk.at(b.seat, t, at);
        if (ball.y < 0.3 && Math.hypot(ball.x - at.x, ball.z - at.z) < 0.15) {
          feet++;
          break;
        }
      }
    }
    expect(rolling).toBeGreaterThan(40);
    expect(alone / rolling).toBeLessThan(0.03);
    // About 7 of 130, and chance makes that 3 to 11.
    expect(feet / rolling).toBeLessThan(0.09);
  });

  test('gives it to the server, or keeps it when that is themselves or when they change ends', () => {
    const kinds = { toss: 0, send: 0, keep: 0 };
    for (const f of points) {
      const b = pauseAfter(f)!.bring;
      if (!b) continue;
      kinds[b.flight?.how ?? 'keep']++;
      expect(b.flight === null).toBe(b.seat === f.next!.server || f.next!.change);
      if (!b.flight) continue;
      expect(b.flight.to).toBe(f.next!.server);
      // Nobody throws it further than people do, and nobody takes a racket for somebody right beside them.
      const far = Math.hypot(b.flight.at.x - b.flight.from.x, b.flight.at.z - b.flight.from.z);
      if (b.flight.how === 'toss') expect(far).toBeLessThan(7.5);
      else expect(far).toBeGreaterThan(3);
    }
    // Enough of each to say so: it is 18 of the rarest kind here.
    for (const n of Object.values(kinds)) expect(n).toBeGreaterThan(12);
  });

  test('fetches a ball that bounced back onto the court from something beside it', () => {
    let left = 0;
    for (const f of walled.flat()) {
      const s = f.strokes.at(-1)!;
      const { then } = s.path;
      if (!f.next || !then) continue;
      const end = ballOf(f, 1e6);
      const inside = Math.abs(end.x) < HALF_WIDTH && Math.abs(end.z) < HALF_LENGTH;
      const b = pauseAfter(f)!.bring;
      if (b) {
        expect(b.takes).toBeGreaterThanOrEqual(s.at + then.t);
        // It is where they stop it when they touch it.
        expect(apart(lies(b, b.touches), ballOf(f, b.rests))).toBeLessThan(0.01);
      } else if (inside) left++;
    }
    expect(bouncedBack.length).toBeGreaterThan(8);
    expect(left).toBeLessThan(bouncedBack.length);
  });

  test('sets off for where it goes in the end, also when the camera moves before the point is over', () => {
    // Not every one of them is fetched, as above.
    const f = bouncedBack.find((q) => pauseAfter(q)!.bring)!;
    const { path } = f.strokes.at(-1)!;
    const { then } = path;
    const pause = pauseAfter(f)!;
    expect(pause.bring).not.toBe(null);
    // The same way once more is the same walk, or their feet would jump.
    path.then = { ...then! };
    expect(pauseAfter(f)).toBe(pause);
    path.then = null;
    expect(pauseAfter(f)!.bring).toBe(null);
    path.then = then!;
    expect(pauseAfter(f)!.bring!.ball).toEqual(pause.bring!.ball);
    // What it only meets when they are on their way already, they leave where it is.
    path.then = { ...then!, t: f.over!.at - f.strokes.at(-1)!.at + 0.1 };
    expect(pauseAfter(f)!.bring).toBe(null);
    path.then = then!;
  });

  test('never throws or hits it through the net or against somebody', () => {
    let [flights, close] = [0, 0];
    for (const f of [...points, ...bouncedBack]) {
      const pause = pauseAfter(f)!;
      const flight = pause.bring?.flight;
      if (!flight) continue;
      flights++;
      let near = Infinity;
      const at = { x: 0, z: 0, vx: 0, vz: 0 };
      let was = flight.from;
      for (let t = flight.hit; t < flight.there; t += 1 / 120) {
        const p = through(flight, flight.from, t);
        if (was.z * p.z < 0) expect(p.y).toBeGreaterThan(netHeight(p.x) + 0.1);
        was = p;
        for (const seat of SEATS) if (seat !== pause.bring!.seat && seat !== flight.to && p.y < 1.8) {
          const { x, z } = pause.walk.at(seat, t, at);
          near = Math.min(near, Math.hypot(x - p.x, z - p.z));
        }
      }
      if (near < 0.35) close++;
    }
    expect(flights).toBeGreaterThan(100);
    // About 1 in 700 times somebody stands right in front of them all the while that they wait (`WAITS`): 3 of 1,614 in 24 matches.
    expect(close / flights).toBeLessThan(0.01);
  });
});

describe('how it is picked up', () => {
  /** How often in each way, for a ball in the middle of the court or right at the glass. */
  const shares = (level: number, ball = { x: 1, z: 5 }): Record<'hand' | 'foot' | 'tap', number> => {
    const n = { hand: 0, foot: 0, tap: 0 };
    for (let i = 0.5; i < 100; i++) n[wayFor(level, ball, [i / 100, 0]).way]++;
    return n;
  };

  test('by hand below level 5, often with racket and foot from level 5 on, and mostly with the racket from level 2 on', () => {
    for (const level of [8, 7, 6, 5.5]) expect(shares(level).hand).toBe(100);
    for (const level of [5.4, 5, 4, 3, 2.5]) {
      expect(shares(level).foot).toBeGreaterThan(50);
      expect(shares(level).hand).toBeGreaterThan(10);
    }
    for (const level of [2.4, 2, 1, 0]) expect(shares(level).tap).toBeGreaterThan(70);
  });

  test('with a foot only where there is room for it, and by hand right against the glass or the net', () => {
    for (const ball of [{ x: HALF_WIDTH - 0.3, z: 5 }, { x: 0, z: 0.3 }, { x: 0, z: 0.3 - HALF_LENGTH }]) {
      expect(shares(4, ball).foot).toBe(0);
      expect(shares(1, ball).tap).toBeGreaterThan(90);
    }
    for (const level of [4, 1]) expect(shares(level, { x: 0, z: HALF_LENGTH - 0.05 }).hand).toBe(100);
  });

  test('as their level says, in whole matches', () => {
    // A ball often rolls on until it is up against the net or the glass, where there is no room for a foot.
    const hasRoom = ({ x, z }: { x: number; z: number }): boolean => wayFor(5, { x, z }, [0.5, 0]).way === 'foot';
    const ways = matches.map((m, i) => m.flatMap((f) => {
      const b = f.next && pauseAfter(f)?.bring;
      return b && (i > 0 || hasRoom(b.ball)) ? [b.pickup.way] : [];
    }));
    const share = (i: number, way: string): number => ways[i]!.filter((w) => w === way).length / ways[i]!.length;
    expect(share(0, 'foot')).toBeGreaterThan(0.4);
    // 78 in 100 over 20 matches, and 65 to 86 in one of them.
    expect(share(1, 'tap')).toBeGreaterThan(0.55);
    expect(share(2, 'hand')).toBe(1);
  });
});

describe('in the picture', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), LEFT, () => ({ group: new THREE.Group(), leave: () => {} }));
  const dt = 1 / 60;
  const palm = (seat: number): P3 => {
    const e = troupe.actors[seat]!.figure.bones[LEFT[seat] ? B.handR : B.handL]!.matrixWorld;
    const at = new THREE.Vector3(0, -troupe.actors[seat]!.figure.dims.palm, 0).applyMatrix4(e);
    return { x: at.x, y: at.y, z: at.z };
  };

  /** Both hands of everybody, as seen from where they stand. */
  const hands = (): P3[] => troupe.actors.flatMap(({ figure, cue }) => [B.handL, B.handR].map((b) => {
    const e = figure.bones[b]!.matrixWorld.elements;
    return { x: e[12]! - cue.x, y: e[13]!, z: e[14]! - cue.z };
  }));

  /** Whoever doesn't use a hand has the racket on the ball when it is hit, and the racket and the side of a foot on both sides of it on the way up. */
  const used = { hand: 0, foot: 0, tap: 0 };
  const picks = (b: Bring, t: number): void => {
    if (t >= b.takes && t - dt < b.takes) used[b.pickup.way]++;
    const lift = liftOf(b);
    if (!lift) return;
    const { bones, dims } = troupe.actors[b.seat]!.figure;
    const near = (when: number): boolean => t >= when && t - dt < when;
    /** The ball as the racket sees it: across, along and away from its face. */
    const { x, y, z } = lies(b, t);
    const seen = new THREE.Vector3(x, Math.max(y, 0.06), z).applyMatrix4(bones[B.racket]!.matrixWorld.clone().invert());
    const hit = b.pickup.way === 'tap' ? knocks(b).some(near) : near(b.touches) || near(b.touches + 0.15) || near(b.touches + 0.3);
    if (hit) {
      expect(Math.hypot(seen.x, seen.y - dims.sweet), `${b.pickup.way} at ${t}`).toBeLessThan(0.2);
      expect(Math.abs(Math.abs(seen.z) - 0.08), `${b.pickup.way} at ${t}`).toBeLessThan(0.11);
    }
    const foot = footAt(lift, t);
    if (!hit || !foot) return;
    const ankle = new THREE.Vector3().setFromMatrixPosition(bones[LEFT[b.seat] ? B.footL : B.footR]!.matrixWorld);
    expect(Math.hypot(ankle.x - x, ankle.z - z), 'the foot is beside the ball').toBeLessThan(0.16);
    expect(Math.abs(ankle.y - y)).toBeLessThan(0.16);
  };

  test('the ball goes from the floor to a hand and to the server, without a jump, and is there for the serve', () => {
    const seen = { toss: 0, send: 0, keep: 0 };
    let held: P3[] | null = null;
    let quick = 0;
    for (const m of [...matches, ...walled]) m.slice(0, -1).forEach((f, i) => {
      const old = pauseAfter(f)?.bring;
      if ((matches.includes(m) ? i % 5 : !bouncedBack.includes(f)) || !old || f.next!.change) return;
      const g = m[i + 1]!;
      let was: P3 | null = null;
      const look = (film: Film, t: number, b: Bring): void => {
        troupe.update(film, t, dt, ballOf(film, t));
        const at = troupe.brought(film, t) ?? troupe.held(film, t, ballOf(film, t));
        // A ball that is caught or hit changes its speed at once, but it is never suddenly somewhere else.
        if (was) expect(apart(at, was) / dt, `point ${i} at ${t}, taken at ${b.takes}`).toBeLessThan(t < b.takes ? 30 : 17);
        was = at;
        const are = hands();
        // At first they still get used to being in this film.
        if (held && (film !== f || t > f.over!.at + 0.8)) are.forEach((h, k) => {
          const speed = apart(h, held![k]!) / dt;
          expect(speed, `hand ${k} in point ${i} at ${t}`).toBeLessThan(13);
          if (speed > 9) quick++;
        });
        held = are;
        picks(b, t);
        const [hit, there] = [b.flight?.hit ?? Infinity, b.flight?.there ?? Infinity];
        if (t > b.takes + 0.12 && t < (b.flight?.goes ?? Infinity)) expect(apart(at, palm(b.seat))).toBeLessThan(0.01);
        if (t > there) expect(apart(at, palm(b.flight!.to))).toBeLessThan(0.01);
        // A ball that bounces up off the racket is usually 2 centimetres from the hand when that closes, and 13 in the worst of 40. Any other is 10 at the most.
        if (t >= b.takes && t - dt < b.takes) expect(apart(lies(b, b.takes), palm(b.seat)), `the hand is at the ball, ${b.pickup.way}`).toBeLessThan(b.pickup.way === 'tap' ? 0.15 : 0.11);
        if (t >= hit && t - dt < hit && b.flight!.how === 'send') {
          const { figure } = troupe.actors[b.seat]!;
          const racket = new THREE.Vector3(0, figure.dims.sweet, 0).applyMatrix4(figure.bones[B.racket]!.matrixWorld);
          expect(apart(racket, b.flight!.from), 'the racket is at the ball').toBeLessThan(0.2);
        }
      };
      held = null;
      let t = f.over!.at + 0.3;
      for (; t < closes(f, LINGER); t += dt) look(f, t, old);
      const now = troupe.steps();
      if (now.some((p) => isOutside(p.x))) return;
      const pause = pauseTo(troupe.places(g), now, g, 1, shifted(old, dt - t));
      const takes = Math.max(1.4, troupe.needs(g, pause.walk, pause.bring));
      expect(takes).toBeLessThan(7);
      const bring = shifted(pause.bring!, -takes);
      expect(hasIt(bring)).toBeLessThan(0.01);
      troupe.enter(g, pause.walk.starting(-takes), -takes, true, bring);
      const serve = g.strokes[0]!;
      for (t = -takes + dt; t < serve.at - 0.7; t += dt) look(g, t, bring);
      expect(apart(was!, palm(serve.hitter))).toBeLessThan(0.01);
      seen[bring.flight?.how ?? 'keep']++;
    });
    for (const n of [...Object.values(seen), ...Object.values(used)]) expect(n).toBeGreaterThan(2);
    // Once in 800,000 times a hand that swings along with a jog makes two or three steps of one.
    expect(quick).toBeLessThan(4);
  });

  test('nobody has their head or their racket in the glass, the fence or the net while they pick it up by hand right beside it', () => {
    const n = { wall: 0, net: 0 };
    for (const f of [...matches[2]!, ...matches[0]!]) {
      const b = f.next && pauseAfter(f)?.bring;
      if (!b || f.next!.change) continue;
      const { x, z } = b.ball;
      const at = Math.min(HALF_WIDTH - Math.abs(x), HALF_LENGTH - Math.abs(z)) < 0.5 ? 'wall' : Math.abs(z) < 0.5 ? 'net' : null;
      if (!at || n[at] >= 14) continue;
      n[at]++;
      const { bones, dims } = troupe.actors[b.seat]!.figure;
      const end = Math.sign(z);
      for (let t = b.touches - 1.2; t < b.takes + 1; t += dt) {
        troupe.update(f, t, dt, ballOf(f, t));
        if (t < b.touches - 0.6) continue;
        const racket = bones[B.racket]!.matrixWorld;
        const parts = [new THREE.Vector3().setFromMatrixPosition(bones[B.head]!.matrixWorld), ...[1, 1.35, 1.7].map((k) => new THREE.Vector3(0, dims.sweet * k, 0).applyMatrix4(racket))];
        for (const [k, part] of parts.entries()) {
          const deep = Math.max(Math.abs(part.z) - HALF_LENGTH, Math.abs(part.z) > GATE ? Math.abs(part.x) - HALF_WIDTH : -1, part.y < netHeight(part.x) ? -part.z * end : -1);
          // In three whole matches 2 to 5 of 130 pickups are deeper than 4 centimetres, and 8 at the most.
          expect(deep, `part ${k} of seat ${b.seat}, ${(t - b.touches).toFixed(2)} s after they touch the ball at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeLessThan(0.06);
        }
      }
    }
    expect(Math.min(n.wall, n.net)).toBeGreaterThan(5);
  });

  test('it does not hold up the match', () => {
    let [more, n] = [0, 0];
    for (const m of matches) m.slice(0, -1).forEach((f, i) => {
      const { bring, walk } = pauseAfter(f)!;
      if (!f.next || f.next.change) return;
      const g = m[i + 1]!;
      const t = closes(f, LINGER);
      const now = SEATS.map((seat) => walk.at(seat, t, { x: 0, z: 0, vx: 0, vz: 0 }));
      if (now.some((p) => isOutside(p.x))) return;
      const places = f.next.places.map((p) => toScene(p.x, p.y));
      const needs = (b: Bring | null): number => {
        const pause = pauseTo(places, now, g, 1, b);
        return Math.max(1.4, troupe.needs(g, pause.walk, pause.bring));
      };
      more += needs(bring && shifted(bring, -t)) - needs(null);
      n++;
    });
    expect(more / n).toBeLessThan(0.95);
  });
});
