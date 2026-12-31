/**
 * What a ball does once it is outside the court and meets something there: the glass of the court next door, a curtain, a bench, a tree. The engine
 * knows nothing of that and doesn't have to: a ball that touches anything out there is dead by the rules, and nobody ever gets to one so far
 * from the court. So this is only for the eye, like the way a dead ball rolls on (`roll` in `film.ts`). What stands there is up to the place (`Around`).
 */
import { BACK_FENCE, BACK_GLASS, HALF_LENGTH, HALF_WIDTH, NET_POST, netHeight, pastFence, sideGlassHeight } from '../sim/court.ts';
import { BALL_RADIUS, POST, STEP } from '../sim/physics.ts';
import type { Mark, Path, Surface, Tail } from './film.ts';

/** What something is made of, as far as a ball can tell. */
export type Stuff = 'glass' | 'wire' | 'hard' | 'cloth' | 'leaves' | 'people' | 'net' | 'turf';

/** The first thing that a ball meets on its way: at which share of the way, which side of it, and what it is. Reused by whoever gives it. */
export interface Meets { share: number; nx: number; ny: number; nz: number; stuff: Stuff }

/** Everything around the court, in court coordinates. */
export interface Around {
  /** What the middle of a ball meets first on its way from a to b, or null. */
  meets(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Meets | null;
}

/** The share of its speed that a ball keeps away from it (`back`) and along it, and what that sounds like. What gives way says nothing. */
const GIVES: Record<Exclude<Stuff, 'leaves'>, { back: number; along: number; on: Surface | null }> = {
  glass: { back: 0.62, along: 0.85, on: 'glass' },
  wire: { back: 0.32, along: 0.6, on: 'mesh' },
  hard: { back: 0.55, along: 0.78, on: 'turf' },
  cloth: { back: 0.1, along: 0.35, on: null },
  people: { back: 0.25, along: 0.4, on: null },
  net: { back: 0.12, along: 0.25, on: 'net' },
  turf: { back: 0.6, along: 0.78, on: 'turf' },
};
/** Leaves don't stop a ball: it falls on through them, and each of them leaves it this share of its speed. */
const THROUGH = 0.6;
const GRAVITY = 9.81;
/** How hard a floor brakes a ball that rolls, in metres per second per second. */
export const ROLLS = 2.4;
/** Seconds after it is dead in which a ball comes to rest, at the most. */
export const TAIL = 8;
/** Slower than this straight into something (m/s) a ball stays against it. */
const STAYS = 0.6;
/** From this fast on (m/s) it can be heard. */
const HEARD = 1;
/** How often a ball can touch something in one step. */
const TOUCHES = 5;
/** How steep something may be that a ball still lies on: the upward part of the way it faces. */
const FLAT = 0.7;
/** Metres that a ball stays clear of what it has touched, so that it never ends up on the other side. */
const CLEAR = 1e-4;

const found: Meets = { share: 2, nx: 0, ny: 0, nz: 0, stuff: 'turf' };
/** A flat thing across the way: `from` and `to` are how far the ball is past it at both ends of its step. The share at which it touches that, or 2. */
function across(from: number, to: number): number {
  const side = from >= 0 ? 1 : -1;
  const [a, b] = [from * side, to * side];
  return b >= BALL_RADIUS || b >= a ? 2 : Math.max(0, (a - BALL_RADIUS) / (a - b));
}

/** The floor, and the court itself from the outside and the inside: its glass, its wire and its net. */
function court(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Meets {
  found.share = 2;
  const meets = (share: number, nx: number, ny: number, nz: number, stuff: Stuff): void => {
    if (share < found.share) Object.assign(found, { share, nx, ny, nz, stuff });
  };
  meets(across(Math.max(az, BALL_RADIUS), bz), 0, 0, 1, 'turf');
  for (const s of [-1, 1]) {
    const side = across(ax - s * HALF_WIDTH, bx - s * HALF_WIDTH);
    if (side < found.share) {
      const [deep, z] = [Math.abs(ay + (by - ay) * side), az + (bz - az) * side];
      if (deep < HALF_LENGTH && !pastFence(deep, z)) meets(side, ax >= s * HALF_WIDTH ? 1 : -1, 0, 0, z <= sideGlassHeight(deep) ? 'glass' : 'wire');
    }
    const back = across(ay - s * HALF_LENGTH, by - s * HALF_LENGTH);
    if (back < found.share) {
      const z = az + (bz - az) * back;
      if (Math.abs(ax + (bx - ax) * back) < HALF_WIDTH && z < BACK_FENCE) meets(back, 0, ay >= s * HALF_LENGTH ? 1 : -1, 0, z <= BACK_GLASS ? 'glass' : 'wire');
    }
  }
  const net = across(ay, by);
  if (net < found.share) {
    const x = ax + (bx - ax) * net;
    if (Math.abs(x) < HALF_WIDTH && az + (bz - az) * net < netHeight(x)) meets(net, 0, ay >= 0 ? 1 : -1, 0, 'net');
  }
  // The posts of the net stand in the gates.
  if (Math.min(Math.abs(ay), Math.abs(by)) < 1 && Math.min(az, bz) < NET_POST) for (const s of [-1, 1]) {
    const [x, y, dx, dy] = [ax - s * HALF_WIDTH, ay, bx - ax, by - ay];
    const [a, b, c] = [dx * dx + dy * dy, x * dx + y * dy, x * x + y * y - POST * POST];
    const root = b * b - a * c;
    if (b >= 0 || root < 0) continue;
    const share = Math.max(0, (-b - Math.sqrt(root)) / a);
    const [nx, ny] = [x + dx * share, y + dy * share];
    const far = Math.max(1e-6, Math.hypot(nx, ny));
    if (share <= 1 && az + (bz - az) * share < NET_POST + BALL_RADIUS) meets(share, nx / far, ny / far, 0, 'hard');
  }
  return found;
}

const isOut = (x: number, y: number): boolean => Math.abs(x) > HALF_WIDTH || Math.abs(y) > HALF_LENGTH;

/**
 * The first thing that this ball meets outside the court, or high over it: when, how it gets there and what it is. Null when it meets nothing there. As long
 * as it still has to come down on our court it goes past a lamp and through a roof, because the engine lets it.
 */
function first({ keys, marks, dead }: Path, around: Around): { t: number; at: [number, number, number]; v: [number, number, number]; m: Meets } | null {
  const free = marks.reduce((t, m) => (m.t <= dead && !isOut(m.x, m.y) ? Math.max(t, m.t) : t), -1);
  for (let i = 4; i < keys.length; i += 4) {
    const [ta, ax, ay, az, tb, bx, by, bz] = keys.subarray(i - 4, i + 4) as unknown as [number, number, number, number, number, number, number, number];
    if ((ta < free && !isOut(ax, ay)) || tb - ta < 1e-6) continue;
    const m = around.meets(ax, ay, az, bx, by, bz);
    if (!m) continue;
    const [dt, k] = [tb - ta, m.share];
    return { t: ta + dt * k, at: [ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k], v: [(bx - ax) / dt, (by - ay) / dt, (bz - az) / dt], m };
  }
  return null;
}

/** What this ball does from then on, or null. */
export function meets(path: Path, around: Around): Tail | null {
  const met = first(path, around);
  return met && loose(met.at, met.v, met.t, Math.max(met.t, path.dead) + TAIL, met.m, around);
}
/** Until when it is in play, also by what stands there: the rules say that it is dead as soon as it touches any of that. */
export const inPlay = (path: Path, around: Around): number => Math.min(path.dead, first(path, around)?.t ?? Infinity);

/** A ball without a player: it has just `met` something at time `t`, and bounces and rolls until it lies still. */
function loose(at: [number, number, number], v: [number, number, number], t: number, end: number, met: Meets, around: Around): Tail {
  const begins = t;
  const keys = [t, ...at];
  const marks: Mark[] = [];
  /** Off this side of something, `dt` seconds of rolling at a time. */
  const off = ({ nx, ny, nz, stuff }: Meets, dt: number): void => {
    if (stuff === 'leaves') {
      for (let k = 0; k < 3; k++) [v[k], at[k]] = [v[k]! * THROUGH, at[k]! - [nx, ny, nz][k]! * 2 * (BALL_RADIUS + CLEAR)];
      return;
    }
    const into = v[0] * nx + v[1] * ny + v[2] * nz;
    const { back, along, on } = GIVES[stuff];
    const speed = Math.hypot(...v);
    const slide = v.map((q, i) => q - into * [nx, ny, nz][i]!) as [number, number, number];
    const lies = -into < STAYS;
    const keeps = !lies ? along : nz > FLAT ? Math.max(0, 1 - (ROLLS * dt) / Math.max(1e-6, Math.hypot(...slide))) : 1;
    const away = lies ? 0 : -back * into;
    [v[0], v[1], v[2]] = [slide[0] * keeps + away * nx, slide[1] * keeps + away * ny, slide[2] * keeps + away * nz];
    [at[0], at[1], at[2]] = [at[0] + CLEAR * nx, at[1] + CLEAR * ny, at[2] + CLEAR * nz];
    if (on && -into > HEARD) marks.push({ t, on, x: at[0], y: at[1], z: Math.max(BALL_RADIUS, at[2]), speed, ...(stuff === 'turf' ? {} : { thing: true as const }) });
  };
  off(met, 0);
  while (t < end) {
    const was: readonly number[] = [...at];
    v[2] -= GRAVITY * STEP;
    let left = STEP;
    for (let i = 0; i < TOUCHES && left > 1e-6; i++) {
      const to = at.map((q, k) => q + v[k]! * left) as [number, number, number];
      const own = court(...at, ...to);
      const other = around.meets(...at, ...to);
      const m = other && other.share < own.share ? other : own;
      if (m.share > 1) {
        [at[0], at[1], at[2]] = to;
        t += left;
        left = 0;
        break;
      }
      for (let k = 0; k < 3; k++) at[k] = at[k]! + (to[k]! - at[k]!) * m.share;
      t += left * m.share;
      off(m, left * (1 - m.share));
      left *= 1 - m.share;
    }
    // In a corner it has nowhere to go for the rest of this step.
    t += left;
    keys.push(t, ...at);
    if (Math.hypot(...v) < 0.02 && Math.hypot(at[0] - was[0]!, at[1] - was[1]!, at[2] - was[2]!) < 1e-3) break;
  }
  return { t: begins, keys: Float32Array.from(keys), marks };
}
