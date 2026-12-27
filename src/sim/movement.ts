import { NOW, Rules, averageOf, dialsOf, greenOf } from './craft.ts';
import type { Flair } from './signature.ts';
import type { Attributes } from './types.ts';

/** Distance from body to ball at full stretch. */
export const STRETCH = 1.45;
/** Running back from the net is slower than running in: you turn, or you shuffle. */
const RETREAT = 0.26;

/** What a player's legs can do right now. */
export interface Legs {
  /** Seconds before a player reacts to what the opponents just hit. */
  reaction: number;
  /** Metres per second. */
  topSpeed: number;
  /** Metres per second squared. */
  acceleration: number;
  /** Distance from body to ball at full stretch. */
  stretch: number;
  /** Share of the speed that is lost in running straight back. */
  retreat: number;
}

/** `by` is the quality of their legs, see `qualities.ts`. */
export function legsOf(a: Attributes, fatigue = 0, flair: Flair | null = null, rules: Rules = NOW, by = 0): Legs {
  const own = flair?.legs;
  const tired = own ? fatigue * own.tired : fatigue;
  const legs = {
    reaction: 0.2 - 0.0006 * a.anticipation + 0.05 * tired,
    topSpeed: (3.48 + 0.0198 * a.speed) * (1 - 0.16 * tired),
    acceleration: (3.81 + 0.028 * a.speed) * (1 - 0.2 * tired),
    stretch: STRETCH,
    retreat: RETREAT,
  };
  if (rules >= Rules.Craft) {
    const dials = dialsOf(rules);
    const green = greenOf(a);
    const raw = Math.max(0, green);
    const slow = dials.legs;
    legs.reaction += slow.all.read + slow.read * raw * Math.sqrt(raw);
    const quick = a.speed - averageOf(a);
    const { speed, legs: own, start } = dials.quick;
    const fresh = 1 - 0.16 * tired;
    legs.topSpeed = (legs.topSpeed + ((speed - 0.0198) * quick + own * by) * fresh) * (1 - slow.all.speed - slow.speed * green);
    legs.acceleration = (legs.acceleration + ((start - 0.028) * quick + (own * start * by) / speed) * fresh) * (1 - slow.all.start - slow.start * green);
  }
  if (own) {
    legs.reaction *= own.reaction;
    legs.topSpeed *= own.speed;
    legs.acceleration *= own.speed;
    legs.stretch += own.reach;
    legs.retreat *= own.retreat;
  }
  return legs;
}

/** Where a body is, how it moves, and where it wants to go. Positions between hits follow from this. */
export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds until the player can start towards the target: reaction plus finishing the last stroke. */
  delay: number;
  tx: number;
  ty: number;
  /** Seconds after the last hit that all of this is about. Zero, unless they changed their mind since: see `Rally.turn`. */
  since: number;
  /** Somebody steers them, see `Rally.steer`: they may turn as often as they like, so no turn is free. */
  steered?: boolean;
  /** Share of their speed that they use, for somebody who is steered: a walk instead of a run. */
  pace?: number;
}

/** A player who is still moving glides on a little before turning. */
const GLIDE = 0.7;
const TURN = 0.1;
/** Whoever is steered only takes along the speed they already have in the new direction: gliding on at every turn would make zigzagging the fastest way to run. */
const turnOf = (b: Body): number => (b.steered ? 0 : TURN);

/** Share of the top speed for a run from depth `y` in direction (dx, dy). */
const paceFor = (y: number, dy: number, dist: number, retreat: number): number =>
  dy * y > 0 ? 1 - (retreat * Math.abs(dy)) / dist : 1;

const legTime = (d: number, u0: number, top: number, acc: number): number => {
  const tAcc = (top - u0) / acc;
  const dAcc = (u0 + top) * 0.5 * tAcc;
  if (d <= dAcc) return (Math.sqrt(u0 * u0 + 2 * acc * d) - u0) / acc;
  return tAcc + (d - dAcc) / top;
};

/**
 * Seconds this body needs to get within `reach` metres of a point.
 * The reach map on screen and the engine both use this function.
 */
export function timeToReach(b: Body, legs: Legs, x: number, y: number, reach = 0): number {
  const glide = b.delay * GLIDE + turnOf(b);
  const dx = x - b.x - b.vx * glide;
  const dy = y - b.y - b.vy * glide;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const d = dist - reach;
  // Within reach only the racket has to move, which is quicker than the feet.
  if (d <= 0) return b.delay * (reach > 0 ? 0.55 + (0.45 * dist) / reach : 1);
  const u = (b.vx * dx + b.vy * dy) / dist;
  const k = paceFor(b.y, dy, dist, legs.retreat);
  const top = legs.topSpeed * k;
  const u0 = u <= 0 ? 0 : u > top ? top : u;
  return b.delay + legTime(d, u0, top, legs.acceleration * k);
}

export interface Spot {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Where a body is `after` seconds after the last hit, on its way to its target. The inverse of `timeToReach`. */
export function bodyAt(b: Body, legs: Legs, after: number, out: Spot): Spot {
  const time = after - b.since;
  if (time <= b.delay) {
    const g = time * GLIDE;
    out.x = b.x + b.vx * g;
    out.y = b.y + b.vy * g;
    const slow = b.delay > 0 ? 1 - 0.5 * (time / b.delay) : 1;
    out.vx = b.vx * slow;
    out.vy = b.vy * slow;
    return out;
  }
  const dt = time - b.delay;
  const glide = b.delay * GLIDE;
  // The turn is spread over the first moments, so nobody jumps.
  const whole = turnOf(b);
  const turn = Math.min(whole, dt);
  const ox = b.x + b.vx * (glide + turn);
  const oy = b.y + b.vy * (glide + turn);
  const dx = b.tx - b.x - b.vx * (glide + whole);
  const dy = b.ty - b.y - b.vy * (glide + whole);
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1e-6) {
    out.x = ox;
    out.y = oy;
    out.vx = turn < whole ? b.vx : 0;
    out.vy = turn < whole ? b.vy : 0;
    return out;
  }
  const u = (b.vx * dx + b.vy * dy) / dist;
  const k = paceFor(b.y, dy, dist, legs.retreat);
  const top = legs.topSpeed * k * (b.pace ?? 1);
  const acc = legs.acceleration * k;
  const u0 = u <= 0 ? 0 : u > top ? top : u;
  const tAcc = (top - u0) / acc;
  const s = dt < tAcc ? u0 * dt + 0.5 * acc * dt * dt : (u0 + top) * 0.5 * tAcc + top * (dt - tAcc);
  if (s >= dist) {
    // Already there, but a body that came in with speed still finishes its turn.
    const left = whole - turn;
    out.x = b.tx - b.vx * left;
    out.y = b.ty - b.vy * left;
    out.vx = left > 0 ? b.vx : 0;
    out.vy = left > 0 ? b.vy : 0;
    return out;
  }
  const speed = dt < tAcc ? u0 + acc * dt : top;
  const nx = dx / dist;
  const ny = dy / dist;
  out.x = ox + nx * s;
  out.y = oy + ny * s;
  out.vx = nx * speed;
  out.vy = ny * speed;
  return out;
}

const stop: Spot = { x: 0, y: 0, vx: 0, vy: 0 };

/**
 * Since when somebody who is steered has had a place within reach, or from when they can, in seconds after the last hit. `now` is the
 * stretch they are on and `trail` the ones before it, the first of which starts at the hit. Whoever has been there for a while has
 * had that time to get ready.
 */
export function reachedAt(trail: readonly Body[], now: Body, legs: Legs, x: number, y: number): number {
  const reach = legs.stretch;
  const near = (s: { x: number; y: number }): boolean => Math.hypot(x - s.x, y - s.y) <= reach;
  if (!near(now)) return now.since + timeToReach(now, legs, x, y, reach);
  let end = now.since;
  for (let k = trail.length - 1; k >= 0; k--) {
    const b = trail[k]!;
    if (near(b)) {
      end = b.since;
      continue;
    }
    // They came within reach somewhere on this stretch.
    let from = b.since;
    for (let i = 0; i < 12; i++) {
      const half = (from + end) / 2;
      if (near(bodyAt(b, legs, half, stop))) end = half;
      else from = half;
    }
    return end;
  }
  // From the start: then it only takes as long as reading the ball.
  const first = trail[0] ?? now;
  return first.since + timeToReach(first, legs, x, y, reach);
}
