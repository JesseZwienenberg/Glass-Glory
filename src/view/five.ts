/**
 * What the pair that wins a point does afterwards: they walk to each other and give each other a high five, with the
 * hand that holds no racket. All of it follows from the film, so every camera and every replay sees the same one.
 */
import { place, type Film } from '../match/film.ts';
import { facing } from '../sim/court.ts';
import type { Spot } from '../sim/movement.ts';
import { doorstep } from './gate.ts';
import { baseYaw, clamp, mix, smooth, wrap, type P2 } from './space.ts';

/** Where a body stops, and how far it has to turn from the net to face the other one. */
export interface Stop { x: number; z: number; turn: number }
export interface Meeting {
  /** Where the hands meet. */
  hands: P2;
  /** The one with the lower seat first. */
  pair: readonly [Stop, Stop];
}
export interface Five extends Meeting {
  /** Film time at which they start to walk, and at which their hands meet. */
  from: number;
  at: number;
}

/** Seconds in which everybody sees that the point is over. */
const SEES = 0.2;
/** How fast they walk on average, in m/s, and the shortest and longest that may take. */
const WALK = 2.4;
const TIME = [0.5, 1.8] as const;
/** The same for somebody who has to come back into the court first: they jog. */
const LONGEST = 3.2;
/** Metres from the hands to the middle of each body, and how far that stands aside so that the arm goes straight ahead. */
const ARM = 0.46;
const ASIDE = 0.15;

/** Halfway between two partners, who stand at `a` and `b`. `first` is the lower seat of the two. */
export function meet(first: number, a: P2, b: P2, left: readonly boolean[]): Meeting {
  // Rather next to each other than one behind the other: then every camera sees both.
  const dx = b.x - a.x || 0.01;
  const dz = (b.z - a.z) * 0.4;
  const long = Math.hypot(dx, dz);
  const [ux, uz] = [dx / long, dz / long];
  const hands = { x: clamp((a.x + b.x) / 2, -3.6, 3.6), z: Math.sign(a.z + b.z) * clamp(Math.abs(a.z + b.z) / 2, 1.2, 8.6) };
  const stop = (seat: number, to: 1 | -1): Stop => {
    // Which side their free hand is on.
    const free = left[seat] ? -to : to;
    return {
      x: hands.x - to * ux * ARM - free * uz * ASIDE,
      z: hands.z - to * uz * ARM + free * ux * ASIDE,
      turn: wrap(Math.atan2(to * ux, to * uz) - baseYaw(seat)),
    };
  };
  return { hands, pair: [stop(first, 1), stop(first + 1, -1)] };
}

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
const known = new WeakMap<object, Five>();

/** The high five of a film that is over. */
export function fiveOf(film: Film): Five | null {
  const { over } = film;
  if (!over) return null;
  const had = known.get(over);
  if (had) return had;
  const from = over.at + SEES;
  // By then they have run out.
  const stand = (seat: number): P2 & { out: boolean } => {
    place(film, seat, over.at + 0.6, spot);
    return { x: spot.x, z: -spot.y, out: spot.out ?? false };
  };
  const first = over.winner * 2;
  const [a, b] = [stand(first), stand(first + 1)];
  // Whoever is outside the court is met near the gate.
  const near = (p: P2 & { out: boolean }): P2 => (p.out ? doorstep(Math.sign(p.x), facing(over.winner)) : p);
  const long = (a: P2, b: P2): number => Math.hypot(b.x - a.x, b.z - a.z);
  const { hands, pair } = meet(first, near(a), near(b), film.left);
  const far = Math.max(...[a, b].map((p, i) => long(p, near(p)) + long(near(p), pair[i as 0 | 1])));
  const five = { from, at: from + clamp(far / WALK + 0.25, TIME[0], a.out || b.out ? LONGEST : TIME[1]), hands, pair };
  known.set(over, five);
  return five;
}

/** How much of the way they have walked, from 0 to 1: they start and stop gently. */
export function walked(from: number, at: number, t: number): number {
  // They stand still a moment before the hands meet.
  const k = clamp((t - from) / (at - 0.06 - from), 0, 1);
  return mix(k, smooth(k), 0.7);
}
