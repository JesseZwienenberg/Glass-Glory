/**
 * The film crew: picks the moments of a point that deserve a camera of their own, and says where it stands. Those are the trick
 * shots, filmed from close by and only for a moment. Every other ball, winners too, belongs to the ordinary cameras: the match goes on.
 */
import * as THREE from 'three';
import { teamOf } from '../sim/court.ts';
import { place, type Film, type Stroke } from '../match/film.ts';
import type { Trick } from '../match/tricks.ts';
import type { Shot } from './camera.ts';
import { stanceFor, swingOf } from './motion.ts';
import { techniqueOf } from './strokes.ts';
import { clamp, looks, mix, smooth, toScene, type P2 } from './space.ts';

export type Camera = (t: number, out: Shot) => void;

export interface Scene {
  /** Film time at which it starts and ends. The camera jumps there and back. */
  from: number;
  to: number;
  /** Where the camera is at a moment of the film. Null for the ordinary one: then it is only slow. */
  shoot: Camera | null;
  /** Film time around which it is slow. */
  at: number;
}

/** How fast the film runs at its slowest, seconds around the hit in which it does, and seconds to get there and back. */
const SLOW = 0.45;
const SLOWEST = [-0.12, 0.08] as const;
const EASE = 0.25;
/** Seconds that a trick is in the picture before and after the hit. A turn on the spot takes longer. */
const BEFORE = 0.42;
const SPIN = 0.95;
const AFTER = 0.36;

/**
 * From where a trick is best seen, in degrees around the player: 0 is from the net, 180 from behind,
 * and more is towards the side of the free hand. The camera walks from the first to the second. It
 * stays on our side of whoever it films, because that is where the hall is worth looking at.
 */
const ANGLES: Record<Trick, { us: readonly [number, number]; them: readonly [number, number] }> = {
  under: { us: [205, 140], them: [-20, 45] },
  tweener: { us: [215, 160], them: [35, -8] },
  back: { us: [170, 225], them: [15, 60] },
  blind: { us: [150, 105], them: [40, 0] },
  spin: { us: [215, 150], them: [-35, 25] },
};

const FOV = 40;
const newShot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV });
const rad = THREE.MathUtils.degToRad;
/** How far to stand back so that this many metres fit across the screen. */
const awayFor = (across: number, aspect: number): number => Math.max(3.4, across / (2 * Math.tan(rad(FOV / 2)) * Math.min(1.1, aspect)));

/** Where somebody stands while they hit this ball. */
function standing(film: Film, s: Stroke): P2 {
  const c = s.contact;
  return stanceFor(s.hitter, film.left[s.hitter] ?? false, { t: s.at, kind: swingOf(s.shot, c, s.trick), at: toScene(c.x, c.y, c.z) }, techniqueOf(film.green[s.hitter] ?? 1));
}

const spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** How far the nearest of the others is from the line between the camera and somebody who hits the ball. */
function room(film: Film, s: Stroke, at: P2, eye: P2): number {
  const [dx, dz] = [eye.x - at.x, eye.z - at.z];
  const long = dx * dx + dz * dz;
  return Math.min(...[0, 1, 2, 3].filter((i) => i !== s.hitter).map((i) => {
    const { x, y } = place(film, i, s.at, spot);
    const k = clamp(((x - at.x) * dx - (y + at.z) * dz) / long, 0, 1.1);
    // Whoever stands behind them is no trouble.
    return k <= 0 ? 9 : Math.hypot(x - at.x - dx * k, y + at.z + dz * k);
  }));
}

/** The first of these places with nobody in the way, or else the one with the most room. */
function clearest<T>(options: readonly T[], roomAt: (o: T) => number): T {
  const free = options.map(roomAt);
  const first = free.findIndex((r) => r > 0.9);
  return options[first < 0 ? free.indexOf(Math.max(...free)) : first]!;
}

/** Stands at this angle and distance from a place, but never outside the side walls. */
function from(out: Shot, at: P2, angle: number, away: number, height: number): void {
  const dx = clamp(at.x + Math.sin(angle) * away, -4.6, 4.6) - at.x;
  out.pos.set(at.x + dx, height, at.z + Math.sign(Math.cos(angle)) * Math.sqrt(Math.max(1, away * away - dx * dx)));
}

/** A walk around one player, from close by. */
function around(film: Film, s: Stroke, start: number, end: number, aspect: number): Camera {
  const at = standing(film, s);
  const { hitter } = s;
  const [a, b] = ANGLES[s.trick!][teamOf(hitter) === 0 ? 'us' : 'them'];
  const side = film.left[hitter] ? -1 : 1;
  const away = awayFor(2.5, aspect);
  const turned = looks(hitter) > 0 ? 0 : 180;
  const eye = newShot();
  // The moment of the hit counts, and that is a bit past halfway.
  const other = clearest([0, 25, -25, 45, -45], (o) => {
    from(eye, at, rad(mix(a, b, 0.6) * side + turned + o), away, 0);
    return room(film, s, at, eye.pos);
  });
  return (t, out) => {
    from(out, at, rad(mix(a, b, (t - start) / (end - start)) * side + turned + other), away, 1.55);
    out.look.set(at.x, 1.12, at.z);
    out.fov = FOV;
  };
}

/** The scenes of a point as far as it has been played, in order. `aspect` is width by height of the screen. */
export function scenesOf(film: Film, aspect: number): Scene[] {
  return film.strokes.flatMap((s, i) => {
    if (!s.trick) return [];
    const from = s.at - (s.trick === 'spin' ? SPIN : BEFORE);
    // Away again before the next ball asks for attention.
    const to = Math.min(s.at + AFTER, (film.strokes[i + 1]?.at ?? Infinity) - 0.15);
    // In the middle of a rally their ball comes to us, and whoever has to run for it cannot do without the court.
    const running = teamOf(s.hitter) === 1 && (i < film.strokes.length - 1 || film.over?.winner !== 1);
    return [{ from, to, shoot: running ? null : around(film, s, from, to, aspect), at: s.at }];
  });
}

/** The scene at a moment of the film: the last one that has started and is not over. */
export const sceneAt = (scenes: readonly Scene[], t: number): Scene | null => scenes.findLast((s) => s.shoot && t >= s.from && t < s.to) ?? null;

/** How fast the film may run at this moment. */
export function paceOf(scenes: readonly Scene[], t: number): number {
  let pace = 1;
  for (const { at } of scenes) {
    const off = Math.max(0, at + SLOWEST[0] - t, t - at - SLOWEST[1]);
    pace = Math.min(pace, SLOW + (1 - SLOW) * smooth(off / EASE));
  }
  return pace;
}
