/** The highlights behind the front page: real pairs, moments that are worth a film, and cameras that show them. */
import './page.ts';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { COURTS } from '../src/data/courts.ts';
import list from '../src/data/clips.json' with { type: 'json' };
import { PROFESSIONALS } from '../src/data/professionals.ts';
import { ballAt } from '../src/match/film.ts';
import { PICKS, featsOf, filmOf, pickOf, saysOf, type Clip } from '../src/match/reel.ts';
import { HALF_LENGTH, HALF_WIDTH, teamOf } from '../src/sim/court.ts';
import type { Shot } from '../src/view/camera.ts';
import { takesOf } from '../src/view/trailer.ts';
import { standsAt } from '../src/view/troupe.ts';

const clips = list as unknown as readonly Clip[];
const shown = clips.map((clip) => ({ clip, film: filmOf(clip) }));
const known = new Map(PROFESSIONALS.map((k) => [k.id, k]));
/** A jump and a run show the whole body, so the camera stands further away. */
const FAR: Partial<Record<Clip['feat'], number>> = { tap: 6.5, outside: 6.5 };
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
      expect(film.strokes.length).toBe(clip.log.steps.length);
      const s = film.strokes[clip.stroke]!;
      if (clip.feat === 'under' || clip.feat === 'back') expect(s.trick).toBe(clip.feat);
      else expect(featsOf(film)).toContainEqual({ stroke: clip.stroke, feat: clip.feat });
      // Nobody is shown with a mistake.
      expect(clip.stroke < film.strokes.length - 1 || film.over!.winner === teamOf(s.hitter)).toBe(true);
      // And nobody else shows off in the same film.
      expect(film.strokes.filter((q, i) => i !== clip.stroke && (q.trick === 'under' || q.trick === 'back' || q.trick === 'blind'))).toEqual([]);
    }
  });

  test('has a bit of everything, and never the same kind or the same arena twice in a row', () => {
    clips.slice(1).forEach((c, i) => {
      expect(c.feat).not.toBe(clips[i]!.feat);
      expect(c.court).not.toBe(clips[i]!.court);
    });
    expect(new Set(clips.map((c) => c.feat)).size).toBeGreaterThan(6);
    expect(new Set(clips.map((c) => c.court)).size).toBeGreaterThan(15);
    for (const women of [false, true]) expect(clips.filter((c) => womanIn(c, 0) === women).length).toBeGreaterThan(8);
  });

  test('is another three every time, and never one of them twice', () => {
    let seed = 0;
    const random = (): number => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const three = pickOf(clips.length, random);
      expect(new Set(three).size).toBe(PICKS);
      three.forEach((n) => seen.add(n));
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(clips.map((_, n) => n));
    expect(pickOf(2, random).sort()).toEqual([0, 1]);
  });

  test('has words that fit next to a name', () => {
    expect(saysOf('smash', 58.6)).toBe('smash, 211 km/h');
    expect(saysOf('back', 20)).toBe('behind the back');
    expect(saysOf('tap', 20)).toBe('backhand tap out');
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
    for (const { clip, s, film, takes } of all) {
      const first = takes[0]!;
      const q = shot();
      for (const t of [first.from + 0.1, s.at, s.at + 0.1]) {
        first.shoot(t, q);
        const p = standsAt(film, s.hitter, t);
        const chest = seen(q, first.style(t).roll, p.x, 1.25, p.z);
        expect(Math.abs(chest.x)).toBeLessThan(0.75);
        expect(Math.abs(chest.y)).toBeLessThan(1);
        expect(chest.z).toBeLessThan(1);
        expect(Math.hypot(q.pos.x - p.x, q.pos.z - p.z)).toBeLessThan(FAR[clip.feat] ?? 4.6);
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

  test('see where a drop shot dies, with whoever played it behind it', () => {
    const drops = all.filter((q) => q.clip.feat === 'drop' && q.takes.length > 1);
    expect(drops.length).toBeGreaterThan(4);
    for (const { s, film, takes } of drops) {
      const last = takes[1]!;
      const q = shot();
      const dead = s.at + s.path.dead;
      last.shoot(dead, q);
      const { roll } = last.style(dead);
      const [, x, y] = ballAt(film, dead);
      const p = standsAt(film, s.hitter, dead);
      for (const place of [seen(q, roll, x, 0.1, -y), seen(q, roll, p.x, 1.25, p.z)]) {
        expect(Math.abs(place.x)).toBeLessThan(1);
        expect(Math.abs(place.y)).toBeLessThan(1);
        expect(place.z).toBeLessThan(1);
      }
    }
  });

  test('see a smash and a tap out leave the court', () => {
    const smashes = all.filter((q) => (q.clip.feat === 'smash' || q.clip.feat === 'tap') && q.takes.length > 1);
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
