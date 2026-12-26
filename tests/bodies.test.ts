/** What the four on court do with their legs, bodies and eyes while the ball is on its way. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, finishOf, place, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { teamOf } from '../src/sim/court.ts';
import { baseYaw } from '../src/view/motion.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';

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
  const outs = reel.filter((f) => ['long', 'wide'].includes(finishOf(f)));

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
    expect(ran / outs.length).toBeGreaterThan(1.6);
  });
});

describe('a body on court', () => {
  const troupe = new Troupe();
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

  /** Goes through the films as the screen does. */
  function watch(each: (seat: number, t: number, f: Film, ball: { x: number; y: number; z: number }) => void): void {
    const dt = 1 / 60;
    for (const f of reel) {
      for (let t = f.strokes[0]!.at - 0.5; t < f.over!.at + 0.3; t += dt) {
        const [, x, y, z] = ballAt(f, t);
        const b = { x, y: z, z: -y };
        troupe.update(f, t, dt, b, null);
        if (t > f.strokes[0]!.at) for (let seat = 0; seat < 4; seat++) each(seat, t, f, b);
      }
    }
  }

  test('keeps looking at the ball, and turns along with one that goes by to the glass', () => {
    let seen = 0;
    let all = 0;
    let around = 0;
    let behind = 0;
    watch((seat, t, f, ball) => {
      const { cue, puppet } = troupe.actors[seat]!;
      const dx = ball.x - cue.x;
      const dz = ball.z - cue.z;
      if (Math.hypot(dx, dz) < 1.5 || f.strokes.some((s) => s.hitter === seat && t > s.at - 0.75 && t < s.at + 0.6)) return;
      const to = Math.atan2(dx, dz) - baseYaw(seat);
      all++;
      if (Math.abs(wrap(to - puppet.turn - puppet.gaze)) < 0.6) seen++;
      // The ball is on the side of their own glass.
      if (Math.abs(wrap(to)) < 2.2) return;
      behind++;
      if (Math.abs(wrap(to - puppet.turn)) < 1.6) around++;
    });
    expect(seen / all).toBeGreaterThan(0.95);
    expect(behind).toBeGreaterThan(500);
    expect(around / behind).toBeGreaterThan(0.85);
  });

  test('tries for a ball that comes by, with the racket towards it', () => {
    let tries = 0;
    let near = 0;
    watch((seat, _t, _f, ball) => {
      const { cue, puppet } = troupe.actors[seat]!;
      if (puppet.stretch < 0.5) return;
      tries++;
      if (Math.hypot(ball.x - cue.x, ball.z - cue.z) < 4) near++;
    });
    expect(tries).toBeGreaterThan(200);
    expect(near / tries).toBeGreaterThan(0.8);
  });
});
