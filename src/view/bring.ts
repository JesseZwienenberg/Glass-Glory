/**
 * How the ball gets back to whoever serves next: the one who is nearest to it picks it up, and throws it to the server or hits it there when that is far.
 * Whoever serves keeps the one that they picked up. A ball that has left the court is left where it is. Like the walk between two points this is worked
 * out from the film, so every camera sees the same. Only looks: the engine knows nothing of it.
 */
import { ballAt, place, type Film } from '../match/film.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, netHeight } from '../sim/court.ts';
import type { Spot } from '../sim/movement.ts';
import { clear } from './gate.ts';
import { LIES, caughtAt, hitsOf, lasts, rises, wayFor, type Lift, type Pickup } from './pickup.ts';
import { clamp, toScene, wrap, type P2, type P3 } from './space.ts';

/** What somebody has to do on their way to the next point. Times are in seconds of the film, or of the walk it belongs to. */
export interface Errand {
  seat: number;
  /** The film in which it was played, and the moment of that film at 0: until somebody has it, the ball is where that says. */
  film: Film;
  since: number;
  ball: P2;
  /** From when on it lies still, and they have had the time to turn to it. */
  rests: number;
  /** How they pick it up, and where they stand for it. */
  pickup: Pickup;
  stand: P2;
  /** How fast they go there, in m/s, once they are on their way: the next film doesn't change that. */
  pace?: number;
  /** Who gets it and how, or null for whoever keeps it. The server has no hand free before `soonest`. */
  gives: { to: number; how: How; soonest: number } | null;
  /** Seconds that they need to turn to the server with it. */
  turn: number;
}
type How = 'toss' | 'send';

/** The same with the moments at which everything happens. */
export interface Bring extends Errand {
  /** They are at the ball, they touch it first, their hand closes around it, and they walk on. */
  arrives: number;
  touches: number;
  takes: number;
  leaves: number;
  /** Where the hand gets it when it doesn't lie on the floor any more by then. */
  caught: P3 | null;
  flight: Flight | null;
}
/** The way through the air. */
export interface Flight {
  to: number;
  how: How;
  /** It leaves the hand, and the racket hits it, which is the same moment for one that is thrown. */
  goes: number;
  hit: number;
  /** About where that is, and when and where the server catches it. */
  from: P3;
  there: number;
  at: P3;
  /** Which way that is, from the one who gives it to the one who gets it. */
  yaw: number;
}

/** Seconds from when they are there until they touch it, and from when they have it in their hand until they go on with it: whoever has it from the racket or the foot stands up already. */
const TOUCHES = { hand: 0.12, tap: 0.08, foot: 0.18 } as const;
const RISES = { hand: 0.28, tap: -0.06, foot: 0 } as const;
/** So many seconds before it is in their hand, while it comes up, they begin to turn around already. */
export const EARLY = 0.13;
/** Seconds between that and letting it go at the least, for a throw and for a hit, how long they need to look up, and how fast they turn around, in radians per second. */
const READY = { hand: { toss: 0.55, send: 0.55 }, tap: { toss: 0.5, send: 0.34 }, foot: { toss: 0.5, send: 0.34 } } as const;
const LOOKS_UP = { hand: 0.25, tap: 0.12 - EARLY, foot: 0.12 - EARLY } as const;
const TURNS = 4.6;
/** And how many more it takes to start with that and to stop. */
const SWAYS = 0.3;
/** Seconds that a ball falls from their hand before the racket hits it. */
const FALLS = 0.28;
/** From how many metres on they take the racket for it. */
const FAR = 6.5;
/** Where the racket meets it: in front of them, and to the side of the racket. */
const MEETS = { ahead: 0.4, aside: 0.6 } as const;
/** How far in front of them somebody lets go of a ball that they throw. */
const LETS_GO = 0.5;
/** How far from the body of the server it is caught, and how high. */
const ARM = 0.42;
const CATCH = 1.12;
/** How high it leaves a hand, and a racket. */
const THROWN = 1.05;
const HIT = 0.92;
/** Seconds that the way through the air takes: at least, and more for every metre. */
const FLIES = [0.34, 0.048] as const;
const LONGEST = 1.5;
/** How far it goes over the net and over somebody who stands in between, in metres, and how close to them that counts. */
const OVER = 0.3;
const HEAD = 2;
const NEAR = 0.6;
/** Seconds that somebody waits with it for whoever stands right there, and in which steps they look. */
const WAITS = { step: 0.1, most: 0.8 } as const;
/** Metres that count for the way back in of somebody who is outside. */
const OUTSIDE = 4;

/** So near to where it stops a ball is slow enough to be picked up, in metres. */
const SLOW = 0.05;
/** Nobody waits longer than this for a ball that still bounces around, in seconds after the point. */
const PATIENCE = 3.4;

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };

/** Where the ball of a point that is over comes to rest, or null when that is not on the court, or takes too long. */
export function liesAt(film: Film): (P2 & { from: number }) | null {
  const { over } = film;
  const s = film.strokes.at(-1);
  if (!over || !s) return null;
  // A ball can bounce back onto the court from what stands around it. What it meets after the point can still change with the camera, and by then they are on their way.
  const { then } = s.path;
  if (then && s.at + then.t > over.at) return null;
  const { keys } = then ?? s.path;
  const end = keys.length - 4;
  const [x, y] = [keys[end + 1]!, keys[end + 2]!];
  if (Math.abs(x) > HALF_WIDTH || Math.abs(y) > HALF_LENGTH) return null;
  let i = end;
  while (i > 0 && Math.hypot(keys[i - 3]! - x, keys[i - 2]! - y) < SLOW && keys[i - 1]! < 0.05) i -= 4;
  const from = Math.max(over.at, s.at + keys[i]!);
  return from - over.at < PATIENCE ? { x, z: -y, from } : null;
}

/**
 * Who goes for it, or null when nobody does. `from` says where somebody is when they set off, how they are turned then, and when the server has a hand free. Nobody goes around the net for it:
 * it is picked up by one of the two on whose side it lies.
 */
export function errandOf(film: Film, from: (seat: number) => P2 & { at: number; yaw: number }): Errand | null {
  const { next, over } = film;
  const ball = next && liesAt(film);
  if (!ball) return null;
  const pair = facing(0) * -ball.z > 0 ? [2, 3] : [0, 1];
  const far = (seat: number): number => {
    const { x, y, out } = place(film, seat, over!.at + 0.6, spot);
    return Math.hypot(x - ball.x, -y - ball.z) + (out ? OUTSIDE : 0);
  };
  const seat = far(pair[0]!) <= far(pair[1]!) ? pair[0]! : pair[1]!;
  const start = from(seat);
  const way = Math.hypot(ball.x - start.x, ball.z - start.z);
  const yaw = way > 0.15 ? Math.atan2(ball.x - start.x, ball.z - start.z) : ball.z > 0 ? Math.PI : 0;
  const left = film.left[seat]!;
  const pickup = { ...wayFor(film.levels?.[seat] ?? 8, ball, [lot(ball, 1), lot(ball, 2)]), yaw, left };
  const { ahead, aside } = LIES[pickup.way];
  const side = left ? -aside : aside;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const stand = clear({ x: ball.x - side * cos - ahead * sin, z: ball.z + side * sin - ahead * cos }, false, Math.sign(ball.z));
  // Whoever has only a step to go still has to turn around for it.
  const turned = start.at + Math.abs(wrap(yaw - start.yaw)) / TURNS + SWAYS;
  const { server, places } = next;
  const gives = seat !== server && !next.change;
  const [dx, dz] = [places[server]!.x - stand.x, -places[server]!.y - stand.z];
  return {
    seat, film, since: 0, ball: { x: ball.x, z: ball.z }, rests: Math.max(ball.from, turned), pickup, stand, turn: gives ? Math.abs(wrap(Math.atan2(dx, dz) - yaw)) / TURNS : 0,
    gives: gives ? { to: server, how: Math.hypot(dx, dz) > FAR ? 'send' : 'toss', soonest: from(server).at + 0.4 } : null,
  };
}

/** A number from 0 to 1 that belongs to a ball that lies there: it looks as if it was drawn, and every camera sees the same. */
function lot({ x, z }: P2, n: number): number {
  const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/** When everything happens for somebody who gets to the ball at `arrives`. */
function times(e: Errand, arrives: number): { touches: number; takes: number; goes: number; hit: number; leaves: number } {
  const { way } = e.pickup;
  const touches = Math.max(arrives + TOUCHES[way], e.rests);
  const takes = touches + lasts(e.pickup);
  const leaves = takes + RISES[way];
  if (!e.gives) return { touches, takes, goes: Infinity, hit: Infinity, leaves };
  const { how, soonest } = e.gives;
  const falls = how === 'send' ? FALLS : 0;
  const goes = Math.max(takes + Math.max(READY[way][how], LOOKS_UP[way] + e.turn), soonest - falls);
  return { touches, takes, goes, hit: goes + falls, leaves };
}
/** When they walk on from there, and when they have nothing more to do with it. */
export const leavesAt = (e: Errand, arrives: number): number => times(e, arrives).leaves;
export const doneAt = (e: Errand, arrives: number): number => {
  const { hit, leaves } = times(e, arrives);
  return e.gives ? hit : leaves;
};

/** All of it, once it is known where everybody walks: `at` is where somebody is at a moment. */
export function bringOf(e: Errand, arrives: number, at: (seat: number, t: number) => P2): Bring {
  const { touches, takes, leaves, ...soon } = times(e, arrives);
  const bring: Bring = { ...e, arrives, touches, takes, leaves, caught: caughtAt(e.pickup, e.stand), flight: null };
  if (!e.gives) return bring;
  // Whoever has their partner right in front of them waits until they have walked on.
  for (let late = 0; late < WAITS.most; late += WAITS.step) {
    const { flight, free } = flightOf(e, soon.goes + late, soon.hit + late, at);
    if (free) return { ...bring, flight };
    bring.flight ??= flight;
  }
  return bring;
}

/** The flight when they let go of it at `goes` and it is hit at `hit`, and whether it gets there without touching anybody. */
function flightOf(e: Errand, goes: number, hit: number, at: (seat: number, t: number) => P2): { flight: Flight; free: boolean } {
  const { to, how } = e.gives!;
  /** They go on while they do it. */
  const stand = at(e.seat, hit);
  let flies: number = FLIES[0];
  let end = at(to, hit + flies);
  // The longer it is on its way, the further the server is by then.
  for (let i = 0; i < 3; i++) {
    flies = clamp(FLIES[0] + FLIES[1] * Math.hypot(end.x - stand.x, end.z - stand.z), FLIES[0], LONGEST);
    end = { ...at(to, hit + flies) };
  }
  const flight = (): Flight => {
    const [dx, dz] = [end.x - stand.x, end.z - stand.z];
    const far = Math.max(0.01, Math.hypot(dx, dz));
    const u = { x: dx / far, z: dz / far };
    const [ahead, aside] = how === 'send' ? [MEETS.ahead, e.film.left[e.seat] ? -MEETS.aside : MEETS.aside] : [LETS_GO, 0];
    // Two who stand close together don't reach past each other.
    const k = Math.min(1, far / (ahead + ARM));
    return {
      to, how, goes, hit, there: hit + flies, from: { x: stand.x + k * ahead * u.x - aside * u.z, y: how === 'send' ? HIT : THROWN, z: stand.z + k * ahead * u.z + aside * u.x },
      at: { x: end.x - k * ARM * u.x, y: CATCH, z: end.z - k * ARM * u.z }, yaw: Math.atan2(u.x, u.z),
    };
  };
  const clears = (f: Flight): boolean => {
    for (let k = 0; k < 0.96; k += 0.05) {
      const t = hit + k * flies;
      const p = through(f, f.from, t);
      if (Math.abs(p.z) < Math.abs(f.at.z - f.from.z) * 0.03 && f.at.z * f.from.z < 0 && p.y < netHeight(p.x) + OVER) return false;
      for (let seat = 0; seat < 4; seat++) {
        if (seat === e.seat || seat === to || p.y > HEAD) continue;
        const o = at(seat, t);
        if (Math.hypot(o.x - p.x, o.z - p.z) < NEAR) return false;
      }
    }
    return true;
  };
  let f = flight();
  // Higher, until it goes over everything.
  while (!clears(f) && flies < LONGEST) {
    flies += 0.08;
    end = { ...at(to, hit + flies) };
    f = flight();
  }
  return { flight: f, free: clears(f) };
}

/** Where the ball is on its way through the air, when it set off at `from`. */
export function through(f: Flight, from: P3, t: number): P3 {
  const long = f.there - f.hit;
  const k = clamp((t - f.hit) / long, 0, 1);
  return { x: from.x + (f.at.x - from.x) * k, y: from.y + (f.at.y - from.y) * k + 4.905 * long * long * k * (1 - k), z: from.z + (f.at.z - from.z) * k };
}

/** Where it is as long as nobody has it in their hand. */
export const lies = (b: Bring, t: number): P3 => {
  const lift = t > b.touches && liftOf(b);
  return lift ? rises(lift, t) : onFloor(b, t);
};
const onFloor = (b: Bring, t: number): P3 => {
  const [, x, y, z] = ballAt(b.film, t + b.since);
  return toScene(x, y, z);
};
/** How racket and foot take it up, or null for somebody who does it by hand. */
export const liftOf = (b: Bring): Lift | null => b.caught && { pickup: b.pickup, ball: onFloor(b, b.touches), caught: b.caught, takes: b.takes };
/** The moments at which a racket hits it where it lies. */
export const knocks = (b: Bring): number[] => {
  const lift = liftOf(b);
  return lift ? hitsOf(lift) : [];
};

/** Where it is on its way from the hand that let it fall at `from` to the racket. */
export function falls(f: Flight, from: P3, t: number): P3 {
  const long = f.hit - f.goes;
  const k = clamp((t - f.goes) / long, 0, 1);
  return { x: from.x + (f.from.x - from.x) * k, y: from.y + (f.from.y - from.y) * k + 4.905 * long * long * k * (1 - k), z: from.z + (f.from.z - from.z) * k };
}

/** The same on another clock. */
export const shifted = (b: Bring, by: number): Bring => ({
  ...b, since: b.since - by, rests: b.rests + by, gives: b.gives && { ...b.gives, soonest: b.gives.soonest + by }, arrives: b.arrives + by, touches: b.touches + by, takes: b.takes + by, leaves: b.leaves + by,
  flight: b.flight && { ...b.flight, goes: b.flight.goes + by, hit: b.flight.hit + by, there: b.flight.there + by },
});

/** From when on the server has it, or whoever keeps it. */
export const hasIt = (b: Bring): number => b.flight?.there ?? b.takes;
