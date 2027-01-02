/** Four different people: no two alike, small habits only while nothing is being played, and nothing that an arm or a leg can't do. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { YOU, bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { HALF_LENGTH, HALF_WIDTH } from '../src/sim/court.ts';
import { closes, walkTo } from '../src/view/between.ts';
import { B, type Figure, type Look } from '../src/view/figure.ts';
import { ACTS, HANDS, KINDS, WAY, habitFor, looksTired, mannersOf, wayOf, type Habit, type Sort } from '../src/view/manner.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const STEP = 1 / 60;
const kinds = Object.keys(KINDS) as Sort[];
const named = (id: string): Look => dress(id, bodyOf(id), true);
const some = (face: string, more: Partial<Look> = {}): Look => ({ ...dress('A', { ...YOU, face, woman: face[0] === 'w' }, true), ...more });

describe('who does what', () => {
  test('no two of the four are alike, and somebody does the same in every match', () => {
    for (let i = 0; i < 60; i++) {
      const four = [0, 1, 2, 3].map((k) => named(`somebody ${4 * i + k}`));
      const manners = mannersOf(four);
      expect(new Set(manners).size).toBe(4);
      expect(mannersOf(four)).toEqual(manners);
    }
  });

  test('whoever has a manner of their own gets it, wherever they stand', () => {
    for (const manner of kinds) for (let seat = 0; seat < 4; seat++) {
      const four = ['m01', 'w02', 'm03', 'w04'].map((face, i) => some(face, { manner: i === seat ? manner : undefined }));
      expect(mannersOf(four)[seat]).toBe(manner);
    }
  });

  test('a walk goes on where it began, and is most people\'s own for whoever has none', () => {
    const at = (of: Sort, tired: number, round: number, goes = 1): number[] => [...wayOf(KINDS[of].walks, tired, round, goes, new Float32Array(WAY))];
    for (const k of kinds) {
      at(k, 0.5, 0).forEach((v, i) => expect(at(k, 0.5, 1)[i]).toBeCloseTo(v, 5));
      for (let u = 0; u < 1; u += 0.01) at(k, 0, u).forEach((v, i) => expect(Math.abs(at(k, 0, u + 0.01)[i]! - v), `${k} ${u}`).toBeLessThan(0.08));
    }
    expect(at('easy', 0, 0.3).every((v) => v === 0)).toBe(true);
    expect(at('easy', 1, 0.3)[3]).toBeGreaterThan(0.08);
  });

  test('the tired ones wipe their faces and put a hand on their hip, and at the end of a long match it shows', () => {
    const share = (tired: number, what: Habit): number => Array.from({ length: 400 }, (_, i) => habitFor(KINDS.proud, false, tired, true, i / 400)).filter((h) => h === what).length / 400;
    expect(share(1, 'wipe') + share(1, 'hip')).toBeGreaterThan(0.4);
    expect(share(0, 'wipe') + share(0, 'hip')).toBe(0);
    expect(looksTired(0.03, 0)).toBe(0);
    expect(looksTired(0.3, 0)).toBeGreaterThan(0.6);
    // A long rally does it for a moment.
    expect(looksTired(0, 1)).toBeGreaterThan(0.5);
  });

  test('nobody plays a lost stroke again with the net or a wall right beside them', () => {
    for (const kind of kinds) {
      const does = (room: boolean): Set<Habit> => new Set(Array.from({ length: 400 }, (_, i) => habitFor(KINDS[kind], true, 0.5, room, i / 400)));
      expect(does(true)).toContain('swish');
      expect(does(false)).not.toContain('swish');
    }
  });
});

/** Points with the ones that come after them. */
function pairs(seed: number, many: number): (readonly [Film, Film])[] {
  const all: Film[] = [];
  const s = new Session(newSave(setupFor(seed), 0));
  while (all.length < 4 * many) {
    all.push(...s.skip().map((p) => p.film));
    if (s.over) break;
    s.begin();
    while (stepOn(s));
    s.settle();
    all.push(s.film!);
    s.finish();
  }
  return all.slice(1).map((g, i) => [all[i]!, g] as const).filter(([f]) => f.next && !f.next.change).slice(0, many);
}

describe.each([['right', false], ['left', true]] as const)('between two points, with the racket in the %s hand', (_, left) => {
  const shown = pairs(3, 16);
  const troupe = new Troupe();
  troupe.cast(['m01', 'w05', 'm11', 'w08'].map((face, i) => some(face, { manner: kinds[(left ? 3 : 1) + i] })), [left, left, left, left], () => ({ group: new THREE.Group(), leave: () => {} }));
  const spots = (seat: number): Record<'racket' | 'hand' | 'free' | 'chest' | 'head', THREE.Vector3> => {
    const { bones } = troupe.actors[seat]!.figure;
    const at = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld);
    return { racket: at(B.racket), hand: at(left ? B.handL : B.handR), free: at(left ? B.handR : B.handL), chest: at(B.chest), head: at(B.head) };
  };
  /** Everything from just before the end of a point to the next serve. */
  const watch = (each: (seat: number, t: number, over: number, tired: boolean) => void): void => {
    shown.forEach(([one, two], i) => {
      const [f, g] = [one, two].map((film) => ({ ...film, tired: Array.from({ length: 4 }, () => (i % 2 ? 0.4 : 0)) })) as [Film, Film];
      const go = (film: Film, t: number): void => {
        const [, x, y, z] = ballAt(film, Math.max(0, t));
        troupe.update(film, t, STEP, { x, y: z, z: -y });
      };
      const ends = closes(f, 1.2);
      for (let t = f.over!.at - 1; t < ends; t += STEP) {
        go(f, t);
        for (let seat = 0; seat < 4; seat++) each(seat, 100 * i + t, 100 * i + f.over!.at, i % 2 === 1);
      }
      const walk = walkTo(troupe.places(g), troupe.steps(), g);
      const takes = troupe.needs(g, walk);
      walk.starting(-takes);
      troupe.enter(g, walk, -takes, true);
      for (let t = STEP - takes; t < g.strokes[0]!.at; t += STEP) {
        go(g, t);
        for (let seat = 0; seat < 4; seat++) each(seat, 100 * i + ends + takes + t, 100 * i + f.over!.at, i % 2 === 1);
      }
    });
  };
  const did = new Map<Habit, number>();
  const wrong = { early: 0, far: 0, fast: 0, low: 0, near: 0 };
  const walks = { all: 0, air: 0, whirls: 0 };
  const bent: Record<'fresh' | 'tired', number[]> = { fresh: [], tired: [] };
  /** On a walk: how far a knee is bent when the foot comes down, in degrees, how far that foot went, and how often it only made a tiny step. */
  const steps = { knees: [] as number[], far: [] as number[], tiny: 0 };
  const stood = [0, 1, 2, 3].map(() => [0, 1].map(() => ({ x: 0, z: 0, t: 0, up: false })));
  const kneeOf = ({ bones }: Figure, side: 'L' | 'R'): number => {
    const [hip, knee, ankle] = (['thigh', 'shin', 'foot'] as const).map((n) => new THREE.Vector3().setFromMatrixPosition(bones[B[`${n}${side}`]]!.matrixWorld));
    return 180 - (hip!.sub(knee!).angleTo(ankle!.sub(knee!)) * 180) / Math.PI;
  };
  let was: (ReturnType<typeof spots> & { turn: number })[] = [];
  let before = -Infinity;
  watch((seat, t, over, tired) => {
    const { puppet: p, cue: c, figure } = troupe.actors[seat]!;
    if (p.act && p.act.u < 1.5 * STEP) did.set(p.act.what, (did.get(p.act.what) ?? 0) + 1);
    // Nobody does anything of the kind before the walk, or goes on with it when there is something else to do.
    if (p.acting > 0 && t < over) wrong.early++;
    // With the net or a wall right beside them a swing through the air would go through it.
    if (p.act?.what === 'swish' && p.acting > 0.99 && Math.min(Math.abs(c.z), HALF_LENGTH - Math.abs(c.z), HALF_WIDTH - Math.abs(c.x)) < 1.3) wrong.near++;
    const now = { ...spots(seat), turn: p.turn };
    const long = figure.dims.upper + figure.dims.fore;
    const speed = Math.hypot(c.vx, c.vz);
    if (c.idle) {
      if (now.hand.distanceTo(now.racket) > 0.16) wrong.far++;
      if (Math.min(now.hand.y, now.free.y) < 0.3) wrong.low++;
      if (now.free.distanceTo(now.chest) > long + 0.35) wrong.far++;
      const old = was[seat];
      if (old && t - before < 2 * STEP) {
        // Playing the stroke again in the air is the fastest thing anybody does with their hands here.
        const most = p.act?.what === 'swish' ? 11 : 9;
        for (const k of ['hand', 'free'] as const) if (now[k].clone().sub(now.chest).distanceTo(old[k].clone().sub(old.chest)) / STEP > most) wrong.fast++;
      }
      if (old && t - before < 2 * STEP && Math.abs(now.turn - old.turn) / STEP > 5) walks.whirls++;
      if (speed > 0.6) {
        walks.all++;
        if (p.feet!.every((q) => q.k >= 0)) walks.air++;
      }
      if ((c.carry ?? 0) > 0.99) bent[tired ? 'tired' : 'fresh'].push(Math.hypot(now.head.x - now.chest.x, now.head.z - now.chest.z));
    }
    p.feet!.forEach((q, i) => {
      const old = stood[seat]![i]!;
      const up = q.k >= 0;
      if (up && !old.up) Object.assign(old, { x: q.x, z: q.z, t });
      else if (!up && old.up && c.idle && speed > 1 && speed < 2.3) {
        const far = Math.hypot(q.x - old.x, q.z - old.z);
        // In a mirror the left foot is the right one.
        steps.knees.push(kneeOf(figure, (i === 0) !== left ? 'L' : 'R'));
        steps.far.push(far);
        if (far < 0.35 && t - old.t < 0.2) steps.tiny++;
      }
      old.up = up;
    });
    was[seat] = now;
    if (seat === 3) before = t;
  });

  test('they walk with their legs nearly straight, in long steps', () => {
    const middle = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]!;
    expect(steps.knees.length).toBeGreaterThan(60);
    expect(middle(steps.knees)).toBeLessThan(21);
    expect(middle(steps.far)).toBeGreaterThan(1);
    expect(steps.tiny / steps.far.length).toBeLessThan(0.05);
  });

  test('everybody finds something to do with their hands', () => {
    expect(did.size).toBeGreaterThan(3);
    expect([...did.values()].reduce((a, b) => a + b, 0)).toBeGreaterThan(12);
  });

  test('hands stay with their arms, the racket stays in its hand, and none of it goes in jumps', () => {
    expect(wrong).toEqual({ early: 0, far: 0, fast: 0, low: 0, near: 0 });
  });

  test('a walk is a walk: hardly ever are both feet off the floor', () => {
    expect(walks.all).toBeGreaterThan(1000);
    expect(walks.air / walks.all).toBeLessThan(0.1);
  });

  test('nobody whirls around, however far they have to turn', () => {
    expect(walks.whirls).toBe(0);
  });

  test('whoever is tired hangs their head', () => {
    const mean = (a: number[]): number => a.reduce((n, v) => n + v, 0) / a.length;
    expect(mean(bent.tired)).toBeGreaterThan(mean(bent.fresh) + 0.02);
  });
});

test('every habit ends where it began, in its own time', () => {
  for (const [what, { long, at }] of Object.entries(ACTS)) {
    expect(long, what).toBeGreaterThan(3 * HANDS);
    for (let u = 0; u < 1; u += 0.01) {
      const [a, b] = [at(u), at(u + 0.01)];
      for (const k of ['r', 'l', 'd', 'brow'] as const) if (a[k] && b[k]) expect(Math.hypot(...a[k].map((v, i) => v - b[k]![i]!)) / (0.01 * long), `${what} ${k} ${u}`).toBeLessThan(k === 'd' ? 16 : 8);
    }
    expect(Math.abs((at(1).roll ?? 0) % (2 * Math.PI)), what).toBeCloseTo(0, 5);
    // And the hand never jumps: from one picture to the next it goes faster or slower by a few centimetres at the most.
    const spots = Array.from({ length: Math.floor(60 * long) }, (_, i) => at(i / 60 / long).r);
    const steps = spots.slice(1).map((r, i) => (r && spots[i] ? Math.hypot(...r.map((v, k) => v - spots[i]![k]!)) : 0));
    expect(Math.max(...steps.slice(1).map((v, i) => Math.abs(v - steps[i]!))), what).toBeLessThan(0.03);
  }
});
