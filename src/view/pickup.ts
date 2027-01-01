/**
 * How somebody gets a ball up from the floor between two points (Jesse, 1 January): by hand, with the racket and the side of a foot, or by hitting it with the racket from above, so
 * that it bounces up into the other hand. This file knows where the ball, the racket and that foot are at every moment, and `handing.ts` and `pose.ts` make a body of it.
 */
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { clamp, mix, smooth, wrap, type P2, type P3 } from './space.ts';

export type Technique = 'hand' | 'foot' | 'tap';
export interface Pickup {
  way: Technique;
  /** How often they hit it from above. */
  hits: number;
  /** Which way they are turned for it, in the scene, and whether their racket is in the left hand. */
  yaw: number;
  left: boolean;
}

/** How often somebody of this level or better does it in which way. The rest of the time, and at every level below these, they use their hand. 0 is the best there is, and level 5 begins at 5.5. */
const HABITS = [{ level: 2.5, tap: 0.8, foot: 0.12 }, { level: 5.5, tap: 0.08, foot: 0.8 }] as const;
/** How often one hit is enough. */
const AT_ONCE = 0.65;
/** So many metres from the glass, the fence and the net there is room for a racket outside of a foot, and on top of a ball. */
const ROOM = { foot: 0.5, tap: 0.1 } as const;

/** Seconds between two hits, and from the last one until the other hand has the ball. */
const EVERY = 0.23;
const POPS = 0.4;
/** Seconds in which racket and foot take it up, how it gets faster on the way, and seconds from where they let go of it until the other hand has it. */
const LIFTS = 0.34;
const FASTER = 2.1;
const FLICKS = 0.28;

/** Where the ball lies for it, seen from where they stand: ahead, and to the side of the free hand, in metres. */
export const LIES: Record<Technique, { ahead: number; aside: number }> = { hand: { ahead: 0.4, aside: 0.14 }, tap: { ahead: 0.52, aside: -0.12 }, foot: { ahead: 0.22, aside: -0.27 } };
/** And where the other hand catches it: to its own side, up and ahead. */
const CAUGHT = { tap: { x: 0.08, y: 0.98, z: 0.35 }, foot: { x: -0.13, y: 0.97, z: 0.37 } } as const;
/** How far up foot and racket take it, and how much further to the outside and back it is then. */
const TOP = { x: -0.09, y: 0.43, z: -0.04 } as const;

/** How thick the ball is in the picture, and half of a racket, in metres; from the hand to the middle of its face; and how near that gets to a wall. */
const BALL = 0.06;
const HALF = 0.021;
const SWEET = 0.27;
const TO_WALL = 0.16;
/** From the hand to the end of a racket, and how near that gets to one after the hit. */
const LONG = 0.44;
const END = 0.14;
/** How the racket is at a hit from above: how far it points down, and across to the other side, in radians; and how much further than its middle the ball is, and to the inside of it, in metres. */
const FLAT = { down: 0.58, across: 0.35, further: 0.05, inside: 0.045 } as const;
/** How far its head goes up before that, in radians, and the hand, in metres; how much of that between two hits; and seconds that it takes to come down. */
const RAISED = { head: 1.25, hand: 0.18, again: 0.35, comes: 0.15 } as const;
/** Where it goes after the last one, out of the way of the ball: to its own side, up and back; how far it opens; how soon; and how soon it is up again, about as fast as the ball. */
const AWAY = { x: -0.3, y: 0.22, z: -0.1, opens: 0.8, soon: 0.075, up: 0.15 } as const;
/** How far the middle of a foot is from the ball beside it, and how far the ankle is behind that. */
const BESIDE = { side: 0.108, back: 0.055 } as const;
/** How far the toes point to the inside, on the floor and at the top, in radians: the knee goes along, out of the way of the ball. And seconds in which that foot is back on the floor. */
const TURNED = { first: -0.1, top: 0.45 } as const;
const DOWN = 0.28;

/**
 * What sticks out of somebody who bends down for it with their hand, seen from where they stand as in `LIES`: the end of the racket, and the head, with how wide those are, in metres.
 * With less room than this around a ball they don't turn to it as they come.
 */
const STICKS_OUT = { racket: { x: -0.62, z: -0.32, wide: 0.12 }, head: { x: 0.27, z: 0.52, wide: 0.05 } } as const;
const AROUND = 1.1;
/** What a centimetre in the glass counts for, in radians that they turn further, and in which steps they look. */
const IN_GLASS = 0.3;
const LOOKS = 0.1;

/**
 * How somebody turns for a ball that lies beside the glass, the fence or the net, when they would be turned to `yaw` for it in the open: as little further as they can with the racket
 * and their head on this side of it. `off` is how far they stand away from there, so that they don't have their head in it. `fits` says what other reasons there are against it, in radians.
 */
export function besideWall(ball: P2, yaw: number, left: boolean, fits: (yaw: number) => number): { yaw: number; off: P2 } {
  const walls = ([[HALF_WIDTH - Math.abs(ball.x), Math.sign(ball.x), 0], [HALF_LENGTH - Math.abs(ball.z), 0, Math.sign(ball.z)], [Math.abs(ball.z), 0, -Math.sign(ball.z)]] as const).filter(([room]) => room < AROUND);
  let best = { yaw, off: { x: 0, z: 0 } };
  if (!walls.length) return best;
  let least = Infinity;
  for (let i = 0; i <= 2 * Math.floor(Math.PI / LOOKS); i++) {
    const further = Math.ceil(i / 2) * LOOKS * (i % 2 ? 1 : -1);
    const p = { way: 'hand', hits: 0, yaw: yaw + further, left } as const;
    const off = { x: 0, z: 0 };
    let cost = Math.abs(further) + fits(p.yaw);
    for (const [room, x, z] of walls) {
      /** How far that is in the glass. */
      const inside = (part: { x: number; z: number; wide: number }): number => {
        const at = seen(p, part.x - LIES.hand.aside, 0, part.z - LIES.hand.ahead);
        return Math.max(0, at.x * x + at.z * z + part.wide - room);
      };
      const head = inside(STICKS_OUT.head);
      off.x -= x * head;
      off.z -= z * head;
      cost += (100 * Math.max(0, inside(STICKS_OUT.racket) - head)) * IN_GLASS;
    }
    if (cost >= least) continue;
    least = cost;
    best = { yaw: p.yaw, off };
  }
  return best;
}

/** Whether somebody who stands there, still bent down, would swing their head through the glass or the net when they turn around from one way to another. */
export function swingsInto(stand: P2, from: number, to: number): boolean {
  const { x, z, wide } = STICKS_OUT.head;
  const long = Math.hypot(x, z);
  const turn = wrap(to - from);
  for (let k = 0; k <= 1; k += 0.1) {
    const at = { x: stand.x + long * Math.sin(from + k * turn), z: stand.z + long * Math.cos(from + k * turn) };
    if (Math.max(Math.abs(at.x) - HALF_WIDTH, Math.abs(at.z) - HALF_LENGTH, -at.z * Math.sign(stand.z)) > -wide) return true;
  }
  return false;
}

/** Which way somebody of that level does it. `lots` are two numbers from 0 to 1 that decide it, and `ball` is where it lies. */
export function wayFor(level: number, ball: P2, lots: readonly [number, number]): Pick<Pickup, 'way' | 'hits'> {
  const habit = HABITS.find((h) => level < h.level);
  const way = !habit || lots[0] > habit.tap + habit.foot ? 'hand' : lots[0] < habit.tap ? 'tap' : 'foot';
  const room = Math.min(HALF_WIDTH - Math.abs(ball.x), HALF_LENGTH - Math.abs(ball.z), Math.abs(ball.z));
  // Without the room for a foot the best take the racket alone, and right against the glass everybody uses a hand.
  const other = way === 'foot' && room < ROOM.foot ? (habit!.tap > habit!.foot ? 'tap' : 'hand') : way;
  const fits = other === 'tap' && room < ROOM.tap ? 'hand' : other;
  return { way: fits, hits: fits !== 'tap' ? 0 : lots[1] < AT_ONCE ? 1 : 2 };
}

/** Seconds from when they first touch it until they have it in their hand. */
export const lasts = ({ way, hits }: Pickup): number => (way === 'hand' ? 0 : way === 'foot' ? LIFTS + FLICKS : (hits - 1) * EVERY + POPS);

/** What is `x` to the side of the free hand, `y` up and `z` ahead of somebody who is turned for it. */
const seen = ({ yaw, left }: Pickup, x: number, y: number, z: number): P3 => {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const aside = left ? -x : x;
  return { x: aside * c + z * s, y, z: z * c - aside * s };
};
const plus = (a: P3, b: P3, k = 1): P3 => ({ x: a.x + k * b.x, y: a.y + k * b.y, z: a.z + k * b.z });
const dot = (a: P3, b: P3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const unit = (a: P3): P3 => plus({ x: 0, y: 0, z: 0 }, a, 1 / (Math.hypot(a.x, a.y, a.z) || 1));
const UP: P3 = { x: 0, y: 1, z: 0 };

/** Which way they look who pick it up with their hand: to where the ball is. */
export const facesIt = ({ yaw, left }: Pickup): number => yaw + Math.atan2(left ? -LIES.hand.aside : LIES.hand.aside, LIES.hand.ahead);

/** Where the other hand gets it, for somebody who stands there. */
export const caughtAt = (p: Pickup, stand: P2): P3 | null => {
  if (p.way === 'hand') return null;
  const { x, y, z } = CAUGHT[p.way];
  return plus({ x: stand.x, y: 0, z: stand.z }, seen(p, x, y, z));
};

/** All of it for one ball: where it lay, where it is caught, and when that is. */
export interface Lift { pickup: Pickup; ball: P3; caught: P3; takes: number }

/** From one place to another in `long` seconds, as gravity wants it. */
const flies = (a: P3, b: P3, long: number, k: number): P3 => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) + 4.905 * long * long * k * (1 - k), z: mix(a.z, b.z, k) });
const topOf = ({ pickup, ball }: Lift): P3 => plus(ball, seen(pickup, TOP.x, TOP.y, TOP.z));

/** Where the ball is from the first touch until the other hand has it. */
export function rises(l: Lift, t: number): P3 {
  const { pickup, ball, caught, takes } = l;
  const left = clamp(takes - t, 0, lasts(pickup));
  if (pickup.way === 'foot') {
    if (left < FLICKS) return flies(topOf(l), caught, FLICKS, 1 - left / FLICKS);
    const k = clamp(1 - (left - FLICKS) / LIFTS, 0, 1) ** FASTER;
    const top = topOf(l);
    return { x: mix(ball.x, top.x, k), y: mix(ball.y, top.y, k), z: mix(ball.z, top.z, k) };
  }
  if (left <= POPS) return flies(ball, caught, POPS, 1 - left / POPS);
  return flies(ball, ball, EVERY, 1 - (((left - POPS) / EVERY) % 1 || 1));
}

/** Where a racket is held, which way it points and where its face looks; and how much of the way there it is, from 0 to 1. */
export interface Held { at: P3; dir: P3; face: P3; much: number }
/** A foot that is not where somebody stands: its ankle as it is above a flat foot, how far that is off the floor, which way the toes point, and how far the heel is higher than them. */
export interface Stepped { at: P2; up: number; yaw: number; heel: number; much: number }

/** The moments at which the racket hits it from above. */
export const hitsOf = ({ pickup: { way, hits }, takes }: Lift): number[] => (way === 'tap' ? Array.from({ length: hits }, (_, i) => takes - POPS - (hits - 1 - i) * EVERY) : []);

/** The racket of somebody who hits the ball from above, or has it against the side of their foot. */
export function racketAt(l: Lift, t: number): Held {
  return l.pickup.way === 'foot' ? scoops(l, t) : taps(l, t);
}

function taps(l: Lift, t: number): Held {
  const { pickup: p, takes } = l;
  const ball = { ...l.ball, y: BALL };
  const last = takes - POPS;
  const first = last - (p.hits - 1) * EVERY;
  const [sd, cd, sa, ca] = [Math.sin(FLAT.down), Math.cos(FLAT.down), Math.sin(FLAT.across), Math.cos(FLAT.across)];
  const dir = seen(p, sa * cd, -sd, ca * cd);
  const face = unit(plus(UP, dir, -dir.y));
  // The middle of the racket is a little nearer than the ball and further to the outside, and not in the glass.
  const middle = plus(plus(ball, dir, -FLAT.further), seen(p, -FLAT.inside, 0, 0));
  middle.x = clamp(middle.x, TO_WALL - HALF_WIDTH, HALF_WIDTH - TO_WALL);
  middle.z = Math.sign(middle.z) * clamp(Math.abs(middle.z), TO_WALL, HALF_LENGTH - TO_WALL);
  const on = plus(ball, face, BALL + HALF);
  middle.y = on.y - (face.x * (middle.x - on.x) + face.z * (middle.z - on.z)) / face.y;
  /** How far it is up, from 0 on the ball to 1. */
  let up: number;
  let away = 0;
  if (t <= first) up = t < first - RAISED.comes ? 1 : 1 - (1 - (first - t) / RAISED.comes) ** 2;
  else if (t < last) {
    const k = ((t - first) / EVERY) % 1;
    up = RAISED.again * 4 * k * (1 - k);
  } else {
    up = 1 - Math.exp(-(t - last) / AWAY.up);
    away = 1 - Math.exp(-(t - last) / AWAY.soon);
  }
  const [s, c] = [Math.sin(up * RAISED.head), Math.cos(up * RAISED.head)];
  const points = plus(plus({ x: 0, y: 0, z: 0 }, dir, c), face, s);
  const looks = plus(plus({ x: 0, y: 0, z: 0 }, face, c), dir, -s);
  // Its inner edge comes up first, for the ball that comes up there.
  const inside = seen(p, 1, 0, 0);
  const across = unit(plus(plus(inside, points, -dot(inside, points)), looks, -dot(inside, looks)));
  const turned = plus(plus({ x: 0, y: 0, z: 0 }, looks, Math.cos(away * AWAY.opens)), across, -Math.sin(away * AWAY.opens));
  const at = plus(plus(plus(middle, dir, -SWEET), UP, up * RAISED.hand), seen(p, AWAY.x, AWAY.y, AWAY.z), away);
  // Beside the net or the glass the end of it doesn't go out of the way through that.
  const end = plus(at, points, LONG);
  const own = Math.sign(ball.z);
  at.x += away * (clamp(end.x, END - HALF_WIDTH, HALF_WIDTH - END) - end.x);
  at.z += away * (own * clamp(own * end.z, END, HALF_LENGTH - END) - end.z);
  return {
    at, dir: points, face: unit(turned),
    much: smooth((t - first + 0.4) / 0.28) * (1 - smooth((t - last - 0.12) / 0.38)),
  };
}

/** How far foot and racket have taken it up, from 0 to 1, and a little further when they have let go of it. */
function lifted(l: Lift, t: number): { at: P3; k: number; since: number } {
  const lets = l.takes - FLICKS;
  const k = clamp(1 - (lets - t) / LIFTS, 0, 1) ** FASTER;
  const since = Math.max(0, t - lets);
  const at = since > 0 ? plus(topOf(l), UP, 0.09 * (1 - Math.exp(-since / 0.05))) : rises(l, Math.max(t, lets - LIFTS));
  return { at: { ...at, y: Math.max(at.y, BALL) }, k, since };
}

function scoops(l: Lift, t: number): Held {
  const { pickup: p } = l;
  const { at, k, since } = lifted(l, t);
  // It hangs down with its tip on the floor at first. Then it comes more and more under the ball.
  const dir = unit(seen(p, 0.3, mix(-0.94, -0.72, k), mix(0.12, 0.4, k)));
  const to = seen(p, 0.9, mix(0.05, 0.55, k), 0);
  const face = unit(plus(to, dir, -dot(to, dir)));
  const middle = plus(at, face, -(BALL + HALF));
  const starts = l.takes - lasts(p);
  return { at: plus(middle, dir, -mix(0.375, 0.33, k)), dir, face, much: smooth((t - starts + 0.4) / 0.34) * (1 - smooth((since - 0.05) / 0.36)) };
}

/** And the foot on that side, which goes beside the ball, and up with it. */
export function footAt(l: Lift, t: number): Stepped | null {
  const { pickup: p } = l;
  if (p.way !== 'foot') return null;
  const { at, k, since } = lifted(l, t);
  const starts = l.takes - lasts(p);
  const much = smooth((t - starts + 0.24) / 0.2) * (1 - smooth((since - 0.02) / DOWN));
  const yaw = p.yaw + (p.left ? -1 : 1) * mix(TURNED.first, TURNED.top, k);
  const ankle = plus(at, seen({ ...p, yaw }, BESIDE.side, 0, -BESIDE.back));
  return { at: { x: ankle.x, z: ankle.z }, up: at.y - BALL, yaw, heel: 0.5 * k, much };
}
