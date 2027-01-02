/** How somebody comes down from a full smash, with one leg out, and how somebody goes down after a low ball at full stretch: who does it, and what it looks like. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { FALLEN } from '../src/match/falls.ts';
import { ballAt, downAfter, newFilm, place, shoot, standsAgain, tryOf, type Film, type Stroke } from '../src/match/film.ts';
import { contextOf } from '../src/sim/context.ts';
import { HALF_LENGTH, HALF_WIDTH } from '../src/sim/court.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { B } from '../src/view/figure.ts';
import { LANDED, swingsOut } from '../src/view/landing.ts';
import { toScene } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

/** Points between computer players. One in three plays left-handed. */
function points(rating: number, count: number): Film[] {
  return Array.from({ length: count }, (_, seed) => {
    const p = (k: number): SimPlayer => makePlayer({ id: `l${seed}-${k}`, rating });
    const r = new Rally(contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    film.left = [0, 1, 2, 3].map((k) => (seed + k) % 3 === 0);
    while (!r.over) shoot(film, r, decide(r, newChoice()));
    return film;
  });
}
interface Played { film: Film; s: Stroke; i: number }
const all = (films: Film[]): Played[] => films.flatMap((film) => film.strokes.map((s, i) => ({ film, s, i })));
const good = all(points(1, 420));
const fallen = good.filter(({ film, s }) => downAfter(film, s));

describe('going down after a low ball at full stretch', () => {
  test('good players do it now and then, each in their own way, and amateurs never', () => {
    // In a match of about 150 points that is two to five times.
    expect(fallen.length).toBeGreaterThan(3);
    expect(fallen.length).toBeLessThan(good.length / 60);
    expect(new Set(fallen.map(({ film, s }) => downAfter(film, s))).size).toBe(3);
    expect(fallen.every(({ s }) => s.contact.lunge > 0.3 && s.contact.z < 0.62 && s.contact.dive === 0)).toBe(true);
    expect(all(points(6.5, 120)).filter(({ film, s }) => downAfter(film, s)).length).toBe(0);
  });

  test('the engine lets them lie there: they are not moved, and stand before their next ball', () => {
    for (const { film, s, i } of fallen) {
      const next = film.strokes.slice(i + 1).find((q) => q.hitter === s.hitter);
      if (next) expect(next.at - s.at).toBeGreaterThan(FALLEN);
      const [a, b] = [0.1, 1.1].map((u) => place(film, s.hitter, s.at + u, { x: 0, y: 0, vx: 0, vy: 0 }));
      expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeLessThan(0.75);
      // Nor do they jump for a ball that they can't get.
      for (let k = i; k < film.strokes.length; k++) {
        const tried = tryOf(film, k, s.hitter);
        if (tried && film.strokes[k]!.at + tried.u > s.at) expect(film.strokes[k]!.at + tried.u).toBeGreaterThan(standsAgain(film, s.hitter, s.at + 0.01));
      }
    }
  });
});

describe('in the picture', () => {
  let troupe = new Troupe();
  const at = new THREE.Vector3();
  const from = (who: number, bone: number): THREE.Vector3 => at.setFromMatrixPosition(troupe.actors[who]!.figure.bones[bone]!.matrixWorld).clone();
  const JOINTS = [B.pelvis, B.chest, B.head, B.foreAL, B.foreAR, B.handL, B.handR, B.shinL, B.shinR, B.footL, B.footR, B.toeL, B.toeR];
  const [PELVIS, FOOT, TOE] = [0, 9, 11];
  /** Every picture around a stroke, with one exactly at the hit, and the joints of whoever hits. Nothing may go through the floor, the glass or the net, and nothing faster than it can. */
  function watch({ film, s }: Played, [first, last]: readonly [number, number], arms: number, see: (u: number, now: THREE.Vector3[], was: THREE.Vector3[], dt: number) => void): void {
    const seat = s.hitter;
    const ball = toScene(s.contact.x, s.contact.y, s.contact.z);
    troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), film.left, () => ({ group: new THREE.Group(), leave() {} }));
    let was: THREE.Vector3[] | null = null;
    for (let u = first; u < last;) {
      const dt = u < -1e-9 && u + 1 / 60 > -1e-9 ? Math.max(1e-6, -u) : 1 / 60;
      u += dt;
      const [, x, y, z] = ballAt(film, s.at + u);
      troupe.update(film, s.at + u, dt, { x, y: z, z: -y });
      const now = JOINTS.map((b) => from(seat, b));
      if (Math.abs(u) < 1e-9) {
        const { figure } = troupe.actors[seat]!;
        expect(new THREE.Vector3(0, figure.dims.sweet, 0).applyMatrix4(figure.bones[B.racket]!.matrixWorld).distanceTo(at.set(ball.x, ball.y, ball.z))).toBeLessThan(0.02);
      }
      if (u > 0 && was && dt > 0.01) {
        for (const p of now) {
          expect(p.y).toBeGreaterThan(-0.005);
          expect(Math.abs(p.x)).toBeLessThan(HALF_WIDTH);
          expect(Math.abs(p.z)).toBeLessThan(HALF_LENGTH);
        }
        now.forEach((p, k) => expect(p.distanceTo(was![k]!) / dt).toBeLessThan(k === PELVIS ? 7.5 : k > PELVIS + 2 && k < 7 ? arms : 13));
        see(u, now, was, dt);
      }
      was = now;
    }
  }

  test('they go down, with their feet in the air, on a knee and a hand or on their hip, and stand again in time', () => {
    for (const played of fallen.slice(0, 24)) {
      const how = downAfter(played.film, played.s);
      const left = played.film.left[played.s.hitter] ? 1 : 0;
      // The bones of a left-hander are those of a right-hander in a mirror.
      const [hand, knee] = left ? [6, 8] : [5, 7];
      let [low, feet, stood, held, moved] = [9, 0, 0, 9, 0];
      let down = 9;
      watch(played, [-1, 1.9], 13, (u, now, was) => {
        if (u < 1) {
          low = Math.min(low, now[PELVIS]!.y);
          held = Math.min(held, now[hand]!.y);
          down = Math.min(down, now[knee]!.y);
          feet = Math.max(feet, Math.min(now[FOOT]!.y, now[FOOT + 1]!.y));
        }
        if (how === 'hand' && u > 0.4 && u < 0.95) moved = Math.max(moved, now[FOOT + 1 - left]!.distanceTo(was[FOOT + 1 - left]!));
        if (u > FALLEN && u < 1.75) stood = Math.max(stood, now[PELVIS]!.y);
      });
      expect(low).toBeLessThan(how === 'hand' ? 0.5 : 0.25);
      // The hand is on the floor, next to them or behind them.
      expect(held).toBeLessThan(0.19);
      if (how === 'sits') expect(feet).toBeGreaterThan(0.3);
      else expect(down).toBeLessThan(0.12);
      if (how === 'hand') {
        // The foot that they lean on stays where it is.
        expect(moved).toBeLessThan(0.01);
      }
      expect(stood).toBeGreaterThan(0.72);
    }
  });

  test('a full smash of a good player ends on one leg, with the other one out at the height of the hips, and that foot comes down without sliding', () => {
    expect(swingsOut(20, 1, 0.9)).toBe(0);
    expect(swingsOut(33, 1, 1)).toBe(1);
    expect(swingsOut(33, 0, 1)).toBe(0);
    let highest = 0;
    let stands = 9;
    let slides = 0;
    const smashes = good.filter(({ s }) => s.shot === 'smash' || s.shot === 'kick').slice(0, 40);
    expect(smashes.length).toBe(40);
    for (const played of smashes) {
      const k = played.film.left[played.s.hitter] ? 0 : 1;
      let gone: THREE.Vector3 | null = null;
      watch(played, [-0.9, 0.9], 22, (u, now, was, dt) => {
        if (u < LANDED) {
          const high = now[FOOT + k]!.y / now[PELVIS]!.y;
          if (high > highest) {
            highest = high;
            stands = now[TOE + 1 - k]!.y;
          }
        }
        // A toe that low is on the floor, and a foot of which both ends move slides over it.
        const pace = (j: number): number => Math.hypot(now[j]!.x - was[j]!.x, now[j]!.z - was[j]!.z) / dt;
        if (u > 0.3 && u < 0.7 && now[TOE + k]!.y < 0.06 && Math.min(pace(TOE + k), pace(FOOT + k)) > 0.5) gone ??= was[TOE + k]!;
        else if (gone) {
          if (gone.distanceTo(now[TOE + k]!) > 0.1) slides++;
          gone = null;
        }
      });
    }
    expect(highest).toBeGreaterThan(0.6);
    // On the other foot they stand by then.
    expect(stands).toBeLessThan(0.08);
    expect(slides).toBeLessThan(3);
  });
});
