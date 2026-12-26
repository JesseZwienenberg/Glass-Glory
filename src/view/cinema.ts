/**
 * The film crew: picks the moments of a point that deserve a camera of their own, and says where it
 * stands. Trick shots are filmed from close by, a ball that leaves the court is caught outside, and
 * whoever did it gets a moment afterwards. Every other ball belongs to the ordinary cameras.
 */
import * as THREE from 'three';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { ballAt, finishOf, place, type Film, type Finish, type Stroke } from '../match/film.ts';
import type { Trick } from '../match/tricks.ts';
import type { Shot } from './camera.ts';
import { stanceFor, swingOf } from './motion.ts';
import { clamp, looks, mix, smooth, toScene, type P2, type P3 } from './space.ts';

type Camera = (t: number, out: Shot) => void;

export interface Scene {
  /** Film time at which it starts and ends. */
  from: number;
  to: number;
  /** The camera jumps there and back. Otherwise it glides. */
  cut: boolean;
  /** How fast the film runs at its slowest, and between which moments. */
  slow: number;
  slowest: readonly [number, number];
  /** Where the camera is at a moment of the film. Null for the ordinary one: then it is only slow. */
  shoot: Camera | null;
  /** The winner gets a moment, so the film goes on a little longer. */
  glory?: true;
}

/** Finishes that everybody in the hall gets up for, whoever hit them. */
const BIG: ReadonlySet<Finish> = new Set<Finish>(['porTres', 'porCuatro', 'cameBack']);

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
  return stanceFor(s.hitter, film.left[s.hitter] ?? false, { t: s.at, kind: swingOf(s.shot, c, s.trick), at: toScene(c.x, c.y, c.z) });
}

const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const where = (film: Film, seat: number, t: number): P2 => {
  place(film, seat, t, spot);
  return { x: spot.x, z: -spot.y };
};

/** How far the nearest of the others is from the line between the camera and somebody, when they hit the ball or at another moment. */
function room(film: Film, s: Stroke, at: P2, eye: P2, t = s.at): number {
  const [dx, dz] = [eye.x - at.x, eye.z - at.z];
  const long = dx * dx + dz * dz;
  return Math.min(...[0, 1, 2, 3].filter((i) => i !== s.hitter).map((i) => {
    const p = where(film, i, t);
    const k = clamp(((p.x - at.x) * dx + (p.z - at.z) * dz) / long, 0, 1.1);
    // Whoever stands behind them is no trouble.
    return k <= 0 ? 9 : Math.hypot(p.x - at.x - dx * k, p.z - at.z - dz * k);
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

const ball = (film: Film, t: number): P3 => {
  const [, x, y, z] = ballAt(film, t);
  return toScene(x, y, z);
};

/** Low on our side of the net, looking up at the one who hits it. */
function facing(film: Film, s: Stroke, aspect: number): Camera {
  const at = standing(film, s);
  const away = Math.max(awayFor(2.4, aspect), 5);
  const x = clearest([at.x * 0.55, at.x * 0.55 - 2, at.x * 0.55 + 2, -3.6, 3.6], (o) => room(film, s, at, { x: o, z: at.z + away }));
  return (t, out) => {
    const near = smooth((t - s.at + 0.6) / 1.2) * 0.8;
    out.pos.set(x, 1.15, at.z + away - near);
    out.look.set(at.x, 1.75, at.z);
    out.fov = FOV;
  };
}

/** Outside the court, where the ball comes over the wall. */
function outside(film: Film, leaves: number): Camera {
  const e = ball(film, leaves);
  const pos = new THREE.Vector3();
  if (Math.abs(e.x) > 4.8) pos.set(Math.sign(e.x) * 11.5, 1.05, e.z + 5);
  else if (e.z > 0) pos.set(e.x * 0.5, 1.05, 17);
  else pos.set(e.x * 0.4, 1.05, -2.5);
  return (t, out) => {
    const b = ball(film, Math.min(t, leaves + 0.7));
    out.pos.copy(pos);
    // It watches the wall first, and then turns along with the ball, but never as fast.
    const k = smooth((t - leaves + 0.5) / 0.6) * 0.6;
    out.look.set(mix(e.x * 0.85, b.x, k), mix(2.7, clamp(b.y, 1.2, 5.5), k), mix(e.z, b.z, k));
    out.fov = 46;
  };
}

/** Low behind the one who hits it. A narrow screen stands more behind them, or they are out of the picture. */
export function behind(film: Film, s: Stroke, aspect: number): Shot {
  const at = toScene(s.contact.x, s.contact.y);
  const narrow = 1 - smooth((aspect - 0.6) / 0.6);
  const z = Math.min(at.z + 6, 12.5);
  const x = at.x * (0.25 + 0.45 * narrow);
  const out = newShot();
  out.pos.set(clearest([x, x - 1.3, x + 1.3, x - 2.4, x + 2.4], (o) => (Math.abs(o) > 4.6 ? 0 : room(film, s, at, { x: o, z }))), 1.5, z);
  out.look.set(at.x * (0.7 + 0.15 * narrow), isHigh(s) ? 2.1 : 1.1, at.z - 2.5);
  out.fov = 47;
  return out;
}

/** When a smash that comes back crosses the net again. */
function crossing(film: Film, wall: number, end: number): number {
  const side = Math.sign(ball(film, wall).z);
  let t = wall;
  while (t < end && Math.sign(ball(film, t).z) === side) t += 0.02;
  return t;
}

/** Along with a smash that is on its way back over the net, from where the camera already is. */
function home(film: Film, s: Stroke, start: number, end: number, aspect: number): Camera {
  const { pos, look, fov } = behind(film, s, aspect);
  return (t, out) => {
    const b = ball(film, Math.min(t, end));
    const k = smooth((t - start) / 0.4) * 0.7;
    out.pos.copy(pos);
    out.look.set(mix(look.x, b.x, k), mix(look.y, clamp(b.y, 0.8, 4.2), k), look.z);
    out.fov = fov;
  };
}

/** Their smash leaves our half again, seen over the shoulder of whoever can only watch it go. */
function gone(film: Film, start: number, end: number): Camera {
  const over = ball(film, (start + end) / 2);
  const [a, b] = [where(film, 0, end), where(film, 1, end)];
  const by = Math.abs(a.x - over.x) < Math.abs(b.x - over.x) ? a : b;
  const side = by.x > over.x ? -1 : 1;
  return (t, out) => {
    const b = ball(film, t);
    out.pos.set(clamp(by.x + side * 0.75, -4.6, 4.6), 1.75, by.z + 3.1);
    out.look.set(mix(by.x, b.x, 0.5), clamp(1.4 + b.y * 0.25, 1.4, 2.6), Math.min(by.z - 3, -1));
    out.fov = 50;
  };
}

/** Whoever won the point turns around to the camera, with the stand behind them. */
function glory(film: Film, s: Stroke, start: number, end: number, aspect: number): Camera {
  const away = awayFor(2.1, aspect);
  return (t, out) => {
    // Somebody may have steered them away from where they were going.
    const at = where(film, s.hitter, start);
    const side = at.x > 0 ? -1 : 1;
    from(out, at, side * mix(0.42, 0.12, (t - start) / (end - start)), away, 0.8);
    out.look.set(at.x, 1.4, at.z);
    out.fov = FOV;
  };
}

/** The one of us who turns to the camera when the point is over, and when, or null. */
export function heroOf(film: Film): { seat: number; at: number } | null {
  const last = film.strokes.at(-1);
  if (!film.over || !last || film.over.winner !== 0 || teamOf(last.hitter) !== 0) return null;
  return last.trick || BIG.has(finishOf(film)) ? { seat: last.hitter, at: film.over.at + 0.35 } : null;
}

/** The scenes of a point as far as it has been played, in order. `aspect` is width by height of the screen. */
export function scenesOf(film: Film, aspect: number): Scene[] {
  const out: Scene[] = [];
  const last = film.strokes.at(-1);
  film.strokes.forEach((s, i) => {
    if (!s.trick) return;
    const wins = film.over !== null && s === last && film.over.winner === teamOf(s.hitter);
    const start = s.at - (s.trick === 'spin' ? 1.05 : 0.55);
    // Away again before the next ball asks for attention.
    const stop = Math.min(s.at + (wins ? 0.8 : 0.5), (film.strokes[i + 1]?.at ?? Infinity) - 0.15);
    // In the middle of a rally their ball comes to us, and whoever has to run for it cannot do without the court.
    const theirs = teamOf(s.hitter) === 1;
    out.push({ from: start, to: stop, cut: theirs, slow: 0.22, slowest: [s.at - 0.16, s.at + 0.12], shoot: theirs && !wins ? null : around(film, s, start, stop, aspect) });
  });
  if (!film.over || !last) return out;
  const finish = finishOf(film);
  const { at: end, winner } = film.over;
  const ours = teamOf(last.hitter) === 0;
  if (winner !== teamOf(last.hitter)) return out;
  // The ordinary camera doesn't come back for a blink between two scenes: the second starts where the first ends.
  const after = (from: number): number => {
    const { to } = out.findLast((x) => x.shoot) ?? { to: -Infinity };
    return from - to < 0.8 ? to : from;
  };
  if (BIG.has(finish)) {
    // Our own winners already have a camera low behind the one who hits them: that is how these start.
    if (!ours && !last.trick) {
      const shoot = facing(film, last, aspect);
      const eye = newShot();
      const free = (t: number): boolean => {
        shoot(t, eye);
        return room(film, last, eye.look, eye.pos, t) > 0.9;
      };
      // They land and look after it, until the ball is about to come by outside or one of us runs into the picture.
      let to = Math.min(end - 0.6, last.at + 0.45);
      while (to < last.at + 0.85 && to < end - 0.9 && free(to + 0.1)) to += 0.1;
      out.push({ from: after(last.at - 0.55), to, cut: true, slow: 0.3, slowest: [last.at - 0.12, last.at + 0.1], shoot });
    }
    if (finish !== 'cameBack') out.push({ from: after(end - 0.6), to: end + 0.5, cut: true, slow: 0.4, slowest: [end - 0.3, end + 0.15], shoot: outside(film, end) });
    else {
      const wall = last.at + (last.path.marks.find((m) => Math.abs(m.y) > 9.8)?.t ?? Infinity);
      const net = wall < end ? crossing(film, wall, end) : end;
      if (ours) out.push({ from: last.at + 0.8, to: Math.max(net + 0.15, last.at + 1), cut: false, slow: 0.6, slowest: [wall, wall + 0.4], shoot: home(film, last, last.at + 0.8, net, aspect) });
      else if (wall < end) out.push({ from: after(wall + 0.12), to: end + 0.4, cut: true, slow: 0.45, slowest: [wall + 0.1, wall + 0.6], shoot: gone(film, wall, end) });
    }
  }
  if (ours && (BIG.has(finish) || last.trick)) {
    const start = Math.max(end + 0.5, out.at(-1)?.to ?? 0);
    out.push({ from: start, to: start + 3, cut: true, slow: 1, slowest: [start, start], shoot: glory(film, last, start, start + 1.4, aspect), glory: true });
  }
  return out;
}

/** The scene at a moment of the film: the last one that has started and is not over. */
export const sceneAt = (scenes: readonly Scene[], t: number): Scene | null => scenes.findLast((s) => s.shoot && t >= s.from && t < s.to) ?? null;

/** How fast the film may run at this moment. */
export function paceOf(scenes: readonly Scene[], t: number): number {
  let pace = 1;
  for (const { slow, slowest: [a, b] } of scenes) {
    if (slow >= 1) continue;
    const off = t < a ? a - t : t > b ? t - b : 0;
    pace = Math.min(pace, slow + (1 - slow) * smooth(off / 0.4));
  }
  return pace;
}

export const isHigh = (s: Stroke): boolean => s.contact.kind === Kind.Overhead || s.contact.kind === Kind.High;
