/**
 * A ball goes past a body, and never through it. Somebody who lets it go to the glass does what players do: they stand a little aside, turn around it, and take
 * it when it comes back. This file only knows how much room a body needs; `troupe.ts` says who has to make room for which ball.
 */
import * as THREE from 'three';
import type { Dancing } from './feet.ts';
import { clamp, smooth, type P2, type P3 } from './space.ts';

/** How large the ball is in the picture, in metres from its middle: larger than a real one, so that it can be seen. */
export const DRAWN = 0.062;

/**
 * How much room a body needs around its middle for a ball at this height, in metres: the legs, that stand apart, the trunk and the head.
 * A ball that flies over them needs none.
 */
const ROOM = { legs: 0.55, trunk: 0.48, head: 0.36, knee: 0.55, hips: 0.95, neck: 1.5, top: 1.95 } as const;
export function roomAt(y: number): number {
  const { legs, trunk, head, knee, hips, neck, top } = ROOM;
  if (y > top) return 0;
  if (y > neck) return head + (trunk - head) * (1 - smooth((y - neck) / 0.15));
  return trunk + (legs - trunk) * (1 - smooth((y - knee) / (hips - knee)));
}

/** Seconds before the hit from which on somebody turns for the ball, and in which it counts all the way. */
const TURNS = { from: 0.42, all: 0.26 } as const;
/** How far they turn at most, in radians, and how much further from the ball they stand, in metres; and in steps of how many. */
const MOST = { yaw: 0.9, far: 0.2 } as const;
const EACH = { yaw: 0.1, far: 0.04 } as const;
/** How many metres that the ball is too close a radian is worth, and a metre. */
const COSTS = { yaw: 0.05, far: 0.25 } as const;

/** How somebody stands for a ball: how far they are turned from the net, in radians, and how much further away from it they are than usual, in metres. */
export interface Stands { yaw: number; far: number }

/**
 * How somebody stands to hit a ball that comes back from the glass, so that it comes past them on its way to the racket: turned a little, around the ball, and a little further from it.
 * `body` says where their middle is so many seconds before the hit when they stand like that, and `ball` where the ball is. `rather`: how they were going to stand already.
 */
export function standsFor(ball: (left: number) => P3, body: (s: Stands, left: number) => P2, since: number, rather?: Stands): Stands {
  const from = Math.min(TURNS.from, since);
  const balls: { left: number; at: P3 }[] = [];
  for (let left = 0.02; left < from; left += 0.02) balls.push({ left, at: { ...ball(left) } });
  let best: Stands = { yaw: 0, far: 0 };
  let least = Infinity;
  for (let far = 0; far < MOST.far + 0.01; far += EACH.far) {
    for (let yaw = -MOST.yaw; yaw < MOST.yaw + 0.01; yaw += EACH.yaw) {
      const costs = COSTS.yaw * Math.abs(yaw) + COSTS.far * far + (rather ? 0.5 * (COSTS.yaw * Math.abs(yaw - rather.yaw) + COSTS.far * Math.abs(far - rather.far)) : 0);
      if (costs >= least) continue;
      const stands = { yaw: Math.abs(yaw) < 0.01 ? 0 : yaw, far };
      let short = 0;
      for (const { left, at } of balls) {
        const me = body(stands, left);
        const room = roomAt(at.y) - Math.hypot(at.x - me.x, at.z - me.z);
        short = Math.max(short, room * (1 - smooth((left - TURNS.all) / (TURNS.from - TURNS.all))));
        if (short + costs >= least) break;
      }
      if (short + costs < least) [best, least] = [stands, short + costs];
    }
  }
  return best;
}

/** A ball that goes past somebody who lets it go: when it is closest, how far their body goes aside for it, when that begins and ends, and whether it goes between their legs. */
export interface Aside extends P2 {
  t: number;
  from: number;
  to: number;
  legs: Legs | null;
}
/** Where the ball goes between their feet, and which way, in the scene. */
export interface Legs { at: P2; way: P2 }

/** Seconds before and after a ball goes by in which somebody steps aside for it and back, and in which they are there all the way. */
const STEPS = { from: 0.55, to: 0.6, stays: 0.07 } as const;
/** Nobody knows sooner than this many seconds after the hit where a ball is going to go. */
const SEES = 0.06;
/** Metres that somebody goes aside at most, and how much less room a body needs that isn't bent over to a ball. */
const FURTHEST = 0.45;
const UPRIGHT = 0.06;
/** Metres per second per second with which legs push for it at most. */
const PUSHES = 14;
/** A ball goes between the legs when it is no higher than this over so many metres before and behind them, for somebody who is close to its way already, stands nearly still and has so many seconds before and after it. */
const LEGS = { high: 0.5, long: 0.28, near: 0.5, slow: 1.9, sees: 0.42, after: 0.5 } as const;

/** What there is to know about the ball that somebody lets go by. */
export interface Going {
  /** The ball and the middle of the body, so many seconds after the hit. */
  ball: (u: number) => P3;
  body: (u: number) => P2;
  /** From when to when somebody can go out of its way, and until when it flies: all in seconds after the hit. */
  end: number;
  hit: number;
  /** Whether it may go between their legs. */
  may: boolean;
}

/** Everywhere that a ball comes too close to somebody who isn't going to hit it right then. Times are seconds after the hit. */
export function asidesFor({ ball, body, end, hit, may }: Going): Aside[] {
  const out: Aside[] = [];
  const EVERY = 1 / 30;
  const seen = (u: number): P3 => {
    const [b, me] = [ball(u), body(u)];
    return { x: b.x - me.x, y: b.y, z: b.z - me.z };
  };
  let nearest: { u: number; far: number; at: P3; way: P2 } | null = null;
  const passes = (): void => {
    if (!nearest) return;
    const { u, far, at, way } = nearest;
    nearest = null;
    const after = Math.min(STEPS.to, hit - u);
    const before = Math.min(STEPS.from, u - SEES);
    if (before < 0.1 || after < 0.1) return;
    /** As far as legs can push somebody in that time. */
    const most = (PUSHES * Math.min(before, after) ** 2) / 6;
    const legs = may && u > LEGS.sees && hit - u > LEGS.after && far < Math.min(LEGS.near, most) ? between(ball, body, u, way) : null;
    const room = roomAt(at.y) - UPRIGHT * smooth((at.y - ROOM.knee) / (ROOM.hips - ROOM.knee));
    if (!legs && far >= room) return;
    /** Away from the ball. One that comes right at them has no side: then to the left of its way. */
    const off = far > 0.03 ? { x: -at.x / far, z: -at.z / far } : { x: way.z, z: -way.x };
    const much = legs ? -far : Math.min(FURTHEST, most, room - far);
    out.push({ t: u, from: u - before, to: u + after, x: off.x * much, z: off.z * much, legs });
  };
  let a = seen(SEES);
  for (let u = SEES + EVERY; u < end; u += EVERY) {
    const b = seen(u);
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.max(1e-9, dx * dx + dz * dz);
    const k = clamp(-(a.x * dx + a.z * dz) / long, 0, 1);
    const at = { x: a.x + dx * k, y: a.y + (b.y - a.y) * k, z: a.z + dz * k };
    const far = Math.hypot(at.x, at.z);
    // Every time that it comes close and goes away again is a time of its own.
    if (nearest && far > nearest.far + 0.4) passes();
    if (roomAt(at.y) > 0 && far < 1 && far < (nearest?.far ?? Infinity)) {
      const v = Math.sqrt(long);
      nearest = { u: u - EVERY + k * EVERY, far, at, way: { x: dx / v, z: dz / v } };
    }
    a = b;
  }
  passes();
  // Under them it can bounce and come close a second time.
  const under = out.find((a) => a.legs);
  return under ? out.filter((a) => a === under || Math.abs(a.t - under.t) > 0.3) : out;
}

/** Whether a ball can go between the legs of somebody whose body it passes at `u`, and where. */
function between(ball: (u: number) => P3, body: (u: number) => P2, u: number, way: P2): Legs | null {
  // Whoever is still on their way has the hips turned to where they go, and no time to turn them back.
  for (const before of [0.45, 0.25, 0]) {
    const [is, soon] = [{ ...body(u - before) }, body(u - before + 0.05)];
    if (Math.hypot(soon.x - is.x, soon.z - is.z) / 0.05 > LEGS.slow) return null;
  }
  const at = { ...ball(u) };
  const [b, c] = [{ ...ball(u - 0.01) }, { ...ball(u + 0.01) }];
  const v = Math.hypot(c.x - b.x, c.z - b.z) / 0.02;
  for (const side of [-1, -0.5, 0, 0.5, 1]) if (ball(u + (side * LEGS.long) / Math.max(1, v)).y > LEGS.high) return null;
  // Where the wall sends it back while it is still under them there is no room for it.
  const then = ball(u + LEGS.long / Math.max(1, v));
  if ((then.x - at.x) * way.x + (then.z - at.z) * way.z < 0.6 * LEGS.long) return null;
  return { at: { x: at.x, z: at.z }, way };
}

/** From 0 to 1: how far aside somebody is at `t` seconds after the hit. */
export const asideAt = ({ t: at, from, to }: Aside, t: number): number =>
  t < at ? smooth((t - from) / Math.max(0.05, at - STEPS.stays - from)) : smooth((to - t) / Math.max(0.05, to - at - STEPS.stays));

/** The feet of somebody who lets a ball go between their legs, `u` seconds from when it does: when the first and the second one go and come down, and when both are free again. Metres that each is from the way of the ball, and how far the toes point out. */
const ASTRIDE = { first: [-0.46, -0.26], second: [-0.28, -0.1], ends: 0.14, wide: 0.36, toes: 0.4 } as const;
/** How much lower the hips are then, in metres. */
export const STRADDLES = 0.06;
/** From 0 to 1: how much somebody stands like that. */
export const astride = (u: number): number => smooth((u - ASTRIDE.first[0]) / 0.3) * (1 - smooth((u - ASTRIDE.ends) / 0.3));

/** The same for somebody who hits a ball between their legs with the face to the net: wider, because a racket has to go through there, and until that is out again. */
export const OVER_IT = { wide: 0.47, ends: 0.3 };
/** Where both feet go for that, or nothing when it isn't the time. `yaw` is how the body is turned, `left` the way to the side of the free hand: the foot on that side comes first. */
export function straddles({ at, way }: Legs, u: number, s: number, yaw: number, left: P2, { wide, ends }: { wide: number; ends: number } = ASTRIDE): [Dancing, Dancing] | null {
  if (u < ASTRIDE.first[0] || u > ends) return null;
  const side = Math.sign(way.z * left.x - way.x * left.z) || 1;
  const foot = (own: 1 | -1, [from, to]: readonly [number, number]): Dancing => {
    const by = own * side * wide * s;
    const place = { x: at.x + way.z * by, z: at.z - way.x * by };
    const k = u < from ? 0.01 : u < to ? clamp((u - from) / (to - from), 0.01, 0.99) : -1;
    const out = Math.sign(Math.sin(Math.atan2(left.x * own, left.z * own) - yaw));
    return { ...place, yaw: yaw + out * ASTRIDE.toes, up: k < 0 ? 0 : 0.06 * s * Math.sin(Math.PI * k), lift: 0, k: u < from ? -1 : k, land: place, left: k < 0 ? Infinity : to - u };
  };
  return [foot(1, ASTRIDE.first), foot(-1, ASTRIDE.second)];
}

/** Where a body is, seen from itself: of both arms the shoulder, the elbow and the wrist, the middle of the racket, along the handle and out of its face, and the back up to the top of the head. */
export interface Parts { r: readonly THREE.Vector3[]; l: readonly THREE.Vector3[]; racket: { at: THREE.Vector3; face: THREE.Vector3 }; back: readonly THREE.Vector3[] }
/** The hand with the racket, the free hand and the trunk: they go aside for a ball that comes by, each on its own. */
const GIVES = ['r', 'l', 'trunk'] as const;
type Part = (typeof GIVES)[number];
/** How far each of them has to go for that, for each of the `ways`, in metres. */
type Gives = Record<Part, number[]>;
/** That for one moment: as it counts now, and as it was worked out last, `seen` tells when that was. */
interface Room { is: Gives; to: Gives; by: number[]; seen: number }

/** Metres that stay free between the ball and a body, how thick that is, and how large the head of the racket is. */
const FREE = 0.025;
const THICK = { upper: 0.05, fore: 0.042, trunk: 0.145, head: 0.11, face: 0.02, racket: 0.13 } as const;
/** How far a hand goes aside at most and the trunk, in metres, and in steps of how many. */
const MOST_ASIDE = { r: 0.36, l: 0.36, trunk: 0.18 } as const;
const STEP = 0.02;
/** How much rather a hand goes up than down or to the side. And how much rather anything goes on the way that it was going. */
const RATHER = { up: 1, down: 1.15, aside: 1.25, same: 0.8 } as const;
/** Seconds before the hit from which on the racket is on its way to the ball, and nothing is in the way any more. */
const TO_BALL = 0.045;

/** Up, down, and to both sides of the way of a ball. Those two stay where they are when it turns around at the back glass: it is `home` when it flies to the far end of the court. */
function waysOf(flies: THREE.Vector3, home: boolean): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const side = new THREE.Vector3(flies.z, 0, -flies.x);
  if (side.lengthSq() < 0.01) side.set(1, 0, 0);
  side.normalize();
  const up = new THREE.Vector3().crossVectors(flies, side).normalize();
  const other = side.clone().negate();
  return home ? [up, up.clone().negate(), other, side] : [up, up.clone().negate(), side, other];
}

const line = new THREE.Line3();
const near = new THREE.Vector3();
/** How far a body has to go aside so that a ball that is at `balls` in these moments goes past it. `left`: seconds until they hit it. `home`: see `waysOf`. */
export function givesWay({ r, l, racket, back }: Parts, balls: readonly THREE.Vector3[], s: number, left: number, home = false): Gives {
  const ways = waysOf(balls.at(-1)!.clone().sub(balls[0]!).normalize(), home);
  /** How far the ball is from being clear of a line when that goes aside: `first` and `last` say how much its ends do. */
  const short = (a: THREE.Vector3, b: THREE.Vector3, thick: number, by: THREE.Vector3, first: number, last: number, from = 0): number => {
    line.start.copy(a).addScaledVector(by, first);
    line.end.copy(b).addScaledVector(by, last);
    let most = -1;
    for (const ball of balls) {
      const k = line.closestPointToPointParameter(ball, true);
      if (k >= from) most = Math.max(most, thick * s + DRAWN + FREE - line.at(k, near).distanceTo(ball));
    }
    return most;
  };
  /** Close to the shoulder no hand can help. */
  const arm = ([shoulder, elbow, wrist]: readonly THREE.Vector3[], by: THREE.Vector3): number =>
    Math.max(short(shoulder!, elbow!, THICK.upper, by, 0, 0.5, 0.45), short(elbow!, wrist!, THICK.fore, by, 0.5, 1));
  const face = (by: THREE.Vector3): number => {
    let most = -1;
    for (const ball of balls) {
      near.copy(ball).sub(racket.at).sub(by);
      const off = near.dot(racket.face);
      const wide = Math.sqrt(Math.max(0, near.lengthSq() - off * off));
      most = Math.max(most, DRAWN + FREE - Math.hypot(Math.max(0, wide - THICK.racket), Math.max(0, Math.abs(off) - THICK.face)));
    }
    return most;
  };
  const by = new THREE.Vector3();
  const much = (part: Part, is: (by: THREE.Vector3) => number): number[] => {
    if (is(by.set(0, 0, 0)) <= 0) return [0, 0, 0, 0];
    return ways.map((way) => {
      for (let much = STEP; ; much += STEP) {
        const still = is(by.copy(way).multiplyScalar(much));
        if (still <= 0) return much;
        // It isn't far enough, but it is as far as they go.
        if (much > MOST_ASIDE[part] - STEP / 2) return much + 3 * still;
      }
    });
  };
  return {
    r: much('r', (by) => Math.max(arm(r, by), left > TO_BALL ? face(by) : -1)), l: much('l', (by) => arm(l, by)),
    trunk: much('trunk', (by) => Math.max(short(back[0]!, back[1]!, THICK.trunk, by, 1, 1), short(back[1]!, back[2]!, THICK.head, by, 1, 1))),
  };
}

/** Seconds before and after a ball goes by in which a hand goes aside and comes back, and in which the trunk does. */
const GOES = { r: 0.1, l: 0.1, trunk: 0.24 } as const;
/** So many seconds after a moment it still counts for the way that they go. */
const PASSED = 0.15;
/** How quickly they change their mind. */
const LEARNS = 28;
/** A trunk is heavy: it sets off and stops softly, this quickly, and once it is `leans` metres aside it doesn't go over to the other side any more. That would take longer than the ball does, and the hips would jump. */
const HEAVY = { quick: 19, leans: 0.03 } as const;

/** Brings every number of `is` to where it has to be, without a jolt. `by`: how fast each of them goes now. */
function heavily(is: number[], by: number[], to: (i: number) => number, dt: number): void {
  const e = Math.exp(-HEAVY.quick * dt);
  for (let i = 0; i < is.length; i++) {
    const off = is[i]! - to(i);
    const go = (by[i]! + HEAVY.quick * off) * dt;
    is[i] = to(i) + e * (off + go);
    by[i] = e * (by[i]! - HEAVY.quick * go);
  }
}
const none = (): { which: number; is: number[]; by: number[] } => ({ which: -1, is: [0, 0, 0, 0], by: [0, 0, 0, 0] });
/** Everything of a body that is going aside for a ball right now. */
export class Aways {
  /** For moments of `EVERY` seconds. */
  readonly rooms = new Map<number, Room>();
  private readonly way: Record<Part, { which: number; is: number[]; by: number[] }> = { r: none(), l: none(), trunk: none() };
  /** Which way the ball flies, in the scene. */
  readonly flies = new THREE.Vector3(0, 0, 1);

  clear(): void {
    this.rooms.clear();
    for (const part of GIVES) Object.assign(this.way[part], none());
  }

  /** What was found for a moment. */
  add(n: number, to: Gives, seen: number): void {
    const was = this.rooms.get(n);
    this.rooms.set(n, { is: was?.is ?? { r: [...to.r], l: [...to.l], trunk: [...to.trunk] }, to, by: was?.by ?? [0, 0, 0, 0], seen });
  }

  /** The next picture. */
  goOn(t: number, dt: number, every: number): void {
    const k = 1 - Math.exp(-LEARNS * dt);
    for (const [n, { is, to, by }] of this.rooms) {
      if (n * every < t - GOES.trunk * 1.2) this.rooms.delete(n);
      else for (const part of ['r', 'l'] as const) is[part].forEach((v, i) => (is[part][i] = v + (to[part][i]! - v) * k));
      heavily(is.trunk, by, (i) => to.trunk[i]!, dt);
    }
    for (const part of GIVES) {
      // One way for all of the moments: what helps for one of them can be in the way for the next.
      const way = this.way[part];
      let least = Infinity;
      let which = -1;
      for (let i = part === 'trunk' ? 2 : 0; i < 4; i++) {
        let most = 0;
        for (const [n, { to }] of this.rooms) if (n * every > t - PASSED) most = Math.max(most, to[part][i]!);
        const costs = most * (part === 'trunk' ? 1 : [RATHER.up, RATHER.down, RATHER.aside, RATHER.aside][i]!) * (way.which === i ? RATHER.same : 1);
        if (most > 0 && costs < least) [least, which] = [costs, i];
      }
      if (which >= 0) {
        if (way.which < 0) {
          way.by.fill(0);
          way.is.fill(0)[which] = 1;
        }
        if (part !== 'trunk' || way.which < 0 || this.much(part, way.which, t, every) < HEAVY.leans) way.which = which;
      } else if (!this.rooms.size) way.which = -1;
      if (way.which < 0) continue;
      const to = (i: number): number => (i === way.which ? 1 : 0);
      if (part === 'trunk') heavily(way.is, way.by, to, dt);
      else way.is.forEach((v, i) => (way.is[i] = v + (to(i) - v) * k));
    }
  }

  /** How far that part goes at `t` on one of the ways. */
  private much(part: Part, i: number, t: number, every: number): number {
    let most = 0;
    for (const [n, { is }] of this.rooms) most = Math.max(most, Math.min(MOST_ASIDE[part], is[part][i]!) * smooth(1.15 - Math.abs(n * every - t) / GOES[part]));
    return most;
  }

  /** How far the trunk leans to the side at `t`. */
  leans(t: number, every: number): number {
    const { which, is } = this.way.trunk;
    return which < 0 ? 0 : is[2]! * this.much('trunk', 2, t, every) - is[3]! * this.much('trunk', 3, t, every);
  }

  /** How far that part is aside at `t`. `flies` is the way of the ball seen from the body. */
  of(part: Part, t: number, every: number, flies: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, 0);
    if (this.way[part].which < 0) return out;
    waysOf(flies, this.flies.z < 0).forEach((way, i) => {
      const k = this.way[part].is[i]!;
      if (k >= 1e-3) out.addScaledVector(way, this.much(part, i, t, every) * k);
    });
    return out;
  }
}
