/**
 * How good players come down from a full smash: on the foot on the side of the free hand, while the other leg swings out to its own side, nearly straight and up to the height of the hips. It comes down
 * again half a second after the hit, and they go on from there. Measured in four smashes on television, which all went the same way. The stroke itself stays as it is: this is only about the legs, and the
 * hips that tilt for it.
 */
import type { Dancing } from './feet.ts';
import { clamp, mix, smooth, type P2 } from './space.ts';

/** Seconds from the hit at which the foot on the side of the free hand is down, and at which the other one is. From and until when the leg does this, and when all of it is over. */
const LANDS = { one: 0.13, other: 0.56, takes: 0.05 } as const;
const LEG = { from: -0.07, has: 0.09, lets: 0.31, to: 0.54, over: 0.51, flat: 0.44 } as const;
/** How far the leg is out at those moments, for the highest one: in radians from straight down. */
const SWINGS = [[-0.07, 0.3], [0, 0.55], [0.13, 1.25], [0.24, 1.5], [0.34, 1.28], [0.46, 0.65], [0.56, 0.3]] as const;
/** How much of that is behind them, and not only to the side. How straight the leg is, and how far the toes point away. */
const WAY = { behind: 0.34, straight: 0.955, points: 0.55 } as const;
/** How far the hips and the chest tilt for a leg that is level. */
const TILTS = { hips: 0.42, chest: 0.2 } as const;
/** Metres per second from which on a ball is hit hard enough for it, and for the highest ones. How often they just come down, and how high the lowest one is that can be seen. */
const HARD = [21, 33] as const;
const PLAIN = 0.25;
const LEAST = 0.55;
/** Metres that they go in the time until both feet are down. Whoever goes further than that runs on right away. */
const RUNS_ON = [0.75, 1.05] as const;

/** From 0 to 1: how high the leg goes for a ball that leaves this fast. `luck` is any number from 0 to 1 that stays the same for this stroke. */
export const swingsOut = (speed: number, skill: number, luck: number): number =>
  luck < PLAIN ? 0 : smooth((speed - HARD[0]) / (HARD[1] - HARD[0])) * smooth(skill / 0.7) * mix(LEAST, 1, (luck - PLAIN) / (1 - PLAIN));
/** How much of that is left for somebody who goes so far until they have landed. */
export const staysFor = (far: number): number => 1 - smooth((far - RUNS_ON[0]) / (RUNS_ON[1] - RUNS_ON[0]));
/** Seconds after the hit until which somebody is busy with it. */
export const LANDED = LANDS.other;

/** Metres that a foot on its way down stays further from the floor, for a leg that was not so high. */
const CLEARS = 0.05;
/** The same for one that leaves it, and in how many seconds. */
const LEAVES = { over: 0.08, until: 0.28 } as const;
/** How much of `SWINGS` the leg goes out. */
const angleFor = (much: number): number => mix(0.35, 1, much);
/** Metres from the middle to a hip, and how long a leg is, for somebody of 1.8 m. */
const HIP = 0.09;
const LONG = 0.83;

export interface Out {
  /** From 0 to 1: how much the leg does this, and how far the hips and the chest tilt to the side of the free hand. */
  much: number; hips: number; chest: number;
  /** The same as `much` for where it is, and for how high: that foot first leaves the floor. From `goesDown` on it is on its way to its place. */
  goes: number; lifts: number;
  /** Metres that it goes over the floor before it is high. */
  over: number;
  /** Which way the leg goes from the hip: to the side of the free hand, up and ahead, and how much of its length that is. */
  way: readonly [number, number, number]; long: number; points: number;
}
/** A foot that is still next to the other one, or across it, has further to go than one that is on its way: from how many metres on that counts, when all of it does, and how many seconds longer it then takes. Without that it goes faster than a leg can. */
const FURTHER = { from: 0.92, all: 1.15, longer: 0.08 } as const;
/** Where the foot of a leg that is out is from the hips, for somebody of 1.8 m: to the side of the free hand, up and ahead. */
const AWAY = [-0.8, 0.75, -0.27] as const;
/** That time for a foot that is here 0.05 s after the hit, from the hips. */
export const longerFor = (foot: { x: number; z: number; up: number }): number =>
  FURTHER.longer * smooth((Math.hypot(foot.x - AWAY[0], foot.up - AWAY[1], foot.z - AWAY[2]) - FURTHER.from) / (FURTHER.all - FURTHER.from));
/** The leg `u` seconds after the hit, or nothing when there is nothing to see of it. `much` is how high it goes, and `longer` how many seconds later it gets there. */
export function legOut(much: number, u: number, longer = 0): Out | null {
  if (much <= 0 || u <= LEG.from || u >= LANDS.other) return null;
  let i = 0;
  while (i < SWINGS.length - 2 && SWINGS[i + 1]![0] <= u) i++;
  const slope = (k: number): number => (k <= 0 || k >= SWINGS.length - 1 ? 0 : (SWINGS[k + 1]![1] - SWINGS[k - 1]![1]) / (SWINGS[k + 1]![0] - SWINGS[k - 1]![0]));
  const [[a, p], [b, q]] = [SWINGS[i]!, SWINGS[i + 1]!];
  const k = clamp((u - a) / (b - a), 0, 1);
  const [k2, k3] = [k * k, k * k * k];
  const angle = angleFor(much) * ((2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * (b - a) * slope(i) + (3 * k2 - 2 * k3) * q + (k3 - k2) * (b - a) * slope(i + 1));
  const shows = smooth((u - LEG.from) / (LEG.has - LEG.from)) * (1 - smooth((u - LEG.lets) / (LEG.to - LEG.lets)));
  const tilts = shows * smooth(u / 0.16) * Math.sin(angle);
  const all = smooth(much / 0.3);
  return {
    over: LEAVES.over * all * Math.sin(Math.PI * clamp((u - LEG.from) / LEAVES.until, 0, 1)),
    much: shows * all, goes: smooth((u - LEG.from - 0.05) / (LEG.has - LEG.from + longer)) * all, lifts: smooth((u - LEG.from) / (LEG.has - LEG.from)) * all, hips: TILTS.hips * tilts, chest: TILTS.chest * tilts,
    way: [-Math.sin(angle) * Math.cos(WAY.behind), -Math.cos(angle), -Math.sin(angle) * Math.sin(WAY.behind)], long: WAY.straight, points: WAY.points * smooth((u - 0.02) / 0.14) * (1 - smooth((u - LEG.lets) / (LEG.flat - LEG.lets))),
  };
}

/** Where a foot is, and how fast it goes. */
export interface Flying { u: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** From which moment on that foot is on its way down. */
export const goesDown = (u: number): boolean => u > LEG.lets;
/** Where it is then, from where it was at that moment to its place on the floor. It is above that place just before it is down, so it doesn't slide. */
export function wayDown(f: Flying, to: { x: number; y: number; z: number }, u: number): { x: number; y: number; z: number } {
  const along = (from: number, v: number, end: number, last: number, until: number): number => {
    const [T, k] = [until - f.u, clamp((u - f.u) / (until - f.u), 0, 1)];
    const [k2, k3] = [k * k, k * k * k];
    return (2 * k3 - 3 * k2 + 1) * from + (k3 - 2 * k2 + k) * T * v + (3 * k2 - 2 * k3) * end + (k3 - k2) * T * last;
  };
  return { x: along(f.x, f.vx, to.x, 0, LEG.over), y: along(f.y, f.vy, to.y, -1.3, LANDS.other) + CLEARS * Math.sin(Math.PI * clamp((u - f.u) / (LANDS.other - f.u), 0, 1)), z: along(f.z, f.vz, to.z, 0, LEG.over) };
}

/** Where the feet go meanwhile, the one on the side of the free hand first. `place` is where the other one comes down, if that is decided. `body` is where the body is so many seconds from now, `free` the way to the side of the free hand, and `yaw` how they are turned. */
export function landSteps(much: number, place: P2 | null, u: number, s: number, yaw: number, free: P2, body: (u: number) => P2): [Dancing, Dancing] | null {
  if (u < LANDS.takes || u > LANDS.other) return null;
  const [mid, last] = [body(0.27 - u), body(LANDS.other - u)];
  const at = (b: P2, side: number, back: number): P2 => ({ x: b.x + (free.x * side - Math.sin(yaw) * back) * s, z: b.z + (free.z * side - Math.cos(yaw) * back) * s });
  // The one that swings comes down where the leg is by then, still a little out.
  const wide = LONG * Math.sin(SWINGS.at(-1)![1] * angleFor(much));
  const [one, other] = [at(mid, 0.06, 0), place ?? at(last, -HIP - wide * Math.cos(WAY.behind), wide * Math.sin(WAY.behind))];
  const down = u >= LANDS.one;
  return [
    { ...one, yaw, up: 0, lift: 0, k: down ? -1 : clamp(u / LANDS.one, 0, 0.99), left: down ? Infinity : LANDS.one - u, down: () => one },
    { ...other, yaw, up: 0.11 * s, lift: 0.3 * (1 - smooth((u - 0.4) / 0.1)), k: clamp(u / LANDS.other, 0, 0.99), left: LANDS.other - u, down: () => other },
  ];
}
