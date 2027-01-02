/**
 * Strokes as professionals really play them, measured in the film of a match: `takes.ts` has the numbers, and `docs/ARCHITECTURE.md` says where they
 * come from. A take is one whole stroke, from a second before the hit until most of a second after it: the way the body goes, the hips, the back,
 * both arms, the racket, and where each foot stands and when it steps. Everything is seen by somebody who faces the net, x to the left, y up and z to the
 * net, in metres for somebody of 1.8 m, from the point on the floor under the hips at the hit. Arms and racket are directions, so they fit any body.
 */
import type { N3, SwingKind } from './motion.ts';
import { clamp, smooth, type P2 } from './space.ts';
import { GRID, TAKES } from './takes.ts';

export interface Take {
  /** Which stroke of the match it was. */
  n: number;
  kind: SwingKind;
  /** Where the middle of the racket meets the ball. */
  at: readonly number[];
  /** Metres from the net. */
  net: number;
  /** For the left foot and the right one: from when to when it is off the floor. */
  up: readonly (readonly (readonly number[])[])[];
  /** Everything else, one row for every moment of `GRID`, in two letters a number. */
  rows: string;
}

/** What somebody looks like at one moment of a take. */
export interface Moment {
  /** How far the body is from where it is at the hit. */
  root: P2;
  /** How high the hips are, as a part of how high they are for somebody who stands up straight. */
  hip: number;
  /** Which way hips and chest are turned, and how far the back leans forward and to the left. */
  yaw: number; twist: number; pitch: number; lean: number;
  /** The upper arm, the forearm and the racket. */
  upR: N3; foreR: N3; racket: N3; upL: N3; foreL: N3;
  /** How much the free hand holds the racket. */
  hold: number;
  /** The left foot and the right one: how far from where the body is, how high because of a step, which way it points, and how far its heel is up. */
  feet: readonly [Sole, Sole];
}
export interface Sole extends P2 {
  up: number; yaw: number; lift: number;
  /** How far it is on its way, from 0 to 1, or -1 when it stands. */
  k: number;
}
/** Where a foot comes down in how many seconds, seen from where the body is now. And for one that stands: in how many seconds it `lifts`, and when that is soon the same for that next step. */
export interface Landing extends P2 { left: number; lifts: number; next?: Landing | undefined }
/** How fast the body goes at a moment, in metres per second, and where both feet are heading. */
export interface Going { root: P2; feet: readonly [Landing, Landing] }

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALUE = new Map([...LETTERS].map((c, i) => [c, i]));
/** Numbers go from -SPAN to SPAN. */
const SPAN = 4;
const WIDTH = 33;
const read = new Map<Take, Float32Array>();

/** In radians: from what bend an elbow gives less and less, and how much further it can go at the most. */
const FOLDS = { from: 2.1, most: 0.42 } as const;
/**
 * Nobody's hand gets to their own shoulder, but a camera thinks so now and then. For somebody with arms that are a little longer or shorter the way from
 * shoulder to hand turned right around there, and the elbow with it.
 */
function folds(rows: Float32Array): void {
  for (const upper of [7, 16]) {
    const arm = GRID.map((_, i) => {
      const [up, fore] = [way(rows, i * WIDTH + upper), way(rows, i * WIDTH + upper + 3)];
      const bend = Math.acos(clamp(dot(up, fore), -1, 1));
      return { up, bend, out: across(fore, up), sure: Math.sin(bend) };
    });
    for (const [i, { up, bend, out, sure }] of arm.entries()) {
      if (bend <= FOLDS.from) continue;
      const near = arm.filter((_, j) => Math.abs(j - i) === 1);
      // Right on the shoulder a forearm comes from anywhere: then it does so as in the rows next to it.
      const own = smooth(sure / 0.35);
      const from = across([0, 1, 2].map((k) => out[k]! * own + near.reduce((sum, a) => sum + a.out[k]! * a.sure, 0) * (1 - own)) as unknown as N3, up);
      const to = FOLDS.from + FOLDS.most * Math.tanh((bend - FOLDS.from) / FOLDS.most);
      for (const k of [0, 1, 2] as const) rows[i * WIDTH + upper + 3 + k] = up[k] * Math.cos(to) + from[k] * Math.sin(to);
    }
  }
}

/** In radians: up to what bend a camera can't tell to which side an arm bends, and in how much more it can. And how much a side goes along with the ones next to it. */
const STRAIGHT = { to: 0.35, in: 0.7, along: 0.025 } as const;
/**
 * An arm that is almost straight has an elbow on any side of it: a few pixels decide. Somebody else's arm is never exactly as straight, because their
 * hand has to be at the ball, and then the elbow jumped to the other side just before the hit. It goes from the side that it has before that to the one after it.
 */
function keepsSides(rows: Float32Array): void {
  for (const upper of [7, 16]) {
    let zero: N3 = [0, 1, 0];
    const arm = GRID.map((_, i) => {
      const [up, fore] = [way(rows, i * WIDTH + upper), way(rows, i * WIDTH + upper + 3)];
      const line = unit([up[0] + fore[0], up[1] + fore[1], up[2] + fore[2]]);
      const half = Math.acos(clamp(dot(up, line), -1, 1));
      zero = across(i ? zero : up, line);
      const quarter: N3 = [line[1] * zero[2] - line[2] * zero[1], line[2] * zero[0] - line[0] * zero[2], line[0] * zero[1] - line[1] * zero[0]];
      const angle = Math.atan2(dot(up, quarter), dot(up, zero));
      return { line, half, zero, quarter, angle, sure: smooth((2 * half - STRAIGHT.to) / STRAIGHT.in) };
    });
    // First all that are sure of it, each the short way around from the one before.
    const sure = arm.map((_, i) => i).filter((i) => arm[i]!.sure > 0.5);
    const nearTo = (angle: number, to: number): number => angle - 2 * Math.PI * Math.round((angle - to) / (2 * Math.PI));
    sure.forEach((i, k) => k && (arm[i]!.angle = nearTo(arm[i]!.angle, arm[sure[k - 1]!]!.angle)));
    const between = (i: number): number => {
      const [b, c] = [sure.findLast((k) => k <= i) ?? sure[0], sure.find((k) => k >= i) ?? sure.at(-1)];
      if (b === undefined || c === undefined) return 0;
      const q = b === c ? 0 : (GRID[i]! - GRID[b]!) / (GRID[c]! - GRID[b]!);
      return arm[b]!.angle + (arm[c]!.angle - arm[b]!.angle) * q;
    };
    for (const [i, a] of arm.entries()) if (a.sure <= 0.5) a.angle = nearTo(a.angle, between(i));
    // Then the others go along with their neighbours, the more so the straighter the arm is.
    const to = arm.map((a, i) => (a.sure > 0.5 ? a.angle : between(i)));
    const pull = (i: number, j: number): number => (j < 0 || j >= arm.length ? 0 : (STRAIGHT.along / (GRID[i]! - GRID[j]!)) ** 2);
    for (let n = 0; n < 60; n++) {
      for (const [i, a] of arm.entries()) {
        if (a.sure > 0.999) continue;
        const [l, r] = [pull(i, i - 1), pull(i, i + 1)];
        to[i] = (a.sure * a.angle + l * (to[i - 1] ?? 0) + r * (to[i + 1] ?? 0)) / (a.sure + l + r);
      }
    }
    for (const [i, a] of arm.entries()) {
      if (a.sure > 0.999) continue;
      const [c, s] = [Math.cos(to[i]!), Math.sin(to[i]!)];
      for (const k of [0, 1, 2] as const) {
        const side = (a.zero[k] * c + a.quarter[k] * s) * Math.sin(a.half);
        rows[i * WIDTH + upper + k] = a.line[k] * Math.cos(a.half) + side;
        rows[i * WIDTH + upper + 3 + k] = a.line[k] * Math.cos(a.half) - side;
      }
    }
  }
}

function rowsOf(take: Take): Float32Array {
  let rows = read.get(take);
  if (!rows) {
    const { rows: s } = take;
    rows = Float32Array.from({ length: s.length / 2 }, (_, i) => ((VALUE.get(s[2 * i]!)! * 64 + VALUE.get(s[2 * i + 1]!)!) / 4095) * 2 * SPAN - SPAN);
    folds(rows);
    keepsSides(rows);
    read.set(take, rows);
  }
  return rows;
}

const row = new Float32Array(WIDTH);
/** A smooth line through the moments that were measured. */
function rowAt(take: Take, u: number): Float32Array {
  const rows = rowsOf(take);
  const last = GRID.length - 1;
  const t = clamp(u, GRID[0], GRID[last]!);
  let i = 0;
  while (i < last - 1 && GRID[i + 1]! <= t) i++;
  const [a, d] = [Math.max(0, i - 1), Math.min(last, i + 2)];
  const [x1, x2] = [GRID[i]!, GRID[i + 1]!];
  const h = x2 - x1;
  const q = (t - x1) / h;
  const [w1, w2] = [h / (x2 - GRID[a]!), h / (GRID[d]! - x1)];
  const [q2, q3] = [q * q, q * q * q];
  const [h1, h2, h3, h4] = [2 * q3 - 3 * q2 + 1, q3 - 2 * q2 + q, 3 * q2 - 2 * q3, q3 - q2];
  for (let k = 0; k < WIDTH; k++) {
    const [y0, y1, y2, y3] = [rows[a * WIDTH + k]!, rows[i * WIDTH + k]!, rows[(i + 1) * WIDTH + k]!, rows[d * WIDTH + k]!];
    row[k] = h1 * y1 + h2 * (y2 - y0) * w1 + h3 * y2 + h4 * (y3 - y1) * w2;
  }
  return row;
}

const unit = ([x, y, z]: N3): N3 => {
  const long = Math.hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
};
const way = (r: Float32Array, i: number): N3 => unit([r[i]!, r[i + 1]!, r[i + 2]!]);
const dot = (a: N3, b: N3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The part of a direction that is square to `line`. */
const across = (v: N3, line: N3): N3 => {
  const along = dot(v, line);
  return unit([v[0] - along * line[0], v[1] - along * line[1], v[2] - along * line[2]]);
};

/** Where a foot stands at a moment: as in the nearest row in which it does, because halfway between two rows it may still have been on its way. */
function placeOf(take: Take, i: 0 | 1, u: number): P2 {
  let [from, to] = [GRID[0] as number, GRID.at(-1) as number];
  for (const step of take.up[i]!) {
    if (step[1]! <= u + 1e-6) from = step[1]!;
    else {
      to = Math.min(to, step[0]!);
      break;
    }
  }
  let nearest = (from + to) / 2;
  let off = Infinity;
  for (const g of GRID) {
    // At the very moment that it comes down or goes, a row is halfway as well.
    const away = Math.abs(g - u) + (g > from + 0.005 && g < to - 0.005 ? 0 : 1);
    if (g < from || g > to || away >= off) continue;
    [nearest, off] = [g, away];
  }
  const r = rowAt(take, nearest);
  return { x: r[23 + 3 * i]!, z: r[25 + 3 * i]! };
}

/** Seconds in which a foot gets off the floor, and down on it again. The rows are too far apart to know that. */
const LANDS = 0.05;

export function momentOf(take: Take, u: number): Moment {
  const stands = [placeOf(take, 0, u), placeOf(take, 1, u)] as const;
  const r = rowAt(take, u);
  const sole = (i: 0 | 1): Sole => {
    const at = 23 + 3 * i;
    const step = take.up[i]!.find(([from, to]) => u >= from! && u < to!);
    const { x, z } = step ? { x: r[at]!, z: r[at + 2]! } : stands[i];
    return {
      x: x - r[0]!, z: z - r[1]!, up: step ? Math.max(0, r[at + 1]!) * smooth(Math.min(u - step[0]!, step[1]! - u) / LANDS) : 0, yaw: r[29 + i]!, lift: Math.max(0, r[31 + i]!),
      k: step ? clamp((u - step[0]!) / Math.max(0.02, step[1]! - step[0]!), 0, 1) : -1,
    };
  };
  return {
    root: { x: r[0]!, z: r[1]! }, hip: r[2]!, yaw: r[3]!, twist: r[4]!, pitch: r[5]!, lean: r[6]!,
    upR: way(r, 7), foreR: way(r, 10), racket: way(r, 13), upL: way(r, 16), foreL: way(r, 19), hold: clamp(r[22]!, 0, 1), feet: [sole(0), sole(1)],
  };
}

/** For how many seconds both feet have to be off the floor in a recording, before that is a jump with legs of its own and not just two steps of a run. */
const SCISSORS = 0.38;
/** Whether they hang in the air in such a jump at this moment. */
export const hangsIn = (take: Take, u: number): boolean =>
  take.up[0]!.some(([a, b]) => take.up[1]!.some(([c, d]) => u >= Math.max(a!, c!) && u < Math.min(b!, d!) && Math.min(b!, d!) - Math.max(a!, c!) > SCISSORS));

/** How everything goes on from this moment. */
export function goingOf(take: Take, u: number): Going {
  const [was, now, soon] = [rootOf(take, u - 0.01), rootOf(take, u), rootOf(take, u + 0.01)];
  const foot = (i: 0 | 1): Landing => {
    const step = take.up[i]!.find(([from, to]) => u >= from! && u < to!);
    const to = placeOf(take, i, step ? step[1]! : u);
    const next = step ? undefined : take.up[i]!.find(([from]) => from! > u);
    return { x: to.x - now.x, z: to.z - now.z, left: step ? step[1]! - u : 0, lifts: next ? next[0]! - u : Infinity };
  };
  return { root: { x: (soon.x - was.x) / 0.02, z: (soon.z - was.z) / 0.02 }, feet: [foot(0), foot(1)] };
}

/** A leg that is stretched, the height of an ankle and how far a hip is from the middle, for somebody of 1.8 m. And how high somebody gets on their toes, and how steep an arm gets at the most, as a sine. */
const STRETCHED = { leg: 0.93, ankle: 0.08, hip: 0.09, stands: 0.98 } as const;
export const TOES = 0.06;
const STEEP = 0.97;
/** How much higher the hips can still get at this moment, in metres for somebody of 1.8 m, before a leg that stands on the floor is stretched. */
export function stretches(m: Moment): number {
  const lowest = Math.min(...m.feet.map((foot) => foot.up));
  const room = m.feet.map((foot, i) => {
    if (foot.up > lowest + 0.03) return Infinity;
    const wide = (i ? -1 : 1) * STRETCHED.hip;
    const far = Math.hypot(foot.x - wide * Math.cos(m.yaw), foot.z + wide * Math.sin(m.yaw));
    return Math.sqrt(Math.max(0.05, STRETCHED.leg ** 2 - far * far)) + STRETCHED.ankle + foot.up - m.hip * STRETCHED.stands;
  });
  return clamp(Math.min(...room), 0, 0.3);
}
/** What a body does for a ball that is higher than the one in the take. */
export interface Raised extends P2 {
  /** How much of it the arm does, in metres for somebody of 1.8 m. It turns up around the shoulder, racket and all, so the ball is so much closer (`x`, `z`) to the body. */
  by: number;
  /** That turn: around which line, and how far. */
  around: N3; angle: number;
}
const NOT: Raised = { x: 0, z: 0, by: 0, around: [1, 0, 0], angle: 0 };
/** First the legs stretch. Then the arm goes up, as people do who stand or have jumped already, and only for what is still missing then they have to jump (higher). */
export function raises(take: Take, y: number): Raised {
  const more = y - take.at[1]!;
  if (more <= 0) return NOT;
  const m = momentOf(take, 0);
  const [up, fore, racket] = [m.upR, m.foreR, m.racket];
  const arm = [0, 1, 2].map((i) => 0.29 * up[i]! + 0.26 * fore[i]! + 0.38 * racket[i]!) as N3;
  const [long, flat] = [Math.hypot(...arm), Math.hypot(arm[0], arm[2])];
  const to = Math.min(arm[1] + Math.max(0, more - stretches(m)), STEEP * long);
  if (to <= arm[1] || flat < 0.05) return NOT;
  const k = Math.sqrt(long * long - to * to) / flat - 1;
  return { x: arm[0] * k, z: arm[2] * k, by: to - arm[1], around: [-arm[2] / flat, 0, arm[0] / flat], angle: Math.asin(to / long) - Math.asin(arm[1] / long) };
}

/** Only how far the body is from where it is at the hit. */
export function rootOf(take: Take, u: number): P2 {
  const r = rowAt(take, u);
  return { x: r[0]!, z: r[1]! };
}

const swinging = new Map<Take, boolean>();
/** How many metres one foot is up after the hit in a take that has a leg of its own swinging up to the hips: then the one of `landing.ts` isn't needed, and two at a time is a leg that jerks. */
const OWN_LEG = 0.8;
export function swingsLeg(take: Take): boolean {
  let does = swinging.get(take);
  if (does === undefined) {
    does = GRID.some((u) => u > 0.05 && u < 0.45 && momentOf(take, u).feet.some((f) => f.up > OWN_LEG));
    swinging.set(take, does);
  }
  return does;
}

/** Which takes go with a stroke. */
const FOR: Partial<Record<SwingKind, readonly SwingKind[]>> = {
  dig: ['fh', 'lob', 'vol'], bhdig: ['bh', 'bhlob', 'bhvol'], overhead: ['bandeja', 'kick', 'overhead'], vibora: ['bandeja'], rulo: ['kick'],
};

/** What is known about a stroke before it is played, seen by somebody who faces the net. */
export interface Asked {
  kind: SwingKind;
  /** How high the ball is, for somebody of 1.8 m. */
  y: number;
  /** Metres from the net. */
  net: number;
  /** Where the body is `EARLIER` seconds before the hit, and `LATER` seconds after it, from where it is then. */
  from: P2; to: P2;
  /** Any number from 0 to 1 that stays the same for this stroke: not every stroke looks the same. */
  luck: number;
  /** The take they are in already, when they choose another stroke at the last moment: then one that goes about the same way is best. */
  was?: number | undefined;
  /** How fast the racket has to go, in metres per second, when that is known. */
  pace?: number | undefined;
  /** Where the ball is from where the game has the body at the hit, to the side and ahead. */
  ball?: P2 | undefined;
}
export const EARLIER = 0.6;
export const LATER = 0.5;
/** Seconds before the hit at which the clock stands still for a choice. */
const LAST = 0.36;

const waysOf = new Map<Take, { from: P2; to: P2 }>();
function endsOf(take: Take): { from: P2; to: P2 } {
  let ends = waysOf.get(take);
  if (!ends) waysOf.set(take, (ends = { from: rootOf(take, -EARLIER), to: rootOf(take, LATER) }));
  return ends;
}

const paces = new Map<Take, number>();
/** Where the middle of the racket is, for somebody of 1.8 m. */
function racketAt(take: Take, u: number): N3 {
  const m = momentOf(take, u);
  const turn = m.yaw + m.twist;
  const [upR, foreR, racket] = [m.upR, m.foreR, m.racket];
  return [m.root.x - 0.18 * Math.cos(turn) + 0.29 * upR[0] + 0.26 * foreR[0] + 0.38 * racket[0], 0.29 * upR[1] + 0.26 * foreR[1] + 0.38 * racket[1], m.root.z + 0.18 * Math.sin(turn) + 0.29 * upR[2] + 0.26 * foreR[2] + 0.38 * racket[2]];
}
/** How fast the racket goes to the net at the hit, in metres per second. */
export function paceOf(take: Take): number {
  let pace = paces.get(take);
  if (pace === undefined) paces.set(take, (pace = (racketAt(take, 0.03)[2] - racketAt(take, -0.03)[2]) / 0.06));
  return pace;
}
/** Strokes for which it matters how hard the ball is hit, and the most that a take has of that. */
const HARD: readonly SwingKind[] = ['vol', 'bhvol', 'fh', 'bh'];
const FASTEST = 9;
/** A take that is so many metres per second faster than the ball asks for counts as one. Slower counts less: `punch.ts` makes an arm go faster, but it can't take anything off. */
const SOFT = 4.5;

/** So many metres the picture can put a body beside where the game has it. A take that needs more meets the ball with the hand against the shoulder: how much that counts for every so many metres. */
const ASIDE = { most: 0.9, each: 0.15 } as const;

/** Takes that only fit a ball between these heights, for somebody of 1.8 m: with the elbow so far back, a higher ball pulls the arm behind the shoulder, and a lower one the hand into it. Or for a lower ball somebody who is deep in their knees already would sit down, or put the racket through a shin, and for a higher one they would reach up out of a squat. */
const FITS: Readonly<Record<number, readonly [number, number]>> = { 12029: [0, 0.5], 12129: [0, 0.5], 12229: [0, 0.5], 12329: [0, 0.5], 12007: [0, 2.1], 4015: [1.56, 1.85], 3017: [1.52, Infinity], 3057: [0, 1.5], 3072: [0.45, Infinity], 3082: [0, 0.5], 3094: [0.2, 1.1], 3102: [0, 0.5], 3104: [0, 0.8], 3110: [0, 0.5], 3113: [0.25, 1], 3115: [0, 0.75], 3116: [1.3, Infinity], 3117: [0.55, 1.2], 3122: [0, 0.85], 3124: [0.45, 1.05], 3127: [0, 0.8], 3128: [0.25, 0.9], 3133: [0, 0.85], 3134: [0, 0.8], 3136: [0.45, 1.05], 3138: [0, 0.75], 3141: [0.45, 1.1], 3142: [0.1, 0.7], 7007: [0, 1], 7009: [0, 1.4], 7019: [0.5, Infinity], 7025: [0, 1.85], 19004: [0.52, Infinity], 3144: [0, 0.75], 3146: [0, 0.55], 3148: [0, 0.55], 3150: [0, 0.55], 3152: [0, 0.6], 3154: [0, 0.7], 3156: [0.45, 1.05], 3161: [0.6, 1.2], 3164: [0, 0.6], 3166: [0, 0.5], 3170: [0.35, 0.95], 3175: [0.2, 0.75], 3181: [0, 0.45], 3184: [0.4, 1], 3187: [0.15, 0.75], 3189: [0.45, 1], 3191: [0, 0.65], 3193: [0, 0.7], 3201: [0, 0.75], 3202: [1.97, 2.35], 3203: [0.7, 1.7], 3205: [0, 0.7], 3207: [0.45, 1.2], 3211: [0.35, 1.05], 9014: [1.1, 1.75], 9022: [0.95, 1.8], 3215: [0, 0.85], 3217: [0, 1], 3219: [0, 0.8], 3221: [0.4, 1.15], 3223: [0, 0.75], 3224: [1.2, Infinity], 3225: [0, 0.6], 3230: [0, 1.1], 3231: [0, 1], 3232: [0.35, 1.05], 3233: [0, 0.8], 3236: [0.85, 1.6], 3237: [0.7, 1.5], 3238: [1.3, 1.95], 3239: [0.5, 1.35], 3241: [1.45, 2.05], 3234: [0.8, 1.8], 3243: [0, 0.85], 3246: [0.7, 1.6], 3247: [0.1, 1], 3248: [0, 0.6], 3249: [0.7, 1.6], 3250: [0, 0.6], 3251: [1.05, 1.95], 3252: [0.5, 1.45], 3255: [0.2, 1.1], 3256: [0.3, 0.95], 3257: [0, 0.85], 3258: [0, 0.9], 3259: [0.1, 1], 3261: [0.15, 1.05], 3262: [0.5, 1.45], 3264: [0.25, 1.2], 3268: [0, 0.75], 3269: [0.5, 1.45], 3270: [0, 0.8], 3272: [0.6, 1.5], 3273: [0.15, 0.85] };

/**
 * Takes worth seeing that were filmed on a run that is rarely made here: a volley on top of the net, a smash with a leg thrown up, a lob with the back to the net.
 * Another one always fitted a bit better, so they never came up. So much further off they may be.
 */
const SPECIAL: Readonly<Record<number, number>> = { 3236: 2, 3241: 3, 3244: 3, 3245: 4, 3247: 4, 3250: 2, 3251: 3, 3255: 0.5, 3259: 0.2, 3260: 4, 3261: 4, 3262: 1.5, 3263: 3.5, 3265: 2, 3269: 1, 3271: 2.5, 3272: 1, 3274: 1.5 };

/**
 * How far an overhead is from a ball at another height: how far the arm would turn up for it, in radians, what is still missing then and has to be jumped, and how far
 * the ball is under it, in metres for somebody of 1.8 m. On television half of them are hit lower than here, with a bent arm. By height alone those never came up.
 */
const REACHES = { arm: 1.2, jump: 0.45, under: 0.28 } as const;
function reachesFor(take: Take, y: number): number {
  const more = y - take.at[1]!;
  if (more <= 0) return (more / REACHES.under) ** 2;
  const { angle, by } = raises(take, y);
  return (angle / REACHES.arm) ** 2 + (Math.max(0, more - stretches(momentOf(take, 0)) - by) / REACHES.jump) ** 2;
}

/** The take that fits a stroke best: a ball at that height, for somebody who comes from there. */
export function takeFor(a: Asked): number | undefined {
  const kinds = FOR[a.kind] ?? [a.kind];
  // Smashes meet the ball higher here than on the film: what counts is how much has to change for that, and luck says more.
  const smash = a.y > 2.05 && (kinds.includes('bandeja') || kinds.includes('kick'));
  const was = a.was === undefined ? null : TAKES[a.was]!;
  const on = was && rootOf(was, -LAST);
  let best: number | undefined;
  let least = Infinity;
  TAKES.forEach((take, i) => {
    const fits = FITS[take.n];
    if (!kinds.includes(take.kind) || (fits && (a.y < fits[0] || a.y > fits[1])) || (KNEES[take.n] && a.kind !== take.kind)) return;
    const { from, to } = endsOf(take);
    const chance = Math.sin((a.luck * 97 + i) * 12.9898) * 43758.5453;
    let cost = (smash ? reachesFor(take, a.y) : ((a.y - take.at[1]!) / 0.22) ** 2) + ((a.from.x - from.x) ** 2 + (a.from.z - from.z) ** 2) / 0.5 + ((a.to.x - to.x) ** 2 + (a.to.z - to.z) ** 2) / 1.2
      + ((a.net - take.net) / 4) ** 2 + (smash ? 3 : 2.2) * (chance - Math.floor(chance)) + (KNEES[take.n] ?? 0);
    if (a.pace !== undefined && HARD.includes(take.kind)) {
      const more = clamp(paceOf(take), 0, FASTEST) - Math.min(FASTEST, a.pace);
      cost += (more / (more > 0 ? SOFT : 6.5)) ** 2;
    }
    if (a.ball) {
      const up = raises(take, a.y);
      cost += (Math.max(0, Math.hypot(take.at[0]! + up.x - a.ball.x, take.at[2]! + up.z - a.ball.z) - ASIDE.most) / ASIDE.each) ** 2;
    }
    if (was && on) {
      const root = rootOf(take, -LAST);
      cost += ((on.x - was.at[0]! - root.x + take.at[0]!) ** 2 + (on.z - was.at[2]! - root.z + take.at[2]!) ** 2) / 0.05;
    }
    cost -= SPECIAL[take.n] ?? 0;
    if (cost < least) [least, best] = [cost, i];
  });
  return best;
}

/** Seconds around the hit in which a body moves as in the take: when that begins, and how long it takes to begin. The same for when it ends. */
const WHILE = { from: 0.95, in: 0.3, to: 0.38, out: 0.4 } as const;
/** Takes that end with a hand on the floor: it takes so much longer to get up from there, in seconds. */
const DOWN: Readonly<Record<number, number>> = { 3037: 0.2, 12029: 0.16, 12129: 0.16, 12229: 0.16, 12329: 0.16 };
/** Takes with the knee at the back on the floor, on the side of the free hand, and how much better such a one has to fit than another: nobody goes down for every low ball. */
const KNEES: Readonly<Record<number, number>> = { 12029: 0.4, 12129: 1, 12229: 0.4, 12329: 1.4 };
/** In how many seconds from the hit that knee begins to go down, is there, leaves, and is a knee like any other again. */
const KNEELS = [-0.4, -0.1, 0.24, 0.5] as const;
/** How much it is on the floor, `u` seconds from the hit. */
export const kneelsIn = ({ n }: Take, u: number): number => (KNEES[n] ? smooth((u - KNEELS[0]) / (KNEELS[1] - KNEELS[0])) * (1 - smooth((u - KNEELS[2]) / (KNEELS[3] - KNEELS[2]))) : 0);
/** When that begins, for a ball that comes `since` seconds from the other side: nobody can get ready for a ball that hasn't been hit yet. */
export const startOf = (since: number): number => -Math.min(WHILE.from, Math.max(0.34, since));
/** How much of the take is in the body, `u` seconds from the hit, when the ball comes `since` seconds from the other side. `calmly`: it takes longer to begin, for whoever has to turn far for it. */
export function muchOf(u: number, since: number, calmly = false, take?: Take): number {
  const from = startOf(since);
  const longer = (take && DOWN[take.n]) ?? 0;
  const begins = calmly ? CALMLY : take ? Math.min(CALMLY, turnOf(take) / TURNS) : 0;
  return smooth((u - from) / Math.max(WHILE.in, Math.min(begins, -from - READY))) * (1 - smooth((u - WHILE.to - longer) / (WHILE.out - longer)));
}
/** Seconds that it takes to begin then, and before the hit at which it is all there. */
const CALMLY = 0.6;
const READY = 0.3;
const turns = new Map<Take, number>();
/** How far the hips are turned away from the net when a take begins, either way around. Whoever still looks at the net then needs that much longer, at this many radians per second. */
const TURNS = 5;
function turnOf(take: Take): number {
  let turn = turns.get(take);
  if (turn === undefined) turns.set(take, (turn = Math.abs(momentOf(take, WHILE.in - WHILE.from).yaw)));
  return turn;
}
export const LASTS = WHILE.to + WHILE.out;
