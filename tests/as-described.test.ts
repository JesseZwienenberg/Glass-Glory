/** What was said about somebody and only they have: two hands at the backhand, a partner on the other half when they serve, glasses and what grows on a face. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import './on-disk.ts';
import { firstPlayer, restyled } from '../src/career/create.ts';
import { bodyOf, dress } from '../src/data/cast.ts';
import { complete, optionsOf, partsFor } from '../src/data/looks.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { contextOf } from '../src/sim/context.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { Rally } from '../src/sim/rally.ts';
import { B, FACIAL, ON_ARM, SLEEVE, buildFigure, type Look } from '../src/view/figure.ts';
import { GLASSES } from '../src/view/glasses.ts';
import { swingOf } from '../src/view/motion.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';

describe('a backhand with two hands', () => {
  const films = (two: boolean): Film[] => {
    const setup = setupFor(4, 3);
    for (const p of setup.pairs) for (const who of p.players) if (two) who.twoHanded = true;
    return new Session(newSave(setup, 0)).skip().map((p) => p.film);
  };
  const [both, one] = [films(true), films(false)];

  test('is only how it looks: every ball does the same', () => {
    expect(both.every((f) => f.both?.every(Boolean))).toBe(true);
    expect(one.some((f) => f.both)).toBe(false);
    expect(both.map(({ both: _, ...f }) => f)).toEqual(one);
  });

  test('has the other hand on the handle and the racket on the ball, with the right and with the left hand', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    const seen = { left: 0, right: 0 };
    for (const f of both) f.strokes.forEach((s, i) => {
      if (!['bh', 'bhlob', 'bhdig'].includes(swingOf(s.shot, s.contact, s.trick)) || (i > 0 && s.at - f.strokes[i - 1]!.at < 1)) return;
      // With a last long step, or in a dive, they reach for it with one hand.
      if (s.contact.lunge > 0) return;
      const { figure: { bones, dims }, puppet } = troupe.actors[s.hitter]!;
      if (++seen[puppet.left ? 'left' : 'right'] > 8) return;
      for (let k = 60; k >= 0; k--) {
        const [, x, y, z] = ballAt(f, s.at - k / 60);
        troupe.update(f, s.at - k / 60, 1 / 60, { x, y: z, z: -y });
      }
      const [, x, y, z] = ballAt(f, s.at);
      const racket = bones[B.racket]!.matrixWorld;
      expect(new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(racket).distanceTo(new THREE.Vector3(x, z, -y))).toBeLessThan(0.05);
      const wrist = new THREE.Vector3().setFromMatrixPosition(bones[puppet.left ? B.handR : B.handL]!.matrixWorld).applyMatrix4(racket.clone().invert());
      // The fist is around the line through the handle, above the other one and below the head.
      // A little less for a drop shot right off the floor: 0.13 to 0.16.
      expect(Math.hypot(wrist.x, wrist.z)).toBeLessThan(0.17);
      expect(wrist.y).toBeGreaterThan(-0.05);
      expect(wrist.y).toBeLessThan(0.22);
    });
    expect(seen.left).toBeGreaterThan(3);
    expect(seen.right).toBeGreaterThan(3);
  });

  test('is a choice of the look of a career, and changes nothing else', () => {
    const who = { name: 'Testa', side: 'left' as const };
    const [two, usual] = [firstPlayer(1, { ...who, look: complete({ backhand: 'two' }) }), firstPlayer(1, { ...who, look: complete({}) })];
    expect(two).toEqual({ ...usual, twoHanded: true });
    expect(restyled(two, complete({}))).toEqual(usual);
  });
});

test('whoever does not like the Australian formation has their partner on the other half at every serve', () => {
  const same = (formation: boolean): number => {
    let n = 0;
    for (let seed = 0; seed < 80; seed++) {
      const p = (k: number) => ({ ...makePlayer({ id: `f${k}`, rating: 4 }), ...(formation ? { formation: 'normal' as const } : {}) });
      const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
      const r = new Rally(ctx).start(seed, seed % 4, seed % 8 > 3);
      const [server, mate] = [r.bodies[seed % 4]!, r.bodies[(seed % 4) ^ 1]!];
      if (server.x * mate.x > 0) n++;
    }
    return n;
  };
  expect(same(true)).toBe(0);
  expect(same(false)).toBe(40);
});

describe('on a face', () => {
  const look = (o: Partial<Look>): Look => ({ ...dress('x', bodyOf('x', '', { face: 'm01' }), true), ...o });
  test('glasses sit in front of the eyes and next to the head, for everybody', () => {
    for (const face of ['m01', 'm07', 'm10', 'w05', 'w08']) for (const glasses of GLASSES) for (const left of [false, true]) {
      const own = { ...bodyOf('x', '', { face }), name: '' };
      const [bare, worn] = [buildFigure(look({ ...own }), left), buildFigure(look({ ...own, glasses }), left)];
      const [a, b] = [bare.geometry.getAttribute('position'), worn.geometry.getAttribute('position')];
      expect(b.count).toBeGreaterThan(a.count);
      expect(worn.geometry.index!.count / 3).toBeLessThan(17_000);
      for (const v of b.array) if (!Number.isFinite(v)) throw new Error(`${face} has a corner that is nowhere`);
      expect([bare.lenses, worn.lenses]).toEqual([false, true]);
    }
  });

  test('a woman is not offered a beard, and keeps none when she was a man before', () => {
    expect(partsFor({ figure: 'woman' }).map((p) => p.key)).not.toContain('facial');
    const facial = partsFor({ figure: 'man' }).find((p) => p.key === 'facial')!;
    expect(optionsOf(facial, { figure: 'man' }).map((o) => o.id)).toEqual(['none', ...FACIAL]);
    expect(complete({ figure: 'woman', facial: 'goatee' }).facial).toBe('none');
  });
});

test('a sleeve is on the arm with the racket, from the wrist to above the elbow, and takes the place of the wristband', () => {
  for (const face of ['m01', 'w01']) for (const left of [false, true]) {
    const own = { ...dress('x', bodyOf('x', '', { face, woman: face[0] === 'w' }), true), name: '' };
    const [bare, worn] = [buildFigure(own, left), buildFigure({ ...own, sleeve: '#ff0000' }, left)];
    expect(worn.geometry.index!.count).toBeLessThan(bare.geometry.index!.count);
    const [pos, print, col, stuff] = (['position', 'print', 'color', 'stuff'] as const).map((k) => worn.geometry.getAttribute(k)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const { rest } = worn.dims;
    const S = left ? 'L' : 'R';
    let [on, hand] = [0, 0];
    for (let i = 0; i < pos.count; i++) {
      if (print.getX(i) !== ON_ARM) continue;
      expect(Math.sign(pos.getX(i))).toBe(Math.sign(rest[`elbow${S}`]!.x));
      const up = print.getY(i);
      if (up < 0) hand++;
      const red = col.getX(i) === 1 && col.getY(i) === 0;
      expect(red).toBe(up >= Math.fround(SLEEVE[0]) && up <= Math.fround(SLEEVE[1]));
      // Cloth doesn't let the light through like skin does.
      expect(stuff.getW(i)).toBe(red ? 0 : 1);
      if (!red) continue;
      on++;
      const at = new THREE.Vector3().fromBufferAttribute(pos, i);
      expect(Math.min(at.distanceTo(rest[`wrist${S}`]!), at.distanceTo(rest[`elbow${S}`]!))).toBeLessThan(0.25);
    }
    expect(on).toBeGreaterThan(60);
    expect(hand).toBeGreaterThan(60);
    expect(bare.geometry.getAttribute('print').array.includes(ON_ARM)).toBe(false);
  }
});
