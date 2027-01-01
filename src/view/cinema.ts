/**
 * The film crew: shows a moment of a point again, slowly and from a camera of its own. For everything out of the ordinary that is a camera
 * beside the court, at the side, which watches them and then where the ball goes, and for the ball that decided a point the same camera on
 * the court. While the point is being played nobody sees any of this: that belongs to the ordinary cameras.
 */
import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { ballAt, type Film, type Stroke } from '../match/film.ts';
import type { Moment } from '../match/replay.ts';
import type { Trick } from '../match/tricks.ts';
import type { Shot } from './camera.ts';
import { fiveOf } from './five.ts';
import { SPIN } from './motion.ts';
import { BENCH, clamp, looks, mix, smooth, toScene, type P2, type P3 } from './space.ts';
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
const rad = THREE.MathUtils.degToRad;
const deg = THREE.MathUtils.radToDeg;

const ballIn = (film: Film, t: number): P3 => {
  const [, x, y, z] = ballAt(film, t);
  return toScene(x, y, z);
};

/** How wide and how tall somebody is who stands in the way. */
const BROAD = 0.45;
const TALL = 1.9;
/** And how far their racket is from them. */
const REACH = 0.7;

/** How much these people, without number `except`, are in the way of a camera that wants to see this: 4 when one of them hides it, or stands so close in front of it that nothing else can be seen, and 1 when only their racket may come into the picture from that close. */
function hides(people: readonly P2[], except: number, eye: P3, p: P3): number {
  const [dx, dz] = [p.x - eye.x, p.z - eye.z];
  const long = Math.hypot(dx, dz) || 1;
  return people.reduce((most, o, i) => {
    if (i === except) return most;
    const ahead = ((o.x - eye.x) * dx + (o.z - eye.z) * dz) / long;
    const aside = Math.abs((o.x - eye.x) * dz - (o.z - eye.z) * dx) / long;
    if (ahead < -0.3 || ahead > long * 0.96) return most;
    if (aside < BROAD ? eye.y + ((p.y - eye.y) * ahead) / long < TALL : ahead < 2.5 && aside < BROAD + ahead * 0.25) return 4;
    return ahead < 3 && aside < BROAD + ahead * 0.25 + REACH ? Math.max(most, 1) : most;
  }, 0);
}

// --- A trick -------------------------------------------------------------------------------------

/** What to show of something that was played to show off: seconds of film before and after the hit, metres across the picture at the start and at the end (it comes closer all the time), and how high what it looks at is, before and after the hit. */
interface Act { before: number; after: number; across: readonly [number, number]; look: readonly [number, number] }
const USUAL: Act = { before: 0.95, after: 0.85, across: [3, 2.4], look: [1, 1] };
/** Somebody who spins around starts that long before the hit. */
const SPINS: Act = { ...USUAL, before: SPIN.from + 0.5 };
/** In a dive they are long and low, and it is only over when they begin to get up. */
const LONG: Act = { before: 0.95, after: 1.3, across: [3.9, 3.1], look: [0.9, 0.5] };

/**
 * From where a trick is best seen, in degrees around the player: 0 is from the net, 180 from behind, and more is towards the side of
 * the free hand. Between the legs the ball comes out on the side of the net. Behind a back there is only something to see from behind,
 * and eyes that look the other way are only seen from the front. Halfway to the side, because that is where the camera stands. In a dive 0 is where they throw themselves to, and both sides are as good.
 */
const ANGLES: Record<Trick, number> = { under: 45, tweener: 50, front: 55, back: 215, blind: 30, spin: 45, dive: 70 };

// --- A camera that follows -----------------------------------------------------------------------

/** Seconds of film before the hit of a ball from outside: enough to see somebody come through the gate. And after it, at the least and at the most: until the ball is down. */
const RUN = 1.4;
const GOES = [0.8, 2] as const;
/** The same before a ball on the court. */
const RUN_IN = 0.9;
/** Metres that fit across the picture where the ball is hit: with some of the court for a ball from outside. */
const WIDE = 3.1;
const WIDE_OUT = 3.6;
/** Part of the picture in which whatever counts stays: to either side, down and up. The score is at the top, the words are at the bottom. */
const ASIDE = 0.55;
const DOWN = 0.3;
const UP = 0.6;
/** Seconds after the hit in which the player still counts for more than the ball. */
const STAYS = 0.1;
/** Seconds before and after a moment that count for where the camera looks. */
const CALM = 0.26;
/** Top of the net, with a hand to spare. */
const NET = 1.02;
/** How close to the walls a camera on the court may come. */
const WALL = 0.4;

/** Where a point is, seen from a camera: radians to the right of straight ahead (away from us), radians up, metres. */
interface Aim { yaw: number; tilt: number; away: number }
function aimAt(eye: P3, p: P3): Aim {
  const [dx, dy, dz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
  const flat = Math.hypot(dx, dz);
  return { yaw: Math.atan2(dx, -dz), tilt: Math.atan2(dy, flat), away: Math.hypot(flat, dy) };
}
/** Whether the net is in between. */
const netted = (eye: P3, p: P3): boolean => eye.z * p.z < 0 && mix(eye.y, p.y, eye.z / (eye.z - p.z)) < NET;
/** Whether one of the benches beside the court stands in front of their legs, for a camera beside the court. */
function benched(eye: P3, p: P3): boolean {
  const k = (Math.sign(eye.x) * BENCH.x - eye.x) / (p.x - eye.x);
  return k > 0 && k < 1 && mix(eye.y, LEGS, k) < SEAT && Math.abs(Math.abs(mix(eye.z, p.z, k)) - BENCH.z) < BENCH_LONG;
}
/** How high a bench is, half of how long it is, with a hand to spare, and how low on them a camera wants to see. In metres. */
const SEAT = 0.55;
const BENCH_LONG = 1.4;
const LEGS = 0.1;
/** The same direction, the short way round from another one. */
const unwound = (yaw: number, was: number): number => yaw - Math.round((yaw - was) / (2 * Math.PI)) * 2 * Math.PI;

/** How high a camera stands beside the court and on it. How far from a ball that is hit outside, and how far from the middle there is floor to stand on. */
const HEIGHT = 1.7;
const OFF = [5, 6.4] as const;
const FLOOR = [HALF_WIDTH + 0.9, 11.2] as const;
/** For a ball on the court it stands that far from it, when it is on the court itself. */
const OFF_IN = [4.6, 6.5, 8.5] as const;
/** And beside the court that far from the middle, in front of the glass of the courts next door, and up to so far from the net: past that there are benches. */
const AISLE = [6.4, 7.2] as const;
const ALONG = 6.5;
/** It rather stands this far from them than closer or further away, in metres, and looks across the court rather than along it: from so many degrees on that counts. */
const BEST = 7;
const NEAREST = 4.4;
const ACROSS = 30;
/** The same when they are beside the court themselves: there is less room behind them. */
const ACROSS_OUT = 45;
/** How wide it can get for a ball that goes up, in degrees, and which part of the picture is between that ball and whoever hit it. */
const WIDEST = 76;
const BOTH = 0.62;

/** Seconds before the hit from which on it is always there, also when somebody volleys a ball that was hit right in front of them. */
const AHEAD = 0.35;

/** All the places around a ball that is hit there where somebody could stand with a camera. */
function ring(hit: P3, offs: readonly number[], inside: (x: number) => number): P3[] {
  return offs.flatMap((off) => Array.from({ length: 24 }, (_, k): P3 => {
    const angle = (k * Math.PI) / 12;
    return { x: inside(hit.x + Math.sin(angle) * off), y: HEIGHT, z: clamp(hit.z + Math.cos(angle) * off, 0.6 - HALF_LENGTH, HALF_LENGTH - 0.6) };
  }));
}
/** And all of those beside the court, on either side. */
const AISLES: readonly P3[] = [-1, 1].flatMap((side) => AISLE.flatMap((x) => Array.from({ length: 14 }, (_, k): P3 => ({ x: side * x, y: HEIGHT, z: mix(-ALONG, ALONG, k / 13) }))));

/**
 * A camera that stands still, watches them come and follows the ball when it has been hit. It stands beside the court, at the side (Jesse,
 * 1 January: "next to the court at the side"), and only for the ball that decided a point (`plain`) on the court. After a trick they count for more than the ball.
 */
function follow(film: Film, s: Stroke, aspect: number, { outside, plain }: Moment, still: boolean): Omit<Scene, 'moment'> {
  const { hitter, at, contact: c, trick } = s;
  const side = outside ? (Math.sign(c.x) as 1 | -1) : 0;
  const beside = !outside && !plain;
  const act = !beside || !trick ? null : trick === 'dive' ? LONG : trick === 'spin' ? SPINS : USUAL;
  const i = film.strokes.indexOf(s);
  const next = (film.strokes[i + 1]?.at ?? Infinity) - at;
  const down = s.path.marks.find((m) => m.on !== 'mesh' || m.held)?.t ?? s.path.dead;
  const start = act ? at - act.before : Math.max(at - (outside ? RUN : RUN_IN), Math.min(at - AHEAD, (film.strokes[i - 1]?.at ?? 0) + 0.1));
  const end = at + (act ? act.after : clamp(Math.min(next, down) + 0.3, ...GOES));
  const n = Math.ceil((end - start) / STEP);
  const times = Array.from({ length: n + 1 }, (_, i) => start + ((end - start) * i) / n);
  const hit = toScene(c.x, c.y, c.z);
  /** In a dive the racket is much further ahead of the hips than the feet are behind them. */
  const dive = act === LONG ? diveOf(film, c, hitter, hit, at) : undefined;
  const body = (t: number): P3 => {
    const p = standsAt(film, hitter, t);
    const k = dive ? 0.35 * smooth((t - at + 0.4) / 0.35) * (1 - smooth((t - at - 0.6) / 0.6)) : 0;
    return { x: p.x + k * (dive?.to.x ?? 0), y: act ? mix(...act.look, smooth((t - at + 0.3) / 0.4)) : 1.2, z: p.z + k * (dive?.to.z ?? 0) };
  };
  // Somebody else's stroke is no part of this: the ball counts until then.
  const steps = times.map((t) => ({ t, body: body(t), ball: ballIn(film, Math.min(t, at + next)), people: [0, 1, 2, 3].map((seat) => standsAt(film, seat, t)) }));
  const off = ballIn(film, at + 0.25);
  /** Until then the camera is there for them, and after that for the ball. */
  const turns = at + (act ? Infinity : STAYS);

  // The best place has nobody in the way, has to turn the least and is not where the ball flies. A trick also has a side from which there is the most to see.
  let eye: P3 = { x: side * 8, y: HEIGHT, z: hit.z };
  let least = Infinity;
  const places = beside ? AISLES : outside ? ring(hit, OFF, (x) => side * clamp(x * side, ...FLOOR)) : ring(hit, OFF_IN, (x) => clamp(x, WALL - HALF_WIDTH, HALF_WIDTH - WALL));
  const middle = body(at);
  const turned = dive ? Math.atan2(dive.to.x, dive.to.z) : looks(hitter) > 0 ? 0 : Math.PI;
  for (const p of places) {
    let [bad, was, lo, hi] = [0, NaN, Infinity, -Infinity];
    for (const { t, body, ball, people } of steps) {
      const own = t < at || t < turns && act !== null;
      const to = own ? body : ball;
      const { yaw, away } = aimAt(p, to);
      was = Number.isNaN(was) ? yaw : unwound(yaw, was);
      lo = Math.min(lo, was);
      hi = Math.max(hi, was);
      bad += (hides(people, own ? hitter : -1, p, to) + Math.max(0, (beside ? NEAREST : 3.2) - away) * 3 + (!outside && netted(p, to) ? 1 : 0) + (beside && benched(p, to) ? 1.5 : 0)) / n;
    }
    bad += deg(hi - lo) / 40;
    const [dx, dz] = [p.x - hit.x, p.z - hit.z];
    if (beside) bad += Math.abs(Math.hypot(dx, dz) - BEST) / 5;
    if (!plain) bad += Math.max(0, deg(Math.atan2(Math.abs(dz), outside ? side * dx : Math.abs(dx))) - (outside ? ACROSS_OUT : ACROSS)) / 25;
    if (act) {
      const from = deg(unwound(Math.atan2(p.x - middle.x, p.z - middle.z) - turned, 0)) * (film.left[hitter] ? -1 : 1);
      const miss = (to: number): number => Math.abs(from - to - Math.round((from - to) / 360) * 360);
      bad += (dive ? Math.min(miss(ANGLES.dive), miss(-ANGLES.dive)) : miss(ANGLES[trick!])) / 50;
    } else {
      // Right after the hit both of them have to be in the picture, and rather a face than a back.
      const [me, ball] = [aimAt(p, { ...middle, y: 1.2 }), aimAt(p, off)];
      const behind = -(dx * (off.x - hit.x) + dz * (off.z - hit.z)) / (Math.hypot(dx, dz) * Math.hypot(off.x - hit.x, off.z - hit.z) + 0.01);
      bad += Math.max(0, 4 - Math.hypot(dx, dz)) + deg(Math.abs(unwound(ball.yaw, me.yaw) - me.yaw)) / 22 + 1.5 * Math.max(0, behind - 0.2);
    }
    if (bad < least) [least, eye] = [bad, p];
  }

  // Calmly: it only turns as far as it has to, first after the player and then after the ball.
  const { away } = aimAt(eye, hit);
  const fovFor = (across: number): number => clamp(deg(2 * Math.atan(across / 2 / away / Math.min(1.1, aspect))), beside ? 18 : 34, 64);
  const [wide, tight] = (act?.across ?? (outside ? [WIDE_OUT, WIDE_OUT] : [WIDE, WIDE])).map(fovFor) as [number, number];
  let half = Math.tan(rad(tight / 2));
  const room = Math.atan(half * aspect * ASIDE);
  const hold = (look: Aim, p: P3, wide = room): void => {
    const to = aimAt(eye, p);
    to.yaw = unwound(to.yaw, look.yaw);
    look.yaw = clamp(look.yaw, to.yaw - wide, to.yaw + wide);
    look.tilt = clamp(look.tilt, to.tilt - Math.atan(half * UP), to.tilt + Math.atan(half * DOWN));
  };
  const look = aimAt(eye, steps[0]!.body);
  const seen = steps.map(({ t, body, ball }) => {
    let fov = still ? wide : mix(wide, tight, smooth((t - start) / (end - start)));
    if (t < turns) {
      if (t > at - 0.5) hold(look, ball);
      hold(look, body, room * (t < at ? 0.6 : act ? 0.9 : 1.2));
    } else {
      // A ball that goes up, over the fence: from beside the court it can have a wider picture, with whoever hit it still at the bottom of it.
      if (beside) fov = clamp(deg(2 * Math.atan(Math.tan((aimAt(eye, ball).tilt - aimAt(eye, body).tilt) / 2) / BOTH)), fov, WIDEST);
      half = Math.tan(rad(fov / 2));
      hold(look, ball);
    }
    return { yaw: look.yaw, tilt: look.tilt, fov };
  });
  return {
    from: start, to: end, at, side,
    shoot: (t, out) => {
      let [yaw, tilt, fov] = [0, 0, 0];
      const m = 12;
      for (let i = 0; i <= m; i++) {
        const u = clamp((t + CALM * ((2 * i) / m - 1) - start) / (end - start), 0, 1) * n;
        const [a, b] = [seen[Math.floor(u)]!, seen[Math.min(n, Math.floor(u) + 1)]!];
        yaw += mix(a.yaw, b.yaw, u % 1) / (m + 1);
        tilt += mix(a.tilt, b.tilt, u % 1) / (m + 1);
        fov += mix(a.fov, b.fov, u % 1) / (m + 1);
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
    return { moment, ...follow(film, s, aspect, moment, still) };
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
