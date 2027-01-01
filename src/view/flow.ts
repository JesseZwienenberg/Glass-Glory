/**
 * Between two strokes a body moves as real people were recorded (`moves.ts`). Ten times a second it looks for the piece of a recording that goes where this
 * body is going, from how it stands now, and changes over to it when that is clearly better than going on. What is different then goes away bit by bit.
 * The body itself stays where the film has it: only how it gets there comes from the recording. Everything here is seen by the body, x to the left and z to
 * the front, in metres for somebody of 1.8 m, and by somebody with the racket in the right hand.
 */
import type { N3 } from './motion.ts';
import { C, FINE, moves, roundOf, rowOf, standOf, stepOf, WIDTH, type Piece } from './moves.ts';
import { clamp, mix, smooth, wrap, type P2 } from './space.ts';
import type { Going, Landing, Moment, Sole } from './take.ts';

/** Seconds from now at which it matters where a body is, and how it is turned. */
const PLACES = [0.15, 0.35, 0.5, 0.8] as const;
const TURNS = [0.35, 0.8] as const;
/** What a moment is judged by, and how much a metre, a radian or a metre per second of it counts. */
const COUNTS = [
  1.3, 1.3, 1.3, 1.3, 1.1, 1.1, 0.7, 0.7, // where they are then
  1.1, 0.7, // how they are turned then
  0.55, 0.55, // how fast they go now
  0.9, 0.9, 0.9, 0.9, // where the feet are
  0.1, 0.1, 0.1, 0.1, // and how fast they go
];
const MANY = COUNTS.length;
/** Where the feet begin in there. */
const FEET = 12;
/** And how they carry themselves: how high the hips are, how far the back leans, how far the feet are apart. */
const HABITS = 3;
/** The latter now and this many rows later, whichever is less. */
const WIDENS = 10;
/** So many moments that follow each other are skipped together when none of them can be good enough. */
const BLOCK = 16;
/** Rows of a recording between two moments that can be chosen, and rows a second. */
const EVERY = 2;
const ROWS = 20;
const PICTURES = FINE / ROWS;

/** What it costs somebody who waits to do so like somebody they are not like. */
const WHOSE = 0.15;
/** What it costs to move as on a walk when a ball is in play, or the other way around. */
const CALM = 0.12;
/** And to stand between two points like somebody who waits for a ball. */
const STANDS = 0.5;
/** What it costs to run between two points, and to walk no faster than people do by themselves, in m/s, and at most: somebody in a hurry makes quicker steps. */
const RUNS = 0.6;
const WALKS = { pace: 1.5, most: 1.3 } as const;
/** Whoever walks has both feet on the floor at some moment in every step, and never both of them off it. Seconds around a moment in which the first has to be, and after it for the second. */
const [BOTH, NEVER] = [0.3, 0.5];
/** How much it counts between two points how far somebody leans forward: a walk doesn't begin like a sprint. */
const UPRIGHT = 1.5;
/** Seconds between two searches. */
const SEARCHES = 0.1;
/** Another piece has to be this much better than the one that plays: a part of what that costs, and a bit. */
const BETTER = { part: 0.4, bit: 0.05 } as const;
/** Pictures around the moment that plays which are the same moment, really. */
const SAME = 15;
/** What it costs somebody who waits to do the same again that began less than so many pictures from it, and seconds until they don't know any more. */
const AGAIN = { near: 30, costs: 0.12 } as const;
const FORGETS = 5;
/** Seconds in which half of a difference goes away. */
const HALF = 0.1;
/** How much slower or faster than it was a recording may play, and how far the legs may turn away from it to go another way, in radians. */
const PLAYS = [0.8, 1.3] as const;
const WARPS = 0.7;
/** Seconds that a foot can leave the floor before it does in the recording: somebody who goes faster than that person needs it earlier. */
const SOON = 0.25;
/** Metres per second below which nobody goes anywhere. */
const GOES = 0.6;
/**
 * Whoever runs as hard as they can does that like the people who were recorded at full speed, and nobody was while they got going or in so small a place. So they make the
 * steps of those people, so many a second, and as long as this body needs them: at the least and at the most a part of what they were.
 */
const SPRINTS = { from: 5, steps: [3, 3.8], at: [3, 4.5], long: [0.25, 1.15] } as const;
/** Steps a second of somebody who runs like that at so many metres per second. As many as in a real sprint at a slower pace would be running on the spot. */
const rhythm = (v: number): number => mix(...SPRINTS.steps, clamp((v - SPRINTS.at[0]) / (SPRINTS.at[1] - SPRINTS.at[0]), 0, 1));

/** Somebody's way of waiting: how high the hips are, how far the back leans and how far the feet are apart. */
export interface Habit { hip: number; pitch: number; wide: number }

export interface Wish {
  /** How fast the body goes. */
  v: P2;
  /** Where it is in so many seconds, and how much further it wants to be turned then. */
  at: (u: number) => P2;
  turn: (u: number) => number;
  /** Where the feet are now and how fast they go over the floor, seen from the body: the left one first. */
  feet: readonly (P2 & { vx: number; vz: number })[] | null;
  habit: Habit;
  /** The people in the recordings that they wait like: see `Choice.who`. */
  whose?: number;
  /** From 0 to 1: they take their time, because nothing is being played. */
  calm: number;
  /** Seconds until they are to be in the air for a split step, if they are about to make one. */
  split: number | null;
  /** They run as hard as they can. */
  sprints?: boolean;
}

/** What a body looks like now, and how it goes on. */
export interface Flow { moment: Moment; going: Going }

interface Choice {
  /** For every moment that can be chosen: which piece, whether in a mirror, which picture. */
  piece: Uint16Array; mirrored: Uint8Array; at: Uint16Array;
  judged: Float32Array; habits: Float32Array; calm: Uint8Array;
  /** 1 for somebody who runs, however slowly. */
  runs: Uint8Array;
  /** Metres per second for somebody who runs as hard as they can, in one round of steps that repeats itself, and otherwise 0. */
  fast: Float32Array;
  /** One bit for whoever was recorded, or 0 for anybody: see `whoIs`. */
  who: Uint32Array;
  /** For every block of moments the least and the most of everything they are judged by. */
  least: Float32Array; most: Float32Array;
  /** The moments a little before a split step, with the picture in which they are off the floor. */
  jumps: readonly { i: number; top: number }[];
}
/** The people who wait for a serve are called `vp0`, `vp1` and so on. */
export const whoIs = (name: string): number => { const who = /^vp(\d+)(_\d+_waits|$)/.exec(name); return who ? 1 << Number(who[1]) : 0; };
/** And when they have just played it, their arms are still in a stroke: nobody waits like that. */
const PLAYED = 1 << 31;

/** Whether somebody in this piece runs at picture `t`, or is about to: one foot is off the floor before the other one is down. */
function runs(p: Piece, t: number): boolean {
  const up = (foot: 0 | 1, at: number): boolean => p.ups[foot]!.some(([a, b]) => at >= a && at < b);
  for (let at = t; at <= Math.min(p.long - 1, t + NEVER * FINE); at += 2) if (up(0, at) && up(1, at)) return true;
  for (let at = Math.max(0, t - BOTH * FINE); at <= Math.min(p.long - 1, t + BOTH * FINE); at += 2) {
    if (!up(0, at) && !up(1, at)) return false;
  }
  return true;
}

/** How fast the people ran who ran as hard as they could, more or less. */
const FULL = 6;
/** Pictures in a left and a right step of somebody who does, or 0: these people make the same ones over and over again. */
function roundsOf(piece: number): number {
  const p = moves().pieces[piece]!;
  const [a, b] = [p.ups[0]!.at(-2), p.ups[0]!.at(-3)];
  return p.name.includes('_run_fast') && a && b ? a[0] - b[0] : 0;
}

let made: Choice | null = null;
let madeOf: unknown = null;

/** Works out once what every moment that can be chosen is like. While the game loads, because it takes longer than a picture may. */
export function choices(): Choice {
  const m = moves();
  if (made && madeOf === m) return made;
  const last = PLACES.at(-1)! * ROWS;
  const all = m.pieces.reduce((n, p) => n + 2 * Math.max(0, Math.ceil((p.n - last - 1) / EVERY)), 0);
  const out = {
    piece: new Uint16Array(all), mirrored: new Uint8Array(all), at: new Uint16Array(all), judged: new Float32Array(all * MANY), habits: new Float32Array(all * HABITS), calm: new Uint8Array(all), runs: new Uint8Array(all), fast: new Float32Array(all), who: new Uint32Array(all),
    least: new Float32Array(Math.ceil(all / BLOCK) * MANY).fill(Infinity), most: new Float32Array(Math.ceil(all / BLOCK) * MANY).fill(-Infinity),
    jumps: [] as { i: number; top: number }[],
  };
  let i = 0;
  m.pieces.forEach((p, piece) => {
    const base = m.from[piece]!;
    const get = (row: number, k: number): number => m.rows[(base + clamp(row, 0, p.n - 1)) * WIDTH + k]!;
    const pace = (Math.hypot(get(p.n - 1, C.x) - get(0, C.x), get(p.n - 1, C.z) - get(0, C.z)) * ROWS) / (p.n - 1);
    for (const mirrored of [0, 1] as const) {
      const sign = mirrored ? -1 : 1;
      const feet = mirrored ? [C.footR, C.footL] : [C.footL, C.footR];
      for (let r = 0; r < p.n - last - 1; r += EVERY, i++) {
        const [x, z, front] = [get(r, C.x), get(r, C.z), get(r, C.front)];
        const [s, c] = [Math.sin(front), Math.cos(front)];
        const o = i * MANY;
        const seen = (k: number, dx: number, dz: number, by = 1): void => {
          out.judged[o + k] = sign * (dx * c - dz * s) * by;
          out.judged[o + k + 1] = (dx * s + dz * c) * by;
        };
        out.piece[i] = piece;
        out.mirrored[i] = mirrored;
        out.at[i] = r * PICTURES;
        out.calm[i] = p.calm;
        out.who[i] = whoIs(p.name) || (p.name.startsWith('vp') ? PLAYED : 0);
        out.runs[i] = Number(runs(p, r * PICTURES));
        out.fast[i] = pace > SPRINTS.from ? pace : 0;
        PLACES.forEach((u, k) => seen(2 * k, get(r + Math.round(u * ROWS), C.x) - x, get(r + Math.round(u * ROWS), C.z) - z));
        TURNS.forEach((u, k) => { out.judged[o + 8 + k] = sign * (get(r + Math.round(u * ROWS), C.front) - front); });
        const [a, b] = [Math.max(0, r - 1), Math.min(p.n - 1, r + 1)];
        const per = ROWS / (b - a);
        seen(10, get(b, C.x) - get(a, C.x), get(b, C.z) - get(a, C.z), per);
        feet.forEach((f, k) => {
          seen(FEET + 2 * k, get(r, f) - x, get(r, f + 1) - z);
          seen(FEET + 4 + 2 * k, get(b, f) - get(a, f), get(b, f + 1) - get(a, f + 1), per);
        });
        const apart = (row: number): number => Math.hypot(get(row, C.footL) - get(row, C.footR), get(row, C.footL + 1) - get(row, C.footR + 1));
        out.habits.set([get(r, C.hip), get(r, C.pitch), Math.min(apart(r), apart(r + WIDENS))], i * HABITS);
        for (const [up, down] of p.splits) {
          const top = (up + down) / 2;
          if (top - r * PICTURES > 12 && top - r * PICTURES < 32) out.jumps.push({ i, top });
        }
      }
    }
  });
  for (let j = 0; j < all; j++) {
    const b = Math.floor(j / BLOCK) * MANY;
    for (let k = 0; k < MANY; k++) {
      const value = (out.judged[j * MANY + k]! *= COUNTS[k]!);
      out.least[b + k] = Math.min(out.least[b + k]!, value);
      out.most[b + k] = Math.max(out.most[b + k]!, value);
    }
  }
  madeOf = m;
  return (made = out);
}

/** Hips, back and arms are blended when the recording changes. Feet make steps instead: `feet.ts`. */
const [SOFT, SOFTEST] = [C.hip, C.footL];
const MIXED = SOFTEST - SOFT;
/** From here on it is where the parts of the arms point: those turn from one way to the other, because halfway in between there may be nothing. */
const ARMS = C.upL - SOFT;

type Row = Float32Array;
/** The turn that takes `a` to `b`, two ways that somebody can point, as an axis that is as long as the angle. */
function turnOf(a: Row, i: number, b: Row, k: number, out: N3): N3 {
  const [ax, ay, az, bx, by, bz] = [a[i]!, a[i + 1]!, a[i + 2]!, b[k]!, b[k + 1]!, b[k + 2]!];
  out[0] = ay * bz - az * by;
  out[1] = az * bx - ax * bz;
  out[2] = ax * by - ay * bx;
  const sin = Math.hypot(...out);
  const angle = Math.atan2(sin, ax * bx + ay * by + az * bz);
  if (sin < 1e-4 && angle > 1) return ((out[0] = Math.PI), (out[1] = out[2] = 0), out);
  for (let j = 0; j < 3; j++) out[j]! *= sin < 1e-6 ? 0 : angle / sin;
  return out;
}
/** Turns what is at `i` in `row` like that. */
function turned(row: Row, i: number, by: Row, k: number): void {
  const angle = Math.hypot(by[k]!, by[k + 1]!, by[k + 2]!);
  if (angle < 1e-6) return;
  const [x, y, z, vx, vy, vz] = [by[k]! / angle, by[k + 1]! / angle, by[k + 2]! / angle, row[i]!, row[i + 1]!, row[i + 2]!];
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  const along = (x * vx + y * vy + z * vz) * (1 - c);
  row[i] = vx * c + (y * vz - z * vy) * s + x * along;
  row[i + 1] = vy * c + (z * vx - x * vz) * s + y * along;
  row[i + 2] = vz * c + (x * vy - y * vx) * s + z * along;
}
const axis: N3 = [0, 0, 0];

export class Mover {
  private piece = -1;
  private mirrored = false;
  /** The picture of the piece that plays. */
  private t = 0;
  private rate = 1;
  /** How far the legs are turned away from the recording. */
  private warp = 0;
  /** How long the steps are, as a part of what they were in the recording: only for whoever runs as hard as they can. */
  private long = 1;
  /** They run as hard as they can. */
  private sprints = false;
  private wait = 0;
  /** Seconds until a split step is over: nothing changes until then. */
  private jump = 0;
  /** Moments that began a little while ago, by piece and picture: the same bit over and over again looks like a machine. */
  private readonly had: { piece: number; t: number; ago: number }[] = [];
  /** What is still different from the recording, and how fast that changes. */
  private readonly off = new Float32Array(MIXED);
  private readonly offBy = new Float32Array(MIXED);
  private readonly is = new Float32Array(MIXED);
  private readonly by = new Float32Array(MIXED);
  private readonly row = new Float32Array(WIDTH);
  private readonly next = new Float32Array(WIDTH);
  /** What is looked for: see `Choice.judged`, and what somebody's habits are, with how much those count. */
  private readonly judged = new Float32Array(MANY);
  private readonly aim = { many: 0, waits: 0, hip: 1, hipBy: 0, pitch: 0, pitchBy: 0, wide: 0, wideBy: 0, calm: 0, busy: 0, runs: 0, whose: 0, whoseBy: 0, fast: false };
  /** How many times it changed to another piece. */
  changes = 0;

  /** `first`: seconds until the first search after the one at the beginning, so that not everybody searches in the same picture. */
  private readonly first: number;
  constructor(first = 0) { this.first = first; }

  reset(): void {
    this.piece = -1;
    this.warp = 0;
    this.long = 1;
    this.sprints = false;
    this.had.length = 0;
    this.jump = 0;
  }
  get on(): boolean { return this.piece >= 0; }
  /** They are in a split step that somebody really made. */
  get splits(): boolean { return this.jump > 0; }
  /** Which piece plays, for tests. */
  get plays(): string { return this.piece < 0 ? '' : `${moves().pieces[this.piece]!.name}${this.mirrored ? '*' : ''} ${this.t.toFixed(0)}`; }

  /** How far they are through a left and a right step. */
  get round(): number { return this.piece < 0 ? 0 : roundOf(this.piece, this.mirrored, this.t); }

  /** One picture further. Says how far the body turned in the recording meanwhile. */
  step(dt: number, wish: Wish): number {
    this.wait -= dt;
    this.jump = Math.max(0, this.jump - dt);
    for (const h of this.had) h.ago += dt;
    while (this.had[0] && this.had[0].ago > FORGETS) this.had.shift();
    const fresh = this.piece < 0;
    const changes = this.sprints !== (wish.sprints ?? false);
    this.sprints = wish.sprints ?? false;
    const all = this.sprints && !fresh ? roundsOf(this.piece) : 0;
    // The same round of steps again, for as long as they run.
    if (all && this.t + 1.2 * all >= moves().pieces[this.piece]!.long) this.t -= all;
    const over = !fresh && this.t + 3 >= moves().pieces[this.piece]!.long;
    if (fresh || over || (changes && this.sprints)) {
      this.search(wish, over || changes);
      this.wait = fresh ? SEARCHES + this.first : SEARCHES;
    } else if (this.jump <= 0 && wish.split !== null && this.leap(wish)) this.wait = SEARCHES;
    else if (this.wait <= 0 && this.jump <= 0) {
      this.search(wish, false);
      this.wait += SEARCHES;
    }
    const was = rowOf(this.piece, this.mirrored, this.t, this.row)[C.front]!;
    const [rx, rz] = this.speed();
    const [is, then] = [Math.hypot(wish.v.x, wish.v.z), Math.hypot(rx, rz)];
    const moving = is > GOES && then > GOES;
    const steps = this.sprints && all ? (rhythm(is) * all) / 2 / FINE : 0;
    const rate = this.jump > 0 || !moving ? 1 : steps || clamp(is / then, ...PLAYS);
    this.long += ((steps ? clamp(is / (then * this.rate), ...SPRINTS.long) : 1) - this.long) * (1 - Math.exp(-14 * dt));
    this.rate += (rate - this.rate) * (1 - Math.exp(-10 * dt));
    const warp = moving ? clamp(wrap(Math.atan2(wish.v.x, wish.v.z) - Math.atan2(rx, rz)), -WARPS, WARPS) : 0;
    this.warp += (warp - this.warp) * (fresh ? 1 : 1 - Math.exp(-8 * dt));
    this.t = Math.min(this.t + FINE * dt * this.rate, moves().pieces[this.piece]!.long - 1);
    // What was different at the last change goes away.
    const y = (2 * Math.LN2) / HALF;
    const e = Math.exp(-y * dt);
    rowOf(this.piece, this.mirrored, this.t, this.row);
    for (let k = 0; k < MIXED; k++) {
      const j = this.offBy[k]! + this.off[k]! * y;
      this.off[k] = e * (this.off[k]! + j * dt);
      this.offBy[k] = e * (this.offBy[k]! - j * y * dt);
    }
    for (let k = ARMS; k < MIXED; k += 3) {
      turned(this.row, SOFT + k, this.off, k);
      turnOf(this.is, k, this.row, SOFT + k, axis);
      for (let i = 0; i < 3; i++) {
        this.by[k + i] = dt > 1e-5 && !fresh ? axis[i]! / dt : 0;
        this.is[k + i] = this.row[SOFT + k + i]!;
      }
    }
    for (let k = 0; k < ARMS; k++) {
      const value = this.row[SOFT + k]! + this.off[k]!;
      this.by[k] = dt > 1e-5 && !fresh ? (value - this.is[k]!) / dt : 0;
      this.is[k] = value;
      this.row[SOFT + k] = value;
    }
    return this.row[C.front]! - was;
  }

  /** How fast the body goes in the recording, from the row that is in `row`. */
  private speed(): [number, number] {
    const { long } = moves().pieces[this.piece]!;
    const [a, b] = [Math.max(0, this.t - 1.5), Math.min(long - 1, this.t + 1.5)];
    const [x, z] = [rowOf(this.piece, this.mirrored, a, this.next)[C.x]!, this.next[C.z]!];
    rowOf(this.piece, this.mirrored, b, this.next);
    const per = FINE / Math.max(0.5, b - a);
    const [dx, dz] = [(this.next[C.x]! - x) * per, (this.next[C.z]! - z) * per];
    const [s, c] = [Math.sin(this.row[C.front]!), Math.cos(this.row[C.front]!)];
    return [dx * c - dz * s, dx * s + dz * c];
  }

  /** Writes down what is looked for. */
  private asks(wish: Wish): void {
    const { judged: q, aim } = this;
    const { habit, calm, feet, v } = wish;
    let far = 0;
    aim.fast = wish.sprints ?? false;
    // A walk may play faster than it was: then somebody is looked for who goes slower.
    const faster = mix(1, clamp(Math.hypot(v.x, v.z) / WALKS.pace, 1, WALKS.most), calm);
    PLACES.forEach((u, k) => {
      const { x, z } = wish.at(u / faster);
      q[2 * k] = x;
      q[2 * k + 1] = z;
      far = Math.max(far, Math.hypot(x, z) / u);
    });
    TURNS.forEach((u, k) => { q[8 + k] = wish.turn(u / faster); });
    q[10] = v.x / faster;
    q[11] = v.z / faster;
    feet?.forEach((f, k) => {
      q[FEET + 2 * k] = f.x;
      q[FEET + 2 * k + 1] = f.z;
      q[FEET + 4 + 2 * k] = f.vx;
      q[FEET + 5 + 2 * k] = f.vz;
    });
    if (aim.fast) {
      // Whoever was recorded went faster: what counts is which way they go and where their feet are.
      const full = (k: number, pace: number): void => {
        const by = pace / Math.max(0.1, Math.hypot(q[k]!, q[k + 1]!));
        q[k]! *= by;
        q[k + 1]! *= by;
      };
      PLACES.forEach((u, k) => full(2 * k, FULL * u));
      const is = Math.hypot(v.x, v.z);
      const long = clamp((is / FULL) * (SPRINTS.steps[1] / rhythm(is)), ...SPRINTS.long);
      full(10, FULL);
      for (let k = FEET; k < FEET + 4; k++) q[k]! /= long;
    }
    for (let k = 0; k < MANY; k++) q[k]! *= COUNTS[k]!;
    aim.many = feet ? (aim.fast ? FEET + 4 : MANY) : FEET;
    aim.waits = 1 - smooth((Math.max(far, Math.hypot(v.x, v.z)) - 0.35) / 0.8);
    // Half from how they are now, so that nobody goes up and down all the time.
    const now = this.piece < 0 ? 0 : 0.5;
    aim.hip = mix(habit.hip, this.is[C.hip - SOFT]!, now);
    aim.hipBy = mix(1.6, 3.4, aim.waits) ** 2;
    aim.pitch = mix(habit.pitch, this.is[C.pitch - SOFT]!, now);
    aim.pitchBy = mix(mix(0.35, 0.75, aim.waits), UPRIGHT, calm) ** 2;
    aim.wide = habit.wide;
    aim.wideBy = aim.waits * 9;
    aim.calm = (1 - calm) * CALM;
    aim.busy = calm * mix(CALM, STANDS, aim.waits);
    aim.runs = calm * RUNS;
    aim.whose = wish.whose ?? 0;
    aim.whoseBy = wish.whose ? aim.waits * WHOSE : 0;
  }

  /** What it costs to go on with moment `i`, or something above `most`: nothing when it is exactly what was asked for. */
  private cost(all: Choice, i: number, most: number): number {
    const { judged: q, aim } = this;
    const { habits, judged } = all;
    const h = i * HABITS;
    const [hip, pitch, wide] = [habits[h]! - aim.hip, habits[h + 1]! - aim.pitch, habits[h + 2]! - aim.wide];
    const like = all.who[i]! === 0 || (all.who[i]! & aim.whose) !== 0;
    let sum = (all.calm[i] ? aim.calm : aim.busy) + (like ? 0 : aim.whoseBy) + (all.runs[i] ? aim.runs : 0) + hip * hip * aim.hipBy + pitch * pitch * aim.pitchBy + wide * wide * aim.wideBy;
    for (let k = 0, o = i * MANY; k < aim.many && sum < most; k++, o++) {
      const d = judged[o]! - q[k]!;
      sum += d * d;
    }
    return sum;
  }

  /** Whether some moment of block `b` may cost less than `most`. */
  private hopes(all: Choice, b: number, most: number): boolean {
    const { judged: q, aim: { many } } = this;
    const { least, most: high } = all;
    let sum = 0;
    for (let k = 0, o = b * MANY; k < many; k++, o++) {
      const d = Math.max(least[o]! - q[k]!, q[k]! - high[o]!, 0);
      sum += d * d;
      if (sum >= most) return false;
    }
    return true;
  }

  private search(wish: Wish, over: boolean): void {
    const all = choices();
    const { aim: { waits }, had } = (this.asks(wish), this);
    let least = Infinity;
    let best = -1;
    if (this.piece >= 0 && !over) {
      const here = this.here(all);
      if (here >= 0) least = this.cost(all, here, Infinity) * BETTER.part - BETTER.bit;
    }
    const many = all.piece.length;
    for (let b = 0; b * BLOCK < many && least > 0; b++) {
      if (!this.hopes(all, b, least)) continue;
      for (let i = b * BLOCK; i < Math.min(many, (b + 1) * BLOCK); i++) {
        if (this.sprints && !all.fast[i]) continue;
        let c = this.cost(all, i, least);
        if (c >= least) continue;
        const [piece, at] = [all.piece[i]!, all.at[i]!];
        if (piece === this.piece && Math.abs(at - this.t) < SAME && !!all.mirrored[i] === this.mirrored) continue;
        if (waits > 0) for (const h of had) if (h.piece === piece && Math.abs(h.t - at) < AGAIN.near) c += waits * AGAIN.costs;
        if (c < least) [least, best] = [c, i];
      }
    }
    if (best >= 0) this.change(all.piece[best]!, !!all.mirrored[best], all.at[best]!);
  }

  /** The moment to choose from that is nearest to the one that plays. */
  private here(all: Choice): number {
    const at = Math.round(this.t / PICTURES / EVERY) * PICTURES * EVERY;
    let [lo, hi] = [0, all.piece.length - 1];
    const rank = (piece: number, mirrored: number, t: number): number => (piece * 2 + mirrored) * 65536 + t;
    const wanted = rank(this.piece, this.mirrored ? 1 : 0, at);
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = rank(all.piece[mid]!, all.mirrored[mid]!, all.at[mid]!);
      if (r === wanted) return mid;
      if (r < wanted) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }

  /** A split step in time, when there is one that fits. */
  private leap(wish: Wish): boolean {
    const all = choices();
    this.asks(wish);
    let least = LEAPS;
    let best: { i: number; top: number } | null = null;
    for (const j of all.jumps) {
      const late = Math.abs((j.top - all.at[j.i]!) / FINE - wish.split!);
      if (late > 0.06) continue;
      const c = this.cost(all, j.i, least) + late;
      if (c < least) [least, best] = [c, j];
    }
    if (!best) return false;
    this.change(all.piece[best.i]!, !!all.mirrored[best.i], best.top - wish.split! * FINE);
    this.jump = wish.split! + LANDS;
    return true;
  }

  private change(piece: number, mirrored: boolean, t: number): void {
    const fresh = this.piece < 0;
    this.piece = piece;
    this.mirrored = mirrored;
    this.t = t;
    if (fresh) {
      this.off.fill(0);
      this.offBy.fill(0);
      return;
    }
    this.changes++;
    this.had.push({ piece, t, ago: 0 });
    rowOf(piece, mirrored, t, this.row);
    rowOf(piece, mirrored, t + 1, this.next);
    for (let k = 0; k < ARMS; k++) {
      this.off[k] = this.is[k]! - this.row[SOFT + k]!;
      this.offBy[k] = clamp(this.by[k]! - (this.next[SOFT + k]! - this.row[SOFT + k]!) * FINE, -8, 8);
    }
    for (let k = ARMS; k < MIXED; k += 3) {
      this.off.set(turnOf(this.row, SOFT + k, this.is, k, axis), k);
      turnOf(this.row, SOFT + k, this.next, SOFT + k, axis);
      for (let i = 0; i < 3; i++) this.offBy[k + i] = clamp(this.by[k + i]! - axis[i]! * FINE, -8, 8);
    }
  }

  flow(): Flow {
    const { piece, mirrored, t, row, rate } = this;
    const [s, c] = [Math.sin(row[C.front]!), Math.cos(row[C.front]!)];
    const [sw, cw] = [Math.sin(this.warp), Math.cos(this.warp)];
    const [vx, vz] = this.speed();
    /** Which way they go there, and how much shorter the steps are. */
    const pace = Math.max(0.1, Math.hypot(vx, vz));
    const less = (this.long - 1) / pace ** 2;
    /** From the recording to somebody who looks to the front, with the legs turned the way they go. */
    const seen = (x: number, z: number): P2 => {
      const [gx, gz] = [x * c - z * s, x * s + z * c];
      const on = (gx * vx + gz * vz) * less;
      const [lx, lz] = [gx + on * vx, gz + on * vz];
      return { x: lx * cw + lz * sw, z: lz * cw - lx * sw };
    };
    const way = (k: number): N3 => {
      const long = Math.hypot(row[k]!, row[k + 1]!, row[k + 2]!) || 1;
      return [row[k]! / long, row[k + 1]! / long, row[k + 2]! / long];
    };
    /** Where a foot that is going to leave the floor soon comes down after that. */
    const next = (i: 0 | 1, { from, to }: { from: number; to: number }): Landing | undefined => {
      const goes = (to - t) / FINE / rate;
      if (goes > SOON || to - t > t - from || to >= moves().pieces[piece]!.long) return undefined;
      const [x, z] = standOf(piece, mirrored, i, to + 0.5);
      return { ...seen(x - row[C.x]!, z - row[C.z]!), lifts: Infinity, left: (stepOf(piece, mirrored, i, to + 0.5).to - t) / FINE / rate };
    };
    const foot = (i: 0 | 1): [Sole, Landing] => {
      const o = i ? C.footR : C.footL;
      const step = stepOf(piece, mirrored, i, t);
      const [x, z, yaw] = step.up ? [row[o]!, row[o + 1]!, row[o + 3]!] : standOf(piece, mirrored, i, t);
      const [tx, tz] = step.up ? standOf(piece, mirrored, i, t) : [x, z];
      return [
        {
          ...seen(x - row[C.x]!, z - row[C.z]!), yaw: wrap(yaw - row[C.front]!) + this.warp, lift: Math.max(0, row[o + 4]!),
          up: step.up ? Math.max(0, row[o + 2]!) * smooth(Math.min(t - step.from, step.to - t) / 3) : 0,
          k: step.up ? clamp((t - step.from) / Math.max(1, step.to - step.from), 0, 1) : -1,
        },
        { ...seen(tx - row[C.x]!, tz - row[C.z]!), left: step.up ? (step.to - t) / FINE / rate : 0, lifts: step.up || step.to >= moves().pieces[piece]!.long ? Infinity : (step.to - t) / FINE / rate, next: step.up ? undefined : next(i, step) },
      ];
    };
    const [[left, leftTo], [right, rightTo]] = [foot(0), foot(1)];
    return {
      moment: {
        root: { x: 0, z: 0 }, hip: row[C.hip]!, yaw: row[C.yaw]! + 0.75 * this.warp, twist: row[C.twist]! + 0.2 * this.warp, pitch: row[C.pitch]!, lean: row[C.lean]!,
        upL: way(C.upL), foreL: way(C.foreL), upR: way(C.upR), foreR: way(C.foreR), racket: [0, 0, 1], hold: 0, feet: [left, right],
      },
      going: { root: { x: (vx * cw + vz * sw) * rate * this.long, z: (vz * cw - vx * sw) * rate * this.long }, feet: [leftTo, rightTo] },
    };
  }
}
/** What a split step may cost at most, or it doesn't fit how somebody stands; and seconds after its highest point in which nothing else begins. */
const LEAPS = 1.6;
const LANDS = 0.32;
