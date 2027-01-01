/**
 * The film crew: shows a moment of a point again, slowly and from a camera of its own. For a trick that is a walk around the player from
 * close by. For a ball from outside the court it is a camera beside the court that watches the run, and then where the ball goes, and for
 * the ball that decided a point the same camera on the court. While the point is being played nobody sees any of this: that belongs to the
 * ordinary cameras.
 */
import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { ballAt, place, type Film, type Stroke } from '../match/film.ts';
import type { Moment } from '../match/replay.ts';
import type { Trick } from '../match/tricks.ts';
import type { Shot } from './camera.ts';
import { fiveOf } from './five.ts';
import { SPIN } from './motion.ts';
import { clamp, looks, mix, smooth, toScene, type P2, type P3 } from './space.ts';
import { diveOf, standsAt } from './troupe.ts';

export type Camera = (t: number, out: Shot) => void;

export interface Scene {
  moment: Moment;
  /** Film time at which it starts and ends. */
  from: number;
  to: number;
  /** Where the camera is at a moment of the film. */
  shoot: Camera;
  /** Film time of the hit, around which it is slow. */
  at: number;
  /** Somebody runs beside the court on this side: 1, -1, or 0 for nobody. */
  side: -1 | 0 | 1;
}

/** How fast the film runs at its slowest, seconds around the hit in which it does, and seconds to get there and back. */
export const SLOW = 0.32;
const SLOWEST = [-0.14, 0.12] as const;
const EASE = 0.4;

const STEP = 1 / 30;
const newShot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 });
const rad = THREE.MathUtils.degToRad;
const deg = THREE.MathUtils.radToDeg;

const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const where = (film: Film, seat: number, t: number): P2 => {
  const { x, y } = place(film, seat, t, spot);
  return { x, z: -y };
};
const ballIn = (film: Film, t: number): P3 => {
  const [, x, y, z] = ballAt(film, t);
  return toScene(x, y, z);
};

/** Where somebody stands while they hit this ball. */
const standing = (film: Film, s: Stroke): P2 => standsAt(film, s.hitter, s.at);

/** Where they are around that time: a stroke wants them a little aside from where the engine has them. */
function near(film: Film, s: Stroke): (t: number) => P2 {
  const at = standing(film, s);
  const was = where(film, s.hitter, s.at);
  return (t) => {
    const p = where(film, s.hitter, t);
    const k = 1 - smooth(Math.abs(t - s.at) / 0.7);
    return { x: p.x + (at.x - was.x) * k, z: p.z + (at.z - was.z) * k };
  };
}

/** How wide and how tall somebody is who stands in the way. */
const BROAD = 0.45;
const TALL = 1.9;

/** Whether one of the others hides this from the camera, or stands so close in front of it that nothing else can be seen. */
function hides(film: Film, except: number, eye: P3, p: P3, t: number): boolean {
  const [dx, dz] = [p.x - eye.x, p.z - eye.z];
  const long = Math.hypot(dx, dz) || 1;
  return [0, 1, 2, 3].some((i) => {
    if (i === except) return false;
    const o = where(film, i, t);
    const ahead = ((o.x - eye.x) * dx + (o.z - eye.z) * dz) / long;
    const aside = Math.abs((o.x - eye.x) * dz - (o.z - eye.z) * dx) / long;
    return ahead > -0.3 && ahead < long * 0.96 && (aside < BROAD ? eye.y + ((p.y - eye.y) * ahead) / long < TALL : ahead < 2.5 && aside < BROAD + ahead * 0.25);
  });
}

// --- A trick -------------------------------------------------------------------------------------

/** Seconds of film before the hit. */
const BEFORE = 0.95;
/** And after it, metres across the picture at the start and at the end (it comes closer all the time), how high the camera is then, and how high what it looks at. */
interface Walks { after: number; across: readonly [number, number]; high: readonly [number, number]; look: readonly [number, number] }
const USUAL: Walks = { after: 0.85, across: [2.9, 2.2], high: [1.6, 1.05], look: [1, 1] };
/** Somebody who spins around starts that long before the hit. */
const SPINS = SPIN.from + 0.5;
const FOV = 56;

/**
 * From where a trick is best seen, in degrees around the player: 0 is from the net, 180 from behind, and more is towards the side of
 * the free hand. The camera walks from the first to the second. Between the legs the ball comes out on the side of the net. Behind a
 * back there is only something to see from behind, and eyes that look the other way are only seen from the front.
 */
const ANGLES: Record<Trick, readonly [number, number]> = { under: [-20, 45], tweener: [45, -10], front: [50, 5], back: [165, 215], blind: [-25, 15], spin: [-20, 45], dive: [-80, -45] };
/** In a dive they are long and low, and it is only over when they begin to get up. There 0 is where they throw themselves to. */
const LONG: Walks = { after: 1.3, across: [3.9, 3], high: [1.25, 0.85], look: [0.9, 0.45] };

/** How far to stand back so that this many metres fit across the screen. */
const awayFor = (across: number, aspect: number): number => Math.max(3.4, across / (2 * Math.tan(rad(FOV / 2)) * Math.min(1.1, aspect)));

/** Top of the net, with a hand to spare, and how close to the walls and to a player a camera may come. */
const NET = 1.02;
const WALL = 0.4;
const CLOSE = 2.8;
/** And to one who lies on the floor. */
const LONG_ENOUGH = 4;

/** A walk around one player and along with them, from close by. Whoever wants less movement gets a camera that stands still. */
function around(film: Film, s: Stroke, aspect: number, still: boolean): Omit<Scene, 'moment'> {
  const at = standing(film, s);
  const them = near(film, s);
  const [a, b] = ANGLES[s.trick ?? 'under'];
  const side = film.left[s.hitter] ? -1 : 1;
  const dive = s.trick === 'dive' ? diveOf(film, s.contact, s.hitter, toScene(s.contact.x, s.contact.y, s.contact.z), s.at) : undefined;
  const turned = dive ? deg(Math.atan2(dive.to.x, dive.to.z)) : looks(s.hitter) > 0 ? 0 : 180;
  const { after, across, high, look } = dive ? LONG : USUAL;
  const [start, end] = [s.at - (s.trick === 'spin' ? SPINS : BEFORE), s.at + after];
  /** In a dive the racket is much further ahead of the hips than the feet are behind them. */
  const middle = (t: number): P2 => {
    const p = along(them, t);
    const k = dive ? 0.35 * smooth((t - s.at + 0.4) / 0.35) * (1 - smooth((t - s.at - 0.6) / 0.6)) : 0;
    return { x: p.x + k * (dive?.to.x ?? 0), z: p.z + k * (dive?.to.z ?? 0) };
  };
  const stand = (t: number, more: number, way: 1 | -1, out: Shot): void => {
    const k = still ? 0.55 : clamp((t - start) / (end - start), 0, 1);
    const angle = rad(mix(a, b, k) * side * way + turned + more);
    const away = awayFor(mix(...across, smooth(k)), aspect);
    const mid = still ? at : middle(t);
    out.pos.set(clamp(mid.x + Math.sin(angle) * away, WALL - HALF_WIDTH, HALF_WIDTH - WALL), mix(...high, k), clamp(mid.z + Math.cos(angle) * away, WALL - HALF_LENGTH, HALF_LENGTH - WALL));
  };

  // Somebody else in front of the camera, the net, or no room for it there: then rather from a bit further around.
  let other = 0;
  let way: 1 | -1 = 1;
  let least = Infinity;
  const eye = newShot();
  // A dive is as good to see from the other side.
  for (const by of dive ? [1, -1] as const : [1] as const) for (const more of [0, 25, -25, 50, -50, 80, -80, 110, -110, 140, -140, 180]) {
    let bad = Math.abs(more) / 60 + (by < 0 ? 0.3 : 0);
    for (let i = 0; i <= 10; i++) {
      const t = mix(start, end, i / 10);
      stand(t, more, by, eye);
      const { y, z } = eye.pos;
      const p = them(t);
      if (hides(film, s.hitter, eye.pos, { ...p, y: 1 }, t)) bad += 0.6;
      if (z * p.z < 0 && mix(y, 0.35, z / (z - p.z)) < NET) bad += dive ? 0.5 : 0.15;
      bad += Math.max(0, (dive ? LONG_ENOUGH : CLOSE) - Math.hypot(eye.pos.x - p.x, z - p.z)) * 0.5;
    }
    if (bad < least) [least, other, way] = [bad, more, by];
  }
  return {
    from: start, to: end, at: s.at, side: 0,
    shoot: (t, out) => {
      stand(t, other, way, out);
      const p = middle(t);
      out.look.set(p.x, mix(...look, smooth((t - s.at + 0.3) / 0.4)), p.z);
      out.fov = FOV;
    },
  };
}

/** A walk without its jerks: the middle of a few places around a moment. */
function along(walk: (t: number) => P2, t: number): P2 {
  const out = { x: 0, z: 0 };
  for (let i = -3; i <= 3; i++) {
    const { x, z } = walk(t + i * 0.06);
    out.x += x / 7;
    out.z += z / 7;
  }
  return out;
}

// --- A ball from outside -------------------------------------------------------------------------

/** Seconds of film before the hit: enough to see somebody come through the gate. And after it, at the least and at the most: until the ball is down. */
const RUN = 1.4;
const GOES = [0.8, 2] as const;
/** The same for a ball on the court. */
const RUN_IN = 0.9;
/** Metres that fit across the picture where the ball is hit. */
const WIDE = 3.1;
/** Part of the picture in which whatever counts stays: to either side, down and up. The score is at the top, the words are at the bottom. */
const ASIDE = 0.55;
const DOWN = 0.3;
const UP = 0.6;
/** Seconds after the hit in which the player still counts for more than the ball. */
const STAYS = 0.1;
/** Seconds before and after a moment that count for where the camera looks. */
const CALM = 0.26;

/** Where a point is, seen from a camera: radians to the right of straight ahead (away from us), radians up, metres. */
interface Aim { yaw: number; tilt: number; away: number }
function aimAt(eye: P3, p: P3): Aim {
  const [dx, dy, dz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
  const flat = Math.hypot(dx, dz);
  return { yaw: Math.atan2(dx, -dz), tilt: Math.atan2(dy, flat), away: Math.hypot(flat, dy) };
}
/** Whether the net is in between. */
const netted = (eye: P3, p: P3): boolean => eye.z * p.z < 0 && mix(eye.y, p.y, eye.z / (eye.z - p.z)) < NET;
/** The same direction, the short way round from another one. */
const unwound = (yaw: number, was: number): number => yaw - Math.round((yaw - was) / (2 * Math.PI)) * 2 * Math.PI;

/** How far a camera beside the court stands from the ball that is hit, how high, and how far from the middle there is floor to stand on. */
const OFF = 5;
const HEIGHT = 1.7;
const FLOOR = [HALF_WIDTH + 0.9, 10.6] as const;
/** On the court it can also stand further away. */
const OFF_IN = [4.6, 6.5, 8.5] as const;

/** Seconds before the hit from which on it is always there, also when somebody volleys a ball that was hit right in front of them. */
const AHEAD = 0.35;

/** A camera beside the court, or on it for a ball that is played there, that watches the run and follows the ball when it has been hit. */
function follow(film: Film, s: Stroke, aspect: number, outside: boolean): Omit<Scene, 'moment'> {
  const { hitter, at, contact: c } = s;
  const side = outside ? (Math.sign(c.x) as 1 | -1) : 0;
  const them = near(film, s);
  const i = film.strokes.indexOf(s);
  const next = (film.strokes[i + 1]?.at ?? Infinity) - at;
  const down = s.path.marks.find((m) => m.on !== 'mesh' || m.held)?.t ?? s.path.dead;
  const [start, end] = [Math.max(at - (outside ? RUN : RUN_IN), Math.min(at - AHEAD, (film.strokes[i - 1]?.at ?? 0) + 0.1)), at + clamp(Math.min(next, down) + 0.3, ...GOES)];
  const n = Math.ceil((end - start) / STEP);
  const times = Array.from({ length: n + 1 }, (_, i) => start + ((end - start) * i) / n);
  // Somebody else's stroke is no part of this: the ball counts until then.
  const steps = times.map((t) => ({ t, body: { ...them(t), y: 1.2 }, ball: ballIn(film, Math.min(t, at + next)) }));
  const off = ballIn(film, at + 0.25);
  const hit = toScene(c.x, c.y, c.z);

  // Everywhere around them where somebody could stand with a camera. The best place has nobody in the way, has to turn the least and is not where the ball flies.
  let eye: P3 = { x: side * 8, y: HEIGHT, z: hit.z };
  let least = Infinity;
  const places = (outside ? [OFF] : OFF_IN).flatMap((off) => Array.from({ length: 24 }, (_, k): P3 => {
    const [x, z] = [hit.x + Math.sin((k * Math.PI) / 12) * off, clamp(hit.z + Math.cos((k * Math.PI) / 12) * off, 0.6 - HALF_LENGTH, HALF_LENGTH - 0.6)];
    return { x: outside ? side * clamp(x * side, ...FLOOR) : clamp(x, WALL - HALF_WIDTH, HALF_WIDTH - WALL), y: HEIGHT, z };
  }));
  for (const p of places) {
    let [bad, was, lo, hi] = [0, NaN, Infinity, -Infinity];
    for (const { t, body, ball } of steps) {
      const to = t < at ? body : ball;
      const { yaw, away } = aimAt(p, to);
      was = Number.isNaN(was) ? yaw : unwound(yaw, was);
      lo = Math.min(lo, was);
      hi = Math.max(hi, was);
      bad += ((hides(film, t < at ? hitter : -1, p, to, t) ? 4 : 0) + Math.max(0, 3.2 - away) * 3 + (outside || !netted(p, to) ? 0 : 1)) / n;
    }
    // Right after the hit both of them have to be in the picture, and rather a face than a back.
    const [body, ball] = [aimAt(p, { ...them(at), y: 1.2 }), aimAt(p, off)];
    const behind = -((p.x - hit.x) * (off.x - hit.x) + (p.z - hit.z) * (off.z - hit.z)) / (Math.hypot(p.x - hit.x, p.z - hit.z) * Math.hypot(off.x - hit.x, off.z - hit.z) + 0.01);
    bad += deg(hi - lo) / 40 + Math.max(0, 4 - Math.hypot(p.x - hit.x, p.z - hit.z)) + deg(Math.abs(unwound(ball.yaw, body.yaw) - body.yaw)) / 22 + 1.5 * Math.max(0, behind - 0.2);
    if (bad < least) [least, eye] = [bad, p];
  }

  // Calmly: it only turns as far as it has to, first after the player and then after the ball.
  const fov = clamp(deg(2 * Math.atan(WIDE / 2 / aimAt(eye, hit).away / Math.min(1.1, aspect))), 34, 64);
  const half = Math.tan(rad(fov / 2));
  const room = Math.atan(half * aspect * ASIDE);
  const hold = (look: Aim, p: P3, wide = room): void => {
    const to = aimAt(eye, p);
    to.yaw = unwound(to.yaw, look.yaw);
    look.yaw = clamp(look.yaw, to.yaw - wide, to.yaw + wide);
    look.tilt = clamp(look.tilt, to.tilt - Math.atan(half * UP), to.tilt + Math.atan(half * DOWN));
  };
  const look = aimAt(eye, steps[0]!.body);
  const seen = steps.map(({ t, body, ball }) => {
    if (t < at + STAYS) {
      if (t > at - 0.5) hold(look, ball);
      hold(look, body, room * (t < at ? 0.6 : 1.2));
    } else hold(look, ball);
    return { yaw: look.yaw, tilt: look.tilt };
  });
  return {
    from: start, to: end, at, side,
    shoot: (t, out) => {
      let [yaw, tilt] = [0, 0];
      const m = 12;
      for (let i = 0; i <= m; i++) {
        const u = clamp((t + CALM * ((2 * i) / m - 1) - start) / (end - start), 0, 1) * n;
        const [a, b] = [seen[Math.floor(u)]!, seen[Math.min(n, Math.floor(u) + 1)]!];
        yaw += mix(a.yaw, b.yaw, u % 1) / (m + 1);
        tilt += mix(a.tilt, b.tilt, u % 1) / (m + 1);
      }
      out.pos.set(eye.x, eye.y, eye.z);
      out.look.set(eye.x + Math.sin(yaw) * Math.cos(tilt) * 6, eye.y + Math.sin(tilt) * 6, eye.z - Math.cos(yaw) * Math.cos(tilt) * 6);
      out.fov = fov;
    },
  };
}

// --- Together ------------------------------------------------------------------------------------

/** How these moments are shown again, one after the other. `aspect` is width by height of the screen, and `still` is for whoever wants less movement. */
export function scenesOf(film: Film, moments: readonly Moment[], aspect: number, still = false): Scene[] {
  const scenes = moments.map((moment): Scene => {
    const s = film.strokes[moment.stroke]!;
    return { moment, ...(moment.outside || moment.plain ? follow(film, s, aspect, moment.outside) : around(film, s, aspect, still)) };
  });
  // Time only goes on: nobody sees the same ball twice in one replay.
  scenes.forEach((s, i) => { s.from = Math.max(s.from, scenes[i - 1]?.to ?? 0); });
  return scenes.filter((s) => s.from < s.at - 0.2);
}

/** A part of a point for the ordinary camera, between two moments: nothing special about it, and no slower than it was. With `of` it belongs to that moment, and is only there for whoever does not want the film crew. */
export type Plain = Pick<Scene, 'from' | 'to'> & { shoot: null; of?: Moment };

/** Seconds of film before the first hit and after the ball is dead, and how short a part for the ordinary camera may be: less is only a jump. */
const LEAD = 0.5;
const TAIL = 1;
const SHORT = 0.7;
/** The same after the hands have met in the high five, or it would stop with both hands up; unless that is longer than this after the ball is dead. */
const CLAPS = 0.6;
const WAITS = 2.6;
const endOf = (film: Film): number => {
  const [over, clap] = [film.over!.at, fiveOf(film)!.at + CLAPS];
  return clap > over + WAITS ? over + TAIL : Math.max(over + TAIL, clap);
};

/** Seconds of film before and after such a moment. From an ordinary camera it takes longer to see what is going on. */
const MORE = [1.6, 0.6] as const;

/** The same moments with more around them, see `Plain.of`. */
export function widened(film: Film, scenes: readonly Scene[]): (Scene | Plain)[] {
  const end = film.over!.at + TAIL;
  let was = 0;
  return scenes.flatMap((s, i) => {
    const [from, to] = [Math.max(was, s.from - MORE[0]), Math.min(scenes[i + 1]?.from ?? Math.max(end, s.to), s.to + MORE[1])];
    was = to;
    const more = (from: number, to: number): Plain[] => (to > from ? [{ from, to, shoot: null, of: s.moment }] : []);
    return [...more(from, s.from), s, ...more(s.to, to)];
  });
}

/** A point once more, for whoever asked for it: from this stroke on as it was, and the moments in it from close by. Time only goes on. */
export function rerun(film: Film, moments: readonly Moment[], from: number, aspect: number, still = false): (Scene | Plain)[] {
  const out: (Scene | Plain)[] = [];
  const end = endOf(film);
  let t = from ? film.strokes[from]!.at - LEAD : 0;
  for (const s of scenesOf(film, moments, aspect, still)) {
    if (s.from - t > SHORT) out.push({ from: t, to: s.from, shoot: null });
    else s.from = t;
    out.push(s);
    t = s.to;
  }
  if (end - t > SHORT) out.push({ from: t, to: end, shoot: null });
  else out.at(-1)!.to = end;
  return out;
}

/** Which part of a replay comes after number `i`, or first when that is -1. After the last one it starts over. The film crew (`crew`) has no use for what is around a moment. */
export function partAfter(reel: readonly (Scene | Plain)[], i: number, crew: boolean): number {
  const shown = (p: Scene | Plain): boolean => p.shoot !== null || !p.of || !crew;
  const next = reel.findIndex((p, k) => k > i && shown(p));
  return next < 0 ? reel.findIndex(shown) : next;
}

/** How fast the film runs at this moment. */
export function paceOf({ at }: Pick<Scene, 'at'>, t: number): number {
  const off = Math.max(0, at + SLOWEST[0] - t, t - at - SLOWEST[1]);
  return SLOW + (1 - SLOW) * smooth(off / EASE);
}
