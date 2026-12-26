import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { finishOf, type Film } from '../src/match/film.ts';
import { waysOf } from '../src/match/options.ts';
import { Session, newSave } from '../src/match/session.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import type { Shot } from '../src/view/camera.ts';
import { behind, paceOf, sceneAt, scenesOf } from '../src/view/cinema.ts';
import { ballIn, sees, where } from '../src/view/follow.ts';
import { setupFor } from './helpers.ts';

/** Points that somebody finishes, in matches in which I smash and play rulos towards the sides whenever I can. */
function finishes(setup: MatchSetup, enough: number): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setup, 0));
  for (let n = 0; out.length < enough;) {
    s.skip();
    if (s.over) break;
    s.begin();
    for (let m = s.moment(); m.kind !== 'done'; m = s.moment()) {
      if (m.kind !== 'shot') {
        s.run();
        continue;
      }
      const r = s.rally!;
      const choice = { ...decide(r, newChoice()) };
      const high = waysOf(r).find((w) => w.shots.includes('kick'));
      n++;
      s.play(high ? { ...choice, contact: high.kind, shot: high.shots.includes('rulo') && n % 4 < 2 ? 'rulo' : n % 3 ? 'kick' : 'smash', power: (n % 5) / 4, spin: 0.6, tx: (n % 2 ? 1 : -1) * (3 + (n % 7) / 5), ty: 3.5 + (n % 4) } : choice);
    }
    const f = s.film!;
    if (['winner', 'dropped', 'porTres', 'porCuatro', 'cameBack'].includes(finishOf(f)) && f.strokes.at(-1)!.shot !== 'serve') out.push(f);
    s.finish();
  }
  return out;
}

const bombers = (seed: number): MatchSetup => {
  const setup = setupFor(seed);
  const [a, b] = setup.pairs;
  const pair = (p: typeof a): typeof a => ({ ...p, players: [0, 1].map((i) => {
    const q = p.players[i as 0 | 1];
    return makePlayer({ id: q.id, name: q.name, rating: 3.5, side: q.side, style: 'bomber' });
  }) as unknown as typeof a.players });
  return { ...setup, pairs: [pair(a), pair(b)] };
};

describe('the ball stays in the picture when a point is finished', () => {
  const reel = Array.from({ length: 12 }, (_, i) => i + 1).flatMap((seed) => finishes(bombers(seed), 40));
  const shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 };
  /** Upright phones, short and tall, and a wide screen. */
  const screens = [0.45, 0.56, 1.7];
  const ours = reel.filter((f) => f.over!.winner === 0);
  const theirs = reel.filter((f) => f.over!.winner === 1 && ['porTres', 'porCuatro', 'cameBack'].includes(finishOf(f)));

  test('there is something to look at', () => {
    const sideways = ours.filter((f) => Math.abs(f.strokes.at(-1)!.path.marks.find((m) => m.on !== 'turf')?.x ?? 0) > 4.8);
    expect(sideways.length).toBeGreaterThan(5);
    expect(new Set(ours.map(finishOf)).size).toBeGreaterThan(2);
    expect(theirs.length).toBeGreaterThan(0);
  });

  test.each(screens)('ours: from the hit until the ball is dead, on a screen of %d', (aspect) => {
    for (const f of ours) {
      const last = f.strokes.at(-1)!;
      const scenes = scenesOf(f, aspect);
      const hero = behind(f, last, aspect);
      const walls = last.path.marks.filter((m) => m.on !== 'net' && last.at + m.t < f.over!.at);
      // Every bounce, on the floor and on the walls, comes before the ordinary camera takes over.
      if (finishOf(f) !== 'cameBack') for (const m of walls.slice(0, 2)) expect(sceneAt(scenes, last.at + m.t) !== null || last.at + m.t <= hero.until).toBe(true);
      for (let t = last.at + 0.03; t < f.over!.at; t += 0.03) {
        const scene = sceneAt(scenes, t);
        if (!scene && t > hero.until) break;
        (scene?.shoot ?? hero.shoot)(t, shot);
        expect(sees(shot, ballIn(f, t), aspect)).toBe(true);
      }
    }
  });

  test('a ball that drops from the fence is seen from close by, and never past a player', () => {
    const drops = ours.filter((f) => finishOf(f) === 'dropped');
    expect(drops.length).toBeGreaterThan(3);
    for (const f of drops) {
      const last = f.strokes.at(-1)!;
      const at = last.at + last.path.marks.find((m) => m.held)!.t;
      const scenes = scenesOf(f, 0.45);
      const scene = sceneAt(scenes, at)!;
      scene.shoot!(at, shot);
      const b = ballIn(f, at);
      expect(shot.pos.distanceTo(new THREE.Vector3(b.x, b.y, b.z))).toBeLessThan(6);
      // On their half, inside the walls.
      expect(shot.pos.z).toBeLessThan(0);
      expect(Math.abs(shot.pos.x)).toBeLessThan(5);
      expect(paceOf(scenes, at)).toBeLessThan(0.75);
      expect(sceneAt(scenes, f.over!.at)).toBe(scene);
    }
  });

  test('theirs: they are gone from the picture for a blink at most', () => {
    for (const f of theirs) {
      const last = f.strokes.at(-1)!;
      const scenes = scenesOf(f, 0.45);
      let lost = 0;
      for (let t = last.at + 0.03; t < f.over!.at; t += 0.03) {
        const scene = sceneAt(scenes, t);
        expect(scene).not.toBeNull();
        scene!.shoot!(t, shot);
        if (!sees(shot, ballIn(f, t), 0.45)) lost += 0.03;
      }
      expect(lost).toBeLessThan(0.25);
    }
  });

  test('nobody stands on top of the camera', () => {
    for (const f of ours) {
      const last = f.strokes.at(-1)!;
      const hero = behind(f, last, 0.45);
      for (let t = last.at; t < hero.until; t += 0.1) {
        hero.shoot(t, shot);
        for (const seat of [0, 1, 2, 3]) {
          const p = where(f, seat, t);
          expect(Math.hypot(p.x - shot.pos.x, p.z - shot.pos.z)).toBeGreaterThan(0.6);
        }
      }
    }
  });
});
