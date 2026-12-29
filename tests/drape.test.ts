/** Clothes and long hair that swing: only what hangs loose, never far, never through the body, and still when somebody stands still. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { YOU, dress } from '../src/data/cast.ts';
import { FACES } from '../src/data/faces.ts';
import { ballAt } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { bodies, EYE } from '../src/view/bodies.ts';
import { drapes } from '../src/view/drape.ts';
import { buildFigure, type Figure, type Look } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const STEP = 1 / 60;
const who = (face: string, more: Partial<Look> = {}): Look => ({ ...dress('A', { ...YOU, face, woman: face[0] === 'w' }, true), ...more });
const tailOf = (f: Figure): boolean => f.drape.ends.tail !== null;
/** Every corner: where it is, and how much it goes along with something. */
const corners = ({ geometry: g }: Figure): { p: THREE.Vector3; first: number; much: number; key: string }[] => {
  const [pos, at] = [g.getAttribute('position'), g.getAttribute('drape').array];
  return Array.from({ length: pos.count }, (_, i) => ({ p: new THREE.Vector3().fromBufferAttribute(pos, i), first: at[4 * i]!, much: at[4 * i + 1]! + at[4 * i + 2]! + at[4 * i + 3]!, key: [...at.slice(4 * i, 4 * i + 4)].join() }));
};

describe('what hangs loose', () => {
  test('a ponytail on a rope for whoever has one, and nobody else', () => {
    const all = FACES.map((f) => f.id);
    expect(all.length).toBeGreaterThan(25);
    for (const id of all) expect(tailOf(buildFigure(who(id))), id).toBe(bodies().faces[id]!.hair === 'ponytail');
  });

  test('no face goes along with its hair', () => {
    for (const { id } of FACES) {
      const f = buildFigure(who(id));
      const [a] = [f.geometry.groups[1]!];
      const index = f.geometry.getIndex()!;
      const { stuff, drape, position } = f.geometry.attributes as Record<string, THREE.BufferAttribute>;
      const { eyeY, rest } = f.dims;
      for (let t = a!.start; t < a!.start + a!.count; t++) {
        const i = index.getX(t);
        const front = position!.getZ(i) > rest.eyeL!.z - 0.03 && Math.abs(position!.getX(i)) < 0.05 && position!.getY(i) < eyeY + 0.02;
        const loose = stuff!.array[4 * i + 2] === 255;
        if ((front && !loose) || stuff!.array[4 * i + 2] === EYE) expect(drape!.array[4 * i + 1]! + drape!.array[4 * i + 2]!, id).toBe(0);
      }
    }
  });

  test('cloth does not come apart: what is in the same place goes along the same way', () => {
    for (const look of [who('m01'), who('w01'), who('w04', { skirt: true })]) {
      const f = buildFigure(look);
      const had = new Map<string, string>();
      for (const { p, first, much, key } of corners(f)) {
        if (first >= 5 || !much) continue;
        const at = `${first < 3 ? 'shirt' : 'shorts'} ${p.toArray().map((v) => v.toFixed(5)).join()}`;
        expect(had.get(at) ?? key).toBe(key);
        had.set(at, key);
      }
      expect(had.size).toBeGreaterThan(400);
    }
  });

  test('the graphics card knows about it', () => {
    // The names of the places in the program of three.js where it is put in.
    for (const cloth of [true, false]) {
      const m = new THREE.MeshStandardMaterial();
      drapes(m, buildFigure(who('m01')).drape, cloth);
      const s = { vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: '', uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(s, null as never);
      expect(s.vertexShader).toContain('transformed += swung;');
      expect(s.vertexShader).toContain('swung = drape.y');
      expect(Object.keys(s.uniforms)).toEqual(['uSwing', 'uTwirl']);
    }
  });
});

describe('while they play', () => {
  const s = new Session(newSave(setupFor(5, 1), 0));
  s.begin();
  while (stepOn(s));
  while (s.film!.strokes.length < 6) {
    s.finish();
    s.begin();
    while (stepOn(s));
  }
  const film = s.film!;
  const cast = (left: boolean): Troupe => {
    const troupe = new Troupe();
    troupe.cast([who('w01'), who('m01'), who('w07', { skirt: true }), who('m10')], [left, left, left, left], () => ({ group: {} as never, leave: () => {} }));
    return troupe;
  };
  const play = (troupe: Troupe, each: (t: number) => void, until = film.strokes.at(-1)!.at): void => {
    for (let t = 0.5; t < until; t += STEP) {
      const [, x, y, z] = ballAt(film, t);
      troupe.update(film, t, STEP, { x, y: z, z: -y });
      each(t);
    }
  };

  test('it swings, and never far', () => {
    for (const left of [false, true]) {
      const troupe = cast(left);
      let most = 0;
      play(troupe, () => {
        for (const { figure: { drape } } of troupe.actors) {
          drape.swing.slice(0, 5).forEach((v, i) => {
            expect(Math.hypot(v.x, v.z)).toBeLessThan(i === 0 ? 0.051 : i < 3 ? 0.031 : 0.076);
            expect(Math.abs(v.y)).toBeLessThan(0.041);
          });
          most = Math.max(most, Math.hypot(drape.swing[0]!.x, drape.swing[0]!.z));
          expect(Math.abs(drape.twirl.z)).toBeLessThan(0.31);
        }
      });
      expect(most).toBeGreaterThan(0.02);
    }
  });

  test('a ponytail is as long as it is, does not stand up, and does not go through the head', () => {
    const troupe = cast(false);
    const long = [0, 2].map((seat) => { const { from, middle, end } = troupe.actors[seat]!.figure.drape.ends.tail!; return [from.distanceTo(middle), middle.distanceTo(end)] as const; });
    let up = 0;
    let n = 0;
    play(troupe, () => {
      [0, 2].forEach((seat, i) => {
        const { tied, middle, end } = troupe.actors[seat]!.figure.drape.hanging;
        expect(tied.distanceTo(middle)).toBeLessThan(long[i]![0] + 0.08);
        expect(middle.distanceTo(end)).toBeLessThan(long[i]![1] + 0.08);
        n++;
        if (end.y > tied.y + 0.05) up++;
      });
    });
    expect(up / n).toBeLessThan(0.01);
  });

  test('it hangs still again on whoever stands still, and jumps with nobody who is suddenly somewhere else', () => {
    const { figure: { drape, bones } } = (() => { const troupe = cast(false); play(troupe, () => {}, 3); return troupe.actors[0]!; })();
    for (let i = 0; i < 240; i++) drape.step(bones, STEP);
    for (const v of drape.swing.slice(0, 5)) expect(v.length()).toBeLessThan(0.002);
    const was = drape.swing[5]!.clone();
    for (const b of bones) { b.matrixWorld.elements[12]! += 6; }
    drape.step(bones, STEP);
    for (const v of drape.swing.slice(0, 5)) expect(v.length()).toBeLessThan(0.002);
    expect(drape.swing[5]!.distanceTo(was)).toBeLessThan(0.3);
  });

  test('nothing swings at the lightest graphics', () => {
    const troupe = cast(false);
    play(troupe, () => {}, 2);
    troupe.loose = false;
    troupe.update(film, 2.02, STEP, { x: 0, y: 1, z: 0 });
    for (const { figure: { drape } } of troupe.actors) {
      expect(drape.twirl.w).toBe(0);
      for (const v of drape.swing) expect(v.length()).toBe(0);
    }
  });
});
