/**
 * What the bodies do with a ball that is brought to the server (`bring.ts`): they bend down for it and pick it up with the hand that holds no racket, throw it with that hand
 * from below, or drop it and hit it with the racket when that is far, and whoever serves next catches it. `pose.ts` makes a body of it.
 */
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { EARLY, knocks, liftOf, type Bring } from './bring.ts';
import type { Swing } from './motion.ts';
import { facesIt, footAt, racketAt, swingsInto, type Held, type Stepped, type Technique } from './pickup.ts';
import { baseYaw, clamp, mix, smooth, wrap, type P2, type P3 } from './space.ts';

/** Where the free hand goes. */
export interface Grip {
  /** The middle of the ball that is in it, or that comes to it. */
  at: P3;
  /** From 0 to 1: how much of the way there it is. */
  much: number;
  /** Which way it goes from the fingers to the wrist, and where the thumb points, for a left hand. */
  wrist: P3;
  thumb: P3;
}
export interface Handling {
  /** From 0 to 1: how far they are bent down to the floor, and for what. */
  stoop: number;
  way?: Technique;
  /** Where the racket goes, and the foot on that side, for whoever picks it up with those. */
  racket?: Held;
  foot?: Stepped | null;
  grips: Grip[];
  /** From 0 to 1: that hand has something to hold, and no time for the racket. */
  full: number;
  /** Which way they turn for it, from the net, and what they look at. */
  front?: number;
  eyes?: P3;
  /** The stroke with which they hit it to the server. */
  swing?: Swing;
}

/** Seconds in which somebody bends down to a ball, and stands up again with it. */
const DOWN = { hand: 0.5, tap: 0.44, foot: 0.46 } as const;
const UP = { hand: 0.55, tap: 0.42, foot: 0.74 } as const;
/** As long as they are bent down further than this, from 0 to 1, their head would be in the glass when they turn around right beside it. */
const UPRIGHT = 0.7;
/** How high the middle of a ball is that lies on the floor. */
const FLOOR = 0.045;
/** From this close to it they are turned to the ball, in metres. */
const NEAR = 0.8;
/** How far they turn away from where they walk to throw something, and to catch it: the shoulders do the rest. */
const TURNS = { toss: 0.75, send: 0.25, catches: 0.9 } as const;
/** The throw: how far the arm is behind the leg at the start of it, in front of them when it lets go, and at the end, in radians from straight down. */
const SWING = { back: -0.45, lets: 0.78, out: 1.35 } as const;
/** Seconds before it lets go at which the arm is there, and at which it goes back. */
const FORTH = 0.24;
const BACK = 0.56;
/** How much faster than evenly it goes at the end, and the length of that arm and where its shoulder is, in metres. */
const WHIPS = 1.8;
const ARM = { long: 0.62, x: 0.17, y: 1.4 } as const;
/** Where the hand lets a ball fall for the racket. */
const DROPS = { x: -0.2, y: 1.1, z: 0.46 } as const;
/** Seconds after the racket has hit it in which the arm goes on and comes back. */
const LASTS = 1;
/** How soon the hand can be on its way to that after it has picked up the ball. */
const SOON = 0.3;
/** Seconds in which a hand goes out for a ball that comes, and goes down with it. */
const REACHES = 0.4;
const SOFT = 0.16;

/** How far the arm is at `u` seconds from the moment that it lets go. */
function swung(u: number): number {
  const { back, lets, out } = SWING;
  if (u < -FORTH) return mix(0, back, smooth((u + BACK) / (BACK - FORTH)));
  if (u < 0) return mix(back, lets, ((u + FORTH) / FORTH) ** WHIPS);
  const speed = ((lets - back) * WHIPS) / FORTH;
  return lets + (out - lets) * (1 - Math.exp((-speed * u) / (out - lets)));
}

/** Against the glass or the net a ball is taken from this side of it, or there is no room for the hand: how far the wrist goes that way, and from how many metres on. */
const SIDEWAYS = { much: 0.9, from: 0.2 } as const;
function fromWalls(ball: P2, wrist: P3): P3 {
  const near = (room: number): number => SIDEWAYS.much * smooth(1 - room / SIDEWAYS.from);
  const end = Math.sign(ball.z);
  return { x: wrist.x - Math.sign(ball.x) * near(HALF_WIDTH - Math.abs(ball.x)), y: wrist.y, z: wrist.z + end * (near(Math.abs(ball.z)) - near(HALF_LENGTH - Math.abs(ball.z))) };
}

/** `me` is where somebody is and how fast they go, `s` how big they are, `left` whether they play with the left hand, `ball` where the ball is, and `turn` how far around from the net they are turned. */
export function handling(b: Bring, seat: number, t: number, me: P2 & { vx: number; vz: number }, { s, left, ball, turn }: { s: number; left: boolean; ball: P3; turn: number }): Handling | null {
  const { flight } = b;
  const hand = left ? -1 : 1;
  const base = baseYaw(seat);
  /** What is `x` to the side of the free hand and `z` ahead of somebody who is turned to `yaw`. */
  const seen = (yaw: number, x: number, y: number, z: number): P3 =>
    ({ x: x * hand * Math.cos(yaw) + z * Math.sin(yaw), y, z: -x * hand * Math.sin(yaw) + z * Math.cos(yaw) });
  const from = (yaw: number, x: number, y: number, z: number): P3 => {
    const p = seen(yaw, x * s, y * s, z * s);
    return { x: me.x + p.x, y: p.y, z: me.z + p.z };
  };
  /** As far to somebody as they have to turn, when they are on their way somewhere else. */
  const turned = (yaw: number, most: number): number => {
    const goes = Math.hypot(me.vx, me.vz) > 0.5 ? Math.atan2(me.vx, me.vz) : yaw;
    const off = wrap(goes - yaw);
    // When that is behind them, they come from the side to which they are turned, and don't go on around.
    const side = Math.abs(off) > Math.PI / 2 ? Math.sign(turn - wrap(yaw - base)) * Math.abs(off) : off;
    return wrap(yaw + clamp(side, -most, most) - base);
  };

  if (seat === b.seat) {
    const { way: how } = b.pickup;
    const last = flight ? flight.hit + (flight.how === 'send' ? LASTS : 0.6) : b.takes + UP.hand;
    if (t > last) return flight ? null : { stoop: 0, grips: [], full: 1 };
    const lift = liftOf(b);
    /** From when on they come up again. */
    const up = how === 'tap' ? knocks(b).at(-1)! : b.touches;
    const stoop = t < up ? smooth((t - b.touches + DOWN[how]) / DOWN[how]) : 1 - smooth((t - up) / UP[how]);
    const out: Handling = { stoop, way: how, grips: [], full: smooth((t - b.touches + 0.3) / 0.25) * (flight ? 1 - smooth((t - flight.goes) / 0.3) : 1) };
    const way = lift ? b.pickup.yaw : facesIt(b.pickup);
    if (lift && t < b.takes + 0.4) {
      const [racket, foot] = [racketAt(lift, t), footAt(lift, t)];
      if (racket.much > 0) out.racket = racket;
      if (foot && foot.much > 0) out.foot = foot;
    }
    if (t < b.takes + 0.12) {
      const [far, fast] = [Math.hypot(b.ball.x - me.x, b.ball.z - me.z), Math.hypot(me.vx, me.vz)];
      // Nobody walks backwards or sideways to it, and they look at it as soon as they walk that way.
      if (far < NEAR || (far < NEAR + 1.2 && fast > 0.25)) out.front = wrap(way - base);
      if (out.front !== undefined || (fast > 0.8 && Math.abs(wrap(Math.atan2(me.vx, me.vz) - way)) < 0.8)) out.eyes = ball;
    }
    const picks = t < b.takes ? smooth((t - b.takes + 0.46) / 0.36) : 1 - smooth((t - b.takes - 0.04) / 0.4);
    // From the racket or the foot it is caught like any other ball.
    if (b.caught) {
      const at = { ...b.caught, y: b.caught.y - 0.08 * smooth((t - b.takes) / SOFT) };
      const reaches = t < b.takes ? smooth((t - b.takes + 0.34) / 0.28) : picks;
      if (reaches > 0) out.grips.push({ at, much: reaches, wrist: seen(way, 0.15, -0.35, -0.9), thumb: seen(way, -0.8, 0.5, 0) });
    } else if (picks > 0) out.grips.push({ at: { ...b.ball, y: FLOOR }, much: picks, wrist: fromWalls(b.ball, seen(way, 0.05, 0.82, -0.56)), thumb: seen(way, -0.7, 0, 0.7) });
    if (!flight || t < b.takes - (lift ? EARLY : 0)) return out;
    const { how: gives, goes, hit } = flight;
    const there = flight.yaw;
    if (t < hit + 0.35) {
      // Right beside the glass or the net whoever is still bent down comes up first.
      const waits = stoop > UPRIGHT && !lift && swingsInto(b.stand, way, turned(there, TURNS[gives]) + base);
      out.front = waits ? wrap(way - base) : turned(there, TURNS[gives]);
      if (waits) out.eyes = ball;
      else if (t >= b.takes) out.eyes = flight.at;
    }
    const u = t - goes;
    const has = smooth((t - b.takes) / SOON);
    if (gives === 'send') {
      out.grips.push({ at: from(there, DROPS.x, DROPS.y, DROPS.z), much: Math.min(has, smooth((u + 0.42) / 0.36)) * (1 - smooth((u - 0.05) / 0.3)), wrist: seen(there, 0.6, 0.1, -0.8), thumb: seen(there, 0.3, 0.9, 0) });
      out.swing = { t: hit, kind: 'feed', at: flight.from, yaw: wrap(there - base), since: 9 };
      if (t > goes - 0.1 && out.eyes) out.eyes = ball;
    } else {
      const angle = swung(u);
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const at = from(there, ARM.x, ARM.y - ARM.long * cos, ARM.long * sin);
      out.grips.push({ at, much: Math.min(has, smooth((u + BACK) / 0.24)) * (1 - smooth((u - 0.2) / 0.4)), wrist: seen(there, 0.1, cos, -sin), thumb: seen(there, 0.7, 0, 0.7) });
    }
    return out;
  }
  if (!flight || seat !== flight.to || t < flight.goes - 0.35) return null;
  const giver = wrap(flight.yaw + Math.PI);
  const got = t - flight.there;
  const out: Handling = { stoop: 0, grips: [], full: smooth((got + REACHES) / REACHES) };
  if (got < 0.15) {
    out.front = turned(giver, TURNS.catches);
    out.eyes = ball;
  }
  if (got > 0.55) return out;
  const at = { ...flight.at, y: flight.at.y - 0.12 * smooth(got / SOFT) };
  out.grips.push({ at, much: smooth((got + REACHES) / (REACHES - 0.06)) * (1 - smooth((got - 0.1) / 0.4)), wrist: seen(giver, 0.1, -0.3, -0.9), thumb: seen(giver, 0.8, 0.6, 0) });
  return out;
}
