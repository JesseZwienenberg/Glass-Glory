/**
 * The film crew: picks the moments of a point that deserve a camera of their own, and says where it
 * stands. Trick shots are filmed from close by, a ball that leaves the court is caught outside, and
 * the pair that did it gets a moment afterwards. Every other ball belongs to the ordinary cameras.
 */
import * as THREE from 'three';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { finishOf, type Film, type Finish, type Stroke } from '../match/film.ts';
import type { Trick } from '../match/tricks.ts';
import type { Shot } from './camera.ts';
import { fiveOf } from './five.ts';
import { aimAt, ballIn, bestOf, follow, holding, pointed, sees, spoilt, where } from './follow.ts';
import { stanceFor, swingOf } from './motion.ts';
import { techniqueOf } from './strokes.ts';
import { clamp, looks, mix, smooth, toScene, type P2, type P3 } from './space.ts';

export type Camera = (t: number, out: Shot) => void;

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
  /** The winners get a moment, so the film goes on a little longer. */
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
  return stanceFor(s.hitter, film.left[s.hitter] ?? false, { t: s.at, kind: swingOf(s.shot, c, s.trick), at: toScene(c.x, c.y, c.z) }, techniqueOf(film.green[s.hitter] ?? 1));
}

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

/** A camera that stands in the best of these places and turns along with the ball. */
function watching(film: Film, places: readonly P3[], from: number, to: number, aspect: number, across: number): Camera {
  const eye = bestOf(places, { film, from, to });
  const along = follow(eye, { film, from, to, aspect, fov: FOV + 6, across });
  return (t, out) => pointed(out, eye, along(t).look);
}

/** Every place on these lines. The first ones are the nicest. */
const places = (xs: readonly number[], y: number, zs: readonly number[]): P3[] => zs.flatMap((z) => xs.map((x) => ({ x, y, z })));

/** Outside the court, where the ball comes over the wall, or inside when that is their back wall. */
function outside(film: Film, from: number, leaves: number, aspect: number): Camera {
  const e = ballIn(film, leaves);
  const side = Math.sign(e.x);
  const spots = Math.abs(e.x) > 4.8 ? [5, 4, 6, 7, 3].flatMap((z) => places([side * 11.5, side * 10], 1.05, [e.z + z]))
    : e.z > 0 ? places([e.x * 0.5, 0, e.x * 0.8, -2, 2, -4, 4], 1.05, [17, 15.5])
    : places([e.x * 0.4, 0, -2, 2, -3.5, 3.5], 1.3, [-1.2, -2.5]);
  return watching(film, spots, from, leaves + 0.5, aspect, 4);
}

/** Behind our own back glass: their smash comes at us, hits it, and is gone again. */
const gone = (film: Film, from: number, end: number, aspect: number): Camera =>
  watching(film, places([0, -1, 1, -2, 2, -3, 3, -4, 4], 2.4, [13.4]), from, end, aspect, 4);

/** When a smash that comes back crosses the net again. */
function crossing(film: Film, wall: number, end: number): number {
  const side = Math.sign(ballIn(film, wall).z);
  let t = wall;
  while (t < end && Math.sign(ballIn(film, t).z) === side) t += 0.02;
  return t;
}

/** When a ball that comes back to its own side is too close to the camera to follow. */
const lost = (film: Film, s: Stroke, end: number): number => {
  const wall = s.path.marks.find((m) => m.on !== 'turf' && m.on !== 'net');
  return finishOf(film) === 'cameBack' && wall ? crossing(film, s.at + wall.t, end) : end;
};

export interface Hero {
  shoot: Camera;
  /** Film time until which there is something to see from there. */
  until: number;
}

/** From close by and low over their floor: the wire holds our ball at a moment, and it drops. */
function dropping(film: Film, wire: P3, from: number, at: number, end: number, aspect: number): Hero & { from: number } {
  const side = Math.sign(wire.x);
  // At the side fence it looks along the wire, from the net. At the back one it stands in front of it.
  const spots = Math.abs(wire.x) > 4.8 ? [3.4, 4.2, 2.7, 5].flatMap((d) => [45, 35, 55, 25, 65, 80].map((a) => ({
    x: wire.x - side * Math.sin(rad(a)) * d, y: 0.95, z: Math.min(-0.6, wire.z + Math.cos(rad(a)) * d),
  }))) : places([wire.x, wire.x - 1.5, wire.x + 1.5], 0.95, [wire.z + 4, wire.z + 5]);
  const eye = bestOf(spots, { film, from, to: end + 0.2 });
  // Whoever jumps for the ball or comes to fetch it doesn't have to be seen from this close.
  let start = Math.max(from, at - 0.06);
  while (start - 0.02 > from && !spoilt(film, eye, start - 0.02)) start -= 0.02;
  let until = end + 0.2;
  while (until < end + 0.6 && !spoilt(film, eye, until + 0.1)) until += 0.05;
  return { shoot: watching(film, [eye], start, end + 0.3, aspect, 2.6), from: start, until };
}

/**
 * Low behind the one of us who hits the last ball, and then along with that ball for as long as it matters. It stands
 * where the hitter and the place the ball goes to are in one line, a little aside so that nobody is in front of it.
 */
export function behind(film: Film, s: Stroke, aspect: number): Hero {
  const end = lost(film, s, film.over!.at);
  const c = s.contact;
  const at = toScene(c.x, c.y, c.z);
  const xs = Array.from({ length: 19 }, (_, i) => -4.5 + i * 0.5).sort((a, b) => Math.abs(a - at.x) - Math.abs(b - at.x));
  const eye = bestOf(places(xs, 1.5, [6, 5].map((d) => Math.min(at.z + d, 12.5))), { film, from: s.at + 0.1, to: end, who: { seat: s.hitter, at: s.at } });
  const along = follow(eye, { film, from: s.at, to: end, aspect, fov: 47, across: 4 });
  const stand = aimAt(eye, { x: at.x, y: isHigh(s) ? 2 : 1.25, z: at.z });
  const shoot: Camera = (t, out) => {
    const { look, ball } = along(t);
    const k = smooth((t - s.at) / 0.5);
    const now = { yaw: mix(stand.yaw, look.yaw, k), tilt: mix(stand.tilt, look.tilt, k), fov: mix(47, look.fov, k) };
    pointed(out, eye, t < s.at ? now : holding(now, ball, aspect));
  };
  // When the best of it has been seen and somebody walks into the picture, it is time for the ordinary camera.
  const wall = s.path.marks.find((m) => m.on !== 'turf')?.t ?? s.path.marks[0]?.t ?? 0;
  let until = s.at + wall + 0.3;
  while (until < end && !spoilt(film, eye, until + 0.45)) until += 0.05;
  return { shoot, until: Math.min(until, end) };
}

/** The two who won the point walk into the picture, and give each other a high five with the stand behind them. */
function glory(film: Film, start: number, end: number, aspect: number): Camera {
  const { hands, pair: [a, b] } = fiveOf(film)!;
  // Straight across from the line between them, on the side of our own glass.
  const side = Math.sign(b.x - a.x) || 1;
  const across = Math.atan2(side * (a.z - b.z), Math.abs(b.x - a.x));
  const drift = hands.x > 0 ? -1 : 1;
  return (t, out) => {
    const k = smooth((t - start) / (end - start));
    from(out, hands, across + drift * mix(0.4, 0.14, k), awayFor(mix(3, 2.2, k), aspect), 1.1);
    out.look.set(hands.x, 1.25, hands.z);
    out.fov = FOV;
  };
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
  const fence = last.path.marks.find((m) => m.on !== 'turf');
  const held = last.path.marks.find((m) => m.held);
  if (ours && held && finish === 'dropped') {
    // The ball that everybody plays a rulo for: from just before the floor until it is dead. A drop from high up takes long enough by itself.
    const at = last.at + held.t;
    const { shoot, from, until } = dropping(film, toScene(held.x, held.y, held.z), Math.max(last.at + last.path.marks[0]!.t - 0.16, last.at + 0.2), at, end, aspect);
    out.push({ from, to: until, cut: true, slow: clamp((end - at) / 1.5, 0.22, 0.7), slowest: [at - 0.04, end], shoot });
  } else if (ours && fence && isHigh(last) && Math.abs(fence.x) > 4.8 && last.at + fence.t < end) {
    // Our ball touches the side fence only a tenth of a second after the floor, and that is what everybody wants to see.
    const at = last.at + fence.t;
    out.push({ from: at - 0.1, to: at + 0.2, cut: false, slow: 0.3, slowest: [at - 0.05, at + 0.15], shoot: null });
  }
  if (BIG.has(finish)) {
    // Just before it touches the floor: from here on every bounce has to be seen.
    const comes = last.at + Math.max(0.14, (last.path.marks.find((m) => m.on === 'turf')?.t ?? 0.6) - 0.16);
    // Our own winners already have a camera low behind the one who hits them: that is how these start.
    if (!ours && !last.trick) {
      const shoot = facing(film, last, aspect);
      const eye = newShot();
      // Until the ball flies past the camera or comes down on our side, or one of us runs into the picture.
      const good = (t: number): boolean => {
        shoot(t, eye);
        return sees(eye, ballIn(film, t), aspect) && room(film, last, eye.look, eye.pos, t) > 0.9;
      };
      let to = last.at + 0.08;
      while (to + 0.01 < comes && good(to + 0.01)) to += 0.01;
      out.push({ from: after(last.at - 0.55), to, cut: true, slow: 0.3, slowest: [last.at - 0.12, last.at + 0.1], shoot });
    }
    const wall = last.at + (last.path.marks.find((m) => m.on !== 'turf')?.t ?? Infinity);
    if (finish !== 'cameBack' && (ours || ballIn(film, end).z > 0)) {
      const from = after(comes);
      out.push({ from, to: end + 0.5, cut: true, slow: 0.4, slowest: [end - 0.3, end + 0.15], shoot: outside(film, from, end, aspect) });
    } else if (ours) out.push({ from: last.at + 0.8, to: end, cut: false, slow: 0.6, slowest: [wall, wall + 0.4], shoot: null });
    else {
      const from = after(comes);
      out.push({ from, to: end + 0.4, cut: true, slow: 0.45, slowest: [wall - 0.1, wall + 0.5], shoot: gone(film, from, end, aspect) });
    }
  }
  if (ours && (BIG.has(finish) || last.trick)) {
    const start = Math.max(end + 0.5, out.at(-1)?.to ?? 0);
    const { at } = fiveOf(film)!;
    // When they walk on to the next point, the ordinary camera goes with them.
    out.push({ from: start, to: film.next ? at + 0.75 : start + 3, cut: true, slow: 1, slowest: [start, start], shoot: glory(film, start, at, aspect), glory: true });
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
