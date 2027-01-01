/**
 * What a ball does when nobody plays it any more: it bounces and rolls on until it lies still, on the court after a point, and out there when it meets the glass of the court next
 * door, a curtain, a bench, a tree. The engine knows nothing of that and doesn't have to: the point is over then, a ball that touches anything outside is dead by the rules, and nobody
 * ever gets to one so far from the court. So this is only for the eye. What stands around the court is up to the place (`Around`).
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

/**
 * The share of its speed that a ball keeps away from it (`back`, and less the harder it goes in, see `HARDER`) and along it, and what that sounds like. What gives way says nothing.
 * Along the turf that is for a ball that still slides: see `off`.
 */
const GIVES: Record<Exclude<Stuff, 'leaves'>, { back: number; along: number; on: Surface | null }> = {
  glass: { back: 0.75, along: 0.92, on: 'glass' },
  wire: { back: 0.5, along: 0.85, on: 'mesh' },
  hard: { back: 0.6, along: 0.85, on: 'turf' },
  cloth: { back: 0.1, along: 0.35, on: null },
  people: { back: 0.25, along: 0.4, on: null },
  net: { back: 0.12, along: 0.25, on: 'net' },
  turf: { back: 0.77, along: 0.85, on: 'turf' },
};
/** For every metre per second that it goes in, up to `most` of them, it comes back with this share less: as the turf and the glass do in the engine. */
const HARDER = { by: 0.0125, most: 20 };
/** Leaves don't stop a ball: it falls on through them, and each of them leaves it this share of its speed. */
const THROUGH = 0.6;
const GRAVITY = 9.81;
/**
 * How hard the turf brakes a ball that rolls, in metres per second per second. Measured from the ball in two finals of professionals (PadelTracker100, as for the strokes): with the
 * air that it goes through 0.4 to 1, and about 0.55 in the middle. It was 2.4 until 2027, and every bounce took a fifth of its speed, so a ball lay still a second and a half after the point (Jesse).
 */
const ROLLS = 0.5;
/** What the air takes, for every metre that it goes: as in the engine, on an ordinary evening. */
const AIR = 0.0194;
/** Seconds after it is dead in which a ball comes to rest, at the most. */
const TAIL = 12;
/** Slower than this straight into something (m/s) a ball stays against it. */
const STAYS = 0.35;
/** From this fast on (m/s) it can be heard. */
const HEARD = 1;
/** How loud that is: as loud as in play, but never louder than a ball this many times as fast as it goes into what it touches. */
const LOUD = 2;
/** How often a ball can touch something in one step. */
const TOUCHES = 5;
/** How steep something may be that a ball still lies on: the upward part of the way it faces. */
const FLAT = 0.7;
/** Metres that a ball stays clear of what it has touched, so that it never ends up on the other side. */
const CLEAR = 1e-4;
/** So many steps of a ball that rolls are one: nothing happens in between. */
const SELDOM = 6;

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
  return met && loose({ at: met.at, v: met.v, t: met.t, end: Math.max(met.t, path.dead) + TAIL, met: met.m, around });
}
/** Until when it is in play, also by what stands there: the rules say that it is dead as soon as it touches any of that. */
export const inPlay = (path: Path, around: Around): number => Math.min(path.dead, first(path, around)?.t ?? Infinity);

/**
 * What a ball does on and around the court once the point is over at `t`. `v` is how fast it got to where it is then, and `spin` the speed at which it would roll with the spin that
 * it has: what it slides faster than that the turf takes away. But a bounce never takes more of its speed than the turf takes of any other (`GIVES`), unless it `bites`: 1 is as hard as in the engine, 0 not at all.
 */
export const after = (at: P, v: P, t: number, spin: readonly [number, number], bites: number): Tail => loose({ at, v, t, end: t + TAIL, spin, bites });

type P = [number, number, number];
interface Loose { at: P; v: P; t: number; end: number; met?: Meets; around?: Around; spin?: readonly [number, number]; bites?: number }

/** How much of what it slides too fast one bounce takes off a ball at the most, and how much for every metre per second that the bounce gives it: the grip of turf on a dry evening, as in the engine. */
const GRIPS = { most: 0.355, turf: 0.5 };

/** A ball without a player: it has just `met` something at time `t`, or is about to, and bounces and rolls until it lies still. */
function loose({ at, v, t, end, met, around, spin, bites = 0 }: Loose): Tail {
  const begins = t;
  const keys = [t, ...at];
  const marks: Mark[] = [];
  /** It turns along with the floor under it. Until then the first bounce makes it do that, and takes some of its speed for it. */
  let turns = false;
  /** Off this side of something, with `dt` seconds of rolling after it. Returns whether the ball lies on it. */
  const off = ({ nx, ny, nz, stuff }: Meets, dt: number): boolean => {
    if (stuff === 'leaves') {
      for (let k = 0; k < 3; k++) [v[k], at[k]] = [v[k]! * THROUGH, at[k]! - [nx, ny, nz][k]! * 2 * (BALL_RADIUS + CLEAR)];
      return false;
    }
    const into = v[0] * nx + v[1] * ny + v[2] * nz;
    const { back, along, on } = GIVES[stuff];
    // One that hardly leaves the floor is hardly heard, however fast it goes along it.
    const speed = Math.min(Math.hypot(...v), LOUD * -into);
    const slide = v.map((q, i) => q - into * [nx, ny, nz][i]!) as P;
    const pace = Math.hypot(...slide);
    const lies = -into < STAYS;
    const away = lies ? 0 : -back * (1 - HARDER.by * Math.min(HARDER.most, -into)) * into;
    const flat = nz > FLAT;
    let keeps = along;
    if (lies || (flat && turns)) {
      // What the turf takes off a ball that rolls it takes off one that bounces on as well, all of it at the moments that it touches the turf.
      keeps = flat ? Math.max(0, 1 - (ROLLS * (lies ? dt : (away - into) / GRAVITY)) / Math.max(1e-6, pace)) : 1;
    } else if (flat && spin) {
      const [sx, sy] = [slide[0] - spin[0], slide[1] - spin[1]];
      const k = Math.max(1, bites) * Math.min(GRIPS.most, (GRIPS.turf * (away - into)) / Math.max(1e-6, Math.hypot(sx, sy)));
      const left = Math.hypot(slide[0] - k * sx, slide[1] - k * sy);
      const least = bites ? 0 : along * pace;
      if (left > least) {
        [slide[0], slide[1]] = [slide[0] - k * sx, slide[1] - k * sy];
        keeps = 1;
      }
    }
    if (flat && !lies) [turns, spin] = [true, undefined];
    else if (!flat && !lies) turns = false;
    [v[0], v[1], v[2]] = [slide[0] * keeps + away * nx, slide[1] * keeps + away * ny, slide[2] * keeps + away * nz];
    [at[0], at[1], at[2]] = [at[0] + CLEAR * nx, at[1] + CLEAR * ny, at[2] + CLEAR * nz];
    if (on && -into > HEARD) marks.push({ t, on, x: at[0], y: at[1], z: Math.max(BALL_RADIUS, at[2]), speed, ...(stuff === 'turf' ? {} : { thing: true as const }) });
    return flat && lies;
  };
  if (met) off(met, 0);
  for (let n = 1; t < end; n++) {
    const was: readonly number[] = [...at];
    const slower = 1 - AIR * Math.hypot(...v) * STEP;
    [v[0], v[1], v[2]] = [v[0] * slower, v[1] * slower, v[2] * slower - GRAVITY * STEP];
    let left = STEP;
    let touched = false;
    let lies = false;
    for (let i = 0; i < TOUCHES && left > 1e-6; i++) {
      const to = at.map((q, k) => q + v[k]! * left) as P;
      const own = court(...at, ...to);
      const other = around?.meets(...at, ...to);
      const m = other && other.share < own.share ? other : own;
      if (m.share > 1) {
        [at[0], at[1], at[2]] = to;
        t += left;
        left = 0;
        break;
      }
      for (let k = 0; k < 3; k++) at[k] = at[k]! + (to[k]! - at[k]!) * m.share;
      t += left * m.share;
      touched ||= m.nz < FLAT || Math.abs(v[2]) > STAYS;
      left *= 1 - m.share;
      // It hasn't fallen any further yet than to here, or it would never stop bouncing.
      const falls = GRAVITY * left;
      v[2] += falls;
      lies = off(m, left);
      if (!lies) v[2] -= falls;
    }
    // In a corner it has nowhere to go for the rest of this step.
    t += left;
    // At the top of a little hop it hardly moves either.
    const rests = lies && Math.hypot(...v) < 0.02 && Math.hypot(at[0] - was[0]!, at[1] - was[1]!, at[2] - was[2]!) < 1e-3;
    if (rests || touched || n % SELDOM === 0 || at[2] > BALL_RADIUS + 1e-3) keys.push(t, ...at);
    if (rests) break;
  }
  return { t: begins, keys: Float32Array.from(keys), marks };
}
