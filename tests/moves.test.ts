/** How bodies move between two strokes: what is in the recordings, how a body chooses from them, and what becomes of it on court. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { B } from '../src/view/figure.ts';
import { Mover, type Wish } from '../src/view/flow.ts';
import { C, FINE, moves, rowOf, standOf, stepOf, WIDTH } from '../src/view/moves.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const row = (): Float32Array => new Float32Array(WIDTH);
const three = (r: Float32Array, k: number): THREE.Vector3 => new THREE.Vector3(r[k], r[k + 1], r[k + 2]);

describe('a recording', () => {
  const { pieces } = moves();

  test('is of a body that could be real', () => {
    expect(pieces.length).toBeGreaterThan(100);
    pieces.forEach((p, i) => {
      let last = rowOf(i, false, 0, row());
      for (let t = 1; t < p.long - 1; t++) {
        const now = rowOf(i, false, t, row());
        const where = `${p.name} at ${t}`;
        expect(now[C.hip], where).toBeGreaterThan(0.55);
        expect(now[C.hip], where).toBeLessThan(1.15);
        for (const k of [C.upL, C.foreL, C.upR, C.foreR]) expect(Math.abs(three(now, k).length() - 1), where).toBeLessThan(0.16);
        expect(Math.hypot(now[C.x]! - last[C.x]!, now[C.z]! - last[C.z]!) * FINE, where).toBeLessThan(8);
        expect(Math.abs(now[C.front]! - last[C.front]!) * FINE, where).toBeLessThan(9);
        last = now;
      }
    });
  });

  test('has feet that stand in one place until they make a step, and both of them within reach of the hips', () => {
    const slips: number[] = [];
    const far: number[] = [];
    pieces.forEach((p, i) => {
      for (const foot of [0, 1] as const) {
        const o = foot ? C.footR : C.footL;
        for (let t = 3; t < p.long - 3; t += 3) {
          const step = stepOf(i, false, foot, t);
          expect(t >= step.from && t <= step.to).toBe(true);
          const now = rowOf(i, false, t, row());
          if (step.up || t - step.from < 4 || step.to - t < 4) continue;
          const [x, z] = standOf(i, false, foot, t);
          slips.push(Math.hypot(now[o]! - x, now[o + 1]! - z));
          far.push(Math.hypot(now[o]! - now[C.x]!, now[o + 1]! - now[C.z]!));
        }
      }
    });
    slips.sort((a, b) => a - b);
    expect(slips[Math.floor(slips.length * 0.98)]).toBeLessThan(0.03);
    expect(Math.max(...far)).toBeLessThan(1.05);
  });

  test('is the same in a mirror, with left and right the other way around', () => {
    for (const i of [0, 40, pieces.length - 1]) for (const t of [10, 45.5]) {
      const [a, b] = [rowOf(i, false, t, row()), rowOf(i, true, t, row())];
      expect(b[C.x]).toBeCloseTo(-a[C.x]!, 5);
      expect(b[C.z]).toBeCloseTo(a[C.z]!, 5);
      expect(b[C.hip]).toBeCloseTo(a[C.hip]!, 5);
      expect(b[C.twist]).toBeCloseTo(-a[C.twist]!, 5);
      expect(three(b, C.upL).x).toBeCloseTo(-three(a, C.upR).x, 5);
      expect(three(b, C.foreR).z).toBeCloseTo(three(a, C.foreL).z, 5);
      expect(b[C.footL + 1]).toBeCloseTo(a[C.footR + 1]!, 5);
      expect(stepOf(i, true, 0, t)).toEqual(stepOf(i, false, 1, t));
    }
  });
});

describe('a body that chooses from them', () => {
  /** Goes on for a few seconds at one speed, and says how it went in the last ones. */
  const goes = (x: number, z: number, more: Partial<Wish> = {}): { speeds: number[]; hips: number[]; wide: number[]; mover: Mover } => {
    const mover = new Mover();
    const wish: Wish = { v: { x, z }, at: (u) => ({ x: x * u, z: z * u }), turn: () => 0, feet: null, habit: { hip: 0.95, pitch: 0.35, wide: 0.55 }, calm: 0, split: null, ...more };
    const [speeds, hips, wide]: [number[], number[], number[]] = [[], [], []];
    for (let t = 0; t < 4; t += 1 / 60) {
      mover.step(1 / 60, wish);
      if (t < 1) continue;
      const { moment: { hip, feet: [a, b] }, going: { root } } = mover.flow();
      speeds.push(Math.hypot(root.x - x, root.z - z));
      hips.push(hip);
      wide.push(Math.hypot(a.x - b.x, a.z - b.z));
    }
    return { speeds, hips, wide, mover };
  };
  const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

  test('finds somebody who goes the same way, about as fast', () => {
    for (const [x, z] of [[0, 0], [0, 1.5], [0, 4], [1.5, 0], [-1.5, 0], [0, -1.5], [1.5, 2.5]] as const) {
      const { speeds } = goes(x, z);
      expect(mean(speeds), `${x}, ${z}`).toBeLessThan(0.35 + 0.16 * Math.hypot(x, z));
    }
  });

  test('stands wide and low when it plays well, and closer and higher when it doesn\'t', () => {
    const pro = goes(0, 0, { habit: { hip: 0.94, pitch: 0.42, wide: 0.62 } });
    const fun = goes(0, 0, { habit: { hip: 1, pitch: 0.1, wide: 0.3 } });
    expect(mean(pro.wide)).toBeGreaterThan(0.45);
    expect(mean(pro.wide)).toBeGreaterThan(mean(fun.wide) + 0.1);
    expect(mean(pro.hips)).toBeLessThan(mean(fun.hips));
  });

  test('does not do the same bit over and over again while it waits', () => {
    const mover = new Mover();
    const wish: Wish = { v: { x: 0, z: 0 }, at: () => ({ x: 0, z: 0 }), turn: () => 0, feet: null, habit: { hip: 0.95, pitch: 0.35, wide: 0.55 }, calm: 0, split: null };
    const began = new Map<string, number>();
    let was = 0;
    for (let t = 0; t < 20; t += 1 / 60) {
      mover.step(1 / 60, wish);
      if (mover.changes === was) continue;
      was = mover.changes;
      const [name, at] = mover.plays.split(' ');
      const key = `${name} ${Math.round(Number(at) / 20)}`;
      began.set(key, (began.get(key) ?? 0) + 1);
    }
    expect(began.size).toBeGreaterThan(3);
    expect(Math.max(...began.values())).toBeLessThan(6);
  });

  test('is off the floor in time for a split step', () => {
    const { mover } = goes(0, 0);
    let left = 0.35;
    let flew = Infinity;
    for (let i = 0; i < 40; i++, left -= 1 / 60) {
      mover.step(1 / 60, { v: { x: 0, z: 0 }, at: () => ({ x: 0, z: 0 }), turn: () => 0, feet: null, habit: { hip: 0.94, pitch: 0.42, wide: 0.62 }, calm: 0, split: mover.splits ? null : left });
      if (mover.flow().moment.feet.every((f) => f.k >= 0)) flew = Math.min(flew, Math.abs(left));
    }
    expect(flew).toBeLessThan(0.06);
  });
});

describe('on court', () => {
  const s = new Session(newSave(setupFor(4), 0));
  const films: Film[] = [];
  while (!s.over && films.length < 14) {
    films.push(...s.skip().map((p) => p.film));
    if (s.over) break;
    s.begin();
    while (stepOn(s));
    s.settle();
    films.push(s.film!);
    s.finish();
  }
  const troupe = (left: readonly boolean[]): Troupe => {
    const t = new Troupe();
    t.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), left, () => ({ group: new THREE.Group(), leave: () => {} }));
    return t;
  };
  const watch = (on: Troupe, f: Film, each: (t: number) => void): void => {
    for (let t = 0; t < f.over!.at; t += 1 / 60) {
      const [, x, y, z] = ballAt(f, t);
      on.update(f, t, 1 / 60, { x, y: z, z: -y });
      each(t);
    }
  };
  const at = (on: Troupe, seat: number, bone: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(on.actors[seat]!.figure.bones[bone]!.matrixWorld);

  test('everybody moves along with a recording most of the time, and nobody\'s hips jump', () => {
    const on = troupe([false, true, false, true]);
    let [flows, all] = [0, 0];
    const pushes: number[] = [];
    for (const f of films.slice(0, 8)) {
      const was: THREE.Vector3[][] = [[], [], [], []];
      watch(on, f, () => on.actors.forEach(({ puppet }, seat) => {
        all++;
        if (puppet.flowing > 0.5) flows++;
        const list = was[seat]!;
        list.push(at(on, seat, B.pelvis));
        if (list.length > 3) list.shift();
        if (list.length === 3) pushes.push(Math.abs(list[0]!.y - 2 * list[1]!.y + list[2]!.y) * 3600);
      }));
    }
    expect(flows / all).toBeGreaterThan(0.55);
    pushes.sort((a, b) => a - b);
    expect(pushes[Math.floor(pushes.length * 0.99)]).toBeLessThan(60);
    expect(pushes.at(-1)).toBeLessThan(420);
  });

  test('the free hand swings along in a run, on the other side of the leg that goes forward', () => {
    const on = troupe([false, false, false, false]);
    const [hand, foot]: [number[], number[]] = [[], []];
    for (const f of films) watch(on, f, (t) => on.actors.forEach(({ cue, puppet }, seat) => {
      const v = Math.hypot(cue.vx, cue.vz);
      if (v < 2.5 || puppet.flowing < 1 || puppet.course < 0.8 || f.strokes.some((q) => q.hitter === seat && Math.abs(q.at - t) < 0.8)) return;
      const along = (bone: number): number => ((at(on, seat, bone).x - cue.x) * cue.vx + (at(on, seat, bone).z - cue.z) * cue.vz) / v;
      hand.push(along(B.handL));
      foot.push(along(B.footL));
    }));
    expect(hand.length).toBeGreaterThan(300);
    const [mh, mf] = [mean(hand), mean(foot)];
    const both = hand.reduce((sum, h, i) => sum + (h - mh) * (foot[i]! - mf), 0);
    expect(both).toBeLessThan(0);
  });
  const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

  test('good players wait in a rally like professionals on television: bent forward, wide at the net, and low between the strokes as well', () => {
    /** Somebody of this level between two strokes: how far the back leans in degrees, how far the feet are apart at the net, and how much the hips go up and down. */
    const waits = (green: number): { leans: number; wide: number; bobs: number } => {
      const on = troupe([false, false, false, false]);
      const [leans, wide, hips]: [number[], number[], number[]] = [[], [], []];
      for (const film of films.slice(0, 10)) {
        const f = { ...film, green: [green, green, green, green] } as Film;
        watch(on, f, (t) => on.actors.forEach(({ cue, puppet }, seat) => {
          if (t < 1 || puppet.flowing < 1 || Math.hypot(cue.vx, cue.vz) > 1 || f.strokes.some((q) => q.hitter === seat && Math.abs(q.at - t) < 0.5)) return;
          const [hip, shoulder] = [at(on, seat, B.thighL).add(at(on, seat, B.thighR)).divideScalar(2), at(on, seat, B.armAL).add(at(on, seat, B.armAR)).divideScalar(2)];
          const back = shoulder.sub(hip);
          leans.push((Math.acos(back.y / back.length()) * 180) / Math.PI);
          hips.push(hip.y);
          const [a, b] = [at(on, seat, B.footL), at(on, seat, B.footR)];
          if (Math.abs(cue.z) < 4.5) wide.push(Math.hypot(a.x - b.x, a.z - b.z));
        }));
      }
      expect(wide.length).toBeGreaterThan(200);
      const part = (list: number[], k: number): number => list.sort((a, b) => a - b)[Math.floor(k * list.length)]!;
      return { leans: part(leans, 0.5), wide: part(wide, 0.5), bobs: part(hips, 0.9) - part(hips, 0.1) };
    };
    const [pro, fun] = [waits(0), waits(1)];
    expect(pro.leans).toBeGreaterThan(25);
    expect(pro.leans).toBeLessThan(40);
    expect(pro.wide).toBeGreaterThan(0.6);
    expect(pro.bobs).toBeLessThan(0.17);
    expect(fun.leans).toBeLessThan(pro.leans - 5);
    expect(fun.wide).toBeLessThan(pro.wide - 0.1);
  });

  test('the same film looks the same every time', () => {
    const [a, b] = [troupe([false, true, false, false]), troupe([false, true, false, false])];
    const seen: number[][] = [[], []];
    [a, b].forEach((on, i) => watch(on, films[0]!, () => { for (let seat = 0; seat < 4; seat++) seen[i]!.push(at(on, seat, B.footL).x, at(on, seat, B.handL).y); }));
    expect(seen[0]).toEqual(seen[1]);
  });
});
