/**
 * How people walk, run and stand, played from recordings (`gaits.ts`): everything goes around with the steps, from 0 to 1 for a left and a right one,
 * and begins when the ball of the left foot comes down. In between two speeds that were recorded it is a mix of both.
 */
import { GAITS } from './gaits.ts';
import { clamp, mix } from './space.ts';

type Row = readonly number[];

/** One recording. Metres for legs of 1.8 m people, x to the left, y up, z forward; angles are pitch, yaw and roll in radians. */
export interface Move {
  /** Metres a second, metres for a left and a right step, and which part of that time the ball of a foot stands on the floor. */
  speed: number; stride: number; duty: number;
  /** A foot: how far the heel is up while it stands (`stand`) and while it goes (`lift`), and how far on its way and how high it is then. */
  stand: Row; way: Row; up: Row; lift: Row;
  /** The body: the hips from where they are when somebody stands, how they and the chest are turned. */
  hips: readonly Row[]; pelvis: readonly Row[]; chest: readonly Row[];
  /** The left arm: from the shoulder to the hand, in lengths of an arm, and where the elbow points. The right one does the same half a round later. */
  arm: readonly Row[];
}
/** `idle` has hips, pelvis and chest of somebody who waits, five times a second. */
export interface Recorded { idle: readonly Row[]; moves: readonly Move[] }

/** A smooth line through four numbers, between the middle two. */
const through = (a: number, b: number, c: number, d: number, k: number): number => b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)));

/** A row of poses that repeats itself, at `at` from 0 to 1. */
function around(rows: readonly Row[], at: number, out: number[]): number[] {
  const n = rows.length;
  const x = (at - Math.floor(at)) * n;
  const i = Math.floor(x) % n;
  const [a, b, c, d] = [rows[(i + n - 1) % n]!, rows[i]!, rows[(i + 1) % n]!, rows[(i + 2) % n]!];
  for (let k = 0; k < b.length; k++) out[k] = through(a[k]!, b[k]!, c[k]!, d[k]!, x - Math.floor(x));
  return out;
}

/** A row from its beginning (0) to its end (1). */
function along(row: Row, at: number): number {
  const x = clamp(at, 0, 1) * (row.length - 1);
  const i = Math.min(row.length - 2, Math.floor(x));
  return mix(row[i]!, row[i + 1]!, x - i);
}

const [one, two]: [number[], number[]] = [[], []];

/** Somebody's way of moving at one speed. Ask for it again when the speed changes: `at` keeps nothing. */
export class Gait {
  private readonly of: Recorded;
  private a!: Move;
  private b!: Move;
  private k = 0;

  constructor(woman: boolean) {
    this.of = GAITS[woman ? 'w' : 'm'];
    this.at(1);
  }

  /** Metres a second, for somebody of 1.8 m. */
  at(speed: number): this {
    const { moves } = this.of;
    let i = 0;
    while (i < moves.length - 2 && moves[i + 1]!.speed < speed) i++;
    [this.a, this.b] = [moves[i]!, moves[i + 1]!];
    this.k = clamp((speed - this.a.speed) / (this.b.speed - this.a.speed), 0, 1);
    return this;
  }

  /** Which part of a round a foot stands. */
  get duty(): number {
    return mix(this.a.duty, this.b.duty, this.k);
  }

  /** The foot, `k` of the way through the time that it stands or goes. */
  foot(what: 'stand' | 'way' | 'up' | 'lift', k: number): number {
    return mix(along(this.a[what], k), along(this.b[what], k), this.k);
  }

  /** The body at this moment of a round. */
  body(what: 'hips' | 'pelvis' | 'chest' | 'arm', phase: number): number[] {
    around(this.a[what], phase, one);
    around(this.b[what], phase, two);
    return one.slice(0, this.a[what][0]!.length).map((x, i) => mix(x, two[i]!, this.k));
  }

  /** Hips, pelvis and chest of somebody who waits, `t` seconds after they began to: three numbers each. */
  idle(t: number): number[] {
    const { idle } = this.of;
    return around(idle, (t * 5) / idle.length, one).slice(0, 9);
  }
}
