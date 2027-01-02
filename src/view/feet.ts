/**
 * Where the feet are. A foot that stands on the floor stays exactly where it is, whatever the body does above it, until it
 * makes a step. When the body turns further than a leg can, the foot turns along on its ball, and the heel goes around that. In a run both follow
 * the rhythm of `Puppet.phase`, in a stroke of somebody who plays well the steps of the take, and otherwise a foot steps when it is too far from its
 * place. However a step begins, `goes` plans its way: to the place where the body is going to need it.
 * Everything here is on the floor of the court.
 */
import { GATE, HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import type { Gait } from './gait.ts';
import type { Puppet } from './motion.ts';
import { clamp, mix, smooth, wrap, type P2 } from './space.ts';

export interface Foot extends P2 {
  yaw: number;
  /** Metres per second over the floor, on its way. */
  vx: number; vz: number;
  /** How far it is in its step, from 0 to 1, or -1 when it stands. And in how many seconds it comes down. */
  k: number; left: number;
  /** Where it comes down. */
  to: P2;
  /** In how many seconds one that stands leaves the floor, as far as is known. */
  lifts: number;
  /** Seconds that it has stood, and that it has been off the floor. */
  rests: number;
  flown: number;
  /** Metres above the floor because of its step. */
  up: number;
  /** In a run: how far the heel is higher than the toes, in radians. */
  lift: number;
}

/** Where a foot wants to be when the body stands still. */
export interface Place extends P2 { yaw: number }
/** The joint at the top of a leg, above the floor, and how far a flat foot can be from there before the leg is too short. */
export interface Hip extends P2 { reach: number }
/** Where the body needs a foot that comes down in so many seconds. */
export type Down = (u: number) => P2;
/** Where a foot is in a take (`take.ts`), and where it comes down in how many seconds: `k` is -1 when it stands, and then `down` is for a step of its own to where it is there. */
export interface Dancing extends Place { up: number; lift: number; k: number; down: Down; left: number; lifts?: number; next?: Coming | undefined }
/** The same for a foot that stands, and leaves the floor soon for its next step. */
export interface Coming { down: Down; left: number }

export interface Ground {
  /** The middle of the body, how fast it goes, and which way is to its left. */
  x: number; z: number; vx: number; vz: number; left: P2;
  /** The left foot first. Seen in a mirror for somebody with the racket in their left hand. */
  places: readonly [Place, Place];
  /** During a stroke of somebody who plays well: every step they make then. */
  dance: readonly [Dancing, Dancing] | null;
  /** Those steps are of somebody who was recorded on the way to where this body is going, so they always fit. */
  led: boolean;
  /** How much faster the body goes than in the take, in metres per second. */
  drift: P2;
  s: number;
  /** Metres from the ankle to the ball of the foot. */
  ball: number;
  /** Both feet are off the floor. */
  air: boolean;
  /** No time for a small step: the racket is about to hit the ball. */
  busy: boolean;
  /** How the legs go at this speed, and from 1 to -1: whether they go forward, sideways or backwards. */
  gait: Gait;
  ahead: number;
  /** From 0 to 1: how little it takes to make a small step. Somebody who plays well is never quite still. */
  eager: number;
  /** From 0 to 1: nothing is being played, and they take their time. */
  calm: number;
  hips: readonly [Hip, Hip];
  /** Which half of the court they are on, 1 or -1: the net keeps their feet there. 0 beside the court, where there is no net. */
  half: -1 | 0 | 1;
  /** They are beside the court, on the other side of the fence. */
  out: boolean;
  /** From 0 to 1: how low the hips are. In a lunge the foot at the back stays near the floor. */
  low: number;
}

const STEP = 0.21;
/** Whoever has stood for this many seconds is ready to put a foot right that is only this many metres from its place. */
const RESTS = 0.4;
const TINY = 0.05;
/** A foot that has just come down doesn't go again at once. */
const STAYS = 0.1;
/** From which speed somebody runs, and below which they stop doing so. */
const RUN = [0.75, 0.5] as const;
/** Metres that a foot comes down further to the front or the back, for every metre per second per second that the body brakes or speeds up. */
const BRACE = 0.045;
/** A foot on its way goes no faster than this: metres per second for somebody who hardly moves, and how much more for every metre per second of the body. */
const FASTEST = [5, 2.2] as const;
/** And turns no faster than this, in radians per second. */
const SPINS = 12;
/** How hard a leg can push a foot on or stop it, in metres per second per second. */
const HARDEST = 170;
/** How high a foot is that goes over the floor at `at` metres per second or more, until this many seconds before it comes down. */
const CLEAR = { high: 0.055, at: 1.6, down: 0.08 } as const;
/** How far a leg turns in the hip, in radians. When the body turns further, the foot turns along on its ball. */
const PIVOT = 0.95;
/** How fast a heel comes up, in radians per second, and a foot, in metres per second. */
const QUICK = [12, 3.5] as const;
/** Metres that a foot can stay further behind when the heel comes up. */
const TOES = 0.14;
/** Seconds before a foot comes down in which it is above its place already, and only goes down: one that still goes on over the floor then slides into its stand. Less for whoever runs. */
const DROPS = [0.045, 0.028] as const;
const dropsIn = ({ vx, vz }: Pick<Ground, 'vx' | 'vz'>): number => mix(...DROPS, smooth((Math.hypot(vx, vz) - 1.5) / 2.5));
/** Seconds before a foot comes down in which its place and moment are fixed. */
const FIRM = 0.11;
/** Seconds that feet in a jump are ahead of the place where they would come down. */
const LANDING = 0.14;

/** Metres that stay free between a shoe and the net or a wall, and from the ankle to the tip of the shoe. */
const TO_NET = 0.05;
const SHOE = 0.25;

const NONE: P2 = { x: 0, z: 0 };
/** A place that goes along with the body. */
const along = ({ x, z }: P2, { vx, vz }: Ground): Down => (u) => ({ x: x + vx * u, z: z + vz * u });

/** A foot that stands there. */
export const stand = (p: Place): Foot => ({ x: p.x, z: p.z, yaw: p.yaw, vx: 0, vz: 0, k: -1, left: Infinity, to: { x: p.x, z: p.z }, lifts: Infinity, rests: 9, flown: 0, up: 0, lift: 0 });

/** As close to the net as this foot can come down with the toes the way they point, and no jump for one that is closer already. */
function shortOfNet({ half, s }: Ground, z: number, yaw: number, now: number): number {
  if (!half) return z;
  const least = (TO_NET + SHOE * Math.max(0, -half * Math.cos(yaw))) * s;
  return half * Math.max(z * half, Math.min(least, now * half));
}

/** The same for the fence and the glass, on both sides of the fence. In their own gate there is nothing, but the post of the net stands beside it, and no leg goes around that on the inside. */
function shortOfWalls({ out, s, z }: Ground, to: P2, yaw: number, now: P2): P2 {
  const wide = (v: number, wall: number, was: number, toes: number): number => {
    const way = out ? 1 : -1;
    const least = (TO_NET + SHOE * Math.max(0, -way * Math.sign(v) * toes)) * s;
    return Math.sign(v) * (wall + way * Math.max((Math.abs(v) - wall) * way, Math.min(least, Math.max(0, (Math.abs(was) - wall) * way))));
  };
  const deep = Math.abs(to.z);
  return {
    x: (deep > GATE && deep < HALF_LENGTH) || (out && (deep < SHOE / 2 || to.z * z < 0)) ? wide(to.x, HALF_WIDTH, now.x, Math.sin(yaw)) : to.x,
    z: out ? to.z : wide(to.z, HALF_LENGTH, now.z, Math.cos(yaw)),
  };
}

function lift(f: Foot): void {
  f.flown = 0;
  f.vx = f.vz = 0;
  f.k = 0;
  f.left = Infinity;
}
function land(f: Foot): void {
  f.vx = f.vz = 0;
  f.k = -1;
  f.left = Infinity;
  f.rests = 0;
  f.up = 0;
}

/** What everything in one picture needs. */
interface Now {
  g: Ground; dt: number;
  /** How fast a foot can go. */
  most: number;
  /** Bit by bit, because the body may turn half around while a foot is on its way. */
  turn: (f: Foot, yaw: number, quick: number) => void;
  /** Whether a foot that stands has to go: a leg that gets too short takes it along. */
  short: (i: number) => boolean;
}

/**
 * One picture further on the way to a place that may move itself, to be there in `left` seconds, or later when a leg can't do that. The way is planned
 * again in every picture from where the foot is and how fast it goes, so it never jumps or turns suddenly, whatever happens to the place. Says whether
 * it has come down.
 */
function goes(f: Foot, to: Down, left: number, { g, dt, most }: Now, hip: Hip): boolean {
  // In the last moments nothing changes any more, or it would never come down.
  const drops = dropsIn(g);
  const firm = f.left < (f.flown > LONGEST ? LATE : FIRM);
  let T = Math.max(firm ? f.left : left, dt);
  let [dx, dz] = [f.to.x - f.x, f.to.z - f.z];
  for (let n = 0; n < 6 && !firm; n++) {
    // Never further from where the hip is then than a leg can go.
    const [hx, hz] = [hip.x + g.vx * (T - dt), hip.z + g.vz * (T - dt)];
    const within = ({ x, z }: P2, late: number): P2 => {
      const [cx, cz] = [hx + g.vx * late, hz + g.vz * late];
      const fits = Math.min(1, (0.94 * hip.reach) / Math.max(0.01, Math.hypot(x - cx, z - cz)));
      return { x: cx + (x - cx) * fits, z: cz + (z - cz) * fits };
    };
    let on = within(to(T - dt), 0);
    // And between two strokes it can stand there for a moment, however fast the body goes on.
    if (g.led) on = within(on, STAYS);
    const stop = shortOfWalls(g, { x: on.x, z: shortOfNet(g, on.z, f.yaw, f.z) }, f.yaw, f);
    [dx, dz] = [stop.x - f.x, stop.z - f.z];
    const far = Math.hypot(dx, dz);
    const v = far > 1e-4 ? (f.vx * dx + f.vz * dz) / far : 0;
    /** Seconds in which a leg can get it there, and stop it. */
    const takes = (m: number): number => (-m * v + Math.sqrt(m * m * v * v + 24 * HARDEST * far)) / (2 * HARDEST);
    const need = Math.max((1.25 * far) / most, takes(2), takes(4)) + (far > 0.01 ? drops : 0);
    if (need <= T * 1.02) break;
    T = need;
  }
  f.to = { x: f.x + dx, z: f.z + dz };
  if (T <= dt * 1.05) {
    f.x = f.to.x;
    f.z = f.to.z;
    return true;
  }
  // A line that begins with the speed it has, and ends without any, a moment before it is down.
  const H = Math.max(T - drops, dt);
  const q = dt / H;
  const next = (d: number, v: number): [number, number] => [
    (q * (q - 1) ** 2) * H * v + q * q * (3 - 2 * q) * d,
    (1 - q) * (1 - 3 * q) * v + (6 * q * (1 - q) * d) / H,
  ];
  const [[x, vx], [z, vz]] = [next(dx, f.vx), next(dz, f.vz)];
  const at = shortOfWalls(g, { x: f.x + x, z: shortOfNet(g, f.z + z, f.yaw, f.z) }, f.yaw, f);
  f.x = at.x;
  f.z = at.z;
  f.vx = vx;
  f.vz = vz;
  f.k += ((1 - f.k) * dt) / T;
  f.left = T - dt;
  return false;
}

/** How far a foot is aside in a picture, and how high. */
interface Around extends P2 { up: number }
/** Metres from one foot to the other that a leg needs beside it, and in front of it or behind it once they cross. How quickly a foot goes around the other one, how many seconds ahead it sees that one, and how long before it comes down it is back on its way. */
const PASSES = { beside: 0.1, ahead: 0.17, quick: 36, sees: 0.05, lands: 0.07 } as const;
/**
 * How far a foot has to go aside for the leg of the other one: either it stays on its own side of that, or it is clearly in front of it or behind it. `was`:
 * which of the two it was in the picture before, so that it goes on like that.
 */
export function past(at: P2, other: P2, i: number, { left, s }: Pick<Ground, 'left' | 's'>, was: P2 = NONE): P2 {
  const own = i ? -1 : 1;
  const [dx, dz] = [at.x - other.x, at.z - other.z];
  const side = (dx * left.x + dz * left.z) * own;
  const ahead = dz * left.x - dx * left.z;
  const least = PASSES.beside * s - side;
  const way = -was.x * left.z + was.z * left.x;
  // Only when it went in front or behind and not aside, and isn't clearly past the other way: the hips turn meanwhile, and it would go the long way around.
  const went = Math.abs(way) > Math.max(0.01, Math.abs(was.x * left.x + was.z * left.z)) && Math.abs(ahead) < PASSES.ahead * s;
  const goes = went ? Math.sign(way) : Math.sign(ahead) || 1;
  const further = PASSES.ahead * s * smooth(least / (PASSES.beside * s)) - ahead * goes;
  if (least <= 0 || further <= 0) return NONE;
  return least < further ? { x: left.x * own * least, z: left.z * own * least } : { x: -left.z * goes * further, z: left.x * goes * further };
}

/** Metres between the middle lines of two shoes that stand beside each other, and where those lines are, from the ankle to the front. */
const SHOES = { beside: 0.1, along: [-0.05, 0.04, 0.13, 0.21] } as const;
/**
 * How far a foot that is about to come down has to go aside for the shoe that stands there, or that stands there by then: two feet can be far enough from each other and still have
 * the toes of the one in the other, when they point to the side or to each other.
 */
export function clearOf(at: Place, other: Place, i: number, s: number): P2 {
  const way = other.yaw + wrap(at.yaw - other.yaw) / 2;
  const [cos, sin] = [Math.cos(way), Math.sin(way)];
  const own = i ? -1 : 1;
  // Somebody who crosses their feet does so.
  const to = ((at.x - other.x) * cos - (at.z - other.z) * sin) * own < -SHOES.beside * s * 0.5 ? -own : own;
  let aside = 0;
  for (let n = 0; n < 5; n++) {
    let least = Infinity;
    for (const p of SHOES.along) {
      for (const q of SHOES.along) {
        const x = at.x + cos * to * aside + Math.sin(at.yaw) * p * s - other.x - Math.sin(other.yaw) * q * s;
        const z = at.z - sin * to * aside + Math.cos(at.yaw) * p * s - other.z - Math.cos(other.yaw) * q * s;
        least = Math.min(least, Math.hypot(x, z));
      }
    }
    if (least > SHOES.beside * s - 0.004) break;
    aside += SHOES.beside * s - least + 0.002;
  }
  return { x: cos * to * aside, z: -sin * to * aside };
}

/** A foot on its way goes around the other one, and not through it. Where it comes down stays the same. Says how far aside each of them is in this picture, and how high it has to be for that. */
export function goesAround(p: Puppet, feet: readonly [Foot, Foot], g: Pick<Ground, 's' | 'left' | 'vx' | 'vz'>): [Around, Around] {
  const drops = dropsIn(g);
  return [0, 1].map((i) => {
    const [f, other, r] = [feet[i]!, feet[1 - i]!, p.rounds[i]!];
    if (f.k < 0 || !(p.dt > 0)) {
      r.x = r.z = r.vx = r.vz = r.up = 0;
      r.was.x = r.was.z = 0;
      return { ...NONE, up: 0 };
    }
    const half = other.k < 0 ? 1 : 0.5;
    // A foot goes past in a moment: it goes aside for where the two are going to be.
    const soon = (q: Foot): P2 => ({ x: q.x + q.vx * Math.min(PASSES.sees, Math.max(0, q.left)), z: q.z + q.vz * Math.min(PASSES.sees, Math.max(0, q.left)) });
    const [now, next] = [past(f, other, i, g, r), past(soon(f), other.k < 0 ? other : soon(other), i, g, r)];
    const wants = Math.hypot(now.x, now.z) > Math.hypot(next.x, next.z) ? now : next;
    const e = Math.exp(-PASSES.quick * p.dt);
    for (const [k, v] of [['x', 'vx'], ['z', 'vz']] as const) {
      const away = r[k] - wants[k] * half;
      const by = (r[v] + PASSES.quick * away) * p.dt;
      r[k] = wants[k] * half + e * (away + by);
      r[v] = e * (r[v] - PASSES.quick * by);
    }
    const much = smooth((f.left - drops) / PASSES.lands);
    const to = { x: r.x * much, z: r.z * much };
    const v = Math.hypot(to.x - r.was.x, to.z - r.was.z) / p.dt;
    Object.assign(r.was, to);
    r.up += (CLEAR.high * g.s * smooth(v / CLEAR.at) - r.up) * (1 - Math.exp(-PASSES.quick * p.dt));
    return { ...to, up: r.up * clamp(f.left / drops, 0, 1) };
  }) as [Around, Around];
}

export function moveFeet(p: Puppet, g: Ground): [Foot, Foot] {
  const { dt } = p;
  const { places } = g;
  // Whoever is seen for the first time stands the way they would have come down, or everybody would begin with a step.
  const first = (i: 0 | 1): Place => (g.led && g.dance ? { ...(g.dance[i].k < 0 ? g.dance[i] : g.dance[i].down(g.dance[i].left)), yaw: g.dance[i].yaw } : places[i]);
  if (!p.feet) p.feet = [stand(first(0)), stand(first(1))];
  const { feet } = p;
  if (!(dt > 0)) return feet;
  for (const f of feet) f.lifts = Infinity;
  const before = feet.map(({ up, lift: heel }) => ({ up, heel }));
  const v = Math.hypot(g.vx, g.vz);
  const now: Now = {
    g, dt, most: FASTEST[0] + FASTEST[1] * v,
    turn: (f, yaw, quick) => { f.yaw += clamp(wrap(yaw - f.yaw) * (1 - Math.exp(-quick * dt)), -SPINS * dt, SPINS * dt); },
    short: (i) => {
      const [f, hip] = [feet[i]!, g.hips[i]!];
      if (f.k >= 0) return false;
      const [x, z] = [hip.x - f.x, hip.z - f.z];
      const far = Math.hypot(x, z);
      // On the toes it can stay behind further.
      return far > hip.reach + TOES * g.s * clamp((x * Math.sin(f.yaw) + z * Math.cos(f.yaw)) / Math.max(0.01, far), 0, 1);
    },
  };
  feet.forEach((f) => {
    f.rests += dt;
    f.flown += dt;
  });
  const flung = g.dance?.some((d) => d.up > FLUNG.up * g.s) ?? false;
  p.dancing = !!g.dance && (g.led || Math.hypot(g.drift.x, g.drift.z) < (flung ? FLUNG.drifts : DRIFTS[p.dancing ? 1 : 0]));
  let run = false;
  if (p.dancing) dances(feet, g.dance!, now);
  else if (g.air) {
    // In the air they go along with the body, and get ready to land in their places.
    feet.forEach((f, i) => {
      const to = places[i]!;
      goes(f, along(to, g), LANDING, now, g.hips[i]!);
      now.turn(f, to.yaw, 9);
      f.k = -1;
      f.left = Infinity;
      f.up *= Math.exp(-9 * dt);
      f.lift *= Math.exp(-9 * dt);
    });
  } else if (v > RUN[p.running ? 1 : 0]) {
    run = true;
    runs(p, v, now);
  } else {
    const off = (i: number): number => {
      const [f, to] = [feet[i]!, places[i]!];
      return Math.hypot(f.x - to.x, f.z - to.z) + Math.abs(wrap(f.yaw - to.yaw)) * 0.2;
    };
    feet.forEach((f, i) => {
      f.lift *= Math.exp(-14 * dt);
      if (f.k < 0) return;
      const to = places[i]!;
      now.turn(f, to.yaw, 15);
      f.up = Math.sin(Math.PI * f.k) * 0.05 * g.s;
      const on = { x: to.x + g.vx * 0.12 - p.push.x * BRACE, z: to.z + g.vz * 0.12 - p.push.z * BRACE };
      if (goes(f, () => on, (1 - f.k) * STEP, now, g.hips[i]!)) land(f);
    });
    feet.forEach((f, i) => { if (now.short(i)) lift(f); });
    if (feet[0].k < 0 && feet[1].k < 0) {
      const i = off(0) >= off(1) ? 0 : 1;
      p.rested += dt;
      if (off(i) > (g.busy || feet[i]!.rests < STAYS ? 0.34 : mix(0.15, TINY, g.eager * smooth((p.rested - RESTS) / RESTS))) * g.s) {
        lift(feet[i]!);
        p.rested = 0;
      }
    }
  }
  feet.forEach((f, i) => {
    const off = wrap(f.yaw - places[i]!.yaw);
    const turned = f.yaw + clamp(off, -PIVOT, PIVOT) - off;
    if (f.k < 0 && !g.air) {
      f.x += g.ball * (Math.sin(f.yaw) - Math.sin(turned));
      f.z += g.ball * (Math.cos(f.yaw) - Math.cos(turned));
    }
    f.yaw = turned;
    const had = before[i]!;
    // Whatever goes over the floor is off the floor.
    if (f.k >= 0) f.up = Math.max(f.up, CLEAR.high * g.s * smooth(Math.hypot(f.vx, f.vz) / CLEAR.at) * smooth(f.left / CLEAR.down));
    // In the last moments it only goes down, whatever another recording that has just begun says.
    if (f.k >= 0 && f.left < CLEAR.down) f.up = Math.min(f.up, had.up);
    if (f.k >= 0 && f.left < dropsIn(g)) f.up = (had.up * f.left) / (f.left + dt);
    f.lift = had.heel + clamp(f.lift - had.heel, -QUICK[0] * dt, QUICK[0] * dt);
    // It leaves the floor slowly.
    f.up = had.up + clamp(f.up - had.up, -QUICK[1] * dt, Math.min(QUICK[1], 2.2 + 45 * had.up) * dt);
  });
  p.running = run;
  return feet;
}

/** In a run: up to which part of a round the rhythm waits for a foot to come down, and how far through its step it is too late to begin with it. */
const WAITS = 0.25;
const TOO_LATE = 0.6;

/** In a run both feet follow the rhythm. */
function runs(p: Puppet, v: number, now: Now): void {
  const { g, turn, short } = now;
  const { stride } = p;
  const { places } = g;
  const feet = p.feet!;
  const [ux, uz] = [g.vx / v, g.vz / v];
  const { duty } = g.gait;
  if (!p.running) {
    // The foot that is furthest behind its place goes first: to the side that is the outer one when both are close together. One that is on its way goes on.
    const behind = (i: number): number => (feet[i]!.x - places[i]!.x) * ux + (feet[i]!.z - places[i]!.z) * uz - (feet[i]!.k >= 0 ? 9 + feet[i]!.k : 0) + (feet[i]!.k < 0 && feet[i]!.rests < STAYS ? 1 : 0);
    const first = behind(0) <= behind(1) ? 0 : 1;
    p.phase = Math.floor(p.phase) + mix(duty, 1, Math.max(0, feet[first]!.k)) + first * 0.5;
  }
  /** Sideways the feet don't cross: each stays on its own side of the body. */
  const side = Math.abs(ux * g.left.x + uz * g.left.z);
  /** Knees and heels only come up high for somebody who runs forward. */
  const free = mix(0.38, 1, clamp(g.ahead * 1.4, 0, 1)) * (1 - 0.65 * g.low);
  /** Backwards everything goes the other way around: first the toes, then the heel. */
  const back = g.ahead < -0.3;
  /** On the way forward the feet come down nearly in one line. */
  const wide = 1 - 0.6 * (1 - side) * clamp(v / 1.3, 0, 1);
  const roundOf = (i: number): number => (((p.phase + i * 0.5) % 1) + 1) % 1;
  // The rhythm waits for a foot that is late, after a jump or a sudden start.
  feet.forEach((f, i) => {
    const c = roundOf(i);
    if (f.k >= 0 && c < WAITS) p.phase -= c;
    else if (c < duty && short(i)) p.phase += duty - c;
  });
  feet.forEach((f, i) => {
    const c = roundOf(i);
    const stands = c < duty;
    const far = (c - duty) / (1 - duty);
    if (f.k < 0 && (stands || far > TOO_LATE || (f.rests < STAYS && !short(i)))) {
      // One that came down a little early has only just begun to stand.
      const on = stands ? c / duty : 0;
      f.lift = g.gait.foot('stand', back ? 1 - on : on) * mix(0.5, 1, free);
      return;
    }
    if (f.k < 0) lift(f);
    const k = stands ? f.k : Math.max(f.k, far);
    const left = stands ? 0 : Math.min(f.left, ((1 - far) * (1 - duty) * stride) / v);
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
    turn(f, places[i]!.yaw + (Math.abs(way) < 2 ? clamp(way, -0.7, 0.7) * 0.7 : 0), 15);
    f.k = k;
    const on = back ? 1 - k : k;
    const ground = mix(g.gait.foot('up', 0), g.gait.foot('up', 1), on);
    f.up = Math.max(0, g.gait.foot('up', on) - ground) * free * g.s;
    const heel = g.gait.foot('lift', on);
    f.lift = heel > 0 ? heel * free : heel * clamp(Math.abs(g.ahead), 0, 1);
    if (goes(f, along({ x: g.x + at.x, z: g.z + at.z }, g), left, now, g.hips[i]!)) land(f);
  });
}

/** Up to how many metres per second away from the take somebody begins to make its steps, and goes on with them. Beyond that the steps are their own. */
const DRIFTS = [0.9, 1.4] as const;
/** With a leg that is thrown up so high in the recording, in metres, they may go that much faster or slower: what it does is a part of the stroke. It goes up at so many metres per second at the most. */
const FLUNG = { up: 0.3, drifts: 3, goes: 9 } as const;
/** How far the toes of a foot in the air point away from where the hips go, at most, in radians. */
const STRAIGHT = 0.35;
/** Metres that a foot may stand from where it is in the take, before it makes a step of its own: less for somebody who plays well and has waited there for a while. */
const ASIDE = 0.38;
/** The same in a stroke. */
const STROKES = 0.28;
const NEAT = 0.22;
/** Seconds that such a step takes. */
const HASTE = 0.18;
/** Seconds that a foot can be off the floor between two strokes. */
const HANGS = 0.55;
/** And however early it left, so many seconds after that it comes down. */
const LONGEST = 0.6;
/** Then its place is fixed this many seconds before, instead of `FIRM`: in a sprint that place runs along with the body, and a foot that goes after it until the last moment never gets there. */
const LATE = 0.2;
/** Seconds before the end of a step in the take in which it doesn't begin any more. */
const ENDS = 0.1;

/** The steps of a take. Who stands stays where they are, also when the body goes a little differently here. */
function dances(feet: [Foot, Foot], dance: readonly [Dancing, Dancing], now: Now): void {
  const { g, dt, turn, short } = now;
  const apart = ([a, b]: readonly [P2, P2]): number => Math.hypot(a.x - b.x, a.z - b.z);
  /** From 0 to 1: how much somebody who waits minds a foot that isn't quite right. Everybody does when their feet are too close together. */
  const minds = !g.led || g.busy ? 0 : apart(dance) - apart(feet) > NEAT * g.s ? 1 : g.eager;
  feet.forEach((f, i) => {
    const to = dance[i]!;
    // For the last bit of a step nobody lifts a foot again. And from one recording to the next a foot could hang in the air for ever.
    /** A leg that is thrown up is a part of the stroke, so it goes now, also right after another step. */
    const high = to.k >= 0 && to.up > FLUNG.up * g.s;
    const flies = to.k >= 0 && (high || (f.k >= 0 ? !g.led || f.flown < HANGS || to.left < HASTE : to.left > ENDS));
    if (f.k < 0) {
      const aside = Math.hypot(f.x - to.x, f.z - to.z);
      if (!short(i) && !high && (f.rests < STAYS || (!flies && (aside < mix(g.led && !g.busy ? ASIDE : STROKES, NEAT, minds * smooth((f.rests - RESTS) / RESTS)) * g.s || feet[1 - i]!.k >= 0)))) {
        // It stands.
        f.lifts = to.k < 0 ? (to.lifts ?? Infinity) : Infinity;
        f.vx = f.vz = 0;
        f.up *= Math.exp(-30 * dt);
        f.lift += (to.lift - f.lift) * (1 - Math.exp(-30 * dt));
        return;
      }
      lift(f);
    }
    // Of a foot that hangs down in a recording it is hardly clear which way it points. In the air it goes with the hips.
    const way = g.places[i]!.yaw;
    turn(f, flies ? way + clamp(wrap(to.yaw - way), -STRAIGHT, STRAIGHT) : to.yaw, 18);
    f.lift += (to.lift - f.lift) * (1 - Math.exp(-20 * dt));
    // It may take as long as it does in the recording to come down again: after `LONGEST` it stood for one picture with the knee still in the air.
    if (high) f.flown = Math.min(f.flown, LONGEST - to.left);
    f.up = Math.min(Math.max(to.up, flies ? 0 : 0.05 * g.s * Math.sin(Math.PI * f.k)), high ? f.up + FLUNG.goes * dt : Infinity);
    // A foot that has to go a little before it does in the recording makes that step, and no small one of its own first.
    const early = !flies && to.k < 0 && g.led ? to.next : undefined;
    const down = early?.down ?? to.down;
    const left = early ? early.left : flies ? to.left : (1 - f.k) * HASTE;
    // Next to the foot that stands, or the legs would go through each other.
    const other = feet[1 - i]!;
    const beside = other.k < 0 ? past(down(left), other, i, g) : NONE;
    const lands = down(left);
    // And next to the shoe of one that comes down before this one does.
    const there = other.k < 0 ? other : other.left < left ? { ...other.to, yaw: dance[1 - i]!.yaw } : null;
    const shoes = there ? clearOf({ x: lands.x + beside.x, z: lands.z + beside.z, yaw: to.yaw }, there, i, g.s) : NONE;
    const on: Down = (u) => {
      const { x, z } = down(u);
      return { x: x + beside.x + shoes.x, z: z + beside.z + shoes.z };
    };
    if (goes(f, on, g.led ? Math.min(left, Math.max(0, LONGEST - f.flown)) : left, now, g.hips[i]!)) land(f);
  });
}
