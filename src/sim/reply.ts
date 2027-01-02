import { spareFor, ARM, EAGER, FOLLOWS, FLIES, HANGS, Kind, LEAP, MAX_HEIGHT, OVERHEAD_FROM, PREPARED, REFLEX, SHOOTS_UP, armTime, followTo, awaits, reflexOf, ripe, scantOf, lateFor, seesSmash, readBy, halfVolleyOf, heightOffGlass, heightScore, roomScore, spare, staysIn, steepOf, strayOf, type ContactKind } from './contact.ts';
import type { Seat } from './context.ts';
import { HALF_WIDTH, OUTER_LENGTH, OUTER_WIDTH, facing, sideFenceHeight, sideGlassHeight } from './court.ts';
import { alongWith, setOff, timeToReach, type Body } from './movement.ts';
import { BALL_RADIUS, HELD_UP, KICK, WIRE, bites, climberOf, deadOf, glassAlong, glassBounceAt, glassLift, glassOn, glassShare, hardEnough, kicked, ricochet, ricochetOf, risesOf, skimOf, slicerOf, wornOf, type OffGlass, type Physics } from './physics.ts';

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
  /** How much of a reflex it is for them, 0 to 1. */
  reflex: 0,
  score: 0,
  /** Chance that the wire holds the ball and that nobody gets to it before it is on the ground. */
  dropped: 0,
  /** Chance that the ball leaves the court over the side fence and that nobody gets to it out there either. */
  over: 0,
  /** Chance that a kick comes off the back glass and flies back over the net, and that nobody jumps for it there. */
  home: 0,
  /** Chance that it leaves the court over the side or flies home at all, also when somebody gets to it. */
  leaves: 0,
  /** Where and how that ball crosses the side fence, as long as `over` is more than 0: seconds after the hit, place, height, and speed across the court, away from the net and up. And when and where across the court it gets to its first wall. */
  exit: { t: 0, x: 0, depth: 0, z: 0, vx: 0, vd: 0, vz: 0, wallT: 0, wallX: 0 },
};

/** When the ball is looked at between its first and second bounce, as a share of that time. */
const MOMENTS = [0.35, 0.62, 0.9] as const;
/** How far a player steps in to volley a ball that passes by, as a share of the distance to the net. */
const STEP_IN = 0.6;
/** Radius times the moment of inertia of a hollow ball: how fast a slip on the turf becomes spin. */
const ROLLS = 0.55 * BALL_RADIUS;
/** Grip of the glass on a ball that hits it straight on. */
const GLASS_GRIP = 0.22 * 1.72;
/** On paper the ball comes a little higher at the side fence than it does on court: this many metres above it a clean hit always goes over. */
const HAZE = 1.2;
/** How much of that is left for somebody with a spread of 1: a kick that is a little off bounces too short, too deep or too flat. */
const SLOPPY = 0.64;
/** The same three for a kick of today (`KICK` in `physics.ts`), which goes over the fence as soon as it is hard enough. */
const CLEARS = { under: 0.3, haze: 0.6, sloppy: 0.2 };
/** And what the air does to one between the glass and the fence: the share of its speed along the side on the `way` there and `then`, and how much faster it still goes `up`, in m/s. */
const SLOWS = { way: 0.88, then: 0.75, up: 0.5 };
/** What the air leaves of the bounce, how spin bends a ball on paper (m/s2 per rad/s and m/s), and gravity for one that comes back off the glass with its spin turned around. */
const AIR = 0.91;
const BEND = 0.0012;
const FLOATS = 8.3;
const bx = new Float64Array(3);
const by = new Float64Array(3);
const bz = new Float64Array(3);
const bt = new Float64Array(3);
const bs = new Float64Array(3);
const bk = new Uint8Array(3);
/** Height of the ball that just gets back over the net. */
const OVER_NET = 1;
/** Heights at which somebody outside the court takes it, on its way down. */
const OUT_THERE = [1.7, 0.6] as const;
/** The air slows a ball that is so long on its way, and on paper it doesn't. */
const LAGS = 0.93;

/**
 * A last long step (`Legs.lunge`) saves this many seconds for every metre of it, and an answer that takes one counts as this `share` of an answer: it comes back, but loose and high.
 */
export const STRETCHED = { saves: 0.22, share: 0.6 };

/** See `Physics.arm`. */
let arm = true;
/** Metres per second that a kick goes slower into the glass than on paper, and that anybody can be off with it: `loose` more for somebody with a spread of 1. */
const HEAVY = { drag: 1.2, room: 0.3, loose: 1.2 };
/** Metres from the net at which somebody who waits there jumps for a ball that flies home. */
const JUMPS = 1.1;
/** Metres from the net at which somebody steps in for a weak ball that hangs above it (`HANGS`), and how much better that answer is than it looks. */
const STEPS_IN = { at: 0.95, better: 2 };
/** The ball right after the back glass, see `kicked`. */
const goes: OffGlass = { along: 0, back: 0, up: 0 };

/** Chance to get there with this much time to spare: the landing point is never exact, so neither is the race to the ball. */
export function soft(slack: number): number {
  const s = slack / 0.12;
  return s <= -2 ? 0 : s >= 2 ? 1 : 0.5 + s * (0.375 - 0.03125 * s * s);
}

function offer(kind: ContactKind, who: number, slack: number, x: number, depth: number, z: number, speed: number, room: number, since: number, reflex = 0, scant = 0): void {
  const half = halfVolleyOf(since);
  const score = spare(kind, slack) * heightScore(kind, z, arm) * room * (1 - 0.45 * half) * (1 - 0.022 * depth) * (1 - 0.5 * scant);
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
  reply.reflex = reflex;
}

const chaser: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };
const follower: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };
const runner: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };

/**
 * Fills `reply` for a shot by `team` from (cx, cy, cz) along `arc` to a landing point at (tx, depth).
 * `top` is topspin in rad/s and `spin` all of it, `loose` is the size of the hitter's spread (see `spreadFactor`), `lent` how much of `top` came with the ball (`LENT` in `shots.ts`), `foes` are the opponents at the moment of the hit. With `ph.outside` they may
 * run after a ball that leaves over the side.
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
  loose: number,
  ph: Physics,
  lent = 0,
): void {
  const dir = facing(team);
  const first = team === 0 ? 2 : 0;
  // Whoever plays it from outside may be past the net already.
  const start = -cy * dir;
  const { time, vx, vz, g } = arc;
  const vd = start > 0 ? arc.vy * dir : Math.max(0.5, arc.vy * dir);
  let most = -9;
  /** The same for the time before the ball leaves over the side, and for out there. */
  let before = -9;
  let beyond = -9;
  reply.score = 0;
  arm = ph.arm;
  const highest = arm ? ARM.reach : MAX_HEIGHT;
  /** Where they wait for a ball that comes down. */
  const racket = arm ? ARM.best : 2.5;

  // The bounce: turf takes pace off a sliced ball and almost none off one with topspin.
  const down = g * time - vz;
  const flat = Math.sqrt(vx * vx + vd * vd);
  const e = 0.77 * (1 - 0.0125 * (down < 20 ? down : 20));
  const left = wornOf(ph, top, down / flat);
  const slip = flat * 0.92 - BALL_RADIUS * left;
  const grip = Math.min(0.355, (0.5 * (1 + e) * down) / (Math.abs(slip) + 0.1));
  const keep = 0.92 - (grip * slip) / flat;
  const ux = vx * keep;
  const ud = vd * keep;
  const uz = (ph.climbs ? AIR : 1) * e * down;
  const hop = (2 * uz) / G;
  // The turf gives the ball topspin, and with that it climbs off the glass. Slice takes that away.
  const roll = left + (grip * slip) / ROLLS;
  // A ball with a lot of slice may bounce back.
  const toGlass = ud > 0 ? (9.93 - depth) / ud : Infinity;
  let climb = 0;
  /** Share of its speed that it keeps, back and across, and how long it stays up. */
  let off = 0.68;
  let across = 1;
  let up = hop;
  /** How likely it is that a kick is hard enough to fly home or out. */
  let flies = 1;
  /** And that a flat smash does that, see `RICOCHET`. */
  let hard = 0;
  /** How high it hits the glass, and how fast it goes up from there. */
  let from = 0;
  let rise = 0;
  if (toGlass < hop) {
    // The spin that the turf gave it pulls it down on the way to the glass, and holds it up on the way back.
    const dive = ph.climbs ? G + BEND * roll * ud : G;
    const slide = uz - dive * toGlass - BALL_RADIUS * roll;
    climb = -Math.min(0.355, (GLASS_GRIP * ud) / (Math.abs(slide) + 0.1)) * slide;
    if (ph.climbs) {
      const climber = climberOf(top);
      climb = glassLift(ph, 0.85 * climb, 0.85 * Math.abs(slide), climber, glassShare(ph, ux, climber));
      off = 0.94 * glassBounceAt(ph, ud, climber, slicerOf(top)) + glassOn(ph, ud, glassShare(ph, ux, climber), tx + ux * toGlass) / ud;
      across = 1 - Math.min(0.8, climb / (Math.abs(slide) + 0.1));
      const aside = ux * across;
      if (ux !== 0) across = glassAlong(ph, aside, climber) / ux;
      rise = uz - dive * toGlass + climb;
      const keeps = skimOf(ph, ud, climber, slicerOf(top));
      if (keeps < 1) {
        across *= keeps;
        rise *= risesOf(ph, ud, climber, slicerOf(top));
      }
      hard = ph.drives && climber < 1 && top >= 0 && cz > KICK.flat.high && flat > KICK.flat.fast ? ricochetOf(ud - HEAVY.drag, HEAVY.room + HEAVY.loose * loose) * (1 - climber) : 0;
      if (hard >= 0.5) {
        goes.along = 0;
        goes.back = (ud * off) / 0.94;
        goes.up = rise;
        ricochet(1, ud - HEAVY.drag, goes);
        off = (0.94 * goes.back) / ud;
        rise = goes.up;
        flies = hard;
      }
      if (ph.homes && climber > 0) {
        const at = tx + ux * toGlass;
        goes.along = ux * across;
        goes.back = (ud * off) / 0.94;
        goes.up = rise;
        const outwards = at < 0 ? -aside : aside;
        // It is one of two things, and on paper the more likely one.
        flies = climber * hardEnough(ph, ud - HEAVY.drag, outwards, at, HEAVY.room + HEAVY.loose * loose, lent);
        kicked(ph, climber, flies >= 0.5 ? 1 : 0, ud - HEAVY.drag, outwards, at, goes, lent);
        if (ux !== 0) across = goes.along / ux;
        off = (0.94 * goes.back) / ud;
        rise = goes.up;
      }
      from = BALL_RADIUS + Math.max(0, uz * toGlass - 0.5 * dive * toGlass * toGlass);
      up = toGlass + (rise + Math.sqrt(Math.max(0, rise * rise + 2 * FLOATS * from))) / FLOATS;
    }
  }
  const climbs = ph.homes && toGlass < hop ? climberOf(top) : 0;
  const kick = climbs > 0 || hard >= 0.5;
  const proper = climbs >= 0.5 || hard >= 0.5;
  let toSide = ux === 0 ? Infinity : ((ux > 0 ? 4.95 : -4.95) - tx) / ux;
  if (toSide > toGlass) toSide = toGlass + (toSide - toGlass) / across;
  // Does it clear the side fence on its way?
  let over = 0;
  if (ph.climbs && toSide > 0 && toSide < up) {
    const late = toSide > toGlass ? toSide - toGlass : 0;
    const d = late ? 9.93 - late * ud * off * (proper ? SLOWS.way : 1) : depth + ud * toSide;
    const z = late ? from + rise * late - 0.5 * FLOATS * late * late : uz * toSide - 0.5 * G * toSide * toSide;
    const more = proper ? (z - sideFenceHeight(Math.abs(d)) + CLEARS.under) / CLEARS.haze : (z - sideFenceHeight(Math.abs(d))) / HAZE;
    // Past the net it can still go out, but only for points in which that ball can be fetched.
    over = ((d < 0 && !ph.outside) || more <= 0 ? 0 : (more >= 1 ? 1 : more) / (1 + (proper ? CLEARS.sloppy : SLOPPY) * loose * loose)) * (proper ? flies : 1);
    if (over > 0) {
      const { exit } = reply;
      exit.t = time + toSide;
      exit.x = ux > 0 ? 4.95 : -4.95;
      exit.depth = d;
      exit.z = z;
      exit.vx = late ? ux * across : ux;
      exit.vd = late ? -ud * off * (proper ? SLOWS.then : 1) : ud;
      exit.vz = late ? rise - FLOATS * late + (proper ? SLOWS.up : 0) : uz - G * toSide;
      exit.wallT = time + Math.min(toGlass, toSide);
      exit.wallX = tx + ux * Math.min(toGlass, toSide);
    }
  }
  // And does it get back over the net?
  let home = 0;
  let homeT = 0;
  let homeX = 0;
  let homeZ = 0;
  if (flies >= 0.5 && proper && off > 0) {
    const fly = (d: number): number => (9.93 - d) / (ud * off);
    const s = fly(0);
    if (toSide > toGlass + s && from + rise * s - 0.5 * FLOATS * s * s > OVER_NET) {
      home = flies;
      const near = fly(JUMPS);
      homeT = time + toGlass + near;
      homeX = tx + ux * (toGlass + near * across);
      homeZ = from + rise * near - 0.5 * FLOATS * near * near;
    }
  }
  for (let j = 0; j < 3; j++) {
    const s = up * MOMENTS[j]!;
    let d = depth + ud * s;
    let x = tx + ux * (s > toGlass ? toGlass + (s - toGlass) * across : s);
    let kind: ContactKind = Kind.Ground;
    let speed = flat * keep;
    if (d > 9.93) {
      d = 9.93 - (d - 9.93) * off;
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
    const z = after && ph.climbs ? from + rise * after - 0.5 * FLOATS * after * after : uz * s - 0.5 * G * s * s + BALL_RADIUS + climb * after;
    bx[j] = x;
    by[j] = d;
    bz[j] = z;
    bt[j] = time + s;
    const vz2 = uz - G * s + (after > 0 ? climb : 0);
    bs[j] = Math.sqrt(speed * speed + vz2 * vz2);
    bk[j] = z > OVERHEAD_FROM && !(ph.climbs && kind === Kind.Glass) ? Kind.High : kind;
    if (after && ph.outside && rise - FLOATS * after > SHOOTS_UP) bz[j] = Infinity;
    if (kick && after && after < FLIES.turn && ud * off > FLIES.fast) bz[j] = Infinity;
  }

  // Does it get to the wire of a side fence, and might that hold it? Then it falls straight down from there.
  reply.dropped = 0;
  if (spin > 0 && toSide > 0 && toSide < hop && toSide < toGlass) {
    const wireD = depth + ud * toSide;
    const wireZ = uz * toSide - 0.5 * G * toSide * toSide + BALL_RADIUS;
    if (wireZ > sideGlassHeight(wireD, ph.clear) && wireZ < sideFenceHeight(wireD)) {
      const up = (uz - G * toSide) * HELD_UP;
      const fall = 0.9 * ((up + Math.sqrt(up * up + 2 * G * wireZ)) / G);
      const at = time + toSide + fall;
      let close = -9;
      for (let k = 0; k < 2; k++) {
        const { legs } = seats[first + k]!;
        const slack = Math.min(at - timeToReach(foes[k as 0 | 1], legs, ux > 0 ? 4.9 : -4.9, wireD * dir, legs.stretch), fall - legs.reaction);
        if (slack > close) close = slack;
      }
      const into = Math.abs(ux);
      const dead = deadOf(ph, spin, into, ud);
      reply.dropped = dead * (1 - soft(close));
      // And what the wire sends another way than they expect is lost, or half of it comes back loose.
      if (ph.rattles) reply.dropped += (1 - dead) * strayOf(into * (1 + (WIRE.spun / WIRE.tilt) * bites(spin)));
    }
  }

  // Where a high ball comes down to racket height.
  let dropT = 0;
  let dropD = 0;
  if (vz > 0 && cz + (vz * vz) / (2 * g) > racket + 0.1) {
    dropT = (vz + Math.sqrt(vz * vz + 2 * g * (cz - racket))) / g;
    dropD = vd * dropT - start;
  }

  let leaps = -9;
  /** Where a kick comes down for the second time. */
  const lands = home > 0 ? 0 : Math.max(0, 9.93 - Math.max(0, up - toGlass) * ud * off);
  const flight = ud * off;
  for (let k = 0; k < 2; k++) {
    const i = first + k;
    let b = foes[k as 0 | 1];
    const legs = seats[i]!.legs;
    // Whoever has run in for it goes along with it.
    if (ph.follows && kick && awaits(kick, b)) {
      b = Object.assign(follower, b);
      b.tx = followTo(cx, start, vx, vd);
      b.ty = Math.sign(b.ty) * FOLLOWS.y;
      b.pace = FOLLOWS.pace;
      b.on = false;
    }
    const own = b.y < 0 ? -b.y : b.y;
    // Nobody gets to a kick sooner than if they ran forward for it once it is off the glass, unless they were on the way.
    const sees = kick ? Math.max(b.delay, time + (toSide > toGlass && toSide < up ? toSide : toGlass) + seesSmash(b, lands, ph.prompt)) : 0;
    if (kick) setOff(b, legs, sees, chaser);
    if (home > 0 && legs.leap > 0 && homeZ < ARM.reach + LEAP.more * legs.leap) {
      const slack = homeT - sees - timeToReach(chaser, legs, homeX, JUMPS * dir, LEAP.reach) - legs.unsure;
      if (slack > leaps) leaps = slack;
      if (slack > 0) offer(Kind.Overhead, i, slack, homeX, JUMPS, homeZ, flight, 1, 1);
    }
    const read = ph.human ? readBy(b) : 0;
    // A weak ball that hangs above the net, for whoever steps in.
    if (legs.taps < Infinity && own < HANGS.from && depth > STEPS_IN.at + 0.3) {
      const t = (start + STEPS_IN.at) / vd;
      const z = cz + vz * t - 0.5 * g * t * t;
      const x = cx + vx * t;
      const rise = vz - g * t;
      const speed = Math.sqrt(flat * flat * 0.9 + rise * rise);
      if (z < ARM.reach && steepOf(STEPS_IN.at, z) > HANGS.steep && speed < HANGS.fast && x < HALF_WIDTH && x > -HALF_WIDTH) {
        const slack = t - timeToReach(b, legs, x, STEPS_IN.at * dir, legs.stretch) - legs.taps;
        if (slack > before) before = slack;
        if (slack > spareFor(legs)) offer(Kind.Overhead, i, slack, x, STEPS_IN.at, z, speed, STEPS_IN.better, 1);
      }
    }
    // Out of the air: where they stand, or a few steps closer to the net to cut off the angle.
    for (let near = 0; near < 2; near++) {
      const d = near ? own * STEP_IN : own;
      if (d >= depth - 0.3 || d < 0.8) continue;
      const t = (start + d) / vd;
      const z = cz + vz * t - 0.5 * g * t * t;
      if (z >= highest || z <= 0.12) continue;
      const x = cx + vx * t;
      // A ball that comes around the post is not in the court yet.
      if (x > HALF_WIDTH || x < -HALF_WIDTH) continue;
      const rise = vz - g * t;
      const speed = Math.sqrt(flat * flat * 0.9 + rise * rise);
      const slack = t - timeToReach(b, legs, x, d * dir, legs.stretch) - (ph.outside ? lateFor(d, z, Math.abs(x - b.x), speed) : 0);
      let kind: ContactKind = z > OVERHEAD_FROM ? Kind.Overhead : Kind.Volley;
      let reflex = 0;
      let scant = 0;
      if (ph.human) {
        // The same questions as in `findContacts`: is there time for more than a reflex, and does it come down?
        const time = t - read;
        if (kind === Kind.Overhead && !ripe(time, -rise)) {
          if (z > PREPARED.high) continue;
          kind = Kind.Volley;
        }
        if (kind === Kind.Overhead) scant = scantOf(time, -rise, ph.drops);
        else {
          const arm = armTime(Math.min(legs.stretch, Math.hypot(x - b.x, d - own)), z);
          if (time + (1 - REFLEX.blink) * read < arm) continue;
          reflex = reflexOf(time - arm, ph.ready);
        }
      }
      if (slack > before) before = slack;
      if (slack <= 0) continue;
      offer(kind, i, slack, x, d, z, speed, 1, 1, reflex, scant);
    }
    if (dropD > 0.3) {
      const x = cx + vx * dropT;
      const rise = vz - g * dropT;
      const speed = Math.sqrt(flat * flat * 0.9 + rise * rise);
      const slack = dropT - timeToReach(b, legs, x, dropD * dir, legs.stretch) - (ph.outside ? lateFor(dropD, racket, 0, speed) : 0);
      if (slack > before) before = slack;
      if (slack > 0) offer(Kind.Overhead, i, slack, x, dropD, racket, speed, 1, 1);
    }
    for (let j = 0; j < 3; j++) {
      const z = bz[j]!;
      const d = by[j]!;
      if (z > (ph.climbs && bk[j] === Kind.Glass ? heightOffGlass(d) : highest) || z < 0.1 || d < 0.25) continue;
      const x = bx[j]!;
      let slack = bt[j]! - (kick && bk[j] === Kind.Glass && d < own - FLIES.ahead ? sees + timeToReach(chaser, legs, x, d * dir, legs.stretch) : timeToReach(b, legs, x, d * dir, legs.stretch));
      if (ph.outside && bt[j]! - time < toGlass) slack -= 2 * lateFor(d, z, Math.abs(x - b.x), bs[j]!) * halfVolleyOf(bt[j]! - time);
      if (bt[j]! - time > toSide) most = Math.max(most, slack);
      else if (slack > before) before = slack;
      if (slack <= 0 || (over === 1 && bt[j]! - time >= toSide)) continue;
      const reflex = ph.human && bk[j] === Kind.Ground ? reflexOf(bt[j]! - read - armTime(Math.min(legs.stretch, Math.hypot(x - b.x, d - own)), z), ph.ready) : 0;
      offer(bk[j]! as ContactKind, i, slack, x, d, z, bs[j]!, roomScore(x, d), bt[j]! - time, reflex);
    }
    if (over === 0 || !ph.outside || (ph.prompt && !legs.bold && staysIn(kick, b))) continue;
    const { exit } = reply;
    const falls = exit.vd < 0 ? FLOATS : G;
    const waited = awaits(kick, b);
    const wary = ph.doubts * (1 - legs.eager);
    const off = ph.lured ? Math.max(b.delay, exit.wallT + wary + (waited && ph.follows ? (ph.eager && kick && cz > KICK.flat.high ? EAGER : FOLLOWS).late * (1 - legs.eager) : 0)) : wary;
    const from = ph.lured ? setOff(waited ? b : alongWith(b, exit.wallX, runner), legs, off, runner) : b;
    for (const z of OUT_THERE) {
      const s = (exit.vz + Math.sqrt(Math.max(0, exit.vz * exit.vz + 2 * falls * (exit.z + BALL_RADIUS - z)))) / falls;
      const x = exit.x + exit.vx * s * LAGS;
      const d = exit.depth + exit.vd * s * LAGS;
      if (x > OUTER_WIDTH || x < -OUTER_WIDTH || d > OUTER_LENGTH || d < -OUTER_LENGTH) continue;
      const slack = exit.t + s - timeToReach(from, legs, x, d * dir, legs.stretch) - off;
      if (slack > beyond) beyond = slack;
      const fall = exit.vz - falls * s;
      if (slack > 0 && over > 0.5) offer(Kind.Outside, i, slack, x, d, z, Math.sqrt(exit.vx * exit.vx + exit.vd * exit.vd + fall * fall), 1, 1);
    }
  }
  // Once it has left over the side, only somebody who runs out of the court still gets to it.
  const early = soft(before);
  // And nothing drops down the fence when somebody stops it on the way there.
  if (ph.close) reply.dropped *= 1 - early;
  const fetched = soft(beyond);
  const jumped = soft(leaps);
  reply.leaves = (over + home) * (1 - early);
  reply.home = home * (1 - early) * (1 - jumped);
  reply.over = over * (1 - early) * (1 - fetched);
  reply.reach = early + (1 - over - home) * Math.max(0, soft(Math.max(before, most)) - early) + (1 - early) * (over * fetched + home * jumped);
  const lunge = Math.max(seats[first]!.legs.lunge, seats[first + 1]!.legs.lunge) * STRETCHED.saves;
  if (lunge > 0 && reply.reach < 1) reply.reach += STRETCHED.share * Math.max(0, (1 - over - home) * soft(Math.max(before, most) + lunge) + (over + home) * soft(before + lunge) - reply.reach);
  if (reply.score === 0) {
    reply.kind = Kind.Ground;
    reply.slack = 0;
    reply.z = 0.4;
    reply.depth = depth;
    reply.x = tx;
    reply.speed = flat * keep;
    reply.who = first;
    reply.halfVolley = 0;
    reply.reflex = 0;
  }
}
