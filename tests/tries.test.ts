/** Balls that somebody only just doesn't get: they throw themselves at those, jump for them, or tap the net when a smash is too good, and do nothing for all others. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, ballOn, newFilm, place, shoot, tryOf, type Film } from '../src/match/film.ts';
import { tryFor, type Passing, type Try } from '../src/match/tries.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { Kind } from '../src/sim/contact.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, netHeight, teamOf } from '../src/sim/court.ts';
import { NOW } from '../src/sim/craft.ts';
import { STRETCH, isOutside } from '../src/sim/movement.ts';
import { End } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { pauseAfter } from '../src/view/between.ts';
import { B } from '../src/view/figure.ts';
import { giveAt } from '../src/view/netting.ts';
import { headOutline } from '../src/view/racket.ts';
import { Troupe, passing, perform, tapOf } from '../src/view/troupe.ts';
import './on-disk.ts';

const LEVELS = [0, 1, 4, 7] as const;
const POINTS = 260;

function point(seed: number, rating: number): Film {
  const p = (k: number) => makePlayer({ id: `t${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, NOW);
  const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
  r.history = [];
  const film = newFilm(r);
  while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
  return film;
}

interface Tried { film: Film; i: number; seat: number; at: number; it: Try; last: boolean }
const others = (seat: number): readonly number[] => (seat < 2 ? [2, 3] : [0, 1]);
const reels = new Map(LEVELS.map((level) => [level, Array.from({ length: POINTS }, (_, k) => point(k + 1, level))]));
const tried = new Map<number, Tried[]>(LEVELS.map((level) => [level, reels.get(level)!.flatMap((film) => film.strokes.flatMap((s, i) => others(s.hitter).flatMap((seat): Tried[] => {
  const it = tryOf(film, i, seat);
  return it ? [{ film, i, seat, at: s.at + it.u, it, last: i === film.strokes.length - 1 }] : [];
})))]));
const all = [...tried.values()].flat();
const spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** The same one in a match: there is a next point, so they walk to where they start it. */
const goesOn = (film: Film): Film => ({ ...film, next: { places: [[-2.5, -7], [2.5, -7], [2.5, 7], [-2.5, 7]].map(([x, y]) => ({ x: x!, y: y! })), server: 0, change: false } });
/** The fence threw it off, and nobody was there in time. */
const diesOffFence = (film: Film, i: number): boolean => i === film.strokes.length - 1 && film.strokes[i]!.path.marks.some((m) => m.strays !== undefined);
const share = (level: number, which: (t: Tried) => boolean): number => (100 * tried.get(level)!.filter(which).length) / POINTS;

/** A smash that flew home or out past somebody at the back: too fast or too low to get a racket in front of it, and it isn't coming back off the glass for them. */
const tooGood = ({ film, i, seat, at }: Tried): boolean => {
  const { path, end } = film.strokes[i]!;
  return i === film.strokes.length - 1 && path.smashed === true && (end === End.CameBack || path.out !== null) && Math.abs(place(film, seat, at, { ...spot }).y) > 5;
};

describe('a ball that somebody only just does not get', () => {
  test('makes them reach for it at every level, a few times in every game', () => {
    for (const level of LEVELS) {
      expect(share(level, (t) => t.it.how === 'reach'), `level ${level}`).toBeGreaterThan(8);
      expect(share(level, (t) => t.it.how === 'reach'), `level ${level}`).toBeLessThan(45);
    }
  });

  test('is out of reach, but not by more than an arm, and nobody hits it', () => {
    for (const t of all) {
      const { film, i, seat, at, it, last } = t;
      if (it.how === 'tap') continue;
      // Within reach is only a ball that dropped dead off the fence before they were there, or a smash that was too good.
      if (it.short === 0) expect(diesOffFence(film, i) || tooGood(t), `stroke ${i}`).toBe(true);
      expect(it.short).toBeLessThan(0.7);
      if (it.home) continue;
      place(film, seat, at, spot);
      const [, x, y] = ballOn(film.strokes[i]!.path, it.u);
      expect(Math.hypot(x - spot.x, y - spot.y)).toBeLessThan(STRETCH + 0.7);
      if (!last) expect(film.strokes[i + 1]!.hitter).toBe(seat ^ 1);
    }
  });

  test('is also one that drops dead off the side fence in front of whoever ran to it: they don\'t stand and look', () => {
    const fence = all.filter((t) => t.last && t.it.how === 'reach' && diesOffFence(t.film, t.i));
    expect((100 * fence.length) / all.length).toBeGreaterThan(1);
    expect(fence.length).toBeGreaterThan(5);
    // Not at one that is already at their feet.
    for (const { film, seat, at, it } of fence) {
      place(film, seat, at, spot);
      expect(Math.hypot(it.ball.x - spot.x, it.ball.y - spot.y)).toBeGreaterThan(STRETCH - 0.8);
    }
  });

  test('is the only one that they do something for: nothing happens for a ball that is further away', () => {
    let [far, hands] = [0, 0];
    for (const film of [...reels.values()].flat()) {
      film.strokes.forEach((s, i) => {
        if (film.strokes[i + 1]?.shot === 'serve') return;
        const end = (film.strokes[i + 1]?.at ?? s.at + s.path.dead) - s.at;
        for (const seat of others(s.hitter)) {
          let near = Infinity;
          for (let u = 0; u <= end; u += 0.02) {
            const [, x, y] = ballOn(s.path, u);
            place(film, seat, s.at + u, spot);
            near = Math.min(near, Math.hypot(x - spot.x, y - spot.y));
          }
          if (near < STRETCH + 0.8) continue;
          far++;
          expect(tryOf(film, i, seat)).toBeNull();
          let hand = 0;
          for (let u = 0.1; u < end; u += 0.1) {
            place(film, seat, s.at + u, spot);
            hand = Math.max(hand, passing(film, seat, s.at + u, { x: spot.x, z: -spot.y })?.much ?? 0);
          }
          // Whoever runs away from where it comes by may have begun to put a hand out.
          if (hand > 0.1) hands++;
        }
      });
    }
    expect(far).toBeGreaterThan(500);
    expect(hands / far).toBeLessThan(0.02);
  });

  test('ends their run when the point is lost, and the point ends when it did', () => {
    let stopped = 0;
    for (const { film, seat, at, it, last } of all) {
      if (!last || it.how !== 'reach') continue;
      place(film, seat, at, spot);
      const { x, y } = spot;
      place(film, seat, at + 1.5, spot);
      // Hardly anybody over 0.7, and one of 300 who came at full speed nearly a metre.
      expect(Math.hypot(spot.x - x, spot.y - y)).toBeLessThan(1.05);
      const s = film.strokes.at(-1)!;
      expect(film.over!.at).toBeCloseTo(s.at + s.path.dead, 5);
      stopped++;
    }
    expect(stopped).toBeGreaterThan(50);
  });
});

describe('a smash that flies home over whoever ran in for it', () => {
  const home = (level: number): Tried[] => tried.get(level)!.filter((t) => t.it.home);

  test('makes them jump when it is just too high, and tap the net at level 0 when it is far too high', () => {
    const best = home(0);
    expect(best.filter((t) => t.it.how === 'jump').length).toBeGreaterThan(2);
    expect(best.filter((t) => t.it.how === 'tap').length).toBeGreaterThan(2);
    const highest = Math.max(...best.filter((t) => t.it.how === 'jump').map((t) => t.it.short));
    for (const t of best) if (t.it.how === 'tap') expect(t.it.short).toBeGreaterThan(highest);
  });

  test('is never answered with a tap at any other level', () => {
    for (const level of LEVELS) if (level > 0) expect(home(level).filter((t) => t.it.how === 'tap')).toEqual([]);
    expect(home(1).length).toBeGreaterThan(2);
  });

  /** How long before or after the tap the ball flies over them: below 0 they tap first. */
  const passes = ({ film, i, seat, it }: Tried): number => {
    const s = film.strokes[i]!;
    const dir = facing(teamOf(s.hitter));
    let u = s.path.marks.find((m) => m.on === 'glass' || m.on === 'mesh')!.t;
    for (; u < s.path.dead; u += 0.01) {
      place(film, seat, s.at + u, spot);
      if (ballOn(s.path, u)[2] * dir < spot.y * dir) break;
    }
    return it.u - u;
  };

  test('is already past them when they tap the net, or nearly when everybody can see that it is far too high, and only one of the two does it', () => {
    const late: [short: number, by: number][] = [];
    for (const t of home(0)) {
      const { film, i, seat, it } = t;
      expect(tryOf(film, i, seat ^ 1)?.home ?? false).toBe(false);
      if (it.how !== 'tap') continue;
      const s = film.strokes[i]!;
      const by = passes(t);
      late.push([it.short, by]);
      expect(by).toBeGreaterThan(-0.4);
      expect(by).toBeLessThan(0.55);
      // Nobody gives up a ball that still has to come off the glass, or while they run.
      expect(it.u).toBeGreaterThan(s.path.marks.find((m) => m.on === 'glass' || m.on === 'mesh')!.t + 0.5);
      // They stand there by then, and didn't only stop for a moment to turn around.
      for (let before = 0; before < 0.5; before += 0.02) {
        place(film, seat, s.at + it.u - before, spot);
        expect(Math.hypot(spot.vx, spot.vy)).toBeLessThan(1.3);
      }
      expect(it.at.y).toBe(0);
    }
    const some = (which: (short: number) => boolean): number[] => late.filter(([short]) => which(short)).map(([, by]) => by);
    const [close, far] = [some((short) => short < 0.9), some((short) => short > 1.3)];
    expect(Math.min(...close)).toBeGreaterThan(0);
    expect(far.filter((by) => by < 0).length / far.length).toBeGreaterThan(0.6);
  });

  test('gets no tap from whoever only stops for a moment to turn around and run on', () => {
    /** It flies home far too high over somebody at the net, who runs as long as `runs` says so. */
    const passes = (runs: (u: number) => boolean): Passing => ({
      ball: (u) => [u, 1, 6 * (1.2 - u), 5], me: (u) => ({ x: 0, y: 1.2, vx: runs(u) ? 4 : 0, vy: 0, out: false }) as ReturnType<Passing['me']>,
      from: 0, until: 1.2, bounce: 2, knows: 0, last: true, flies: false, drops: false, home: 1.2, green: 0, leap: 0, masters: true,
    });
    const stands = tryFor(passes(() => false))!;
    expect(stands.how).toBe('tap');
    // Whoever gets there later does it later.
    expect(tryFor(passes((u) => u < 0.5))!.u).toBeGreaterThan(stands.u + 0.15);
    const [from, to] = [stands.u - 0.65, stands.u - 0.45];
    expect(tryFor(passes((u) => u < from || u > to))).toBe(null);
  });
});

describe('in the picture', () => {
  const troupe = new Troupe();
  const looks = ['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2));
  const actors = (left: boolean): void => troupe.cast(looks, [left, left, left, left], () => ({ group: new THREE.Group(), leave: () => {} }));
  /** Goes through the moments around a try as the screen does. */
  function watch({ film, seat, at }: Tried, left: boolean, each: (u: number, racket: THREE.Vector3, ball: THREE.Vector3, low: number, hips: number, tip: THREE.Vector3) => void, until = 0.9, from = 1.2): void {
    film.left = [left, left, left, left];
    for (let t = Math.max(0, at - from); t < at + until; t += 1 / 60) {
      const [, x, y, z] = ballAt(film, t);
      troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
      const { figure: { bones, dims } } = troupe.actors[seat]!;
      const foot = (k: number): number => bones[k]!.matrixWorld.elements[13]!;
      each(t - at, new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld), new THREE.Vector3(x, z, -y), Math.min(foot(B.footL), foot(B.footR)),
        foot(B.pelvis), new THREE.Vector3(0, dims.sweet * 1.45, 0).applyMatrix4(bones[B.racket]!.matrixWorld));
    }
  }
  const some = (how: Try['how'], most: number): Tried[] => LEVELS.flatMap((level) => tried.get(level)!.filter((t) => t.it.how === how).slice(0, most));

  test.each([false, true])('the racket goes to the ball, but never through it (left-handed: %s)', (left) => {
    actors(left);
    const ends: number[] = [];
    for (const t of some('reach', 9)) {
      let [least, then] = [Infinity, 0];
      watch(t, left, (u, racket, ball) => {
        if (Math.abs(u) < 0.6) least = Math.min(least, racket.distanceTo(ball));
        if (Math.abs(u) < 1 / 100) then = racket.distanceTo(new THREE.Vector3(t.it.at.x, t.it.at.z, -t.it.at.y));
      });
      expect(least).toBeGreaterThan(0.13);
      // Usually it is right there. In 400 tries the furthest was 0.38.
      expect(then).toBeLessThan(0.42);
      ends.push(least);
    }
    // Most of them miss it by a racket or so.
    expect(ends.filter((far) => far < 0.65).length / ends.length).toBeGreaterThan(0.8);
  });

  test.each([false, true])('nobody falls into a reach like a stone, or puts the racket through a wall (left-handed: %s)', (left) => {
    actors(left);
    const through: number[] = [];
    for (const t of some('reach', 14)) {
      const hips: number[] = [];
      const lands = t.film.strokes.some((s) => s.hitter === t.seat && s.contact.kind === Kind.Leap && s.at < t.at && s.at > t.at - 1);
      let out = 0;
      watch(t, left, (u, _racket, _ball, _low, hip, tip) => {
        hips.push(hip);
        const from = hips.at(-7);
        // The hardest strokes of the game go down 19 centimetres in that time, 0.1 seconds. Somebody who comes down from a jump for the ball before it goes faster.
        if (!lands && u > -0.45 && u < 0.15 && from !== undefined) expect(from - hip).toBeLessThan(0.28);
        if (Math.abs(u) < 0.6 && !isOutside(tip.x - Math.sign(tip.x) * 0.5)) out = Math.max(out, Math.abs(tip.x) - HALF_WIDTH, Math.abs(tip.z) - HALF_LENGTH);
      });
      through.push(out);
    }
    expect(through.filter((far) => far > 0.05).length / through.length).toBeLessThan(0.05);
  });

  test('the shoulders turn along with a ball that goes past behind somebody, and are not on the other side at once', () => {
    actors(false);
    const { figure, puppet, cue } = troupe.actors[0]!;
    const twists: number[] = [];
    for (let i = 0; i < 90; i++) {
      // From one side to the other, half a metre behind them.
      const at = { x: 1.2 - Math.max(0, i - 40) * 0.25, y: 1, z: -0.5 };
      perform(figure, puppet, cue, { x: 0, z: 0, ball: { x: 0, y: 1, z: 8 }, them: { x: 0, z: 8 }, front: Math.PI, relaxed: false, grab: { at, much: 1 } }, i / 60, 1 / 60, i === 0);
      const [hips, chest] = [B.pelvis, B.chest].map((b) => new THREE.Vector3().setFromMatrixColumn(figure.bones[b]!.matrixWorld, 0)) as [THREE.Vector3, THREE.Vector3];
      twists.push(Math.atan2(hips.x * chest.z - hips.z * chest.x, hips.x * chest.x + hips.z * chest.z));
    }
    const turns = twists.slice(31).map((b, n) => Math.abs(b - twists[n + 30]!));
    expect(Math.abs(twists.at(-1)! - twists[40]!)).toBeGreaterThan(0.4);
    // In one picture. It was 0.27 before.
    expect(Math.max(...turns)).toBeLessThan(0.15);
  });

  test('whoever jumps for a smash is off the floor when it flies over them, but not higher than people jump', () => {
    actors(false);
    const jumps = some('jump', 40).filter((t) => t.it.home).slice(0, 10);
    expect(jumps.length).toBeGreaterThan(4);
    for (const t of jumps) {
      let [high, standing] = [0, Infinity];
      let top = 0;
      watch(t, false, (u, racket, _ball, low) => {
        standing = Math.min(standing, low);
        if (Math.abs(u) > 0.02) return;
        high = Math.max(high, low);
        top = Math.max(top, racket.y);
      });
      // A foot that hangs down is a bit higher than one that stands.
      expect(high - standing).toBeGreaterThan(0.25);
      expect(high - standing).toBeLessThan(0.8);
      expect(top).toBeGreaterThan(2.3);
    }
  });

  test.each([false, true])('whoever taps the net has the racket in it once, under the tape, and the net gives for it (left-handed: %s)', (left) => {
    actors(left);
    const taps = some('tap', 8);
    expect(taps.length).toBeGreaterThan(2);
    let twice = 0;
    const head = headOutline('control', 16).map(([x, y]) => [x * 1.1, y * 1.1] as const);
    for (const t of taps) {
      t.film.left = [left, left, left, left];
      let tap = tapOf(t.film)!;
      expect(tap.seat).toBe(t.seat);
      expect(tap.t).toBeCloseTo(t.at, 5);
      const side = t.seat < 2 ? 1 : -1;
      let [touches, was, long] = [0, false, 0];
      watch(t, left, (u) => {
        const { matrixWorld } = troupe.actors[t.seat]!.figure.bones[B.racket]!;
        tap = troupe.tapped(t.film)!;
        const dent = u >= 0 ? { x: tap.at.x, y: tap.at.y, speed: 8, side, age: u } : null;
        let [near, top] = [Infinity, -Infinity];
        for (const [x, y] of head) {
          for (const thick of [-0.021, 0.021]) {
            const p = new THREE.Vector3(x, y, thick).applyMatrix4(matrixWorld);
            top = Math.max(top, p.y - netHeight(p.x));
            if (p.y < netHeight(p.x) + 0.03) near = Math.min(near, (p.z - giveAt(dent, p.x, p.y)) * side);
          }
        }
        // Never through it, and in it with all of the head under the tape.
        // Over 200 taps 2 centimetres at the most, and 4 for one in a hundred beside a post.
        expect(near).toBeGreaterThan(-0.05);
        if (near < 0.02 && Math.abs(u) < 0.1) expect(top).toBeLessThan(-0.04);
        if (near < 0.02 && !was) touches++;
        if (near < 0.05) long += 1 / 60;
        was = near < 0.02 || (was && near < 0.08);
      }, 0.9, 2);
      expect(touches).toBeGreaterThan(0);
      expect(touches).toBeLessThan(3);
      if (touches > 1) twice++;
      // A tap and not a jab: it stays in there for a moment.
      expect(long).toBeGreaterThan(0.1);
    }
    // One in fifty comes off it a bit and touches it once more.
    expect(twice).toBeLessThan(2);
  });

  test.each([false, true])('nobody faces the net for that: they stand upright beside it, one turned further than the other (left-handed: %s)', (left) => {
    actors(left);
    const [turns, tall]: [number[], number[]] = [[], []];
    for (const t of some('tap', 12)) {
      watch(t, left, (u, _racket, _ball, _low, hips) => {
        if (Math.abs(u) > 1 / 110) return;
        const { puppet, figure } = troupe.actors[t.seat]!;
        turns.push(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(puppet.turn), Math.cos(puppet.turn))));
        tall.push(hips / figure.dims.hipY);
      }, 0.1, 2);
    }
    const far = turns.map(Math.abs);
    expect(Math.min(...far)).toBeGreaterThan(40);
    expect(Math.max(...far)).toBeLessThan(115);
    expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(15);
    // To the side where they looked back at the ball.
    expect(turns.some((by) => by > 0) && turns.some((by) => by < 0)).toBe(true);
    // Until 1 January they sat down for it, with their feet wide. Only whoever gets there at the last moment is still in the middle of a step.
    expect(tall.filter((much) => much > 0.92).length / tall.length).toBeGreaterThan(0.7);
    expect(Math.min(...tall)).toBeGreaterThan(0.85);
  });

  test('and the body lets go of it without a jolt', () => {
    actors(false);
    for (const t of some('tap', 8)) {
      const [now, was] = [new THREE.Quaternion(), new THREE.Quaternion()];
      let [most, n, turned] = [0, 0, 0];
      watch({ ...t, film: goesOn(t.film) }, false, (u) => {
        if (u < 0) return;
        now.setFromRotationMatrix(troupe.actors[t.seat]!.figure.bones[B.chest]!.matrixWorld);
        const by = now.angleTo(was);
        if (n++ > 1) most = Math.max(most, Math.abs(by - turned));
        turned = by;
        was.copy(now);
      }, 1.3, 2);
      // In degrees from one picture to the next: it was 5 to 12 when the end of it was cut off.
      expect(THREE.MathUtils.radToDeg(most)).toBeLessThan(2);
    }
  });

  test('and then they walk back at once, without waiting until the ball is dead', () => {
    for (const { film, seat, at } of tried.get(0)!.filter((t) => t.it.how === 'tap')) {
      const { walk } = pauseAfter(goesOn(film))!;
      expect(walk.begins(seat) - at).toBeLessThan(0.15);
      expect(walk.begins(seat)).toBeLessThan(walk.begins(seat ^ 1) - 0.4);
      const now = { x: 0, z: 0, vx: 0, vz: 0 };
      const far = (t: number): number => Math.abs(walk.at(seat, t, now).z);
      expect(far(film.over!.at + 0.9)).toBeGreaterThan(far(at) + 0.4);
    }
  });
});
