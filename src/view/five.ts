/**
 * What the pair that wins a point does afterwards: they walk to each other and give each other a high five, with the
 * hand that holds no racket. All of it follows from the film, so every camera and every replay sees the same one.
 */
import { luckyOf, place, standsAgain, type Film } from '../match/film.ts';
import { facing, teamOf } from '../sim/court.ts';
import type { Spot } from '../sim/movement.ts';
import { doorstep } from './gate.ts';
import { chanceOf } from './manner.ts';
import { baseYaw, clamp, mix, smooth, wrap, type P2 } from './space.ts';

/** Where a body stops, how far it has to turn from the net to face the other one, and which way in the scene that is. */
export interface Stop { x: number; z: number; turn: number; to: P2 }
export interface Meeting {
  /** Where the hands meet. */
  hands: P2;
  /** The one with the lower seat first. */
  pair: readonly [Stop, Stop];
}
export interface Five extends Meeting {
  /** Film time from which they know that they have won it, at which they start to walk, and at which their hands meet. */
  glad: number;
  from: number;
  at: number;
  /** How far above their shoulders the hands meet, in metres, and who has the hand up first. */
  rise: number;
  first: number;
  /** From 0 to 1 and seat by seat: how much of a fist they make, because they knew it long before the ball was dead (`src/match/obvious.ts`). */
  fists: readonly [number, number];
  /** Who says sorry to the other pair first, because the tape of the net won it for them, and from when until when. Nobody makes a fist then. */
  sorry: Sorry | null;
}
export interface Sorry { seat: number; from: number; to: number }

/** Seconds in which everybody sees that the point is over. */
const SEES = 0.2;
/** When they know it early their hands still don't meet before the ball is dead, and not this soon after it, or nobody would see it. */
const MEETS = 0.4;
/** Whoever has a lot of time stands still for a moment first, and doesn't walk slower than this, in m/s. */
const SLOWEST = 1.3;
/** How much of a fist whoever hit the last ball makes, and their partner, or both when the others hit it out. */
const FISTS = { hitter: 1, mate: 0.75, given: 0.65 } as const;
/** Seconds that they need for one before the hand goes up for the high five: with less than the first nobody makes one, and from the second on it is a whole one. */
const TIME_FOR = [0.3, 0.65] as const;
/** How fast they walk on average, in m/s, and the shortest and longest that may take. */
const WALK = 2.4;
const TIME = [0.5, 1.8] as const;
/** The same for somebody who has to come back into the court first: they jog. */
const LONGEST = 3.2;
/** Metres from the hands to the middle of each body when both have stopped, and how far that stands aside so that the arm goes straight ahead. */
const ARM = 0.44;
const ASIDE = 0.15;
/** They still walk when their hands meet, as people do: how many metres they go on after that, and in how many seconds they stand. */
const ON = { far: 0.05, takes: 0.22 } as const;
/**
 * How far above the shoulders the hands meet. After a ball that they won themselves that is in front of the face, and after a gift of the others it is the short slap at the
 * height of the chest that professionals give each other after nearly every point. Also how much one differs from the next, the least for a left and a right hand, and how far the shoulders
 * of the tall one of the two count, from 0 to 1.
 */
export const RISE = { won: 0.13, given: -0.05, early: 0.04, differs: 0.03, mixed: 0.07, tall: 0.4 } as const;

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
      to: { x: to * ux, z: to * uz },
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
  const knows = over.early ?? over.at;
  const glad = knows + SEES;
  // By then they have run out.
  const stand = (seat: number): P2 & { out: boolean } => {
    place(film, seat, knows + 0.6, spot);
    return { x: spot.x, z: -spot.y, out: spot.out ?? false };
  };
  const first = over.winner * 2;
  const [a, b] = [stand(first), stand(first + 1)];
  // Whoever is outside the court is met near the gate.
  const near = (p: P2 & { out: boolean }): P2 => (p.out ? doorstep(Math.sign(p.x), facing(over.winner)) : p);
  const long = (a: P2, b: P2): number => Math.hypot(b.x - a.x, b.z - a.z);
  const { hands, pair } = meet(first, near(a), near(b), film.left);
  const far = Math.max(...[a, b].map((p, i) => long(p, near(p)) + long(near(p), pair[i as 0 | 1])));
  const takes = clamp(far / WALK + 0.25, TIME[0], a.out || b.out ? LONGEST : TIME[1]);
  // They take their time for a fist, but the high five never comes later than when they had waited for the ball to be dead.
  // And whoever won it with a dive has to get up before that.
  const up = Math.max(standsAgain(film, first), standsAgain(film, first + 1));
  const lucky = luckyOf(film);
  const sorry = lucky === null ? null : { seat: lucky, from: Math.max(glad, standsAgain(film, lucky)), to: Math.max(glad, standsAgain(film, lucky)) + SORRY.lasts };
  // First things first: they only walk to each other when those hands come down.
  const since = sorry ? sorry.to - SORRY.down : 0;
  const at = Math.max(since + Math.max(takes, RAISES + SORRY.down), up + takes, over.early === undefined ? glad + takes : Math.min(Math.max(glad + takes, over.at + MEETS, glad + TIME_FOR[1] + RAISES), over.at + SEES + takes));
  const { hitter } = film.strokes.at(-1)!;
  const much = over.early === undefined || sorry ? 0 : smooth((at - RAISES - glad - TIME_FOR[0]) / (TIME_FOR[1] - TIME_FOR[0]));
  const fist = (seat: number): number => much * (teamOf(hitter) !== over.winner ? FISTS.given : seat === hitter ? FISTS.hitter : FISTS.mate);
  const mine = teamOf(hitter) === over.winner;
  const chance = chanceOf('five', Math.round(over.at * 1000), hitter);
  // After a lucky one it is the short slap as well.
  const rise = (mine && !sorry ? RISE.won : RISE.given) + (over.early === undefined || sorry ? 0 : RISE.early) + RISE.differs * (2 * chance - 1);
  const five = { rise, first: mine ? hitter : first + (chance < 0.5 ? 0 : 1), glad, from: Math.max(glad, up, since, at - Math.max(takes, far / SLOWEST)), at, fists: [fist(first), fist(first + 1)] as const, sorry, hands, pair };
  known.set(over, five);
  return five;
}

/** Seconds before the hands meet in which one goes up for it. */
export const RAISES = 0.6;
/** How much later the other one is with that. */
const FOLLOWS = 0.1;

/** What a hand does for a high five, all from 0 to 1. */
export interface Clap {
  /** How much the arm is busy with it, and how much the shoulders and the back go along. */
  much: number; strike: number;
  /** How far the hand is on its way from in front of the own shoulder to the other hand, and back from there. */
  meets: number;
  /** How far it is pulled back before that, and how far it has fallen afterwards. */
  back: number; falls: number;
  /** A small nod, when it is done. */
  nod: number;
  /** How far the racket is out of the way, in the other hand: as long as the hand is busy, and until they have turned away from each other. */
  away: number;
}

/**
 * A high five, `u` seconds after the hands met. Measured from professionals after a point: the hand is there half a second early and waits, the elbow stays low, the slap itself
 * is over in less than a tenth of a second, and a quarter of a second later the arm hangs again. `first`: this is the one who holds up a hand, and the other one slaps it.
 */
export function clapAt(u: number, first: boolean): Clap {
  const up = u + RAISES - (first ? 0 : FOLLOWS);
  const goes = clamp((u + SLAP.swings) / SLAP.swings, 0, 1);
  const raised = smooth(up / SLAP.up);
  return {
    much: raised * (1 - smooth((u - SLAP.lasts) / SLAP.hangs)),
    away: raised * (1 - smooth((u - SLAP.turns) / 0.3)),
    // Faster and faster, until the other hand stops it.
    meets: u < SLAP.lasts ? goes ** 1.7 : 1 - smooth((u - SLAP.lasts) / SLAP.leaves),
    back: (first ? 0.55 : 1) * smooth((u + SLAP.swings + 0.16) / 0.15),
    strike: smooth((u + 0.17) / 0.19) * (1 - smooth((u - 0.06) / 0.42)),
    falls: smooth((u - SLAP.lasts) / 0.22),
    nod: smooth((u - 0.06) / 0.16) * (1 - smooth((u - 0.26) / 0.35)),
  };
}
/** Seconds: a hand goes up, swings to the other one, stays there, comes off it, and falls until it hangs. And after so many they turn away from each other. */
const SLAP = { up: 0.34, swings: 0.14, lasts: 0.04, leaves: 0.11, hangs: 0.38, turns: 0.5 } as const;

/** How far somebody is `u` seconds after they knew it with their fist: how much of it is there, and how far the arm has been pulled down, both from 0 to 1. */
export function fistAt(u: number): { much: number; pull: number } {
  return { much: smooth(u / FIST.up) * (1 - smooth((u - FIST.holds) / FIST.down)), pull: smooth((u - FIST.up) / FIST.pulls) - 0.45 * smooth((u - 0.52) / 0.12) + 0.45 * smooth((u - 0.64) / 0.14) };
}
/** Seconds: the fist goes up, is pulled down twice, stays there until then, and goes away. */
const FIST = { up: 0.24, pulls: 0.17, holds: 0.9, down: 0.35 } as const;

/**
 * Saying sorry after a point that the tape of the net won (Jesse, 1 January: "I want the player that wins the point to put his hands up as a way to say sorry"): both hands go up with an
 * open palm to the other pair, stay there for a moment, with a small nod, and come down again. All from 0 to 1, `u` seconds after it began.
 */
export function sorryAt(u: number): { much: number; nod: number } {
  return { much: smooth(u / SORRY.up) * (1 - smooth((u - SORRY.lasts + SORRY.down) / SORRY.down)), nod: smooth((u - 0.3) / 0.22) * (1 - smooth((u - 0.6) / 0.35)) };
}
/** Seconds: how long the hands need to go up and to come down, and how long all of it takes. */
const SORRY = { up: 0.34, down: 0.36, lasts: 1.35 } as const;

/** Where somebody is on the way to a high five who would be at `p` without it: they start gently, and walk on a little when the hands have met. */
export function walked({ from, at }: Pick<Five, 'from' | 'at'>, stop: Stop, t: number, p: P2): P2 {
  const k = clamp((t - from) / (at - from), 0, 1);
  const u = t - at;
  const pace = (2 * ON.far) / ON.takes;
  // What is left of the last steps. Further back it doesn't grow any more, because there the way itself counts.
  const left = u < 0 ? ON.far + pace * 0.35 * (1 - Math.exp(u / 0.35)) : ON.far * (1 - Math.min(1, u / ON.takes)) ** 2;
  const goes = mix(k, smooth(k), 0.7 + 0.3 * k);
  return { x: mix(p.x, stop.x - left * stop.to.x, goes), z: mix(p.z, stop.z - left * stop.to.z, goes) };
}
