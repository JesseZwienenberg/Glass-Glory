/** What the four on court do with their legs, bodies and eyes while the ball is on its way. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, finishOf, place, standsAgain, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { teamOf } from '../src/sim/court.ts';
import { B } from '../src/view/figure.ts';
import { fiveOf } from '../src/view/five.ts';
import { baseYaw, wrap } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

function films(seed: number): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setupFor(seed), 0));
  for (;;) {
    out.push(...s.skip().map((p) => p.film));
    if (s.over) return out;
    s.begin();
    while (stepOn(s));
    out.push(s.film!);
    s.finish();
  }
}
const reel = [1, 2].flatMap(films);

describe('a ball that is going out', () => {
  const outs = [...reel, ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap(films)].filter((f) => ['long', 'wide'].includes(finishOf(f)));

  test('is over when it is seen to be out, and not when it is hit', () => {
    expect(outs.length).toBeGreaterThan(10);
    for (const f of outs) {
      const s = f.strokes.at(-1)!;
      expect(f.over!.at).toBeCloseTo(s.at + s.path.dead, 5);
      expect(teamOf(f.over!.chaser)).not.toBe(teamOf(s.hitter));
    }
  });

  test('is chased until then, and nobody goes on running for it after that', () => {
    let ran = 0;
    for (const f of outs) {
      const { chaser, at } = f.over!;
      const where = (t: number): { x: number; y: number; vx: number; vy: number } => place(f, chaser, t, { x: 0, y: 0, vx: 0, vy: 0 });
      const { x, y } = where(f.strokes.at(-1)!.at);
      const end = where(at);
      ran += Math.hypot(end.x - x, end.y - y);
      const still = where(at + 1.2);
      expect(Math.hypot(still.vx, still.vy)).toBeLessThan(0.3);
    }
    // 1.64 in 24 matches, and from 1.2 to 2.1 in a single one.
    expect(ran / outs.length).toBeGreaterThan(1.4);
  });
});

describe('a body on court', () => {
  const troupe = new Troupe();
  // Clothes have a test of their own, and without them this one is a good deal faster: it once took longer than GitHub gives it, and nothing was published.
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));

  const shown = reel.filter((_, i) => i % 3 === 0);

  /** Points of good players, who begin with a stroke long before the ball is there. */
  const good = reel.filter((_, i) => i % 4 === 0).map((f): Film => ({ ...f, green: [0, 0, 0, 0] }));

  type Look = (seat: number, t: number, f: Film, ball: { x: number; y: number; z: number }) => void;
  /** Goes through some of the films as the screen does, until so many seconds after the point. */
  function watch(each: Look, longer: number, some: readonly Film[]): void {
    const dt = 1 / 60;
    for (const f of some) {
      for (let t = f.strokes[0]!.at - 1; t < f.over!.at + longer; t += dt) {
        const [, x, y, z] = ballAt(f, t);
        const b = { x, y: z, z: -y };
        troupe.update(f, t, dt, b);
        for (let seat = 0; seat < 4; seat++) each(seat, t, f, b);
      }
    }
  }
  /**
   * Films that are shown once, for every test that has something to look at in them: moving four bodies takes by far the most time. `see` is a test: `look` gets
   * every moment, until `longer` seconds after the point, and `check` says afterwards what it has to have seen.
   */
  function showing(some: readonly Film[], longest = 0): (name: string, look: Look, check: () => void, longer?: number) => void {
    const all: { look: Look; longer: number; wrong?: unknown }[] = [];
    let done = false;
    const show = (): void => {
      if (done) return;
      done = true;
      watch((seat, t, f, ball) => {
        for (const one of all) {
          if (one.wrong || t >= f.over!.at + one.longer) continue;
          // What one of them finds wrong is a fault of that test only.
          try {
            one.look(seat, t, f, ball);
          } catch (wrong) {
            one.wrong = wrong;
          }
        }
      }, longest, some);
    };
    return (name, look, check, longer = 0) => {
      const one: (typeof all)[number] = { look, longer };
      all.push(one);
      test(name, () => {
        show();
        if (one.wrong) throw one.wrong;
        check();
      });
    };
  }
  const see = showing(shown, 2.4);
  const seeGood = showing(good);
  const share = (list: readonly boolean[]): number => list.filter(Boolean).length / list.length;

  {
    const over: boolean[] = [];
    see('looks over at the other pair while its partner serves', (seat, t, f) => {
      const { hitter, at } = f.strokes[0]!;
      if (seat !== (hitter ^ 1) || t > at + 0.1) return;
      const { turn, gaze } = troupe.actors[seat]!.puppet;
      over.push(Math.abs(turn) < 0.6 && Math.abs(turn + gaze) < 0.8);
    }, () => {
      expect(over.length).toBeGreaterThan(500);
      expect(share(over)).toBe(1);
    });
  }

  // All films count here. It is one test for every third of them, because together they take too long on a slow machine.
  for (const [third, seeThird] of [see, showing(reel.filter((_, i) => i % 3 === 1)), showing(reel.filter((_, i) => i % 3 === 2))].entries()) {
    const seen: boolean[] = [];
    const around: boolean[] = [];
    // How long each of them has been waiting for this ball.
    const since = [0, 0, 0, 0];
    seeThird(`turns to a ball that it may hit, all the way around when that goes by to the glass (${third + 1} of 3)`, (seat, t, f, ball) => {
      const { cue, puppet } = troupe.actors[seat]!;
      if (!cue.keen) since[seat] = t;
      const dx = ball.x - cue.x;
      const dz = ball.z - cue.z;
      if (t - since[seat]! < 0.3 || Math.hypot(dx, dz) < 1.5 || f.strokes.some((s) => s.hitter === seat && t > s.at - 0.75 && t < s.at + 0.6)) return;
      const to = Math.atan2(dx, dz) - baseYaw(seat);
      seen.push(Math.abs(wrap(to - puppet.turn - puppet.gaze)) < 0.6);
      // The ball is on the side of their own glass.
      if (Math.abs(wrap(to)) > 2.2) around.push(Math.abs(wrap(to - puppet.turn)) < 1.6);
    }, () => {
      expect(share(seen)).toBeGreaterThan(0.95);
      expect(around.length).toBeGreaterThan(100);
      expect(share(around)).toBeGreaterThan(0.85);
    });
  }

  {
    const off: number[] = [];
    const face = new THREE.Vector3();
    seeGood('keeps its face to a ball that comes back from its own glass, until just before the hit', (seat, t, f, ball) => {
      const { cue, figure } = troupe.actors[seat]!;
      const s = f.strokes.find((x) => x.hitter === seat && x.at > t);
      if (!s || s.at - t > 0.9 || s.at - t < 0.15 || s.contact.walls < 1) return;
      const [dx, dz] = [ball.x - cue.x, ball.z - cue.z];
      const to = Math.atan2(dx, dz);
      // Only while it is behind them.
      if (Math.abs(wrap(to - baseYaw(seat))) < 1.75 || Math.hypot(dx, dz) < 0.6) return;
      face.set(0, 0, 1).transformDirection(figure.bones[B.head]!.matrixWorld);
      off.push(Math.abs(wrap(to - Math.atan2(face.x, face.z))));
    }, () => {
      expect(off.length).toBeGreaterThan(300);
      expect(share(off.map((x) => x < 1))).toBeGreaterThan(0.9);
    });
  }

  {
    const [low, high, elbow, hand, at] = [0, 0, 0, 0, 0].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const [trunk, near] = [new THREE.Line3(), new THREE.Vector3()];
    const inside: number[] = new Array(8).fill(0);
    let long = 0;
    seeGood('keeps the arms out of the belly while the shoulders turn after a ball', (seat) => {
      const { bones } = troupe.actors[seat]!.figure;
      const where = (bone: number, to: THREE.Vector3): THREE.Vector3 => to.setFromMatrixPosition(bones[bone]!.matrixWorld);
      trunk.set(where(B.pelvis, low).lerp(where(B.chest, high), 0.2), high);
      [[B.foreBR, B.handR], [B.foreBL, B.handL]].forEach(([from, to], i) => {
        where(from!, elbow);
        where(to!, hand);
        const deep = [0.2, 0.5, 0.9].some((k) => trunk.closestPointToPoint(at.lerpVectors(elbow, hand, k), true, near).distanceTo(at) < 0.1);
        inside[seat * 2 + i] = deep ? inside[seat * 2 + i]! + 1 : 0;
        // Longer than 0.15 seconds.
        if (inside[seat * 2 + i] === 10) long++;
      });
    }, () => {
      // It was 13 when only the shoulders turned.
      expect(long).toBeLessThan(9);
    });
  }

  {
    const open: boolean[] = [];
    let [taken, free] = [0, 0];
    const since = [0, 0, 0, 0];
    see('stays turned to the net for a ball that is for somebody else', (seat, t, f) => {
      const { cue, puppet } = troupe.actors[seat]!;
      if (cue.keen || f.strokes.some((s) => s.hitter === seat && t > s.at - 0.75 && t < s.at + 0.6)) since[seat] = t;
      else if (t - since[seat]! > 0.6) {
        free++;
        // Whoever sprints runs like a runner, and looks over the shoulder.
        if (Math.hypot(cue.vx, cue.vz) < 2) open.push(Math.abs(wrap(puppet.turn)) < 1.4);
      }
      if (cue.keen) taken++;
    }, () => {
      expect(share(open)).toBeGreaterThan(0.97);
      // Most of the time a ball is not for you.
      expect(taken / (taken + free)).toBeLessThan(0.5);
    });
  }

  {
    let tries = 0;
    let near = 0;
    see('tries for a ball that comes by, with the racket towards it', (seat, _t, _f, ball) => {
      const { cue, puppet } = troupe.actors[seat]!;
      if (puppet.stretch < 0.5) return;
      tries++;
      if (Math.hypot(ball.x - cue.x, ball.z - cue.z) < 4) near++;
    }, () => {
      expect(tries).toBeGreaterThan(120);
      expect(near / tries).toBeGreaterThan(0.8);
    });
  }

  const placeOf = (seat: number, bone: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(troupe.actors[seat]!.figure.bones[bone]!.matrixWorld);

  {
    const before = new Map<string, { x: number; z: number; k: number; t: number }>();
    let stood = 0;
    let slid = 0;
    let stepped = 0;
    see('keeps a foot where it is until it makes a step, also in a run', (seat, t) => {
      const { puppet } = troupe.actors[seat]!;
      puppet.feet!.forEach((f, i) => {
        const key = `${seat}${i}`;
        const was = before.get(key);
        // The left foot of a left-hander is the right one in the mirror.
        const ball = placeOf(seat, (i === 0) === !puppet.left ? B.toeL : B.toeR);
        if (was && t > was.t && t - was.t < 0.02) {
          if (was.k < 0 && f.k < 0 && ball.y < 0.06) {
            stood++;
            if (Math.hypot(ball.x - was.x, ball.z - was.z) > 0.012) slid++;
          } else if (was.k < 0 && f.k >= 0) stepped++;
        }
        before.set(key, { x: ball.x, z: ball.z, k: f.k, t });
      });
    }, () => {
      expect(stepped).toBeGreaterThan(300);
      expect(slid / stood).toBeLessThan(0.03);
    }, 1);
  }

  {
    const last = new Map<number, { x: number; z: number; t: number; f: Film }[]>();
    const pushes: number[] = [];
    see('has weight: it sets off and brakes no harder than legs can push', (seat, t, f) => {
      const { x, z } = troupe.actors[seat]!.cue;
      const all = (last.get(seat) ?? []).filter((p) => p.f === f && t - p.t < 0.21);
      all.push({ x, z, t, f });
      last.set(seat, all);
      if (all.length < 13) return;
      const [a, b, c] = [all.at(-13)!, all.at(-7)!, all.at(-1)!];
      pushes.push(Math.hypot(a.x - 2 * b.x + c.x, a.z - 2 * b.z + c.z) / 0.01);
    }, () => {
      pushes.sort((a, b) => a - b);
      // A sprinter reaches about 10 metres per second per second. A last lunge is a little more.
      expect(pushes[Math.floor(pushes.length * 0.97)]).toBeLessThan(11);
      expect(pushes[Math.floor(pushes.length * 0.999)]).toBeLessThan(25);
    });
  }

  {
    let [ran, flew, high] = [0, 0, 0];
    see('runs with both feet off the floor for a moment, and with the heels up behind it', (seat) => {
      const { puppet, cue } = troupe.actors[seat]!;
      const v = Math.hypot(cue.vx, cue.vz);
      if (v < 3 || !(puppet.running || puppet.flowing === 1)) return;
      ran++;
      if (puppet.feet!.every((f) => f.k >= 0)) flew++;
      high = Math.max(high, placeOf(seat, B.footL).y, placeOf(seat, B.footR).y);
    }, () => {
      expect(ran).toBeGreaterThan(300);
      expect(flew / ran).toBeGreaterThan(0.12);
      expect(flew / ran).toBeLessThan(0.6);
      expect(high).toBeGreaterThan(0.3);
    });
  }

  {
    const at = (seat: number, bone: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(troupe.actors[seat]!.figure.bones[bone]!.matrixWorld);
    const was = new Map<string, { t: number; knee: THREE.Vector3; ankle: THREE.Vector3 }>();
    const [along, runs, crossed]: [boolean[], boolean[], boolean[]] = [[], [], []];
    let lowest = 1;
    const speeds: number[] = [];
    see('has legs that go like legs: to where it runs, not across each other, never near the floor, and without jumps', (seat, t, f) => {
      const { cue, figure: { bones, dims }, puppet } = troupe.actors[seat]!;
      const v = Math.hypot(cue.vx, cue.vz);
      // Somebody in a dive has other things to do with them: see `thrown.test.ts`.
      if (standsAgain(f, seat, t + 0.5) > t) return;
      lowest = Math.min(lowest, (at(seat, B.thighL).y + at(seat, B.thighR).y) / 2 / dims.hipY);
      const left = new THREE.Vector3().setFromMatrixColumn(bones[B.pelvis]!.matrixWorld, 0).setY(0).normalize();
      const way = Math.atan2(cue.vx, cue.vz);
      if (v > 2.5) for (const f of puppet.feet!) along.push(Math.abs(wrap(f.yaw - way)) < 1);
      if (v > 3.5) runs.push(Math.abs(wrap(Math.atan2(-left.z, left.x) - way)) < 1);
      // How far the right foot is on the left side of the other one, seen from the hips.
      if (v > 0.8) crossed.push(at(seat, B.footR).sub(at(seat, B.footL)).dot(left) > 0.15 * dims.s);
      for (const [side, shin, foot] of [['L', B.shinL, B.footL], ['R', B.shinR, B.footR]] as const) {
        const now = { t, knee: at(seat, shin), ankle: at(seat, foot) };
        const old = was.get(seat + side);
        if (old && t > old.t && t - old.t < 0.02) speeds.push(Math.max(now.knee.distanceTo(old.knee), now.ankle.distanceTo(old.ankle)) / (t - old.t));
        was.set(seat + side, now);
      }
    }, () => {
      expect(lowest).toBeGreaterThan(0.5);
      // A foot that came down while they were still turning stays as it is until its next step.
      expect(share(along)).toBeGreaterThan(0.7);
      expect(share(runs)).toBeGreaterThan(0.85);
      // Somebody who turns around in a run puts one leg in front of the other, once.
      expect(share(crossed)).toBeLessThan(0.065);
      // The foot of a sprinter goes nearly three times as fast as the sprinter. Once in many thousands of pictures one goes a little faster.
      speeds.sort((a, b) => b - a);
      expect(speeds[Math.floor(speeds.length / 10_000)]).toBeLessThan(21);
      // The fastest of 2.5 million is the last bit of a step at a ball that is dug up from 14 cm: 27.3.
      expect(speeds[0]).toBeLessThan(28);
    });
  }

  {
    const off: number[] = [];
    const last = new Map<number, { hand: THREE.Vector3; t: number; f: Film }>();
    let fastest = 0;
    see('has the ball in the middle of the racket when it is hit, and never moves faster than an arm can', (seat, t, f, ball) => {
      const hand = placeOf(seat, B.racket);
      const was = last.get(seat);
      if (was && was.f === f && t > was.t) fastest = Math.max(fastest, hand.distanceTo(was.hand) / (t - was.t));
      last.set(seat, { hand, t, f });
      const s = f.strokes.find((x) => x.hitter === seat && Math.abs(x.at - t) < 1 / 120);
      if (!s || s.trick) return;
      const { figure: { bones, dims } } = troupe.actors[seat]!;
      off.push(new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld).distanceTo(new THREE.Vector3(ball.x, ball.y, ball.z)));
    }, () => {
      off.sort((a, b) => a - b);
      expect(off.length).toBeGreaterThan(60);
      expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(0.02);
      expect(off.at(-1)).toBeLessThan(0.2);
      expect(fastest).toBeLessThan(28);
    });
  }

  {
    /** The palm of the hand without a racket. */
    const palm = (seat: number): THREE.Vector3 => {
      const { figure: { bones, dims }, puppet } = troupe.actors[seat]!;
      return new THREE.Vector3(0, -dims.palm, 0).applyMatrix4(bones[puppet.left ? B.handR : B.handL]!.matrixWorld);
    };
    let met = 0;
    const apart: number[] = [];
    const looks: boolean[] = [];
    see('walks to its partner after a point they win, and gives a high five with both feet on the floor', (seat, t, f) => {
      const { over } = f;
      const { cue, figure } = troupe.actors[seat]!;
      if (t < over!.at + 0.7 || seat % 2) return;
      const wins = over!.winner === teamOf(seat);
      const mate = troupe.actors[seat + 1]!;
      if (wins) {
        // Also not when the walk to the next point begins: 3.6 at the most, and 5 for somebody who goes to fetch the ball and has to step aside for it while it rolls on.
        expect(Math.hypot(cue.vx, cue.vz)).toBeLessThan(5.2);
        // Nobody jumps. On the toes of a jog the hips come up a little: 4 centimetres in nearly every film, and 9 in 1 of 330.
        const hips = new THREE.Vector3().setFromMatrixPosition(figure.bones[B.pelvis]!.matrixWorld).y;
        expect(hips).toBeLessThan(figure.dims.hipY + 0.1);
      }
      if (Math.abs(t - fiveOf(f)!.at) > 1 / 120) return;
      if (!wins) return void apart.push(Math.hypot(cue.x - mate.cue.x, cue.z - mate.cue.z));
      met++;
      expect(palm(seat).distanceTo(palm(seat + 1))).toBeLessThan(0.16);
      expect(palm(seat).y).toBeGreaterThan(teamOf(f.strokes.at(-1)!.hitter) === over!.winner ? 1.4 : 1.2);
      // They look at each other.
      for (const [a, b] of [[seat, seat + 1], [seat + 1, seat]] as const) {
        const [me, you] = [troupe.actors[a]!, troupe.actors[b]!.cue];
        const to = Math.atan2(you.x - me.cue.x, you.z - me.cue.z) - baseYaw(a);
        looks.push(Math.abs(wrap(to - me.puppet.turn)) < 0.7);
      }
    }, () => {
      // After a ball that was clearly out 4 in 100 have theirs before it is looked at here.
      const later = shown.filter((f) => fiveOf(f)!.at > f.over!.at + 0.72);
      expect(later.length).toBeGreaterThan(shown.length * 0.8);
      expect(met).toBeGreaterThan(later.length * 0.97);
      // Once in about 100 points one of them is still turned to a ball that flies out.
      expect(share(looks)).toBeGreaterThan(0.95);
      expect(apart.reduce((a, b) => a + b, 0) / apart.length).toBeGreaterThan(2);
    }, 2.4);
  }
});
