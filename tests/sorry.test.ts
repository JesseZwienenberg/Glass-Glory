/** Jesse, 1 January: "When a player wins a point because it hits the top of the net, I want the player that wins the point to put his hands up as a way to say sorry." */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, clipOf, luckyOf, newFilm, overFor, shoot, type Film } from '../src/match/film.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { B, type Figure } from '../src/view/figure.ts';
import { RAISES, fiveOf, sorryAt } from '../src/view/five.ts';
import { toScene } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

function point(seed: number, rating: number): Film {
  const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, NOW);
  const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
  r.history = [];
  const film = newFilm(r);
  while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
  return film;
}
const all = [2, 5].flatMap((level) => Array.from({ length: 400 }, (_, k) => point(k + 1, level)));
const lucky = all.filter((f) => luckyOf(f) !== null);

describe('a point that the tape of the net wins', () => {
  test('is a rare one, and only one where that ball decided it', () => {
    expect(lucky.length).toBeGreaterThan(4);
    expect(lucky.length / all.length).toBeLessThan(0.06);
    for (const f of lucky) {
      const seat = luckyOf(f)!;
      expect(teamOf(seat)).toBe(f.over!.winner);
      const s = f.strokes.findLast((q) => q.hitter === seat)!;
      expect(clipOf(s.path)).toBeDefined();
      // It was the last ball, or the one before a miss of somebody who was not set for it any more.
      expect(f.strokes.indexOf(s)).toBeGreaterThanOrEqual(f.strokes.length - 2);
    }
    // Every ball off the tape that nobody gets to is one.
    for (const f of all) {
      const s = f.strokes.at(-1)!;
      if (teamOf(s.hitter) === f.over!.winner && clipOf(s.path) !== undefined) expect(luckyOf(f)).toBe(s.hitter);
    }
  });

  test('has an excuse first and the high five after it, and nobody makes a fist', () => {
    for (const f of all) {
      const five = fiveOf(f)!;
      if (luckyOf(f) === null) {
        expect(five.sorry).toBeNull();
        continue;
      }
      const sorry = five.sorry!;
      expect(sorry.seat).toBe(luckyOf(f));
      expect(sorry.from).toBeGreaterThan(overFor(f, sorry.seat));
      expect(five.at - RAISES).toBeGreaterThan(sorry.to - 0.01);
      expect(five.fists).toEqual([0, 0]);
      // The short slap at the chest, and not hands in front of the face.
      expect(five.rise).toBeLessThan(0);
      // It doesn't hold up the game: only somebody who has to come back into the court or get up takes longer.
      expect(five.at - f.over!.at).toBeLessThan(5);
    }
    expect(sorryAt(0)).toEqual({ much: 0, nod: 0 });
    expect(sorryAt(0.7).much).toBe(1);
    expect(sorryAt(1.35).much).toBe(0);
  });

  test('has both hands up beside the head, to the other pair', () => {
    for (const lefts of [[false, false, false, false], [true, true, true, true]]) {
      const troupe = new Troupe();
      troupe.cast([0, 1, 2, 3].map((i) => dress('abcd'[i]!, bodyOf('abcd'[i]!), i < 2)), lefts, () => ({ group: new THREE.Group(), leave: () => {} }));
      const at = (bone: number, { bones }: Figure): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bones[bone]!.matrixWorld);
      for (const film of lucky) {
        const f = { ...film, left: lefts };
        const { sorry } = fiveOf(f)!;
        const was: (THREE.Vector3 | null)[] = [null, null];
        const mate = sorry!.seat ^ 1;
        for (let t = sorry!.from - 0.6; t < sorry!.to + 0.1; t += 1 / 60) {
          const [, x, y, z] = ballAt(f, t);
          troupe.update(f, t, 1 / 60, toScene(x, y, z));
          const { figure, puppet } = troupe.actors[sorry!.seat]!;
          const hands = [at(B.handL, figure), at(B.handR, figure)];
          // No arm gets there in a flash.
          if (t > sorry!.from) hands.forEach((h, i) => was[i] && expect(h.distanceTo(was[i]!) * 60).toBeLessThan(9));
          hands.forEach((h, i) => (was[i] = h));
          if (Math.abs(t - sorry!.from - 0.7) > 0.009) continue;
          const shoulder = (at(B.armAL, figure).y + at(B.armAR, figure).y) / 2;
          for (const h of hands) expect(h.y).toBeGreaterThan(shoulder - 0.14);
          // On either side of the body, and not in front of the face.
          expect(hands[0]!.distanceTo(hands[1]!)).toBeGreaterThan(0.55);
          // They face the net.
          expect(Math.cos(puppet.turn)).toBeGreaterThan(0.5);
          const other = troupe.actors[mate]!.figure;
          expect(Math.min(at(B.handL, other).y, at(B.handR, other).y)).toBeLessThan(shoulder - 0.2);
        }
      }
    }
  });
});
