/**
 * Keeps the ball in the picture after the shot that ends a point: where a camera can stand so that nobody
 * is in the way, and how it turns along with the ball. An upright phone shows a strip of court that is only
 * a few metres wide, so a camera that looks where the hitter looks misses everything that goes to the side.
 */
import { ballAt, place, type Film } from '../match/film.ts';
import type { Shot } from './camera.ts';
import { clamp, mix, toScene, type P2, type P3 } from './space.ts';

/** Where a point is, seen from a camera: radians to the right of straight ahead (away from us), radians up, metres. */
interface Aim { yaw: number; tilt: number; away: number }
interface Turn extends Aim { fov: number }

const STEP = 1 / 30;
/** Seconds before and after a moment that count for where the camera looks: it sees a bounce coming. */
const CALM = 0.3;
/** Part of the picture in which the ball stays: to either side, down and up. The score is at the top, the words at the bottom. */
const ASIDE = 0.68;
const DOWN = 0.5;
const UP = 0.6;
/** Nobody zooms in further than this, in degrees. */
const TELE = 25;

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

export const ballIn = (film: Film, t: number): P3 => {
  const [, x, y, z] = ballAt(film, t);
  return toScene(x, y, z);
};

const spot = { x: 0, y: 0, vx: 0, vy: 0 };
export const where = (film: Film, seat: number, t: number): P2 => {
  place(film, seat, t, spot);
  return { x: spot.x, z: -spot.y };
};

export function aimAt(eye: P3, p: P3): Aim {
  const [dx, dy, dz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
  const flat = Math.hypot(dx, dz);
  return { yaw: Math.atan2(dx, -dz), tilt: Math.atan2(dy, flat), away: Math.hypot(flat, dy) };
}

/** Puts a camera at `eye` with this look. */
export function pointed(out: Shot, eye: P3, { yaw, tilt, fov }: Omit<Turn, 'away'>): void {
  out.pos.set(eye.x, eye.y, eye.z);
  out.look.set(eye.x + Math.sin(yaw) * Math.cos(tilt) * 10, eye.y + Math.sin(tilt) * 10, eye.z - Math.cos(yaw) * Math.cos(tilt) * 10);
  out.fov = fov;
}

/** Whether something is in the picture. */
export function sees({ pos, look, fov }: Shot, p: P3, aspect: number): boolean {
  const [to, ahead] = [aimAt(pos, p), aimAt(pos, look)];
  const turn = to.yaw - ahead.yaw;
  const half = Math.tan(rad(fov / 2));
  return Math.cos(turn) > 0 && Math.abs(Math.tan(turn)) < half * aspect && Math.abs(to.tilt - ahead.tilt) < Math.atan(half);
}

/** The smallest turn that has the ball well inside the picture. */
export function holding(look: Omit<Turn, 'away'>, ball: Aim, aspect: number): Omit<Turn, 'away'> {
  const half = Math.tan(rad(look.fov / 2));
  const side = Math.atan(half * aspect * ASIDE);
  return {
    fov: look.fov,
    yaw: clamp(look.yaw, ball.yaw - side, ball.yaw + side),
    tilt: clamp(look.tilt, ball.tilt - Math.atan(half * UP), ball.tilt + Math.atan(half * DOWN)),
  };
}

export interface Follow {
  film: Film;
  /** It watches the ball between these moments of the film, and stands still before and after them. */
  from: number;
  to: number;
  aspect: number;
  /** The widest it looks, in degrees, and how many metres it shows around the ball when it is far away. */
  fov: number;
  across: number;
}

/** Where a camera that stands at `eye` looks to follow the ball, as calmly as it can. */
export function follow(eye: P3, { film, from, to, aspect, fov, across }: Follow): (t: number) => { look: Omit<Turn, 'away'>; ball: Aim } {
  const n = Math.max(1, Math.ceil((to - from) / STEP));
  const seen = Array.from({ length: n + 1 }, (_, i) => aimAt(eye, ballIn(film, mix(from, to, i / n))));
  // Over the shoulder and back again is the short way round.
  for (let i = 1; i <= n; i++) {
    const turn = seen[i]!.yaw - seen[i - 1]!.yaw;
    seen[i]!.yaw -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
  }
  const at = (t: number): Aim => {
    const u = clamp((t - from) / (to - from), 0, 1) * n;
    const [a, b] = [seen[Math.floor(u)]!, seen[Math.min(n, Math.floor(u) + 1)]!];
    const k = u - Math.floor(u);
    return { yaw: mix(a.yaw, b.yaw, k), tilt: mix(a.tilt, b.tilt, k), away: mix(a.away, b.away, k) };
  };
  return (t) => {
    let [yaw, tilt, away] = [0, 0, 0];
    const m = 12;
    for (let i = 0; i <= m; i++) {
      const p = at(t + CALM * ((2 * i) / m - 1));
      yaw += p.yaw / (m + 1);
      tilt += p.tilt / (m + 1);
      away += p.away / (m + 1);
    }
    const zoom = clamp(deg(2 * Math.atan(across / 2 / away / Math.min(1, aspect))), TELE, fov);
    const ball = at(t);
    return { look: holding({ yaw, tilt, fov: zoom }, ball, aspect), ball };
  };
}

/** What there is to see at a moment of the film: something that has to be in the picture, and where everybody is. */
interface Moment { p: P3; seats: readonly P2[] }
const SEATS = [0, 1, 2, 3] as const;
const momentOf = (film: Film, t: number, p = ballIn(film, t)): Moment => ({ p, seats: SEATS.map((i) => where(film, i, t)) });

/** How wide and how tall somebody is who stands in the way. */
const WIDE = 0.45;
const TALL = 1.9;

/** Whether one of the players (but not `except`) hides it from the camera. */
function hides(eye: P3, { p, seats }: Moment, except = -1): boolean {
  const [dx, dz] = [p.x - eye.x, p.z - eye.z];
  const long = dx * dx + dz * dz;
  return seats.some((o, i) => {
    if (i === except) return false;
    const k = ((o.x - eye.x) * dx + (o.z - eye.z) * dz) / long;
    return k > 0 && k <= 0.96 && Math.hypot(o.x - eye.x - dx * k, o.z - eye.z - dz * k) < WIDE && eye.y + (p.y - eye.y) * k < TALL;
  });
}

/** Whether somebody is so close in front of a camera that looks at it that they fill the picture. */
function looms(eye: P3, { p, seats }: Moment): boolean {
  const { yaw } = aimAt(eye, p);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return seats.some((o) => {
    const [dx, dz] = [o.x - eye.x, o.z - eye.z];
    const ahead = dx * sin - dz * cos;
    return ahead > -0.3 && ahead < 3 && Math.abs(dx * cos + dz * sin) < 0.5 + ahead * 0.25;
  });
}

/** Whether somebody stands between this camera and the ball, or right in front of it. */
export function spoilt(film: Film, eye: P3, t: number): boolean {
  const m = momentOf(film, t);
  return looms(eye, m) || hides(eye, m);
}

export interface View {
  film: Film;
  /** The ball counts between these moments. */
  from: number;
  to: number;
  /** Somebody who has to be in the picture as well, at a moment of the film. */
  who?: { seat: number; at: number };
}

/**
 * The best of these places for a camera: nobody in front of the ball, as little turning as possible, and
 * not too close to where the ball flies. The first ones are the nicest, when it makes no difference.
 */
export function bestOf(places: readonly P3[], { film, from, to, who }: View): P3 {
  const flown = Array.from({ length: Math.max(1, Math.ceil((to - from) / 0.06)) }, (_, i) => momentOf(film, from + i * 0.06));
  const seat = who && where(film, who.seat, who.at);
  const start = who && momentOf(film, who.at, { x: seat!.x, y: 1, z: seat!.z });
  let best = places[0]!;
  let least = Infinity;
  places.forEach((eye, order) => {
    let bad = order * 0.01;
    let [lost, close, was, lo, hi] = [0, 0, NaN, Infinity, -Infinity];
    const see = (yaw: number): void => {
      was = Number.isNaN(was) ? yaw : yaw - Math.round((yaw - was) / (2 * Math.PI)) * 2 * Math.PI;
      lo = Math.min(lo, was);
      hi = Math.max(hi, was);
    };
    if (start) {
      const { yaw, away } = aimAt(eye, start.p);
      see(yaw);
      if (away < 3 || hides(eye, start, who.seat)) bad += 1.5;
    }
    for (const m of flown) {
      const { yaw, away } = aimAt(eye, m.p);
      see(yaw);
      lost += (hides(eye, m) ? 1 : 0) + (looms(eye, m) ? 0.5 : 0);
      close = Math.max(close, 3 - away);
    }
    bad += (lost / flown.length) * 4 + deg(hi - lo) / 45 + close;
    if (bad < least) {
      least = bad;
      best = eye;
    }
  });
  return best;
}
