/**
 * What it looks like when somebody throws themselves at a ball that is too far for a last long step as well (`Contact.dive`). They run to it, push off with one foot, and hit it while they are in the air,
 * stretched out from their toes to the racket. They land on their chest and the free hand, slide on for a bit, push themselves up, and get up over one knee. The engine has them lying where they get up, and
 * busy with that for as long as it takes; where the hips are on the way there is worked out here.
 * Everything is seen from the floor under the hips, along the way of the dive: `x` to the side of the free hand, `y` up, `z` ahead, in metres for somebody of 1.8 m.
 */
import type { Dancing } from './feet.ts';
import { PAST, between, turned, turning, type Lean, type Limb } from './roll.ts';
import { clamp, mix, smooth, type P2, type P3 } from './space.ts';

export interface Dive {
  /** Which way they throw themselves, along the floor of the scene: as long as 1. */
  to: P2;
  /** 1 for a racket in the right hand, -1 for one in the left. */
  hand: 1 | -1;
  /** Metres from the ball to the glass, the fence or the net, along that way. */
  room: number;
  /** They roll on over a shoulder: see `roll.ts`. */
  rolls: boolean;
}

/** Metres from the hips to the ball: at the hit, when they lie still, and where they get up (`DIVES.gap` in contact.ts). And how far the ball is to the side of the racket at the hit. */
const FAR = { hits: 1.36, lies: 0.78, stands: 1.05, aside: 0.13 } as const;
/** Seconds from the push off until they land, and from the hit until then: for a ball at the floor and for a high one. */
const FLIES = 0.3;
const LANDS = [0.07, 0.19] as const;
/** How fast they go through the ball then, in metres per second. */
const THROUGH = [2.9, 2.35] as const;
/** Seconds after the hit from when to when they get back on their feet, and the hips go back over them. */
const BACK = [0.62, 1.25] as const;
/** Seconds before the hit from which all of this can be seen, and after it until it is gone. */
const SEEN = { from: -0.44, to: 1.8 } as const;
/** Until when they have no eyes for anything else, and nothing makes them turn. */
export const DOWN_FOR = 1.3;
/** And how long a stroke like this is remembered. */
export const DIVE_LASTS = 1.9;

/** From 0 to 1: how high this ball is for a dive. */
const highOf = (y: number): number => smooth((y - 0.2) / 0.65);
/** How many seconds after the hit they land. */
export const landsAt = (y: number): number => mix(LANDS[0], LANDS[1], highOf(y));

/** How far the hips are from the ball along the way of the dive, `u` seconds after the hit: less than 0 is before it. */
export function slides(y: number, u: number, rolls = false): number {
  const [lands, v] = [landsAt(y), mix(THROUGH[0], THROUGH[1], highOf(y))];
  if (u <= lands) return v * u - FAR.hits;
  // The floor stops them, a lot later when they roll.
  const left = FAR.hits - (rolls ? -PAST : FAR.lies) - v * lands;
  const time = (2 * left) / v;
  const k = clamp((u - lands) / time, 0, 1);
  if (rolls) return PAST - left * (1 - k) ** 2;
  return -FAR.lies - left * (1 - k) ** 2 - (FAR.stands - FAR.lies) * smooth((u - BACK[0]) / (BACK[1] - BACK[0]));
}

/** The place beside the way of the dive where the hips are, so that the racket is on it. */
const beside = ({ to, hand }: Dive, much: number): P2 => ({ x: to.z * hand * FAR.aside * much, z: -to.x * hand * FAR.aside * much });
/** Where the hips are at the hit. */
export function divesFrom(d: Dive, at: P2): P2 {
  const b = beside(d, 1);
  return { x: at.x - d.to.x * FAR.hits + b.x, z: at.z - d.to.z * FAR.hits + b.z };
}

/** Somebody on their way, as in `dash.ts`. */
export interface Going extends P2 { vx: number; vz: number }
/** The way of the hips from `from` on, where they go as in `start`, through the hit at `hit` until they stand again. */
export function plunge(d: Dive, at: P3, hit: number, start: Going, from: number): { from: number; to: number; at: (t: number) => P2 } {
  const first = divesFrom(d, at);
  const v = mix(THROUGH[0], THROUGH[1], highOf(at.y));
  const long = Math.max(0.05, hit - from);
  return {
    from, to: hit + (d.rolls ? landsAt(at.y) + 2 * (FAR.hits + PAST - v * landsAt(at.y)) / v : BACK[1]),
    at: (t) => {
      const u = t - hit;
      if (u >= 0) {
        const far = slides(at.y, u, d.rolls);
        const b = beside(d, 1 - smooth((u - BACK[0]) / (BACK[1] - BACK[0])));
        return { x: at.x + d.to.x * far + b.x, z: at.z + d.to.z * far + b.z };
      }
      const k = clamp((t - from) / long, 0, 1);
      const [k2, k3] = [k * k, k * k * k];
      const [h, i, j, l] = [2 * k3 - 3 * k2 + 1, (k3 - 2 * k2 + k) * long, 3 * k2 - 2 * k3, (k3 - k2) * long];
      return { x: h * start.x + i * start.vx + j * first.x + l * d.to.x * v, z: h * start.z + i * start.vz + j * first.z + l * d.to.z * v };
    },
  };
}

/** Where everything is at one moment. Angles in radians. */
export interface Plunging {
  /** From 0 to 1: how much of the body does this, and of the legs. And how much the racket is at the ball. */
  much: number; legs: number; hits: number;
  /** At the hit the arm and the racket are one line to the ball. Otherwise the racket points to it as in `d`. */
  straight: boolean;
  /** From 0 to 1: how much all of this still lies along that way, and doesn't turn along with the body yet. */
  stays: number;
  hips: number; aside: number;
  /** How far the hips are ahead of where they go (`slides`), because this body is shorter or longer than that from the racket to the hips. */
  ahead: number;
  /** How much further than at the hit they are. */
  goes: number;
  /** How far the hips and the chest lean over, how far the body rolls around its own length to the side of the free hand, and how far the head does. */
  pelvis: number; chest: number; rolls: number; nods: number;
  /** How far the hips and the chest turn to the side of the free hand, and how far both lean to that of the racket. */
  turns: readonly [number, number]; tilt: number;
  /** The hand with the racket, which way that points, which way its face does and how much that matters, and the free hand. And which way the elbows point. */
  r: P3; d: P3; face: P3; flat: number; l: P3; elbow: P3; bow: P3;
  /** The ankles, how far the heels are up, and how high the knees point: the one on the side of the free hand first. */
  feet: [Ankle, Ankle];
  /** How much the leg on the side of the free hand does this, when that isn't as much as in `legs`. */
  slower?: number;
  /** When they roll: which way the hips, the chest and the head are turned, both legs as they are seen from the floor, whether they look back to where they came from by now, and how much hands and feet go where the body goes, 0 to 1. */
  rolled?: { pelvis: Lean; chest: Lean; head: Lean; legs: [Limb, Limb]; back: boolean; free: number };
  /** Where the middle of the racket is at the hit when nothing is off, and which way the racket points then, if it isn't `straight`. */
  ball?: P3; hit?: P3;
}
/** `out`: how far the knee and the toes point to the side. */
export interface Ankle extends P3 { roll: number; knee: number; out: number }

/**
 * `u`, hips, pelvis, chest, rolls, nods, hand with the racket (3), racket (3), flat, free hand (3), then for both legs the ankle (3), how far its heel is up and how high the knee points. From the sixth one on they
 * are on the floor, and hands and feet stay where they are when the hips go on: there `z` counts from where the hips were when they lay still.
 */
export type Frame = readonly number[];
const ON_FLOOR = 0.56;
function framesFor(y: number): Frame[] {
  const high = highOf(y);
  const lands = landsAt(y);
  const off = lands - FLIES;
  /** A fall is a fall. */
  const falls = LIES + (0.66 - LIES) * (1 - (off / FLIES) ** 2);
  const chest = mix(1.62, 1.22, high);
  return [
    [SEEN.from, 0.84, 0.35, 0.55, 0.05, 0.1, -0.36, 1, 0.4, 0, 0.6, 0.6, 0, 0.3, 1, 0.32, 0.12, 0.3, -0.4, 0.8, 0.2, -0.12, 0.12, 0.1, 0.1, 0.2],
    [off, 0.66, 0.85, 1.1, 0.3, 0.3, -0.22, 0.8, 0.82, 0.04, 0.1, 1, 0.4, 0.3, 0.68, 0.72, 0.1, 0.42, -0.6, 1.6, -0.9, -0.1, 0.13, -0.6, 1, -0.6],
    [0, falls, 1.32, chest, 0.42, 0.45, -0.13, y - 0.02, 1.08, 0.06, 0.05, 1, 0.75, 0.33, falls - 0.14, 0.78, 0.12, falls + 0.08, -0.76, 2, -1.3, -0.12, falls - 0.06, -0.78, 1.9, -1.4],
    [lands, LIES, 1.5, 1.5, 0.22, 0.5, -0.12, 0.09, 0.96, 0.06, 0, 1, 0.9, 0.3, 0.05, 0.7, 0.13, 0.42, -0.72, 2.2, -1.4, -0.13, 0.3, -0.77, 2.2, -1.4],
    [lands + 0.11, LIES - 0.01, 1.55, 1.44, 0.1, 0.45, -0.16, 0.06, 0.9, 0.1, 0, 1, 1, 0.3, 0.04, 0.62, 0.14, 0.26, -0.77, 2.2, -1.45, -0.14, 0.13, -0.79, 2.25, -1.5],
    [ON_FLOOR, LIES, 1.53, 1.32, 0, 0.35, -0.33, 0.06, 0.7, 0.3, 0, 1, 1, 0.28, 0.04, 0.5, 0.15, 0.09, -0.79, 2.1, -1.5, -0.15, 0.09, -0.79, 2.1, -1.5],
    [0.8, 0.31, 1.2, 0.95, -0.03, 0.3, -0.32, 0.06, 0.58, 0.3, 0, 1, 1, 0.26, 0.04, 0.5, 0.14, 0.09, -0.72, 1.7, -1.3, -0.14, 0.09, -0.72, 1.7, -1.3],
    [0.93, 0.4, 1, 0.83, -0.04, 0.25, -0.33, 0.14, 0.5, 0.22, -0.3, 0.9, 0.75, 0.22, 0.2, 0.3, 0.15, 0.13, -0.5, 1.3, -0.5, -0.14, 0.1, -0.69, 1.45, -1.1],
    [1.06, 0.47, 0.85, 0.72, -0.05, 0.2, -0.34, 0.34, 0.42, 0.15, -0.45, 0.8, 0.4, 0.17, 0.5, 0.1, 0.15, 0.1, -0.12, 0.1, 0.3, -0.13, 0.11, -0.66, 1.2, -0.9],
    [1.28, 0.68, 0.5, 0.46, 0, 0.12, -0.36, 0.78, 0.2, 0.05, 0.1, 0.95, 0, 0.2, 0.74, 0, 0.16, 0.1, -0.12, 0.05, 0.25, -0.14, 0.14, -0.64, 0.95, -0.3],
    [1.55, 0.86, 0.2, 0.26, 0, 0.05, -0.28, 1, 0.1, 0.3, 0.75, 0.5, 0, 0.22, 1, 0.06, 0.17, 0.1, -0.14, 0.05, 0.2, -0.17, 0.1, -0.5, 0.4, 0.2],
  ];
}
/** Metres from the hand to the middle of the racket. */
const SWEET = 0.27;
/** How high the hips are of somebody who lies on their front. */
const LIES = 0.16;

/** One number at `u`, without going past the one before or after it. */
export function along(f: readonly Frame[], i: number, n: number, u: number): number {
  const slope = (k: number): number => (f[k + 1]![n]! - f[k]![n]!) / (f[k + 1]![0]! - f[k]![0]!);
  const at = (k: number): number => {
    if (k <= 0 || k >= f.length - 1) return 0;
    const [a, b] = [slope(k - 1), slope(k)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [p, q] = [f[i]!, f[i + 1]!];
  const long = q[0]! - p[0]!;
  const k = clamp((u - p[0]!) / long, 0, 1);
  const [k2, k3] = [k * k, k * k * k];
  return (2 * k3 - 3 * k2 + 1) * p[n]! + (k3 - 2 * k2 + k) * long * at(i) + (3 * k2 - 2 * k3) * q[n]! + (k3 - k2) * long * at(i + 1);
}

/** How large somebody is, as in `figure.ts`, and how far it is from the shoulder to the middle of the racket with a straight arm, and from the hips to the shoulders. */
interface Body { s: number; arm: number; back: number }
/** Metres of the racket beyond its middle, and a little more, that stay free of a wall. */
const TIP = 0.19;

/** The body `u` seconds after the hit of a ball that was `y` metres high, or nothing when none of it is to be seen. `far` is how far the hips are from where that was, along the way of the dive. */
export function plunging({ room, rolls }: Dive, y: number, u: number, far: number, { s, arm, back }: Body): Plunging | null {
  if (u <= SEEN.from || u >= SEEN.to) return null;
  const f = framesFor(y / s);
  let i = 0;
  while (i < f.length - 2 && f[i + 1]![0]! <= u) i++;
  const v = (n: number): number => along(f, i, n, u);
  const moved = smooth((u - ON_FLOOR) / 0.05) * (far / s + FAR.lies);
  const at = (n: number): P3 => ({ x: v(n) * s, y: v(n + 1) * s, z: (v(n + 2) - moved) * s });
  const foot = (n: number): Ankle => ({ ...at(n), roll: v(n + 3), knee: v(n + 4), out: 0 });
  const off = landsAt(y / s) - FLIES;
  const shoulder = back * Math.cos(f[2]![3]!) + f[2]![1]! * s;
  const longer = Math.sqrt(Math.max(0.1, arm ** 2 - (y - shoulder) ** 2)) + back - FAR.hits;
  const ahead = -longer * smooth((u - SEEN.from) / -SEEN.from) * (1 - smooth(u / 0.45));
  const [r, d] = [at(6), { x: v(9), y: v(10), z: v(11) }];
  r.z -= ahead;
  // Before a wall they pull the racket in after the hit, and hold it beside their head.
  const over = (far + ahead + r.z + (SWEET * s * d.z) / Math.hypot(d.x, d.y, d.z) - (room - TIP)) * smooth(u / 0.1);
  const pulls = over < -0.1 ? 0 : over > 0.1 ? over : (over + 0.1) ** 2 / 0.4;
  r.z -= pulls;
  r.x -= 0.5 * pulls;
  const body: Plunging = {
    much: smooth((u - SEEN.from) / (off - SEEN.from)) * (1 - smooth((u - 1.34) / (SEEN.to - 1.34))), legs: smooth((u - off + 0.12) / 0.21) * (1 - smooth((u - 1.24) / 0.2)),
    hits: smooth(1.5 - Math.abs(u) / 0.05), straight: true, stays: 1 - smooth((u - 1.2) / 0.15), hips: v(1) * s, aside: 0, ahead, goes: slides(y, u, rolls) + FAR.hits, pelvis: v(2), chest: v(3), rolls: v(4), nods: v(5), turns: [0, 0], tilt: 0, r, d, face: { x: 0, y: 1, z: 0 }, flat: v(12), l: at(13), elbow: { x: -1, y: 0.35, z: -0.35 }, bow: { x: 1, y: 0.35, z: -0.35 }, feet: [foot(16), foot(21)],
  };
  return rolls && u > landsAt(y / s) ? rollsOn(body, u, landsAt(y / s), far, s) : body;
}

/** Seconds after the hit from which whoever rolls looks back to where they came from. */
export const LOOKS_BACK = 0.6;
/** And a dive that goes on over a shoulder. They get up the way that anybody does, as `body` is then, but turned around and on the other side of the ball. */
function rollsOn(body: Plunging, u: number, lands: number, far: number, s: number): Plunging {
  const t = turning(u, lands, along);
  /** How far the place where they get up is ahead of the hips. In the dive hands and feet stay where they are on the floor from `ON_FLOOR` on, and here they go along with the body. */
  const ahead = PAST - far;
  const moved = smooth((u - ON_FLOOR) / 0.05) * (far / s + FAR.lies) * s;
  const from = (early: P3, mid: P3, late: P3): P3 => {
    const back = turned({ ...late, z: late.z + moved + FAR.stands - FAR.lies });
    const at = between(between(early, { x: mid.x * s, y: (mid.y + t.hips) * s, z: mid.z * s }, t.much), { ...back, z: back.z + ahead }, t.down);
    return { ...at, y: Math.max(at.y, 0.05) };
  };
  const ways = (early: P3, mid: P3): P3 => between(between(early, mid, t.much), turned(early), t.down);
  const legs = body.feet.map((foot, i): Limb => {
    const [rs, rc] = [Math.sin(foot.roll), Math.cos(foot.roll)];
    const mid = t.legs[i]!;
    return {
      at: from(foot, mid.at, foot), knee: ways({ x: (i ? -1 : 1) * foot.out, y: Math.sin(foot.knee), z: Math.cos(foot.knee) }, mid.knee),
      toes: ways({ x: 0, y: -rs, z: rc }, mid.toes), top: ways({ x: 0, y: rc, z: rs }, mid.top), side: mid.side,
    };
  }) as [Limb, Limb];
  const r = from(body.r, t.r, body.r);
  const d = ways(body.d, t.d);
  // No racket in the floor.
  const low = 0.06 - r.y;
  const long = Math.hypot(d.x, d.z);
  d.y = Math.max(d.y, (low / ((SWEET + TIP) * s)) * Math.max(0.3, long));
  /** Close to it the racket lies flat. */
  const flat = 1 - smooth((r.y + (SWEET * s * d.y) / Math.hypot(d.x, d.y, d.z) - 0.08) / 0.14);
  return {
    ...body, hips: mix(body.hips, t.hips * s, t.much), ahead: body.ahead * (1 - t.much), r, d, flat: mix(body.flat, flat, t.much), l: from(body.l, t.l, body.l), elbow: ways(body.elbow, t.elbow), bow: ways(body.bow, t.bow),
    feet: body.feet.map((foot, i) => ({ ...foot, ...legs[i]!.at })) as [Ankle, Ankle],
    rolled: { pelvis: leansTo({ over: body.pelvis, tilt: 0, round: 0.4 * body.rolls }, t.pelvis, t.much), chest: leansTo({ over: body.chest, tilt: 0, round: body.rolls }, t.chest, t.much), head: leansTo({ over: body.nods, tilt: 0, round: 0 }, t.head, t.much), legs, back: u > LOOKS_BACK, free: t.much * (1 - t.down) },
  };
}
const leansTo = (a: Lean, b: Lean, k: number): Lean => ({ over: mix(a.over, b.over, k), tilt: mix(a.tilt, b.tilt, k), round: mix(a.round, b.round, k) });

/** Seconds from the hit from which both feet are on the floor again as in `framesFor`, and until when they stay there. */
const STANDS = { from: 0.6, rolls: 0.98, to: 1.34 } as const;
/** Where the feet are then, for `feet.ts`: it takes over from there. */
export function diveSteps(d: Dive, at: P3, u: number, s: number): [Dancing, Dancing] | null {
  if (u < (d.rolls ? STANDS.rolls : STANDS.from) || u > STANDS.to) return null;
  const [near, last] = [framesFor(at.y / s), 1.06];
  const i = near.findIndex((f) => f[0] === last);
  const yaw = Math.atan2(d.to.x, d.to.z) + (d.rolls ? Math.PI : 0);
  const free = { x: d.to.z * d.hand, z: -d.to.x * d.hand };
  const foot = (n: number): Dancing => {
    const [x0, z0] = [near[i]![n]! * s, near[i]![n + 2]! * s - FAR.lies];
    const [x, z] = d.rolls ? [-x0, PAST - FAR.stands - z0] : [x0, z0];
    const place = { x: at.x + d.to.x * z + free.x * x, z: at.z + d.to.z * z + free.z * x };
    return { ...place, yaw, up: 0, lift: near[i]![n + 3]!, k: -1, left: Infinity, down: () => place };
  };
  return [foot(16), foot(21)];
}
