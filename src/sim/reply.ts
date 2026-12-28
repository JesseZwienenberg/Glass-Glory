import { Kind, MAX_HEIGHT, OVERHEAD_FROM, halfVolleyOf, heightScore, roomScore, spare, type ContactKind } from './contact.ts';
import type { Seat } from './context.ts';
import { HALF_WIDTH, OUTER_LENGTH, OUTER_WIDTH, facing, sideFenceHeight, sideGlassHeight } from './court.ts';
import { timeToReach, type Body } from './movement.ts';
import { BALL_RADIUS, HELD_UP, holdOf } from './physics.ts';

const G = 9.81;

/** A shot on paper: a drag-free arc from contact to target. */
export interface Arc {
  time: number;
  vx: number;
  vy: number;
  vz: number;
  /** What pulls it down: gravity, with the bend that spin gives the ball. */
  g: number;
  inChance: number;
}

/**
 * The best answer the opponents have to a shot, worked out on paper. It asks the same questions as
 * `findContacts` (can they get there, how high is the ball, is there room to swing), but at a
 * handful of moments instead of along the whole flight, so a player can judge dozens of shots.
 */
export const reply = {
  /** Chance that anybody gets a racket on it. */
  reach: 0,
  kind: Kind.Ground as ContactKind,
  /** Seat of the player who takes it. */
  who: 0,
  slack: 0,
  /** Height, distance from the net and place across the court. */
  z: 0,
  depth: 0,
  x: 0,
  speed: 0,
  /** Right off the turf, 0 to 1. */
  halfVolley: 0,
  score: 0,
  /** Chance that the wire holds the ball and that nobody gets to it before it is on the ground. */
  dropped: 0,
};

/** When the ball is looked at between its first and second bounce, as a share of that time. */
const MOMENTS = [0.35, 0.62, 0.9] as const;
/** How far a player steps in to volley a ball that passes by, as a share of the distance to the net. */
const STEP_IN = 0.6;
/** Radius times the moment of inertia of a hollow ball: how fast a slip on the turf becomes spin. */
const ROLLS = 0.55 * BALL_RADIUS;
/** Grip of the glass on a ball that hits it straight on. */
const GLASS_GRIP = 0.22 * 1.72;
const bx = new Float64Array(3);
const by = new Float64Array(3);
const bz = new Float64Array(3);
const bt = new Float64Array(3);
const bs = new Float64Array(3);
const bk = new Uint8Array(3);
/** Seconds after the bounce that the ball goes out over the side fence, if it does. */
let leaves = Infinity;
/** Heights at which somebody outside the court takes it, on its way down. */
const OUT_THERE = [1.7, 0.6] as const;
/** The air slows a ball that is so long on its way, and on paper it doesn't. */
const LAGS = 0.93;

/** Chance to get there with this much time to spare: the landing point is never exact, so neither is the race to the ball. */
function soft(slack: number): number {
  const s = slack / 0.12;
  return s <= -2 ? 0 : s >= 2 ? 1 : 0.5 + s * (0.375 - 0.03125 * s * s);
}

function offer(kind: ContactKind, who: number, slack: number, x: number, depth: number, z: number, speed: number, room: number, since: number): void {
  const half = halfVolleyOf(since);
  const score = spare(kind, slack) * heightScore(kind, z) * room * (1 - 0.45 * half) * (1 - 0.022 * depth);
  if (score <= reply.score) return;
  reply.score = score;
  reply.kind = kind;
  reply.who = who;
  reply.slack = slack;
  reply.x = x;
  reply.depth = depth;
  reply.z = z;
  reply.speed = speed;
  reply.halfVolley = half;
}

/**
 * Fills `reply` for a shot by `team` from (cx, cy, cz) along `arc` to a landing point at (tx, depth).
 * `top` is topspin in rad/s and `spin` all of it, `foes` are the opponents at the moment of the hit. `outside` says whether they
 * may run after a ball that leaves over the side.
 */
export function foreseeReply(
  seats: readonly Seat[],
  foes: readonly [Body, Body],
  team: number,
  cx: number,
  cy: number,
  cz: number,
  arc: Arc,
  tx: number,
  depth: number,
  top: number,
  spin: number,
  outside = false,
): void {
  const dir = facing(team);
  const first = team === 0 ? 2 : 0;
  // Whoever plays it from outside may be past the net already.
  const start = -cy * dir;
  const { time, vx, vz, g } = arc;
  const vd = start > 0 ? arc.vy * dir : Math.max(0.5, arc.vy * dir);
  let most = -9;
  reply.score = 0;

  // The bounce: turf takes pace off a sliced ball and almost none off one with topspin.
  const down = g * time - vz;
  const flat = Math.sqrt(vx * vx + vd * vd);
  const e = 0.77 * (1 - 0.0125 * (down < 20 ? down : 20));
  const slip = flat * 0.92 - BALL_RADIUS * top;
  const grip = Math.min(0.355, (0.5 * (1 + e) * down) / (Math.abs(slip) + 0.1));
  const keep = 0.92 - (grip * slip) / flat;
  const ux = vx * keep;
  const ud = vd * keep;
  const uz = e * down;
  const hop = (2 * uz) / G;
  // The turf gives the ball topspin, and with that it climbs off the glass. Slice takes that away.
  const roll = top + (grip * slip) / ROLLS;
  const toGlass = (9.93 - depth) / ud;
  let climb = 0;
  if (toGlass < hop) {
    const slide = uz - G * toGlass - BALL_RADIUS * roll;
    climb = -Math.min(0.355, (GLASS_GRIP * ud) / (Math.abs(slide) + 0.1)) * slide;
  }
  for (let j = 0; j < 3; j++) {
    const s = hop * MOMENTS[j]!;
    let d = depth + ud * s;
    let x = tx + ux * s;
    let kind: ContactKind = Kind.Ground;
    let speed = flat * keep;
    if (d > 9.93) {
      d = 9.93 - (d - 9.93) * 0.68;
      kind = Kind.Glass;
      speed *= 0.72;
    }
    if (x > 4.95 || x < -4.95) {
      const wall = x > 0 ? 4.95 : -4.95;
      // Glass from six metres back, wire closer to the net.
      const back = d > 6 ? 0.72 : 0.4;
      x = wall - (x - wall) * back;
      kind = Kind.Glass;
      speed *= 0.4 + 0.6 * back;
    }
    const after = s > toGlass ? s - toGlass : 0;
    const z = uz * s - 0.5 * G * s * s + BALL_RADIUS + climb * after;
    bx[j] = x;
    by[j] = d;
    bz[j] = z;
    bt[j] = time + s;
    const rise = uz - G * s + (after > 0 ? climb : 0);
    bs[j] = Math.sqrt(speed * speed + rise * rise);
    bk[j] = z > OVERHEAD_FROM ? Kind.High : kind;
  }

  // Does it get to the wire of a side fence, and might that hold it? Then it falls straight down from there.
  reply.dropped = 0;
  const toSide = ux === 0 ? Infinity : ((ux > 0 ? 4.95 : -4.95) - tx) / ux;
  leaves = Infinity;
  if (spin > 0 && toSide > 0 && toSide < hop && toSide < toGlass) {
    const wireD = depth + ud * toSide;
    const wireZ = uz * toSide - 0.5 * G * toSide * toSide + BALL_RADIUS;
    if (wireZ > sideGlassHeight(wireD) && wireZ < sideFenceHeight(wireD)) {
      const up = (uz - G * toSide) * HELD_UP;
      const fall = 0.9 * ((up + Math.sqrt(up * up + 2 * G * wireZ)) / G);
      const at = time + toSide + fall;
      let close = -9;
      for (let k = 0; k < 2; k++) {
        const { legs } = seats[first + k]!;
        const slack = Math.min(at - timeToReach(foes[k as 0 | 1], legs, ux > 0 ? 4.9 : -4.9, wireD * dir, legs.stretch), fall - legs.reaction);
        if (slack > close) close = slack;
      }
      reply.dropped = holdOf(spin, Math.abs(ux), ud) * (1 - soft(close));
    }
  }

  if (outside && toSide > 0 && toSide < hop && toSide < toGlass && uz * toSide - 0.5 * G * toSide * toSide + BALL_RADIUS > sideFenceHeight(depth + ud * toSide)) {
    leaves = toSide;
    for (let j = 0; j < 3; j++) if (hop * MOMENTS[j]! > toSide) bz[j] = 9;
  }

  // Where a high ball comes down to racket height.
  let dropT = 0;
  let dropD = 0;
  if (vz > 0 && cz + (vz * vz) / (2 * g) > 2.6) {
    dropT = (vz + Math.sqrt(vz * vz + 2 * g * (cz - 2.5))) / g;
    dropD = vd * dropT - start;
  }

  for (let k = 0; k < 2; k++) {
    const i = first + k;
    const b = foes[k as 0 | 1];
    const legs = seats[i]!.legs;
    const own = b.y < 0 ? -b.y : b.y;
    // Out of the air: where they stand, or a few steps closer to the net to cut off the angle.
    for (let near = 0; near < 2; near++) {
      const d = near ? own * STEP_IN : own;
      if (d >= depth - 0.3 || d < 0.8) continue;
      const t = (start + d) / vd;
      const z = cz + vz * t - 0.5 * g * t * t;
      if (z >= MAX_HEIGHT || z <= 0.12) continue;
      const x = cx + vx * t;
      // A ball that comes around the post is not in the court yet.
      if (x > HALF_WIDTH || x < -HALF_WIDTH) continue;
      const slack = t - timeToReach(b, legs, x, d * dir, legs.stretch);
      if (slack > most) most = slack;
      if (slack <= 0) continue;
      const rise = vz - g * t;
      offer(z > OVERHEAD_FROM ? Kind.Overhead : Kind.Volley, i, slack, x, d, z, Math.sqrt(flat * flat * 0.9 + rise * rise), 1, 1);
    }
    if (dropD > 0.3) {
      const x = cx + vx * dropT;
      const slack = dropT - timeToReach(b, legs, x, dropD * dir, legs.stretch);
      if (slack > most) most = slack;
      const rise = vz - g * dropT;
      if (slack > 0) offer(Kind.Overhead, i, slack, x, dropD, 2.5, Math.sqrt(flat * flat * 0.9 + rise * rise), 1, 1);
    }
    for (let j = 0; j < 3; j++) {
      const z = bz[j]!;
      const d = by[j]!;
      if (z > MAX_HEIGHT || z < 0.1 || d < 0.25) continue;
      const x = bx[j]!;
      const slack = bt[j]! - timeToReach(b, legs, x, d * dir, legs.stretch);
      if (slack > most) most = slack;
      if (slack > 0) offer(bk[j]! as ContactKind, i, slack, x, d, z, bs[j]!, roomScore(x, d), bt[j]! - time);
    }
    if (leaves === Infinity) continue;
    for (const z of OUT_THERE) {
      const s = (uz + Math.sqrt(Math.max(0, uz * uz - 2 * G * (z - BALL_RADIUS)))) / G;
      if (s < leaves) continue;
      const x = tx + ux * s * LAGS;
      const d = depth + ud * s * LAGS;
      if (x < HALF_WIDTH + 0.1 && x > -HALF_WIDTH - 0.1 || x > OUTER_WIDTH || x < -OUTER_WIDTH || d > OUTER_LENGTH) continue;
      const slack = time + s - timeToReach(b, legs, x, d * dir, legs.stretch);
      if (slack > most) most = slack;
      const fall = uz - G * s;
      if (slack > 0) offer(Kind.Outside, i, slack, x, d, z, Math.sqrt(flat * flat * keep * keep + fall * fall), 1, s);
    }
  }
  reply.reach = soft(most);
  if (reply.score === 0) {
    reply.kind = Kind.Ground;
    reply.slack = 0;
    reply.z = 0.4;
    reply.depth = depth;
    reply.x = tx;
    reply.speed = flat * keep;
    reply.who = first;
    reply.halfVolley = 0;
  }
}
