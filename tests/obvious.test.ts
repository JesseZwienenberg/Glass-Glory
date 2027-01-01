/** Points that are decided long before the ball is dead: whoever wins one is glad already, but only when anybody can see it. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, ballOn, newFilm, overFor, place, shoot, tryOf, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW } from '../src/sim/craft.ts';
import { STRETCH, isOutside } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { B, buildFigure } from '../src/view/figure.ts';
import { fiveOf } from '../src/view/five.ts';
import { Troupe, passing } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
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
const reels = new Map(LEVELS.map((level) => [level, Array.from({ length: POINTS }, (_, k) => point(k + 1, level))]));
const all = [...reels.values()].flat();
const early = all.filter((f) => f.over!.early !== undefined);
const theirs = (f: Film): boolean => teamOf(f.strokes.at(-1)!.hitter) === f.over!.winner;
const won = early.filter(theirs);
const out = early.filter((f) => !theirs(f));
/** Their ball bounced and then flew out of the court, over the side or through the gate. Without those that somebody had run out for before they were hit: see `venture.test.ts`. */
const leaves = all.filter((f) => theirs(f) && f.strokes.at(-1)!.path.out && !f.strokes.at(-1)!.after.some((b, k) => teamOf(k) !== f.over!.winner && (b.out || isOutside(b.tx))));
const spot = { x: 0, y: 0, vx: 0, vy: 0 };

/** Metres past the nearest line at which a ball would have come down that never got there. */
function past(f: Film): number {
  const { path } = f.strokes.at(-1)!;
  const [, x0, y0, z0] = [...ballOn(path, path.dead - 0.05)] as [number, number, number, number];
  const [, x, y, z] = [...ballOn(path, path.dead - 0.01)] as [number, number, number, number];
  const [vx, vy, vz] = [(x - x0) / 0.04, (y - y0) / 0.04, (z - z0) / 0.04];
  const falls = (vz + Math.sqrt(vz * vz + 19.6 * Math.max(0, z))) / 9.8;
  return Math.max(Math.abs(x + vx * falls) - HALF_WIDTH, Math.abs(y + vy * falls) - HALF_LENGTH);
}

/** Seconds in which one of the losers still runs to the gate after they have seen that the ball is out of the court. */
function runsOut(f: Film): number {
  const s = f.strokes.at(-1)!;
  const { winner, at } = f.over!;
  const side = Math.sign(s.path.out!.x);
  return Math.max(...[0, 1, 2, 3].filter((k) => teamOf(k) !== winner).map((seat) => {
    const far = (t: number): number => {
      const { x, y } = place(f, seat, t, spot);
      return Math.hypot(x - side * HALF_WIDTH, y + facing(teamOf(seat)) * 0.5);
    };
    let runs = 0;
    for (let t = s.at + s.path.out!.t + 0.3; t < at; t += 0.02) if (place(f, seat, t, spot).out || far(t) - far(t + 0.02) > 0.05) runs += 0.02;
    return runs;
  }));
}

describe('a point that is clearly over before the ball is dead', () => {
  test('is there now and then at every level, and never most of the time', () => {
    for (const level of LEVELS) {
      const share = reels.get(level)!.filter((f) => f.over!.early !== undefined).length / POINTS;
      expect(share, `level ${level}`).toBeGreaterThan(0.01);
      // Since `Rules.Kept` more points at the lowest levels end with a smash on a weak ball: 53 in 100 at level 0, and 41 before.
      expect(share, `level ${level}`).toBeLessThan(level < 2 ? 0.65 : 0.25);
    }
    expect(won.length).toBeGreaterThan(30);
    expect(out.length).toBeGreaterThan(15);
  });

  test('is not known at once, and only when that is worth it', () => {
    for (const f of early) {
      const { at, early: from } = f.over!;
      expect(from! - f.strokes.at(-1)!.at).toBeGreaterThan(0.34);
      expect(at - from!).toBeGreaterThan(0.24);
    }
  });

  test('is one with a ball that flies far out, never one that is close', () => {
    for (const f of out) {
      expect(f.over!.reason).toBe('out');
      expect(past(f)).toBeGreaterThan(1.9);
      // One that is nearly on the floor at the glass doesn't look out to anybody.
      const { path } = f.strokes.at(-1)!;
      expect(ballOn(path, path.dead - 0.02)[3]).toBeGreaterThan(0.95);
    }
    const close = all.filter((f) => f.over!.reason === 'out' && past(f) < 1.9);
    expect(close.length).toBeGreaterThan(50);
    for (const f of close) expect(f.over!.early).toBeUndefined();
  });

  test('or one with a smash that has bounced, and that neither of them gets anywhere near', () => {
    for (const f of won.filter((q) => !q.strokes.at(-1)!.path.out)) {
      const s = f.strokes.at(-1)!;
      expect(['smash', 'kick', 'vibora', 'rulo', 'bandeja', 'bajada', 'tapout']).toContain(s.shot);
      const { early: from, winner, at } = f.over!;
      expect(from! - s.at).toBeGreaterThan(s.path.marks.find((m) => m.on === 'turf')!.t - 1e-6);
      for (const seat of [0, 1, 2, 3].filter((k) => teamOf(k) !== winner)) {
        const { x, y } = place(f, seat, from!, spot);
        const [px, py] = [x, y];
        for (let t = from! + 0.03; t < at; t += 0.05) {
          const [, bx, by, bz] = ballOn(s.path, t - s.at);
          if (bz > 3.2 || by * facing(winner) < -0.4) continue;
          expect(Math.hypot(bx - px, by - py) - STRETCH - f.legs[seat]!.topSpeed * (t - from!)).toBeGreaterThan(1.7);
        }
        // Whoever still jumps for it has missed it by then.
        const it = tryOf(f, f.strokes.length - 1, seat);
        if (it && it.how !== 'tap') expect(s.at + it.u).toBeLessThan(from!);
      }
    }
  });

  test('or one with a ball that leaves the court while nobody goes after it, as soon as it is over the fence', () => {
    // A soft one that is on the floor right after it went through the gate is over before anybody can be glad early, or run.
    const time = (f: Film): number => f.over!.at - f.strokes.at(-1)!.at - f.strokes.at(-1)!.path.out!.t;
    const [letGo, chased] = [leaves.filter((f) => f.over!.early !== undefined), leaves.filter((f) => f.over!.early === undefined && time(f) > 0.5)];
    expect(letGo.length).toBeGreaterThan(10);
    expect(chased.length).toBeGreaterThan(8);
    for (const f of letGo) {
      const s = f.strokes.at(-1)!;
      // A bit later when somebody still reached for it on its way out.
      expect(fiveOf(f)!.glad).toBeLessThan(s.at + s.path.out!.t + 0.35);
      expect(f.over!.early).toBeGreaterThan(s.at + s.path.out!.t - 0.25);
      expect(runsOut(f)).toBeLessThan(0.1);
      for (const seat of [0, 1, 2, 3].filter((k) => teamOf(k) !== f.over!.winner)) {
        expect(place(f, seat, f.over!.at, spot).out ?? false).toBe(false);
        // With room for the racket before the glass beside them.
        expect(Math.abs(spot.x)).toBeLessThan(HALF_WIDTH - 0.75);
        // And nobody reaches through that glass for a ball that is over it.
        for (let t = s.at + s.path.out!.t; t < f.over!.at; t += 0.05) expect(passing(f, seat, t, { x: place(f, seat, t, spot).x, z: -spot.y })?.much ?? 0).toBeLessThan(0.02);
      }
    }
    // And nobody is glad while one of the others still runs out for it.
    // A drop shot that is dead as soon as it is out leaves no time for that.
    for (const f of chased.filter((q) => q.strokes.at(-1)!.path.dead - q.strokes.at(-1)!.path.out!.t > 0.2)) expect(runsOut(f)).toBeGreaterThan(0.07);
  });

  test('is only over for the pair that wins it', () => {
    for (const f of early) for (const seat of [0, 1, 2, 3]) expect(overFor(f, seat)).toBe(teamOf(seat) === f.over!.winner ? f.over!.early : f.over!.at);
  });

  test('has its high five after the ball is dead, but no later than when they had waited for that', () => {
    let sooner = 0;
    for (const f of early) {
      const five = fiveOf(f)!;
      const waits = fiveOf({ ...f, over: { ...f.over!, early: undefined } })!;
      expect(five.glad).toBeLessThan(f.over!.at);
      expect(five.at).toBeGreaterThan(f.over!.at + 0.15);
      expect(five.at).toBeLessThan(waits.at + 0.25);
      if (five.at < waits.at - 0.1) sooner++;
      expect(waits.fists).toEqual([0, 0]);
    }
    expect(sooner).toBeGreaterThan(10);
  });
});

describe('whoever is glad early', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
  const dt = 1 / 60;
  /** Plays a film from a moment before they know until after the high five. */
  const plays = (f: Film, each: (t: number) => void): void => {
    const five = fiveOf(f)!;
    for (let t = f.over!.early! - 0.5; t < five.at + 0.6; t += dt) {
      const [, x, y, z] = ballAt(f, t);
      troupe.update(f, t, dt, { x, y: z, z: -y });
      if (t > f.over!.early!) each(t);
    }
  };
  const shown = [...won.slice(0, 12), ...out.slice(0, 8)];

  test('makes a fist with the hand that holds no racket, before the ball is dead, and nobody else does', () => {
    let fists = 0;
    for (const f of shown) {
      const five = fiveOf(f)!;
      const most = [0, 0, 0, 0];
      plays(f, (t) => {
        troupe.actors.forEach(({ figure }, seat) => { most[seat] = Math.max(most[seat]!, figure.mood.z); });
        // It is open again for the high five.
        if (Math.abs(t - five.at) < 0.05) for (const { figure } of troupe.actors) expect(figure.mood.z).toBeLessThan(0.05);
      });
      most.forEach((much, seat) => {
        if (teamOf(seat) !== f.over!.winner) expect(much).toBe(0);
        else if (five.fists[seat % 2]! > 0.4) { expect(much).toBeGreaterThan(0.9); fists++; }
      });
    }
    expect(fists).toBeGreaterThan(20);
  });

  test('moves like somebody who has the time: no hand jumps, and it stays in front of them', () => {
    const at = (figure: { bones: THREE.Bone[] }, b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(figure.bones[b]!.matrixWorld);
    for (const f of shown) {
      let was: THREE.Vector3[] | null = null;
      plays(f, () => {
        const now = [0, 1].flatMap((k) => {
          const { figure, cue } = troupe.actors[f.over!.winner * 2 + k]!;
          return [B.handL, B.handR].map((b) => at(figure, b).sub(new THREE.Vector3(cue.x, 0, cue.z)));
        });
        // In 260 of these one gets to 12, and all others stay under 10.
        if (was) now.forEach((h, k) => expect(h.distanceTo(was![k]!) / dt).toBeLessThan(13));
        was = now;
      });
    }
  });
});

test('only the hand without the racket closes, and nothing else', () => {
  for (const left of [false, true]) {
    const { geometry: g, moves, skeleton } = buildFigure(dress('A', bodyOf('A'), true), left);
    const [pos, go] = [g.getAttribute('position'), g.getAttribute('fistGo')];
    const wrist = new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[left ? B.handR : B.handL]!.clone().invert());
    let n = 0;
    for (let i = 0; i < go.count; i++) {
      if (Math.hypot(go.getX(i), go.getY(i), go.getZ(i)) < 0.02) continue;
      n++;
      expect(Math.hypot(pos.getX(i) - wrist.x, pos.getY(i) - wrist.y, pos.getZ(i) - wrist.z)).toBeLessThan(0.26);
    }
    expect(n).toBeGreaterThan(100);
    expect(moves.z).toBeGreaterThan(0.02);
  }
});

test('a ball that clearly flies out is nobody\'s any more, and I have nothing left to call', () => {
  let n = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const s = new Session(newSave(setupFor(seed, 1), 0));
    for (;;) {
      s.skip();
      if (s.over) break;
      s.begin();
      while (stepOn(s));
      s.settle();
      const { over } = s.film!;
      if (over!.early !== undefined && over!.winner === teamOf(s.me)) {
        n++;
        for (const seat of [s.me, s.mate]) expect(s.chaser(over!.early + 0.01)).not.toBe(seat);
        expect(s.call(over!.early + 0.01, 'up')).toBe(false);
        if (over!.reason === 'out') expect(teamOf(s.chaser(over!.early - 0.05))).toBe(teamOf(s.me));
      }
      s.finish();
    }
  }
  expect(n).toBeGreaterThan(3);
});
