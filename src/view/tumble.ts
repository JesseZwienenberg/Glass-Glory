/**
 * What it looks like when somebody goes down after a low ball that they only just got at full stretch (`falls.ts` says who does). The stroke is that of `lunge.ts`; from a moment after the hit on this takes over.
 * Either they sit down behind the foot in front, roll back with both feet in the air and the free hand on the floor behind them, and come back over their feet. Or the knee at the back and the free hand go to the
 * floor, with the racket up, and they push themselves up from there. Or they go on over that knee onto their hip, and come up over the free hand (Jesse's video of the best points of 2026, 4:06). Half a second later than somebody who stays on their feet they are ready again. Measured in three points on television.
 * Everything is seen from a place on the floor, along the way they face: `x` to the side of the free hand, `y` up, `z` ahead, in metres for somebody of 1.8 m. Angles in radians.
 */
import type { Fall } from '../match/falls.ts';
import { along, type Ankle, type Frame, type Plunging } from './dive.ts';
import type { Dancing, Place } from './feet.ts';
import { clamp, mix, smooth, type P2, type P3 } from './space.ts';

export interface Tumble {
  how: Fall;
  /** Which way they face on the floor, and where that is in the scene: as long as 1, and where the hips are above at the hit. */
  way: P2; from: P2;
  /** How far the net is from there to the side of the free hand, in radians. */
  net: number;
}
/** How long a stroke like this is remembered, and until when they have no eyes for anything else. */
export const TUMBLE_LASTS = 1.9;
/** Seconds from the hit at which it begins, has all of them, lets go of them, and is over. */
const MUCH = { sits: [0.03, 0.26, 1.32, 1.72], hand: [0.04, 0.3, 1.18, 1.6], side: [0.04, 0.3, 1.32, 1.72] } as const;
/** The same for the legs of somebody who sits, the one that was behind a little later: their feet are in the air until `lands`. */
const LEGS = { from: 0.05, all: 0.27, other: 0.46, lands: 0.87, to: 0.99 } as const;
/** Until when both feet stay where they are after that. */
const HOLDS = { sits: 1.34, hand: 1.04, side: 1.34 } as const;
/** Metres that the foot of the knee on the floor is behind the hips at the least. */
const BEHIND = 0.25;
/** Seconds from which to which they turn back along with the body, and the hips go to where the engine has them. */
const BACK = { sits: [1.15, 1.6], hand: [0.95, 1.5], side: [1.1, 1.6] } as const;
/** How far behind the hips at the hit they sit down. */
const SITS = 0.2;

/** `u`, hips up and ahead, how far the hips and the chest lean over, twist of both, tilt, nod, hand with the racket (3), racket (3), free hand (3), then for both legs the ankle (3), how far its heel is up, how high the knee points and how far out: the one on the side of the free hand first. */
const ON_SEAT: readonly Frame[] = [
  [0, 0.46, 0.2, 0.15, 0.4, 0, 0, 0, 0.1, -0.6, 0.6, 0.35, -0.5, 0.7, 0.4, 0.55, 0.6, -0.15, 0.4, 0.12, 0.1, 0, 1, 0.3, -0.4, 0.12, 0.3, 0, 1, 0.3],
  [0.13, 0.29, 0.1, -0.2, 0.1, 0, 0, 0, 0.1, -0.5, 0.76, 0.32, -0.4, 0.85, 0.3, 0.48, 0.25, -0.28, 0.28, 0.16, 0.4, -0.1, 1, 0.35, -0.3, 0.16, 0.48, -0.1, 1, 0.3],
  [0.25, 0.135, 0, -0.55, -0.28, 0, 0, 0, 0.05, -0.46, 0.72, 0.24, -0.3, 0.92, 0.15, 0.44, 0.05, -0.4, 0.19, 0.28, 0.6, -0.25, 1.1, 0.28, -0.22, 0.25, 0.64, -0.25, 1.1, 0.28],
  [0.42, 0.12, -0.03, -0.95, -0.68, 0, 0.05, 0, -0.1, -0.44, 0.62, 0.08, -0.25, 0.95, 0.1, 0.44, 0.045, -0.42, 0.15, 0.53, 0.7, -0.45, 1.2, 0.22, -0.2, 0.47, 0.74, -0.45, 1.2, 0.22],
  [0.57, 0.12, -0.03, -0.93, -0.64, 0, 0.05, 0, -0.08, -0.44, 0.62, 0.12, -0.25, 0.95, 0.15, 0.44, 0.045, -0.42, 0.15, 0.5, 0.7, -0.45, 1.2, 0.22, -0.2, 0.52, 0.72, -0.45, 1.2, 0.22],
  [0.74, 0.125, 0, -0.55, -0.2, 0, 0, 0, 0.08, -0.43, 0.64, 0.32, -0.25, 0.9, 0.3, 0.43, 0.05, -0.36, 0.16, 0.25, 0.6, -0.2, 1.2, 0.28, -0.2, 0.28, 0.62, -0.2, 1.2, 0.28],
  [0.82, 0.14, 0.03, -0.3, 0.1, 0, 0, 0, 0.16, -0.42, 0.65, 0.43, -0.25, 0.87, 0.36, 0.43, 0.07, -0.26, 0.17, 0.14, 0.475, -0.08, 1.2, 0.3, -0.2, 0.15, 0.495, -0.08, 1.2, 0.3],
  [0.87, 0.16, 0.05, -0.1, 0.3, 0, 0, 0, 0.22, -0.42, 0.66, 0.5, -0.25, 0.85, 0.4, 0.43, 0.12, -0.12, 0.17, 0.09, 0.46, 0, 1.2, 0.3, -0.2, 0.09, 0.48, 0, 1.2, 0.3],
  [1, 0.27, 0.17, 0.3, 0.72, 0, 0, 0.05, 0.3, -0.4, 0.68, 0.62, -0.25, 0.85, 0.4, 0.4, 0.07, 0.28, 0.17, 0.09, 0.46, 0, 1.1, 0.35, -0.2, 0.09, 0.48, 0, 1.1, 0.35],
  [1.14, 0.41, 0.28, 0.42, 0.84, 0, 0, 0.05, 0.3, -0.38, 0.74, 0.66, -0.25, 0.85, 0.4, 0.38, 0.06, 0.5, 0.17, 0.09, 0.46, 0, 0.9, 0.35, -0.2, 0.09, 0.48, 0, 0.9, 0.35],
  [1.3, 0.59, 0.33, 0.38, 0.66, 0, 0, 0.02, 0.2, -0.36, 0.86, 0.62, -0.22, 0.85, 0.42, 0.34, 0.42, 0.54, 0.17, 0.09, 0.46, 0, 0.6, 0.3, -0.2, 0.09, 0.48, 0, 0.6, 0.3],
  [1.48, 0.76, 0.34, 0.22, 0.4, 0, 0, 0, 0.1, -0.32, 0.98, 0.52, -0.2, 0.85, 0.45, 0.3, 0.86, 0.44, 0.17, 0.09, 0.46, 0, 0.4, 0.3, -0.2, 0.09, 0.48, 0, 0.4, 0.3],
  [1.72, 0.86, 0.34, 0.1, 0.24, 0, 0, 0, 0.05, -0.3, 1.05, 0.4, -0.2, 0.85, 0.45, 0.28, 1, 0.34, 0.17, 0.09, 0.46, 0, 0.3, 0.3, -0.2, 0.09, 0.48, 0, 0.3, 0.3],
];
/** The same for a knee and a hand, where the feet stay as they are. */
const ON_KNEE: readonly Frame[] = [
  [0, 0.5, 0, 0.32, 0.62, 0, 0, 0, 0.15, -0.3, 0.7, 0.6, -0.3, 0.7, 0.6, 0.5, 0.6, -0.3],
  [0.15, 0.42, 0.06, 0.45, 0.82, 0, 0, 0.1, 0.2, -0.34, 0.86, 0.56, -0.3, 0.85, 0.35, 0.4, 0.32, 0.25],
  [0.28, 0.35, 0.1, 0.55, 1, 0, 0, 0.2, 0.25, -0.36, 0.92, 0.46, -0.3, 0.88, 0.25, 0.3, 0.045, 0.44],
  [0.55, 0.34, 0.12, 0.55, 1, 0, 0, 0.2, 0.2, -0.38, 0.94, 0.38, -0.3, 0.88, 0.25, 0.3, 0.045, 0.44],
  [0.78, 0.37, 0.13, 0.52, 0.95, 0, 0, 0.16, 0.15, -0.38, 0.9, 0.42, -0.28, 0.88, 0.3, 0.3, 0.045, 0.44],
  [0.94, 0.49, 0.17, 0.5, 0.9, 0, 0, 0.1, 0.15, -0.36, 0.88, 0.5, -0.25, 0.86, 0.38, 0.3, 0.07, 0.46],
  [1.08, 0.64, 0.2, 0.42, 0.72, 0, 0, 0.04, 0.12, -0.34, 0.92, 0.5, -0.22, 0.85, 0.42, 0.31, 0.4, 0.46],
  [1.27, 0.78, 0.2, 0.26, 0.44, 0, 0, 0, 0.1, -0.32, 1, 0.45, -0.2, 0.85, 0.45, 0.3, 0.86, 0.4],
  [1.6, 0.86, 0.2, 0.1, 0.24, 0, 0, 0, 0.05, -0.3, 1.05, 0.38, -0.2, 0.85, 0.45, 0.28, 1, 0.34],
];
/** And for somebody who slides over the knee at the back onto that hip: measured from somebody on television who did so after a last backhand. The last number is how far the hips are to the side of the free hand. */
const ON_SIDE: readonly Frame[] = [
  [0, 0.5, 0, 0.3, 0.62, 0, 0, 0, 0.15, -0.3, 0.7, 0.6, -0.3, 0.7, 0.6, 0.5, 0.6, -0.3, 0.05, 0.12, -0.5, 0.6, -0.3, 0.3, -0.17, 0.09, 0.42, 0, 1, 0.3, 0],
  [0.17, 0.4, 0.08, 0.42, 0.8, 0.05, 0.1, 0.1, 0.2, -0.32, 0.78, 0.6, -0.3, 0.8, 0.45, 0.42, 0.3, 0.25, -0.02, 0.1, -0.42, 0.9, -1.1, -0.2, -0.17, 0.09, 0.4, 0, 1, 0.3, 0.04],
  [0.32, 0.27, 0.05, 0.35, 0.65, 0.12, 0.28, 0.2, 0.2, -0.28, 0.66, 0.55, -0.3, 0.85, 0.35, 0.5, 0.045, 0.2, -0.12, 0.1, -0.36, 1.2, -0.45, -1, -0.22, 0.09, 0.3, 0.05, 0.9, -0.05, 0.13],
  [0.47, 0.15, 0, 0.1, 0.38, 0.25, 0.45, 0.3, 0.12, -0.18, 0.58, 0.42, -0.3, 0.88, 0.25, 0.57, 0.045, 0.08, -0.2, 0.1, -0.28, 1.2, 0.2, -1.3, -0.28, 0.09, 0.14, 0.2, 0.8, 0.5, 0.23],
  [0.62, 0.125, -0.03, -0.05, 0.28, 0.35, 0.6, 0.3, 0.1, -0.12, 0.56, 0.36, -0.3, 0.88, 0.25, 0.6, 0.045, 0.05, -0.22, 0.1, -0.22, 1.2, 0.3, -1.3, -0.3, 0.09, 0.1, 0.2, 0.8, 0.6, 0.26],
  [0.76, 0.14, -0.02, 0.02, 0.4, 0.3, 0.55, 0.26, 0.1, -0.12, 0.58, 0.4, -0.3, 0.88, 0.25, 0.6, 0.045, 0.06, -0.18, 0.1, -0.22, 1.1, 0.4, -1, -0.3, 0.09, 0.1, 0.15, 0.85, 0.5, 0.25],
  [0.87, 0.21, 0.02, 0.22, 0.62, 0.2, 0.4, 0.22, 0.1, -0.16, 0.62, 0.48, -0.28, 0.88, 0.3, 0.59, 0.045, 0.1, -0.06, 0.1, -0.22, 0.8, 0.6, -0.3, -0.3, 0.09, 0.12, 0.05, 1, 0.35, 0.21],
  [1, 0.34, 0.07, 0.38, 0.8, 0.1, 0.25, 0.16, 0.12, -0.24, 0.72, 0.56, -0.25, 0.88, 0.38, 0.56, 0.05, 0.2, -0.04, 0.1, -0.22, 0.6, 0.9, 0.1, -0.3, 0.09, 0.12, 0, 1.1, 0.3, 0.14],
  [1.14, 0.5, 0.12, 0.42, 0.8, 0.05, 0.12, 0.08, 0.15, -0.3, 0.84, 0.6, -0.22, 0.86, 0.42, 0.48, 0.22, 0.35, -0.04, 0.1, -0.22, 0.4, 1, 0.3, -0.3, 0.09, 0.12, 0, 1.1, 0.3, 0.07],
  [1.3, 0.66, 0.14, 0.34, 0.6, 0, 0.04, 0.02, 0.12, -0.32, 0.94, 0.56, -0.2, 0.85, 0.45, 0.36, 0.6, 0.42, -0.04, 0.1, -0.22, 0.2, 1, 0.3, -0.3, 0.09, 0.12, 0, 1.1, 0.3, 0.02],
  [1.48, 0.78, 0.12, 0.2, 0.38, 0, 0, 0, 0.08, -0.31, 1, 0.46, -0.2, 0.85, 0.45, 0.3, 0.88, 0.38, -0.04, 0.09, -0.22, 0, 0.6, 0.3, -0.3, 0.09, 0.12, 0, 0.6, 0.3, 0],
  [1.72, 0.86, 0.1, 0.1, 0.24, 0, 0, 0, 0.05, -0.3, 1.05, 0.38, -0.2, 0.85, 0.45, 0.28, 1, 0.34, -0.04, 0.09, -0.22, 0, 0.3, 0.3, -0.3, 0.09, 0.12, 0, 0.3, 0.3, 0],
];
/** How much they turn to the net from there. */
const TO_NET = { hips: 0.15, chest: 0.38, most: 1.5 } as const;

/** The body `u` seconds after the hit, or nothing when none of it is to be seen. `off` is how far the place of the hit is from where the body is now, along the way they face. `kneels`: how much the knee at the back is on the floor. */
export function tumbling({ how, net }: Tumble, u: number, off: P2, s: number): (Plunging & { kneels: number }) | null {
  const [from, all, lets, to] = MUCH[how];
  if (u <= from || u >= to) return null;
  const f = { sits: ON_SEAT, hand: ON_KNEE, side: ON_SIDE }[how];
  const own = how !== 'hand';
  const back = how === 'sits' ? SITS * s : 0;
  let i = 0;
  while (i < f.length - 2 && f[i + 1]![0]! <= u) i++;
  const v = (n: number): number => along(f, i, n, u);
  const stays = 1 - smooth((u - BACK[how][0]) / (BACK[how][1] - BACK[how][0]));
  const by = { x: off.x * stays, z: (off.z - back) * stays };
  // In the end the hips are above where the body is.
  const ahead = v(2) * s * stays;
  const at = (n: number): P3 => ({ x: v(n) * s + by.x, y: v(n + 1) * s, z: v(n + 2) * s + by.z + ahead - v(2) * s });
  const foot = (n: number): Ankle => (own ? { x: v(n) * s + off.x, y: v(n + 1) * s, z: v(n + 2) * s + off.z - back, roll: v(n + 3), knee: v(n + 4), out: v(n + 5) } : { x: 0, y: 0, z: 0, roll: 0, knee: 0, out: 0 });
  const turns = (how !== 'sits' ? clamp(net, -TO_NET.most, TO_NET.most) : 0) * stays;
  /** The arm with the racket goes along with the chest. */
  const [sin, cos] = [Math.sin(TO_NET.chest * turns), Math.cos(TO_NET.chest * turns)];
  const withChest = (p: P3): P3 => ({ x: p.x * cos + p.z * sin, y: p.y, z: p.z * cos - p.x * sin });
  const hand = withChest({ x: v(9) * s, y: v(10) * s, z: (v(11) - v(2)) * s });
  const legs = (all: number): number => (own ? smooth((u - LEGS.from) / (all - LEGS.from)) * (1 - smooth((u - LEGS.lands - 0.02) / (LEGS.to - LEGS.lands - 0.02))) : 0);
  return {
    much: smooth((u - from) / (all - from)) * (1 - smooth((u - lets) / (to - lets))), legs: legs(LEGS.all),
    kneels: how === 'hand' ? smooth((u - 0.04) / 0.28) * (1 - smooth((u - 0.74) / 0.3)) : 0,
    slower: legs(LEGS.other), hits: 0, straight: false, stays, hips: v(1) * s, aside: by.x + (how === 'side' ? v(30) * s * stays : 0), ahead: by.z + ahead, goes: 0, pelvis: v(3), chest: v(4), rolls: 0, turns: [v(5) + TO_NET.hips * turns, v(6) + TO_NET.chest * turns], tilt: -v(7), nods: v(8),
    r: { x: hand.x + by.x, y: hand.y, z: hand.z + by.z + ahead }, d: withChest({ x: v(12), y: v(13), z: v(14) }), face: { x: 0, y: 1, z: 0 }, flat: 0, elbow: { x: -1, y: -0.5, z: -0.3 }, l: at(15), bow: { x: 1, y: 0.2, z: -0.5 }, feet: [foot(18), foot(24)],
  };
}

/** Where the feet are meanwhile, for `feet.ts`: they stay where they stand, until they are free to step again. */
export function tumbleSteps({ how, way, from }: Tumble, u: number, feet: readonly Place[] | null): [Dancing, Dancing] | null {
  if (!feet || u < 0.06 || u > HOLDS[how]) return null;
  const hold = (f: Place, lift: number): Dancing => ({ ...f, up: 0, lift, k: -1, left: Infinity, lifts: HOLDS[how] - u, down: () => f });
  /** The foot at the back was still on its way, and would come down under somebody who kneels: it stays further behind them. */
  const behind = (f: Place): Place => {
    const at = { x: f.x - from.x, z: f.z - from.z };
    const short = Math.max(0, BEHIND + at.x * way.x + at.z * way.z);
    return { ...f, x: f.x - way.x * short, z: f.z - way.z * short };
  };
  // On their toes: the one at the back with the knee on the floor, and both of somebody who comes up from a seat.
  const rises = how !== 'hand' ? 0.35 * smooth((u - 0.95) / 0.15) * (1 - smooth((u - 1.16) / 0.2)) : 0;
  return [hold(how === 'hand' ? behind(feet[0]!) : feet[0]!, how === 'hand' ? mix(0.75, 1.05, smooth(u / 0.25)) : rises), hold(feet[1]!, rises)];
}
/** Somebody on their hip doesn't stand on their feet, although they are on the floor: they come along. */
export const slidesAlong = (how: Fall, u: number): boolean => how === 'side' && u < LEGS.lands;
/** Seconds after the hit at which they can be heard on the floor. */
export const tumblesAt = (how: Fall): number => ({ sits: 0.23, hand: 0.27, side: 0.4 })[how];
