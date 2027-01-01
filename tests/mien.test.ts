/** What is on the faces of the players: smiles, effort, eyes that blink and wander. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { YOU, bodyOf, dress } from '../src/data/cast.ts';
import { FACES } from '../src/data/faces.ts';
import { MOODS, MOUTH } from '../src/view/bodies.ts';
import { B, buildFigure } from '../src/view/figure.ts';
import { Mien } from '../src/view/mien.ts';
import type { Cue } from '../src/view/motion.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

const DT = 1 / 60;
const cue = (more: Partial<Cue> = {}): Cue => ({
  t: 0, x: 0, z: 6, vx: 0, vz: 0, swings: [], skill: 0, splits: [], mood: 0, endAt: Infinity, ball: { x: 0, y: 1, z: 0 }, keen: false, them: { x: 0, z: -5 }, relaxed: false, ...more,
});
/** Lives through some seconds, and tells what was on the face after every frame. */
function live(seconds: number, more: (t: number) => Partial<Cue>, seat = 0, swings: (t: number) => boolean = () => false): { t: number; joy: number; strain: number; blink: number; glance: number; sway: number }[] {
  const m = new Mien(seat);
  return Array.from({ length: Math.round(seconds / DT) }, (_, i) => {
    const t = i * DT;
    m.advance(cue({ t, ...more(t) }), DT, swings(t));
    return { t, joy: m.joy, strain: m.strain, blink: m.blink, glance: Math.hypot(m.glance.yaw, m.glance.pitch), sway: Math.hypot(m.sway.yaw, m.sway.pitch, m.sway.roll) };
  });
}

describe('every face', () => {
  test('can smile and try hard, and the head stays on the neck', () => {
    for (const { id } of FACES) {
      const { geometry: g, moves } = buildFigure(dress('A', { ...YOU, face: id, woman: id[0] === 'w' }, true), false);
      const pos = g.getAttribute('position');
      MOODS.forEach((mood, m) => {
        const go = g.getAttribute(`${mood}Go`);
        const size = moves.getComponent(m);
        // In metres: enough to see, and never so far that a face tears.
        expect(size, `${id} ${mood}`).toBeGreaterThan(0.004);
        expect(size, `${id} ${mood}`).toBeLessThan(0.02);
        let [top, furthest, low] = [-Infinity, 0, Infinity];
        const far = (i: number): number => Math.hypot(go.getX(i), go.getY(i), go.getZ(i));
        for (let i = 0; i < go.count; i++) {
          top = Math.max(top, pos.getY(i));
          if (far(i) > far(furthest)) furthest = i;
          if (far(i) > 0.02) low = Math.min(low, pos.getY(i));
        }
        // Nothing below the chin goes along, or there would be a crack where the head is sewn to the body.
        expect(top - low, `${id} ${mood}`).toBeLessThan(0.32);
        // A smile goes up.
        if (mood === 'joy') expect(go.getY(furthest), id).toBeGreaterThan(0.2);
      });
    }
  });

  test('has a mouth only where the mouth is', () => {
    // Some hair lies right beside the teeth on the picture, and what is in a mouth doesn't show: there was a hole at the back of the curls of w05.
    for (const { id } of FACES) {
      const { geometry: g, skeleton } = buildFigure(dress('A', { ...YOU, face: id, woman: id[0] === 'w' }, true), false);
      const [pos, stuff] = [g.getAttribute('position'), g.getAttribute('stuff')];
      const eyes = new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[B.eyeL]!.clone().invert());
      const inside = Array.from({ length: pos.count }, (_, i) => i).filter((i) => Math.round(stuff.getZ(i) * 255) === MOUTH);
      expect(inside.length, id).toBeGreaterThan(50);
      for (const i of inside) {
        expect(Math.abs(pos.getX(i)), id).toBeLessThan(0.06);
        expect(eyes.z - pos.getZ(i), id).toBeLessThan(0.09);
      }
    }
  });

  test('smiles as far to the left as to the right, and with the eyes', () => {
    for (const { id } of FACES) {
      const { geometry: g, moves, bones, skeleton } = buildFigure(dress('A', { ...YOU, face: id, woman: id[0] === 'w' }, true), false);
      const [pos, go] = [g.getAttribute('position'), g.getAttribute('joyGo')];
      const eyes = new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[B.eyeL]!.clone().invert());
      expect(bones.length).toBeGreaterThan(B.eyeL);
      const moving = Array.from({ length: go.count }, (_, i) => i).filter((i) => Math.hypot(go.getX(i), go.getY(i), go.getZ(i)) > 0.25);
      let [pairs, lids] = [0, 0];
      for (const i of moving) {
        if (Math.hypot(Math.abs(pos.getX(i)) - Math.abs(eyes.x), pos.getY(i) - eyes.y) < 0.022) lids = Math.max(lids, go.getY(i));
        if (pos.getX(i) < 0.004) continue;
        // The lips touch, so there can be more than one corner in the same place on the other side.
        const twins = moving.filter((j) => Math.hypot(pos.getX(j) + pos.getX(i), pos.getY(j) - pos.getY(i), pos.getZ(j) - pos.getZ(i)) < 0.0015);
        if (!twins.length) continue;
        pairs++;
        // In metres: nobody sees half a millimetre.
        expect(Math.min(...twins.map((j) => Math.abs(go.getY(i) - go.getY(j)))) * moves.x, id).toBeLessThan(0.0006);
      }
      expect(pairs, id).toBeGreaterThan(20);
      // The lower lids come up.
      expect(lids * moves.x, id).toBeGreaterThan(0.0012);
    }
  });
});

describe('a player', () => {
  test('is serious in a point, smiles at the high five, and does not when it was lost', () => {
    const five = { from: 4, at: 5, hands: { x: 0, y: 2, z: 5 }, turn: 0, mate: { x: 1, y: 1.7, z: 5 } };
    const won = live(8, (t) => ({ endAt: 3, five: t > 3 ? five : null }));
    const at = (t: number) => won[Math.round(t / DT)]!;
    expect(at(2.9).joy).toBeLessThan(-0.1);
    expect(at(5).joy).toBeGreaterThan(0.9);
    expect(at(7.9).joy).toBeGreaterThan(0.3);
    expect(live(8, () => ({ endAt: 3, mood: -1 })).at(-1)!.joy).toBeLessThan(-0.45);
  });

  test('looks friendly before a match, and never the same for long', () => {
    for (const seat of [0, 1, 2, 3]) {
      const all = live(20, () => ({ front: 0 }), seat).map((x) => x.joy);
      expect(Math.min(...all)).toBeGreaterThan(0);
      expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.1);
      // Half a smile is a grin with dark corners, and that is creepy.
      expect(Math.max(...all)).toBeLessThan(0.25);
    }
  });

  test('tries hard for a smash, for a moment, and less for a lob', () => {
    const [smash, lob] = (['kick', 'lob'] as const).map((kind) => live(5, (t) => ({ keen: true, swings: Math.abs(t - 3) < 1.4 ? [{ t: 3, kind, at: { x: 0, y: 2.6, z: 5 } }] : [] })));
    const most = Math.max(...smash!.map((x) => x.strain));
    expect(most).toBeGreaterThan(0.9);
    expect(Math.abs(smash!.find((x) => x.strain === most)!.t - 3)).toBeLessThan(0.15);
    for (const x of smash!) if (Math.abs(x.t - 3) > 0.8) expect(x.strain).toBeLessThan(0.05);
    expect(Math.max(...lob!.map((x) => x.strain))).toBeLessThan(0.3);
  });

  test('closes the eyes now and then, but never while hitting the ball', () => {
    for (const seat of [0, 1, 2, 3]) {
      const all = live(60, () => ({}), seat);
      const blinks = all.filter((x, i) => x.blink > 0 && !all[i - 1]?.blink).length;
      expect(blinks).toBeGreaterThan(12);
      expect(blinks).toBeLessThan(50);
      expect(Math.max(...all.map((x) => x.blink))).toBe(1);
      const hits = (t: number): boolean => t % 4 > 3;
      const busy = live(60, () => ({}), seat, hits);
      expect(busy.filter((x) => hits(x.t) && hits(x.t - 0.2) && x.blink > 0)).toEqual([]);
    }
  });

  test('keeps the eyes and the head on a ball that is coming, and looks around otherwise', () => {
    const [keen, idle] = [true, false].map((k) => live(40, () => ({ keen: k })).slice(60));
    expect(Math.max(...keen!.map((x) => x.glance))).toBeLessThan(0.02);
    expect(Math.max(...keen!.map((x) => x.sway))).toBeLessThan(0.01);
    expect(Math.max(...idle!.map((x) => x.glance))).toBeGreaterThan(0.1);
    expect(Math.max(...idle!.map((x) => x.sway))).toBeGreaterThan(0.03);
  });
});

describe('before a match', () => {
  // Left-handers once had an eyelid that stuck out of the head like a spike, and nobody had looked at one up close.
  test('nothing sticks out of anybody, whichever hand they play with', () => {
    const troupe = new Troupe();
    const [him, her] = [{ ...YOU, woman: false, face: 'm01' }, { ...YOU, woman: true, face: 'w05' }].map((l) => dress('A', l, true));
    for (const look of [him!, her!]) {
      troupe.cast([look, look, look, look], [true, false, true, false], () => ({ group: new THREE.Group(), leave: () => {} }));
      for (let i = 0; i < 40; i++) troupe.parade(0, 0, i * DT, DT, { x: 0, y: 1.6, z: 6 });
      for (const seat of [0, 1]) {
        const { geometry: g, bones, skeleton } = troupe.actors[seat]!.figure;
        const [pos, of, weight, index] = [g.getAttribute('position'), g.getAttribute('skinIndex'), g.getAttribute('skinWeight'), g.index!];
        const moves = bones.map((b, i) => b.matrixWorld.clone().multiply(skeleton.boneInverses[i]!));
        const v = new THREE.Vector3();
        const rest = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));
        const now = rest.map((r, i) => {
          const sum = new THREE.Vector3();
          for (let k = 0; k < 4; k++) if (weight.getComponent(i, k)) sum.addScaledVector(v.copy(r).applyMatrix4(moves[of.getComponent(i, k)]!), weight.getComponent(i, k));
          return sum;
        });
        let longest = 0;
        for (let t = 0; t < index.count; t++) {
          const [a, b] = [index.getX(t), index.getX(t % 3 === 2 ? t - 2 : t + 1)];
          longest = Math.max(longest, now[a]!.distanceTo(now[b]!) - rest[a]!.distanceTo(rest[b]!));
        }
        // In metres: how much longer the side of a triangle gets.
        expect(longest, `${look.face} ${seat}`).toBeLessThan(0.03);
      }
    }
  });

  test('the head moves a little, and the eyes mostly stay on whoever looks', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    const eye = { x: 0, y: 1.6, z: 6 };
    const [to, way, head] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const off: number[][] = [[], []];
    const heads: THREE.Vector3[][] = [[], []];
    // Before the first practice swing.
    for (let t = 0; t < 2; t += DT) {
      troupe.parade(0, 0, t, DT, eye);
      if (t < 0.7) continue;
      for (const seat of [0, 1]) {
        const { bones, mood } = troupe.actors[seat]!.figure;
        const m = bones[B.eyeL]!.matrixWorld;
        to.set(eye.x, eye.y, eye.z).sub(head.setFromMatrixPosition(m)).normalize();
        off[seat]!.push(way.setFromMatrixColumn(m, 2).normalize().angleTo(to));
        // The lids are around the eyes, and both eyes look the same way: also those of a left-hander.
        expect(way.setFromMatrixPosition(bones[B.lids]!.matrixWorld).distanceTo(head)).toBeLessThan(0.001);
        way.setFromMatrixColumn(m, 2).normalize();
        expect(way.angleTo(head.setFromMatrixColumn(bones[B.eyeR]!.matrixWorld, 2).normalize())).toBeLessThan(0.001);
        heads[seat]!.push(new THREE.Vector3().setFromMatrixColumn(bones[B.head]!.matrixWorld, 2).normalize());
        expect(mood.x).toBeGreaterThan(0.05);
      }
    }
    for (const seat of [0, 1]) {
      const sorted = off[seat]!.sort((a, b) => a - b);
      expect(sorted[Math.floor(sorted.length / 2)]!).toBeLessThan(0.12);
      expect(heads[seat]!.at(-1)!.angleTo(heads[seat]![0]!)).toBeGreaterThan(0.005);
    }
  });
});
