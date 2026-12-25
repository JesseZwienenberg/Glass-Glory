/**
 * Looks for the right answer to a position, and decides whether there is a puzzle in it. Slow and
 * thorough: this runs in `tools/puzzles.ts`, never on the phone.
 */
import { decide } from '../sim/policy.ts';
import { newChoice, type Choice, type Rally } from '../sim/rally.ts';
import { hash } from '../sim/rng.ts';
import { rollOnce } from '../sim/rollout.ts';
import { facing, teamOf } from '../sim/court.ts';
import { legalShots } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import type { ContactKind } from '../sim/contact.ts';
import { clampTarget, plainChoice, powerOf, withPower, withSpot } from '../match/options.ts';
import { newField, openSpot, theirReach } from '../match/read.ts';
import { asSeen } from '../match/review.ts';
import { rewind } from '../match/session.ts';
import type { Position } from './position.ts';
import { SOLVED, type Point } from './types.ts';

/** How far ahead the answer has to be of every other idea, in chance to win the point. */
export const CLEAR = 0.08;
/** Two targets closer than this are the same idea. */
const NEAR = 2;
/** Shots that do the same job. */
const JOBS: Record<Shot, number> = {
  serve: 0, return: 1, ground: 1, bajada: 1, chiquita: 2, lob: 3, boast: 3, volley: 4, block: 4, drop: 5, bandeja: 6, vibora: 6, smash: 7, kick: 7,
};

export interface Found {
  best: Choice;
  value: number;
  /** What it is about: this shot, wherever it goes; this spot, whatever you hit; or both. */
  point: Point;
  /** The best other idea. */
  second: Choice;
  /** How far the answer is ahead of it. */
  gap: number;
  /** The wrong answer that ordinary players choose most. */
  tempting: Choice;
  /** What it gives away. */
  cost: number;
  /** Share of players around this level who find it by themselves. */
  found: number;
}

class Try {
  readonly choice: Choice;
  readonly wins: number[] = [];
  private sum = 0;
  constructor(choice: Choice) {
    this.choice = choice;
  }
  get value(): number {
    return this.sum / Math.max(1, this.wins.length);
  }
  run(r: Rally, seed: number, to: number): this {
    for (let k = this.wins.length; k < to; k++) {
      const w = rollOnce(r, this.choice, hash(seed, k, 0x5eed));
      this.wins.push(w);
      this.sum += w;
    }
    return this;
  }
}

/** By how much `a` beats `b` with the same luck, and the standard error of that. */
function lead(a: Try, b: Try): { mean: number; se: number } {
  const n = Math.min(a.wins.length, b.wins.length);
  let s = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const d = a.wins[i]! - b.wins[i]!;
    s += d;
    s2 += d * d;
  }
  const mean = s / n;
  return { mean, se: Math.sqrt(Math.max(1 / n, s2 / n - mean * mean) / n) };
}

const by = (a: Try, b: Try): number => b.value - a.value;
const sameJob = (a: Choice, b: Choice): boolean => a.contact === b.contact && JOBS[a.shot] === JOBS[b.shot];
const samePlace = (a: Choice, b: Choice): boolean => Math.hypot(a.tx - b.tx, a.ty - b.ty) < NEAR;

/** Every shot, soft, normal and hard, to the usual targets and to the floor they leave open. */
function everything(r: Rally): Choice[] {
  const dir = facing(teamOf(r.hitter));
  const out: Choice[] = [];
  const fields = [newField(), newField()] as const;
  r.contacts.forEach((c, kind) => {
    if (!c.ok) return;
    for (const { name: shot, targets } of legalShots(c, r.isReturn))
      for (const power of [-0.6, 0, 0.6]) {
        const base = withPower({ contact: kind as ContactKind, shot, risk: 'normal', tx: 0, ty: 7 * dir, px: NaN, py: NaN }, power);
        for (const [x, y] of targets) out.push(withSpot(r, { ...base, tx: x * dir, ty: y * dir }));
        const [a, b] = theirReach(r, base, fields);
        const open = openSpot(a, b, dir);
        if (open) out.push(withSpot(r, { ...base, tx: open.x, ty: open.y }));
      }
  });
  return out;
}

/** Small changes to a choice, to end up on top of the hill and not on its side. */
function around(r: Rally, c: Choice): Choice[] {
  const out: Choice[] = [];
  const add = (dx: number, dy: number, dp: number): void => {
    const power = Math.round(Math.max(-1, Math.min(1, powerOf(c) + dp)) * 100) / 100;
    const [tx, ty] = clampTarget(r, c.shot, c.tx + dx, c.ty + dy);
    out.push(withSpot(r, withPower({ ...c, tx, ty }, power)));
  };
  for (const [dx, dy] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as const) add(dx, dy, 0);
  for (const dp of [-0.35, 0.35]) add(0, 0, dp);
  return out;
}

export const seenAt = (p: Position): Rally => asSeen(rewind(p.setup, p.me, p.log, p.at).rally);

/** The puzzle in this position, or null when there is none. */
export function study(p: Position): Found | null {
  const r = seenAt(p);
  const seed = hash(p.setup.seed, p.at, 3);
  const all = everything(r).map((c) => new Try(c).run(r, seed, 10)).sort(by);
  let field = all.slice(0, 40);
  for (const t of field) t.run(r, seed, 40);
  field.sort(by);
  const plain = new Try(plainChoice(r)).run(r, seed, 200);
  field = field.slice(0, 16);
  for (const t of field) t.run(r, seed, 120);
  field.sort(by);
  if (field[0]!.value - plain.value < CLEAR) return null;
  const hill = around(r, field[0]!.choice).map((c) => new Try(c).run(r, seed, 120));
  const best = [field[0]!, ...hill].map((t) => t.run(r, seed, 240)).sort(by)[0]!;

  // Is it about the shot, about the spot, or only about the two together? The widest idea counts.
  const others = [...field, ...all.slice(16, 40)];
  const rival = (same: (a: Choice, b: Choice) => boolean): Try | undefined => {
    const list = others.filter((t) => !same(t.choice, best.choice)).sort(by).slice(0, 5);
    return list.map((t) => t.run(r, seed, 240)).sort(by)[0];
  };
  const ideas: [Point, Try | undefined][] = [
    ['shot', rival(sameJob)], ['spot', rival(samePlace)], ['both', rival((a, b) => sameJob(a, b) && samePlace(a, b))],
  ];
  const clear = ideas.find(([, t]) => t && best.value - t.value >= CLEAR);
  if (!clear) return null;

  // The winner of a selection has been lucky. From here on only new play-outs count.
  const fresh = (c: Choice): Try => new Try(c).run(r, hash(seed, 99), 1000);
  const answer = fresh(best.choice);
  const [point, t] = clear;
  const second = fresh(t!.choice);
  const ahead = lead(answer, second);
  if (ahead.mean < CLEAR || ahead.mean < 3.5 * ahead.se) return null;
  if (lead(answer, fresh(plain.choice)).mean < CLEAR) return null;

  // What do ordinary players do here?
  const votes = new Map<string, { choice: Choice; n: number }>();
  const here = rewind(p.setup, p.me, p.log, p.at).rally;
  const VOTERS = 60;
  for (let k = 0; k < VOTERS; k++) {
    here.seed = hash(seed, k, 8);
    const c = decide(here, newChoice());
    const key = [c.contact, c.shot, c.risk, c.tx, c.ty].join();
    const vote = votes.get(key) ?? { choice: withSpot(r, withPower({ ...c }, powerOf(c))), n: 0 };
    vote.n++;
    votes.set(key, vote);
  }
  let found = 0;
  let tempting: { choice: Choice; n: number; cost: number } | null = null;
  for (const v of votes.values()) {
    const cost = lead(answer, new Try(v.choice).run(r, hash(seed, 99), 150)).mean;
    if (cost < SOLVED) found += v.n;
    else if (cost >= CLEAR && (!tempting || v.n > tempting.n)) tempting = { ...v, cost };
  }
  if (!tempting) return null;
  const cost = lead(answer, fresh(tempting.choice)).mean;
  if (cost < CLEAR) return null;
  return { best: best.choice, value: answer.value, point, second: second.choice, gap: ahead.mean, tempting: tempting.choice, cost, found: found / VOTERS };
}
