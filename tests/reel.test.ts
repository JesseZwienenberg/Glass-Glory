/** The highlights behind the front page: real pairs, moments that are worth a film, and cameras that show them. */
import './page.ts';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { COURTS } from '../src/data/courts.ts';
import { PROFESSIONALS } from '../src/data/professionals.ts';
import { ballAt, finishOf } from '../src/match/film.ts';
import { Scout, filmOf, saysOf, type Clip } from '../src/match/reel.ts';
import { HALF_LENGTH, HALF_WIDTH, teamOf } from '../src/sim/court.ts';
import type { Shot } from '../src/view/camera.ts';
import { takesOf } from '../src/view/trailer.ts';
import { standsAt } from '../src/view/troupe.ts';

const scout = new Scout(PROFESSIONALS, 11);
/** As they come out of the helper in the background. */
const clips = Array.from({ length: 36 }, () => structuredClone(scout.next()));
const shown = clips.map((clip) => ({ clip, film: filmOf(clip) }));
const known = new Map(PROFESSIONALS.map((k) => [k.id, k]));
const womanIn = (c: Clip, seat: number): boolean => known.get(c.setup.pairs[teamOf(seat)].players[seat % 2]!.id)!.woman === true;

describe('what there is to see', () => {
  test('is played by pairs that really play together, men against men or women against women, in an arena of the tour', () => {
    for (const { setup, court } of clips) {
      const four = setup.pairs.flatMap((p) => p.players.map((q) => known.get(q.id)!));
      expect(four[0]!.partner).toBe(four[1]!.id);
      expect(four[2]!.partner).toBe(four[3]!.id);
      expect(new Set(four.map((k) => k.id)).size).toBe(4);
      expect(new Set(four.map((k) => k.woman)).size).toBe(1);
      expect(COURTS.find((c) => c.id === court)!.tour).toBe(true);
    }
  });

  test('is the moment that was promised, also when the point is played again', () => {
    for (const { clip, film } of shown) {
      const s = film.strokes[clip.stroke]!;
      if (clip.feat === 'smash') {
        expect(finishOf(film)).toBe('porTres');
        expect(clip.stroke).toBe(film.strokes.length - 1);
      } else expect(s.trick).toBe(clip.feat);
      // Nobody is shown with a mistake.
      expect(clip.stroke < film.strokes.length - 1 || film.over!.winner === teamOf(s.hitter)).toBe(true);
    }
  });

  test('is never the same thing twice in one match, and there is a lot of it', () => {
    clips.forEach((c, i) => {
      const before = clips[i - 1];
      if (before?.setup.seed === c.setup.seed) expect(saysOf(before.feat, 0)).not.toBe(saysOf(c.feat, 0));
      else if (before) expect(before.court).not.toBe(c.court);
    });
    expect(new Set(clips.map((c) => c.feat)).size).toBeGreaterThan(3);
    expect(new Set(clips.map((c) => c.court)).size).toBeGreaterThan(8);
  });

  test('has words that fit next to a name', () => {
    expect(saysOf('smash', 58.6)).toBe('smash, 211 km/h');
    expect(saysOf('back', 20)).toBe('behind the back');
  });
});

describe.each([['a phone', 1], ['a wide window', 16 / 9]] as const)('the cameras on %s', (_, aspect) => {
  const shot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 });
  const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 160);
  /** Where a place is in the picture of a camera: -1 to 1 both ways. */
  const seen = (s: Shot, roll: number, x: number, y: number, z: number): THREE.Vector3 => {
    cam.position.copy(s.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(s.look);
    cam.rotateZ(THREE.MathUtils.degToRad(roll));
    cam.fov = s.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return new THREE.Vector3(x, y, z).project(cam);
  };
  const all = shown.map(({ clip, film }) => ({ clip, film, s: film.strokes[clip.stroke]!, takes: takesOf(film, clip.stroke, clip.feat, aspect, womanIn(clip, film.strokes[clip.stroke]!.hitter)) }));

  test('have whoever does it in the picture, from close by and from inside the court', () => {
    for (const { s, film, takes } of all) {
      const first = takes[0]!;
      const q = shot();
      for (const t of [first.from + 0.1, s.at, s.at + 0.1]) {
        first.shoot(t, q);
        const p = standsAt(film, s.hitter, t);
        const chest = seen(q, first.style(t).roll, p.x, 1.25, p.z);
        expect(Math.abs(chest.x)).toBeLessThan(0.75);
        expect(Math.abs(chest.y)).toBeLessThan(1);
        expect(chest.z).toBeLessThan(1);
        expect(Math.hypot(q.pos.x - p.x, q.pos.z - p.z)).toBeLessThan(4.6);
        if (Math.abs(p.x) < HALF_WIDTH) expect(Math.abs(q.pos.x)).toBeLessThan(HALF_WIDTH);
        expect(Math.abs(q.pos.z)).toBeLessThan(HALF_LENGTH);
      }
    }
  });

  test('never look up at a skirt', () => {
    for (const { clip, s, takes } of all) {
      if (!womanIn(clip, s.hitter)) continue;
      const q = shot();
      takes[0]!.shoot(s.at, q);
      // In a dive they are on the floor themselves, and the camera is beside them.
      expect(q.pos.y).toBeGreaterThanOrEqual(clip.feat === 'dive' ? 0.5 : 1.1);
    }
  });

  test('nearly stop time at the hit, and are done in a few seconds', () => {
    for (const { s, takes } of all) {
      expect(takes[0]!.pace(s.at)).toBeLessThan(0.45);
      let seconds = 0;
      for (const k of takes) for (let t = k.from; t < k.to; t += 0.004) seconds += 0.004 / k.pace(t);
      expect(seconds).toBeGreaterThan(1.8);
      expect(seconds).toBeLessThan(7);
      takes.slice(1).forEach((k, i) => expect(k.from).toBeGreaterThanOrEqual(takes[i]!.to));
    }
  });

  test('see a smash come out of the court', () => {
    const smashes = all.filter((q) => q.clip.feat === 'smash' && q.takes.length > 1);
    expect(smashes.length).toBeGreaterThan(5);
    for (const { film, takes } of smashes) {
      const last = takes[1]!;
      const q = shot();
      for (const k of [0.1, 0.5, 0.9]) {
        const t = last.from + (last.to - last.from) * k;
        last.shoot(t, q);
        const [, x, y, z] = ballAt(film, t);
        const ball = seen(q, last.style(t).roll, x, z, -y);
        expect(Math.abs(ball.x)).toBeLessThan(1);
        expect(Math.abs(ball.y)).toBeLessThan(1);
        expect(ball.z).toBeLessThan(1);
      }
    }
  });

  test('stand still for whoever wants less movement', () => {
    const { clip, film, s } = all.find((q) => q.clip.feat === 'smash')!;
    const [first] = takesOf(film, clip.stroke, 'smash', aspect, false, true);
    const [a, b] = [shot(), shot()];
    first!.shoot(s.at - 0.3, a);
    first!.shoot(s.at + 0.05, b);
    expect(a.pos.distanceTo(b.pos)).toBeLessThan(0.02);
    expect(first!.style(s.at).roll).toBe(0);
  });
});
