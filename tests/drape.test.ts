/** Clothes and long hair that swing: only what hangs loose, never far, never through the body, and still when somebody stands still. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { YOU, dress } from '../src/data/cast.ts';
import { FACES } from '../src/data/faces.ts';
import { ballAt } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { bodies, EYE } from '../src/view/bodies.ts';
import { drapes } from '../src/view/drape.ts';
import { B, buildFigure, type Figure, type Look } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import { freeAt } from '../src/view/skirt.ts';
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

const hit = new THREE.Vector3();
/** What the graphics card makes of somebody's clothes, for a few corners (`drapes`). */
function worn(f: Figure): { corner: (i: number) => THREE.Vector3; shirt: number[]; skirt: number[]; below: number[][]; legs: number[][] } {
  const g = f.geometry;
  const [pos, si, sw, at] = ['position', 'skinIndex', 'skinWeight', 'drape'].map((n) => g.getAttribute(n) as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  const { drape, bones, skeleton } = f;
  const [m, now] = [new THREE.Matrix4(), new THREE.Vector3()];
  const skin = (i: number, v: THREE.Vector3, w: 0 | 1): THREE.Vector3 => {
    const out = new THREE.Vector3();
    for (let q = 0; q < 4; q++) {
      const share = sw.getComponent(i, q);
      const e = m.multiplyMatrices(bones[si.getComponent(i, q)]!.matrixWorld, skeleton.boneInverses[si.getComponent(i, q)]!).elements;
      out.addScaledVector(now.set(...[0, 1, 2].map((r) => e[r]! * v.x + e[4 + r]! * v.y + e[8 + r]! * v.z + e[12 + r]! * w) as [number, number, number]), share);
    }
    return out;
  };
  const corner = (i: number): THREE.Vector3 => {
    const rest = new THREE.Vector3().fromBufferAttribute(pos, i);
    const p = skin(i, rest, 1);
    const [first, ...much] = [at.array[4 * i]!, at.getY(i), at.getZ(i), at.getW(i)] as [number, number, number, number];
    /** A skirt is cloth of its own. */
    const free = first === 3 && drape.skirt !== null && drape.twirl.x > 0;
    if (free) p.lerp(drape.skirt!.place(rest.x, rest.y, rest.z, drape.hips, now), freeAt(rest.y, drape.skirt!.cut));
    if (free) return onLegs(p, 0.016);
    if (!Math.max(...much) || first > 4) return p;
    const own = first + much.indexOf(Math.max(...much));
    const { from, along } = drape.ends.round[own]!;
    const swung = new THREE.Vector3();
    much.forEach((w, k) => swung.addScaledVector(drape.swing[first + k]!, w));
    const out = rest.sub(new THREE.Vector3(from.x, from.y, from.z));
    out.addScaledVector(along, -out.dot(along));
    if (own === 0) {
      const turns = skin(i, out, 0);
      swung.add(new THREE.Vector3(turns.z, 0, -turns.x).multiplyScalar(much[0]! * drape.twirl.z));
    }
    skin(i, out.setZ(out.z * from.w), 0).normalize().toArray(away);
    out.fromArray(away);
    if (own === 0) swung.addScaledVector(out, 0.3 * Math.max(0, -swung.y));
    swung.addScaledVector(out, -Math.min(0, swung.dot(out)));
    p.add(swung);
    return own === 0 ? onLegs(p, 0.01) : p;
  };
  /** What lies on a thigh goes up with it. */
  const onLegs = (p: THREE.Vector3, over: number): THREE.Vector3 => {
    for (const s of [0, 2]) {
      const [hip, knee] = [drape.thighs[s]!, drape.thighs[s + 1]!];
      const a = new THREE.Vector3(hip.x, hip.y, hip.z);
      const thigh = new THREE.Vector3(knee.x, knee.y, knee.z).sub(a);
      const off = p.clone().sub(a);
      const down = off.dot(thigh) / thigh.lengthSq();
      off.addScaledVector(thigh, -down);
      const far = off.length();
      p.addScaledVector(off, (THREE.MathUtils.smoothstep(down, 0.1, 0.35) * Math.max(0, hip.w + (knee.w - hip.w) * down + over - far)) / far);
    }
    return p;
  };
  // Which corner is what: the parts are one after the other.
  const { parts } = bodies()[f.look.woman ? 'woman' : 'man'];
  const names = [...(f.look.woman ? ['bust'] : []), 'arms', 'legs', 'shirt', ...(f.look.skirt ? ['under', 'skirt'] : ['shorts'])];
  const ranges = new Map<string, [number, number]>();
  let n = 0;
  for (const name of names) ranges.set(name, [n, n += parts[name]!.n]);
  const index = g.getIndex()!.array;
  const triangles = (...of: string[]): number[][] => {
    const all: number[][] = [];
    for (const name of of) for (let t = 0; t < index.length; t += 3) if (index[t]! >= (ranges.get(name)?.[0] ?? 0) && index[t]! < (ranges.get(name)?.[1] ?? 0)) all.push([index[t]!, index[t + 1]!, index[t + 2]!]);
    return all;
  };
  const list = (name: string, loose: number): number[] => {
    const [a, b] = ranges.get(name) ?? [0, 0];
    return Array.from({ length: b - a }, (_, i) => a + i).filter((i) => at.getY(i) + (name === 'skirt' ? at.getZ(i) : 0) > loose);
  };
  return { corner, shirt: list('shirt', 0.7), skirt: list('skirt', 0.4), below: triangles('shorts', 'skirt', 'under'), legs: triangles('under', 'legs') };
}
const away = [0, 0, 0];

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
    for (const [cloth, skirt] of [[true, false], [false, false], [true, true]] as const) {
      const m = new THREE.MeshStandardMaterial();
      drapes(m, buildFigure(who(skirt ? 'w04' : 'm01', { skirt })).drape, cloth);
      const s = { vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: '', uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(s, null as never);
      expect(s.vertexShader).toContain('transformed += worn - skin_ + swung;');
      expect(s.vertexShader).toContain('swung = drape.y');
      expect(Object.keys(s.uniforms)).toEqual(['uSwing', 'uTwirl', ...(cloth ? ['uInside', 'uAlong', 'uThighs'] : []), ...(skirt ? ['uSkirt', 'uCut'] : [])]);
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
            expect(Math.hypot(v.x, v.z)).toBeLessThan(i === 0 ? 0.051 : i < 3 ? 0.031 : 0.051);
            expect(v.y).toBeLessThan(0.02);
            expect(v.y).toBeGreaterThan(-0.02);
          });
          most = Math.max(most, Math.hypot(drape.swing[0]!.x, drape.swing[0]!.z));
          expect(Math.abs(drape.twirl.z)).toBeLessThan(0.31);
        }
      });
      expect(most).toBeGreaterThan(0.02);
    }
  });

  test('shorts do not come through a shirt, and thighs not through a skirt', () => {
    const troupe = cast(false);
    const skinned = troupe.actors.map(({ figure }) => worn(figure));
    const through = [0, 0, 0, 0];
    const all = [0, 0, 0, 0];
    let k = 0;
    play(troupe, () => {
      if (k++ % 24) return;
      troupe.actors.forEach(({ figure: { bones, drape: { ends } } }, seat) => {
        const { corner, shirt, below, legs, skirt } = skinned[seat]!;
        const joint = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld);
        const count = (outer: number[], inner: number[][], a: THREE.Vector3, along: THREE.Vector3, from: number): void => {
          const triangles = inner.map((t) => t.map(corner));
          for (const i of outer) {
            const p = corner(i);
            const down = p.clone().sub(a).dot(along);
            if (down < from) continue;
            const o = a.clone().addScaledVector(along, down);
            const ray = new THREE.Ray(o, p.clone().sub(o).normalize());
            const far = p.distanceTo(o);
            let deep = 0;
            for (const [q, r, u] of triangles) if (ray.intersectTriangle(q!, r!, u!, false, hit)) deep = Math.max(deep, hit.distanceTo(o) - far);
            all[seat]!++;
            // Further than that it is a knee in front of somebody.
            if (deep > 0.002 && deep < 0.035) through[seat]!++;
          }
        };
        const hips = new THREE.Vector3(0, -1, 0).transformDirection(bones[B.pelvis]!.matrixWorld);
        count(shirt, below, joint(B.pelvis), hips, -1);
        if (ends.skirt) for (const [thigh, shin] of [[B.thighL, B.shinL], [B.thighR, B.shinR]] as const) count(skirt, legs, joint(thigh), joint(shin).sub(joint(thigh)).normalize(), 0.06);
      });
    }, 4);
    // It was 30 in a thousand when a folded hem swung into the body. In 1 of 12 points a single moment still makes it 9 to 14, before `Rules.Steps` as well.
    through.forEach((n, seat) => expect(n / all[seat]!, `seat ${seat}`).toBeLessThan(0.015));
  });

  test('a ponytail is as long as it is, does not stand up, does not fold, and does not fly round', () => {
    let up = 0;
    let n = 0;
    for (const left of [false, true]) {
      const troupe = cast(left);
      const long = [0, 2].map((seat) => { const { from, middle, end } = troupe.actors[seat]!.figure.drape.ends.tail!; return [from.distanceTo(middle), middle.distanceTo(end)] as const; });
      const went: THREE.Vector3[][] = [[], []];
      play(troupe, (t) => {
        [0, 2].forEach((seat, i) => {
          const { tied, middle, end } = troupe.actors[seat]!.figure.drape.hanging;
          const [a, b] = long[i]!;
          expect(tied.distanceTo(middle)).toBeCloseTo(a, 3);
          expect(middle.distanceTo(end)).toBeCloseTo(b, 3);
          expect(tied.distanceTo(end)).toBeGreaterThan(0.7 * Math.hypot(a, b));
          n++;
          if (end.y > tied.y + 0.05) up++;
          // Pushed off the back it went round at 2,000 degrees a second and more, and back again in the next picture: more than 120 degrees the other way. In a quick turn it may bend off to the side.
          const way = went[i]!;
          way.unshift(end.clone().sub(tied).normalize());
          if (way.length < 3) return;
          const [now, before] = [way[0]!.clone().sub(way[1]!), way[1]!.clone().sub(way[2]!)];
          expect(Math.min(now.length(), before.length()) > 0.25 && now.dot(before) < -0.5 * now.length() * before.length(), `seat ${seat} at ${t.toFixed(2)}`).toBe(false);
        });
      });
    }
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
