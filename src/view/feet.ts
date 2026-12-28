/**
 * Where the feet are. A foot that stands on the floor stays exactly where it is, whatever the body does above it, until it
 * makes a step. In a run both follow the rhythm of `Puppet.phase`; otherwise a foot steps when it is too far from its place.
 * Everything here is on the floor of the court.
 */
import type { Gait } from './gait.ts';
import type { Puppet } from './motion.ts';
import { clamp, mix, smooth, wrap, type P2 } from './space.ts';

export interface Foot extends P2 {
  yaw: number;
  /** Where its step started. */
  from: P2;
  /** How far it is in its step, from 0 to 1, or -1 when it stands. */
  k: number;
  /** Metres above the floor because of its step. */
  up: number;
  /** In a run: how far the heel is higher than the toes, in radians. */
  lift: number;
  /** In a run: it can't keep up with the rhythm. */
  late: boolean;
}

/** Where a foot wants to be when the body stands still. */
export interface Place extends P2 { yaw: number }
/** Where a foot is in a take (`take.ts`): `k` is -1 when it stands. */
export interface Dancing extends Place { up: number; lift: number; k: number }

export interface Ground {
  /** The middle of the body, how fast it goes, and which way is to its left. */
  x: number; z: number; vx: number; vz: number; left: P2;
  /** The left foot first. Seen in a mirror for somebody with the racket in their left hand. */
  places: readonly [Place, Place];
  /** During a stroke of somebody who plays well: every step they make then. */
  dance: readonly [Dancing, Dancing] | null;
  s: number;
  /** Both feet are off the floor. */
  air: boolean;
  /** No time for a small step: the racket is about to hit the ball. */
  busy: boolean;
  /** How the legs go at this speed, and from 1 to -1: whether they go forward, sideways or backwards. */
  gait: Gait;
  ahead: number;
  /** From 0 to 1: how little it takes to make a small step. Somebody who plays well is never quite still. */
  eager: number;
  /** From 0 to 1: how low the hips are. In a lunge the foot at the back stays near the floor. */
  low: number;
}

const STEP = 0.21;
/** Whoever has stood for this many seconds is ready to put a foot right that is only this many metres from its place. */
const RESTS = 0.4;
const TINY = 0.05;
/** From which speed somebody runs, and below which they stop doing so. */
const RUN = [0.75, 0.5] as const;
/** Metres that a foot comes down further to the front or the back, for every metre per second per second that the body brakes or speeds up. */
const BRACE = 0.045;
/** A foot on its way goes no faster than this: metres per second for somebody who hardly moves, and how much more for every metre per second of the body. */
const FASTEST = [5, 2.2] as const;
/** How far a leg turns in the hip, in radians. When the body turns further, the foot turns along on its ball. */
const PIVOT = 0.95;
/** How fast a heel comes up, in radians per second, and a foot, in metres per second. */
const QUICK = [18, 3.5] as const;

const stand = (p: Place): Foot => ({ x: p.x, z: p.z, yaw: p.yaw, from: { x: p.x, z: p.z }, k: -1, up: 0, lift: 0, late: false });

function lift(f: Foot): void {
  f.from = { x: f.x, z: f.z };
  f.k = 0;
}

function carry(f: Foot, to: Place, k: number, high: number, dt: number, e = smooth(k)): void {
  f.k = k;
  f.x = mix(f.from.x, to.x, e);
  f.z = mix(f.from.z, to.z, e);
  // Bit by bit, because the body may turn half around while the foot is on its way.
  f.yaw += wrap(to.yaw - f.yaw) * (1 - Math.exp(-15 * dt));
  f.up = Math.sin(Math.PI * Math.min(1, k)) * high;
}

export function moveFeet(p: Puppet, g: Ground): [Foot, Foot] {
  const { dt } = p;
  const { places } = g;
  if (!p.feet) p.feet = [stand(places[0]), stand(places[1])];
  const { feet } = p;
  const before = feet.map(({ x, z, up, lift: heel }) => ({ x, z, up, heel }));
  const [dx, dz] = [g.x - p.was.x, g.z - p.was.z];
  p.was.x = g.x;
  p.was.z = g.z;
  const v = Math.hypot(g.vx, g.vz);
  if (g.dance) {
    dances(p, g, g.dance);
    p.running = false;
    return feet;
  }
  if (p.dancing) {
    // A foot that is on its way goes on from where it is.
    p.dancing = false;
    for (const f of feet) if (f.k >= 0) lift(f);
  }
  if (g.air) {
    // In the air they go along with the body, and get ready to land in their places.
    const k = 1 - Math.exp(-9 * dt);
    feet.forEach((f, i) => {
      f.x += dx + (places[i]!.x - f.x - dx) * k;
      f.z += dz + (places[i]!.z - f.z - dz) * k;
      f.yaw += wrap(places[i]!.yaw - f.yaw) * k;
      f.k = -1;
      f.up *= 1 - k;
      f.lift *= 1 - k;
    });
    // Whoever comes down in a run starts it again, with the foot that is furthest behind.
    p.running = false;
    return feet;
  }
  const run = v > RUN[p.running ? 1 : 0];
  const [ux, uz] = v > 0.01 ? [g.vx / v, g.vz / v] : [0, 0];
  if (run) {
    if (!p.running) {
      // The foot that is furthest behind its place goes first: to the side that is the outer one when both are close together. One that is on its way goes on.
      const behind = (i: number): number => (feet[i]!.x - places[i]!.x) * ux + (feet[i]!.z - places[i]!.z) * uz - (feet[i]!.k >= 0 ? 9 : 0);
      const first = behind(0) <= behind(1) ? 0 : 1;
      p.phase = Math.floor(p.phase) + mix(g.gait.duty, 1, Math.max(0, feet[first]!.k)) + first * 0.5;
    }
    /** Sideways the feet don't cross: each stays on its own side of the body. */
    const side = Math.abs(ux * g.left.x + uz * g.left.z);
    const { duty } = g.gait;
    const { stride } = p;
    /** Knees and heels only come up high for somebody who runs forward. */
    const free = mix(0.38, 1, clamp(g.ahead * 1.4, 0, 1)) * (1 - 0.65 * g.low);
    /** Backwards everything goes the other way around: first the toes, then the heel. */
    const back = g.ahead < -0.3;
    /** On the way forward the feet come down nearly in one line. */
    const wide = 1 - 0.6 * (1 - side) * clamp(v / 1.3, 0, 1);
    feet.forEach((f, i) => {
      const c = (((p.phase + i * 0.5) % 1) + 1) % 1;
      // Whoever slows down stands longer, but a foot that is in the air finishes its step first.
      // One that is late, after a jump or a sudden start, may take a little longer too.
      if (c < duty && !(f.k >= 0 && (c > 0.12 || f.late))) {
        // It has come down.
        if (f.k >= 0) { f.k = -1; f.up = 0; }
        f.lift = g.gait.foot('stand', back ? 1 - c / duty : c / duty) * mix(0.5, 1, free);
        return;
      }
      if (f.k < 0) lift(f);
      const k = c < duty && f.late ? 1 : Math.max(f.k, (c - duty) / (1 - duty));
      const t = ((1 - k) * (1 - duty) * stride) / v;
      // It comes down in front of the body, more so to brake, and as far behind it for whoever sets off.
      const ahead = Math.min(0.47 * duty * stride, 0.42 * g.s);
      const own = i ? -1 : 1;
      const at = { x: ux * ahead + (places[i]!.x - g.x) * wide - p.push.x * BRACE, z: uz * ahead + (places[i]!.z - g.z) * wide - p.push.z * BRACE };
      const across = (at.x * g.left.x + at.z * g.left.z) * own;
      const least = mix(0.045, 0.1, side) * g.s;
      if (across < least) {
        at.x += g.left.x * own * (least - across);
        at.z += g.left.z * own * (least - across);
      }
      // Toes go a little to where they are heading.
      const way = wrap(Math.atan2(ux, uz) - places[i]!.yaw);
      const yaw = places[i]!.yaw + (Math.abs(way) < 2 ? clamp(way, -0.7, 0.7) * 0.7 : 0);
      const on = back ? 1 - k : k;
      const ground = mix(g.gait.foot('up', 0), g.gait.foot('up', 1), on);
      carry(f, { x: g.x + g.vx * t + at.x, z: g.z + g.vz * t + at.z, yaw }, k, 0, dt, back ? 1 - g.gait.foot('way', on) : g.gait.foot('way', on));
      f.up = Math.max(0, g.gait.foot('up', on) - ground) * free * g.s;
      const heel = g.gait.foot('lift', on);
      f.lift = heel > 0 ? heel * free : heel * clamp(Math.abs(g.ahead), 0, 1);
    });
  } else {
    const off = (i: number): number => {
      const [f, to] = [feet[i]!, places[i]!];
      return Math.hypot(f.x - to.x, f.z - to.z) + Math.abs(wrap(f.yaw - to.yaw)) * 0.2;
    };
    feet.forEach((f, i) => {
      f.lift *= Math.exp(-14 * dt);
      if (f.k < 0) return;
      const k = Math.min(1, f.k + dt / STEP);
      const to = places[i]!;
      carry(f, { x: to.x + g.vx * 0.12 - p.push.x * BRACE, z: to.z + g.vz * 0.12 - p.push.z * BRACE, yaw: to.yaw }, k, 0.05 * g.s, dt);
      if (k === 1 && !f.late) { f.k = -1; f.up = 0; }
    });
    if (dt > 0 && feet[0].k < 0 && feet[1].k < 0) {
      const i = off(0) >= off(1) ? 0 : 1;
      p.rested += dt;
      if (off(i) > (g.busy ? 0.34 : mix(0.15, TINY, g.eager * smooth((p.rested - RESTS) / RESTS))) * g.s) {
        lift(feet[i]!);
        p.rested = 0;
      }
    }
  }
  feet.forEach((f, i) => {
    const off = wrap(f.yaw - places[i]!.yaw);
    f.yaw += clamp(off, -PIVOT, PIVOT) - off;
    const had = before[i]!;
    const far = Math.hypot(f.x - had.x, f.z - had.z);
    const most = (FASTEST[0] + FASTEST[1] * v) * dt;
    f.late = f.k >= 0 && far > most;
    if (f.late) {
      f.x = mix(had.x, f.x, most / far);
      f.z = mix(had.z, f.z, most / far);
      f.up = Math.max(f.up, 0.04 * g.s);
    }
    f.lift = had.heel + clamp(f.lift - had.heel, -QUICK[0] * dt, QUICK[0] * dt);
    f.up = had.up + clamp(f.up - had.up, -QUICK[1] * dt, QUICK[1] * dt);
  });
  p.running = run;
  return feet;
}

/** Metres that a foot may stand from where it is in the take, before it makes a step of its own, and seconds that such a step takes. */
const ASIDE = 0.3;
const HASTE = 0.16;

/** The steps of a take. Who stands stays where they are, also when the body goes a little differently here. */
function dances(p: Puppet, g: Ground, dance: readonly [Dancing, Dancing]): void {
  const { dt } = p;
  const feet = p.feet!;
  if (!p.dancing) {
    p.dancing = true;
    for (const f of feet) f.k = -1;
  }
  feet.forEach((f, i) => {
    const to = dance[i]!;
    const mate = feet[1 - i]!;
    const flies = to.k >= 0 || g.air;
    if (f.k < 0) {
      const aside = Math.hypot(f.x - to.x, f.z - to.z);
      if (!flies && (aside < ASIDE * g.s || mate.k >= 0)) {
        // It stands.
        f.up *= Math.exp(-30 * dt);
        f.lift += (to.lift - f.lift) * (1 - Math.exp(-30 * dt));
        return;
      }
      f.k = 0;
      f.from = { x: f.x - to.x, z: f.z - to.z };
    }
    // What it is still beside its place in the take gets less until it comes down.
    const had = f.k;
    f.k = flies && to.k > 0 ? Math.max(had, to.k) : Math.min(1, had + dt / HASTE);
    const left = 1 - smooth(f.k);
    const was = { x: f.x, z: f.z };
    f.x = to.x + f.from.x * left;
    f.z = to.z + f.from.z * left;
    const far = Math.hypot(f.x - was.x, f.z - was.z);
    const most = 11 * dt;
    if (far > most) {
      f.x = mix(was.x, f.x, most / far);
      f.z = mix(was.z, f.z, most / far);
    }
    f.yaw += wrap(to.yaw - f.yaw) * (1 - Math.exp(-18 * dt));
    const high = Math.max(to.up, flies ? 0 : 0.05 * g.s * Math.sin(Math.PI * f.k));
    f.up += clamp(high - f.up, -4 * dt, 4 * dt);
    f.lift += (to.lift - f.lift) * (1 - Math.exp(-20 * dt));
    if (!flies && f.k >= 1) {
      f.k = -1;
      f.up = 0;
    }
  });
}
