/**
 * Where the feet are. A foot that stands on the floor stays exactly where it is, whatever the body does above it, until it
 * makes a step. In a run both follow the rhythm of `Puppet.phase`; otherwise a foot steps when it is too far from its place.
 * Everything here is on the floor of the court.
 */
import type { Puppet } from './motion.ts';
import { strideFor } from './motion.ts';
import { clamp, mix, smooth, wrap, type P2 } from './space.ts';

export interface Foot extends P2 {
  yaw: number;
  /** Where its step started. */
  from: P2 & { yaw: number };
  /** How far it is in its step, from 0 to 1, or -1 when it stands. */
  k: number;
  /** Metres above the floor because of its step. */
  up: number;
}

/** Where a foot wants to be when the body stands still. */
export interface Place extends P2 { yaw: number }

export interface Ground {
  /** The middle of the body, how fast it goes, and which way is to its left. */
  x: number; z: number; vx: number; vz: number; left: P2;
  /** The left foot first. Seen in a mirror for somebody with the racket in their left hand. */
  places: readonly [Place, Place];
  s: number;
  /** Both feet are off the floor. */
  air: boolean;
  /** No time for a small step: the racket is about to hit the ball. */
  busy: boolean;
}

const STEP = 0.21;
/** From which speed somebody runs, and below which they stop doing so. */
const RUN = [0.75, 0.5] as const;

const stand = (p: Place): Foot => ({ x: p.x, z: p.z, yaw: p.yaw, from: { ...p }, k: -1, up: 0 });

function lift(f: Foot): void {
  f.from = { x: f.x, z: f.z, yaw: f.yaw };
  f.k = 0;
}

function carry(f: Foot, to: Place, k: number, high: number): void {
  const e = smooth(k);
  f.k = k;
  f.x = mix(f.from.x, to.x, e);
  f.z = mix(f.from.z, to.z, e);
  f.yaw = f.from.yaw + wrap(to.yaw - f.from.yaw) * e;
  f.up = Math.sin(Math.PI * Math.min(1, k)) * high;
}

export function moveFeet(p: Puppet, g: Ground): [Foot, Foot] {
  const { dt } = p;
  const { places } = g;
  if (!p.feet) p.feet = [stand(places[0]), stand(places[1])];
  const { feet } = p;
  const [dx, dz] = [g.x - p.was.x, g.z - p.was.z];
  p.was.x = g.x;
  p.was.z = g.z;
  const v = Math.hypot(g.vx, g.vz);
  if (g.air) {
    // In the air they go along with the body, and get ready to land in their places.
    const k = 1 - Math.exp(-9 * dt);
    feet.forEach((f, i) => {
      f.x += dx + (places[i]!.x - f.x - dx) * k;
      f.z += dz + (places[i]!.z - f.z - dz) * k;
      f.yaw += wrap(places[i]!.yaw - f.yaw) * k;
      f.k = -1;
      f.up *= 1 - k;
    });
    return feet;
  }
  const run = v > RUN[p.running ? 1 : 0];
  const [ux, uz] = v > 0.01 ? [g.vx / v, g.vz / v] : [0, 0];
  if (run) {
    if (!p.running) {
      // The foot that is furthest behind goes first.
      const behind = (i: number): number => (feet[i]!.x - g.x) * ux + (feet[i]!.z - g.z) * uz - (feet[i]!.k >= 0 ? 1 : 0);
      p.phase = Math.floor(p.phase) + (behind(0) <= behind(1) ? 0.5 : 1);
    }
    /** Sideways the feet don't cross: each stays on its own side of the body. */
    const side = Math.abs(ux * g.left.x + uz * g.left.z);
    const half = (0.5 * strideFor(v)) / v;
    feet.forEach((f, i) => {
      const c = (((p.phase + i * 0.5) % 1) + 1) % 1;
      if (c < 0.5) {
        // It has come down.
        if (f.k >= 0) { f.k = -1; f.up = 0; }
        return;
      }
      if (f.k < 0) lift(f);
      const k = (c - 0.5) * 2;
      const t = (1 - k) * half;
      const ahead = Math.min(v * half * 0.5, 0.42 * g.s);
      const own = i ? -1 : 1;
      const at = { x: ux * ahead + (places[i]!.x - g.x) * (1 - 0.45 * (1 - side) * clamp(v / 3, 0, 1)), z: uz * ahead + (places[i]!.z - g.z) * (1 - 0.45 * (1 - side) * clamp(v / 3, 0, 1)) };
      const across = (at.x * g.left.x + at.z * g.left.z) * own;
      const least = 0.05 * g.s;
      if (across < least) {
        at.x += g.left.x * own * (least - across);
        at.z += g.left.z * own * (least - across);
      }
      // Toes go a little to where they are heading.
      const way = wrap(Math.atan2(ux, uz) - places[i]!.yaw);
      const yaw = places[i]!.yaw + (Math.abs(way) < 2 ? clamp(way, -0.7, 0.7) * 0.7 : 0);
      carry(f, { x: g.x + g.vx * t + at.x, z: g.z + g.vz * t + at.z, yaw }, k, (0.045 + 0.028 * v) * g.s);
    });
  } else {
    const off = (i: number): number => {
      const [f, to] = [feet[i]!, places[i]!];
      return Math.hypot(f.x - to.x, f.z - to.z) + Math.abs(wrap(f.yaw - to.yaw)) * 0.2;
    };
    feet.forEach((f, i) => {
      if (f.k < 0) return;
      const k = Math.min(1, f.k + dt / STEP);
      const to = places[i]!;
      carry(f, { x: to.x + g.vx * 0.12, z: to.z + g.vz * 0.12, yaw: to.yaw }, k, 0.05 * g.s);
      if (k === 1) { f.k = -1; f.up = 0; }
    });
    if (dt > 0 && feet[0].k < 0 && feet[1].k < 0) {
      const i = off(0) >= off(1) ? 0 : 1;
      if (off(i) > (g.busy ? 0.34 : 0.15) * g.s) lift(feet[i]!);
    }
  }
  p.running = run;
  return feet;
}
