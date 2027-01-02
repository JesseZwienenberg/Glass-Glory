/** Weight: nobody takes a foot off the floor while they still lean on it, no foot slides into its place, and nobody sprints on the spot (Jesse, 1 January: "Look how ridiculous the players in white move"). */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, overFor, type Film } from '../src/match/film.ts';
import { HALF_WIDTH } from '../src/sim/court.ts';
import { Balance } from '../src/view/balance.ts';
import { stand, type Foot } from '../src/view/feet.ts';
import { B, type Figure } from '../src/view/figure.ts';
import type { P2 } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { films } from './helpers.ts';
import './on-disk.ts';

const DT = 1 / 60;

describe('the hips', () => {
  const feet = (): [Foot, Foot] => [stand({ x: 0.28, z: 0, yaw: 0 }), stand({ x: -0.28, z: 0, yaw: 0 })];
  const still = { path: (): P2 => ({ x: 0, z: 0.06 }), weight: { x: 0, z: 0 }, free: () => 1, size: 1 };

  test('stay where the body is on two feet', () => {
    const b = new Balance();
    for (let i = 0; i < 90; i++) b.step(DT, { ...still, feet: feet() });
    expect(Math.hypot(b.off.x, b.off.z)).toBeLessThan(0.005);
  });

  test('go to the foot that stands before the other one leaves the floor, and never far', () => {
    const b = new Balance();
    const [left, right] = feet();
    const at: number[] = [];
    for (let t = 0; t < 3.5; t += DT) {
      // The right foot goes up after 0.5 seconds, and is down again 0.3 seconds later.
      Object.assign(right, t < 0.5 ? { k: -1, lifts: 0.5 - t } : t < 0.8 ? { k: (t - 0.5) / 0.3, left: 0.8 - t } : { k: -1, lifts: Infinity, left: Infinity });
      b.step(DT, { ...still, feet: [left, right] });
      at.push(b.off.x);
    }
    expect(at[Math.round(0.5 / DT)]).toBeGreaterThan(0.01);
    expect(Math.max(...at.map(Math.abs))).toBeLessThan(0.131);
    expect(Math.abs(at.at(-1)!)).toBeLessThan(0.005);
  });

  test('are exactly where the stroke wants them on the ball', () => {
    const b = new Balance();
    const [left, right] = feet();
    Object.assign(right, { k: 0.1, left: 5 });
    for (let t = 0; t < 1; t += DT) b.step(DT, { ...still, feet: [left, right], free: (u) => Math.min(1, Math.max(0, (1 - t - u) / 0.25)) });
    expect(Math.hypot(b.off.x, b.off.z)).toBeLessThan(0.01);
  });
});

/** One player in one picture, at second `t`. Who is outside the court isn't in it, so two pictures after each other can be a second apart. */
interface Seen { t: number; sprints: boolean; hips: THREE.Vector3; up: THREE.Vector3; feet: { on: boolean; ankle: THREE.Vector3; toe: THREE.Vector3; yaw: number }[]; near: number; v: P2; raised: number }
const at = (f: Figure, bone: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(f.bones[bone]!.matrixWorld);

describe('in a rally of good players', () => {
  const all: { size: number; seen: Seen[] }[] = [];
  let minutes = 0;
  // Five points as they come, and three with a ball from outside the court: then the others go back and come in again.
  const some: Film[] = [];
  let outside = 0;
  for (const film of films(0.5)) {
    const out = film.strokes.some((s) => Math.abs(s.contact.x) > HALF_WIDTH + 0.1);
    if (some.length < 5 || out) some.push(film);
    if (some.length > 5 && out) outside++;
    if (outside === 3) break;
  }
  for (const film of some) {
    const troupe = new Troupe();
    troupe.loose = false;
    troupe.cast(film.left.map((_, k) => dress(`p${k}`, bodyOf(`p${k}`), k < 2)), film.left, () => ({ group: new THREE.Group(), leave: () => {} }));
    const seen: Seen[][] = [[], [], [], []];
    const first = film.strokes[0]!.at + 0.1;
    for (let t = 0; t < film.over!.at; t += DT) {
      const [, x, y, z] = ballAt(film, t);
      troupe.update(film, t, DT, { x, y: z, z: -y });
      if (t < first) continue;
      troupe.actors.forEach((a, seat) => {
        if (t > overFor(film, seat) || a.cue.out) return;
        const own = film.strokes.filter((s) => s.hitter === seat).map((s) => Math.abs(s.at - t));
        const [hips, chest, neck] = [B.pelvis, B.chest, B.neck].map((b) => at(a.figure, b)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
        // Whoever has the racket in the left hand has their feet the other way around: see `Puppet.feet`.
        const feet = a.puppet.feet!.map((f, i) => {
          const left = (i === 0) !== a.puppet.left;
          return { on: f.k < 0 && f.up < 0.01, ankle: at(a.figure, left ? B.footL : B.footR), toe: at(a.figure, left ? B.toeL : B.toeR), yaw: f.yaw };
        });
        seen[seat]!.push({ t, sprints: a.puppet.mover?.plays.startsWith('w_run_fast') ?? false, hips, up: neck.sub(chest).normalize(), feet, near: Math.min(9, ...own), v: { x: a.cue.vx, z: a.cue.vz }, raised: a.puppet.raised * a.puppet.free });
      });
    }
    seen.forEach((s, seat) => {
      minutes += (s.length * DT) / 60;
      all.push({ size: troupe.actors[seat]!.puppet.size, seen: s });
    });
  }

  test('no foot slides over the floor', () => {
    let slides = 0;
    for (const { seen } of all) for (const i of [0, 1]) {
      const floor = seen.map((s) => s.feet[i]!.toe.y).sort((a, b) => a - b)[Math.floor(seen.length * 0.15)]!;
      let from: THREE.Vector3 | null = null;
      seen.forEach((s, n) => {
        const was = seen[n - 1]?.feet[i];
        const is = s.feet[i]!;
        const fast = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z) / DT;
        // A foot that turns on its heel or on its toes doesn't slide.
        const skids = was && s.near > 0.5 && is.toe.y < floor + 0.02 && Math.min(fast(is.toe, was.toe), fast(is.ankle, was.ankle)) > 0.35;
        if (skids) from ??= was.toe;
        else if (from) {
          if (was && Math.hypot(was.toe.x - from.x, was.toe.z - from.z) > 0.06) slides++;
          from = null;
        }
      });
    }
    // 36 of them before, every minute and for every player.
    expect(slides / minutes).toBeLessThan(3);
  });

  test('whoever has one foot up has their weight on the other one', () => {
    let long = 0;
    for (const { size, seen } of all) {
      let since = 0;
      seen.forEach((s, n) => {
        const [before, after] = [seen[n - 5], seen[n + 5]];
        const on = s.feet.filter((f) => f.on);
        let off = 0;
        if (before && after && on.length === 1 && s.near > 0.9) {
          const foot = on[0]!;
          const weight = { x: s.hips.x + 0.28 * size * s.up.x, z: s.hips.z + 0.28 * size * s.up.z };
          // Where the floor has to push for that, whether they stand still or fall to the other foot.
          const push = ((s.hips.y + 0.12) / 9.81) * 144;
          const pushed = { x: weight.x - (before.hips.x + after.hips.x - 2 * s.hips.x) * push, z: weight.z - (before.hips.z + after.hips.z - 2 * s.hips.z) * push };
          const middle = { x: foot.ankle.x + 0.06 * Math.sin(foot.yaw), z: foot.ankle.z + 0.06 * Math.cos(foot.yaw) };
          off = Math.min(...[weight, pushed].map((p) => Math.hypot(p.x - middle.x, p.z - middle.z))) / size;
        }
        since = off > 0.33 ? since + 1 : 0;
        if (since === 8) long++;
      });
    }
    expect(long / minutes).toBeLessThan(12);
  });

  test('hips that go up for feet that are close together never set off at full speed', () => {
    // How much faster that goes from one picture to the next, in metres.
    const jerks = all.flatMap(({ seen }) => seen.slice(2).map((s, n) => (s.t - seen[n]!.t < 2.5 * DT ? Math.abs(s.raised - 2 * seen[n + 1]!.raised + seen[n]!.raised) : 0)));
    expect(Math.max(...all.flatMap(({ seen }) => seen.map((s) => s.raised)))).toBeGreaterThan(0.03);
    // It was up to 3.8 cm.
    expect(Math.max(...jerks)).toBeLessThan(0.02);
  });

  test('nobody makes the steps of a sprint at the pace of a jog', () => {
    let [sprints, longest] = [0, 0];
    for (const { seen } of all) {
      let slow = 0;
      for (const s of seen) {
        if (s.sprints) sprints++;
        slow = s.sprints && Math.hypot(s.v.x, s.v.z) < 3 ? slow + DT : 0;
        longest = Math.max(longest, slow);
      }
    }
    expect(sprints).toBeGreaterThan(60);
    // Only while they get going. Before, whoever went back behind a ball from outside did it for up to two seconds.
    expect(longest).toBeLessThan(0.3);
  });
});
