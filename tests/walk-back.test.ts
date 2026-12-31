/** Whoever goes back for a high ball turns to the side of the racket, walks back and hits it. Nobody turns all the way around first. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, place, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { B } from '../src/view/figure.ts';
import { baseYaw, wrap } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const HIGH = ['smash', 'kick', 'bandeja', 'vibora', 'rulo'];

/** Points of whole matches, one match after the other. */
function* films(rating: number): Generator<Film> {
  for (let seed = 1; ; seed++) {
    const s = new Session(newSave(setupFor(seed, rating), 0));
    for (;;) {
      for (const p of s.skip()) yield p.film;
      if (s.over) break;
      s.begin();
      while (stepOn(s));
      yield s.film!;
      s.finish();
    }
  }
}
/** Metres that somebody has to go back for a ball to count, and how many of those are looked at. */
const BACK = 1.2;
const MANY = 18;

/** What the body does before one high ball, from when the other pair hits it. */
interface Turned {
  /** How far the hips are turned at the hit from where they were, and between the two moments when they were turned the furthest, in radians. */
  net: number; range: number;
  /** Half a second after they could see where it goes: how far the hips are turned to the side of the racket, in radians, and how far the racket is above the chest, in metres. */
  side: number; racket: number;
}

function watched(level: number, left: boolean): Turned[] {
  const troupe = new Troupe();
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [left, left, left, left], () => ({ group: new THREE.Group(), leave: () => {} }));
  const out: Turned[] = [];
  for (const f of films(level)) {
    if (out.length >= MANY) break;
    const film: Film = { ...f, left: [left, left, left, left] };
    film.strokes.forEach((s, i) => {
      const before = film.strokes[i - 1];
      if (!before || !HIGH.includes(s.shot) || s.contact.walls || s.trick || s.at - before.at < 1.3) return;
      const where = (t: number): number => Math.abs(place(film, s.hitter, t, { x: 0, y: 0, vx: 0, vy: 0 }).y);
      if (where(s.at) - where(before.at) < BACK) return;
      const { bones } = troupe.actors[s.hitter]!.figure;
      const it: Turned = { net: 0, range: 0, side: 0, racket: 0 };
      const [racket, chest] = [new THREE.Vector3(), new THREE.Vector3()];
      let [was, yaw, low, high] = [NaN, 0, 0, 0];
      let seen = false;
      for (let t = before.at - 0.8; t <= s.at; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        if (t < before.at) continue;
        const e = bones[B.pelvis]!.matrixWorld.elements;
        const now = Math.atan2(e[8]!, e[10]!);
        yaw += Number.isNaN(was) ? 0 : wrap(now - was);
        was = now;
        [low, high] = [Math.min(low, yaw), Math.max(high, yaw)];
        if (seen || t < before.at + 0.7) continue;
        seen = true;
        it.side = wrap(now - baseYaw(s.hitter)) * (left ? 1 : -1);
        it.racket = racket.setFromMatrixPosition(bones[B.racket]!.matrixWorld).y - chest.setFromMatrixPosition(bones[B.chest]!.matrixWorld).y;
      }
      out.push({ ...it, net: yaw, range: high - low });
    });
  }
  return out;
}

describe.each([['of level 1, with the right hand', 1, false], ['of level 1, with the left hand', 1, true], ['of level 5', 5, false]])('players %s', (_, level, left) => {
  const all = watched(level, left);

  test('never turn all the way around before a high ball', () => {
    for (const x of all) {
      expect(Math.abs(x.net)).toBeLessThan(3.6);
      expect(x.range).toBeLessThan(4.1);
    }
  });

  test('go back for it turned to the side of the racket, with the racket up', () => {
    expect(all.filter((x) => x.side > 0.4).length / all.length).toBeGreaterThan(0.9);
    // It was at the belly until the stroke began, a quarter of a metre lower.
    expect(all.filter((x) => x.racket > -0.15).length / all.length).toBeGreaterThan(0.9);
  });
});
