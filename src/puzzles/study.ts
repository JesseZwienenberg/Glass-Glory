/**
 * Looks for the right answer to a position, and decides whether there is a puzzle in it. Slow and
 * thorough: this runs in `tools/puzzles.ts`, never on the phone.
 */
import { decide } from '../sim/policy.ts';
import { newChoice, type Choice, type Rally } from '../sim/rally.ts';
import { Rng, hash } from '../sim/rng.ts';
import { aimed, rollOnce } from '../sim/rollout.ts';
import { facing, teamOf } from '../sim/court.ts';
import { SHOT_SPECS, allIdeasFor, spotsFor } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import type { ContactKind } from '../sim/contact.ts';
import { clampTarget, listed, powerOf, spinOf, withPower, withSpin, withSpot } from '../match/options.ts';
import { blurFor, lightOf, newField, newLight, openOptions, startChoice, theirReach, type Field } from '../match/read.ts';
import { rewind } from '../match/session.ts';
import { rallyAt } from './position.ts';
import { markOf, roomFor, type Position } from './types.ts';

/** How far ahead the answer has to be of every other idea, in chance to win the point. */
export const CLEAR = 0.1;
/** Two targets closer than this are the same idea. */
const NEAR = 2;
/** Shots that do the same job. */
const JOBS: Record<Shot, number> = {
  serve: 0, return: 1, ground: 1, bajada: 1, chiquita: 2, lob: 3, boast: 3, volley: 4, block: 4, drop: 5, bandeja: 6, vibora: 6, smash: 7, kick: 7, rulo: 8, tweener: 9, sidewall: 3, tapout: 10, touch: 10, hook: 11, front: 9,
};
/** A volley with hardly any power is a drop. */
const jobOf = (c: Choice): number => (c.shot === 'volley' && powerOf(c) <= -0.75 ? JOBS.drop : JOBS[c.shot]);

export interface Found {
  best: Choice;
  value: number;
  /** The best other idea. */
  second: Choice;
  /** How far the answer is ahead of it. */
  gap: number;
  room: number;
  /** The wrong answer that ordinary players choose most. */
  tempting: Choice;
  /** What it gives away. */
  cost: number;
  /** How well players around this level do by themselves, from 0 to 1. Almost right counts for a part. */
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
  /** Starts all over with other luck. */
  again(r: Rally, seed: number, to: number): this {
    this.wins.length = 0;
    this.sum = 0;
    return this.run(r, seed, to);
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
const sameJob = (a: Choice, b: Choice): boolean => a.contact === b.contact && jobOf(a) === jobOf(b);
const samePlace = (a: Choice, b: Choice): boolean => Math.hypot(a.tx - b.tx, a.ty - b.ty) < NEAR;
const sameShot = (a: Choice, b: Choice): boolean => a.contact === b.contact && a.shot === b.shot && jobOf(a) === jobOf(b);
const sameIdea = (a: Choice, b: Choice): boolean => sameJob(a, b) && samePlace(a, b);

/** Every shot on the list, from soft to full power and with less and more spin, to the usual targets and to where they are least at ease. */
function everything(r: Rally): Choice[] {
  const out = openOptions(r);
  r.contacts.forEach((c, kind) => {
    if (!c.ok) return;
    for (const shot of listed(c, r.isReturn))
      for (const idea of allIdeasFor(SHOT_SPECS[shot], c))
        for (const [x, y] of spotsFor(idea, c)) out.push(aimed(idea, kind as ContactKind, x, y));
  });
  // On the screen everybody runs to the usual spot unless they say otherwise, so here too.
  return out.map((c) => withSpot(r, withPower(c, powerOf(c))));
}

/** Small changes to a choice, to end up on top of the hill and not on its side. */
function around(r: Rally, c: Choice): Choice[] {
  const out: Choice[] = [];
  const add = (dx: number, dy: number, dp: number, ds = 0): void => {
    const power = Math.round(Math.max(-1, Math.min(1, powerOf(c) + dp)) * 100) / 100;
    const [tx, ty] = clampTarget(r, c.shot, c.tx + dx, c.ty + dy, c.contact);
    out.push(withSpot(r, withSpin(withPower({ ...c, tx, ty }, power), Math.round((spinOf(c) + ds) * 100) / 100)));
  };
  for (const [dx, dy] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as const) add(dx, dy, 0);
  for (const dp of [-0.35, 0.35]) add(0, 0, dp);
  for (const ds of [-0.3, 0.3]) add(0, 0, 0, ds);
  return out;
}

/** The same shot all over the court, soft, normal and hard. */
function anywhere(r: Rally, c: Choice): Choice[] {
  const dir = facing(teamOf(r.hitter));
  return [-3.8, -1.3, 1.3, 3.8].flatMap((x) => [2.5, 4.3, 6.2].flatMap((y) => [-0.5, 0, 0.5].map((power) => {
    const [tx, ty] = clampTarget(r, c.shot, x, y * dir, c.contact);
    return withSpot(r, withPower({ ...c, tx, ty }, power));
  })));
}

/** The puzzle in this position, or null when there is none. */
export function study(p: Position): Found | null {
  const r = rallyAt(p);
  const seed = hash(p.setup.seed, p.at, 3);
  const all = everything(r).map((c) => new Try(c).run(r, seed, 10)).sort(by);
  let field = all.slice(0, 40);
  for (const t of field) t.run(r, seed, 40);
  field.sort(by);
  const plain = new Try(startChoice(r)).run(r, seed, 200);
  field = field.slice(0, 16);
  for (const t of field) t.run(r, seed, 120);
  field.sort(by);
  if (field[0]!.value - plain.value < CLEAR) return null;
  // The best two shots get a look at the whole court: their usual targets leave a lot of it out.
  const shots = field.filter((t, i) => field.findIndex((x) => sameShot(x.choice, t.choice)) === i).slice(0, 2);
  const wide = shots.flatMap((t) => anywhere(r, t.choice)).map((c) => new Try(c).run(r, seed, 40)).sort(by).slice(0, 8);
  field.push(...wide.map((t) => t.run(r, seed, 120)));
  field.sort(by);
  // The three best ideas, each from the top of its own hill: which one is ahead may change on the way up.
  const ideas = field.filter((t, i) => field.findIndex((x) => sameIdea(x.choice, t.choice)) === i).slice(0, 3);
  const hills = ideas.map((t) => [t, ...around(r, t.choice).map((c) => new Try(c).run(r, seed, 120))].sort(by).slice(0, 3));
  const top = hills.flat().map((t) => t.run(r, seed, 240)).sort(by).slice(0, 5);
  if (top[0]!.value - plain.value < CLEAR) return null;
  // The first of so many has been lucky as well as good, so the best few play once more, with new luck.
  const best = top.map((t) => new Try(t.choice).run(r, hash(seed, 98), 1000)).sort(by)[0]!;
  best.again(r, seed, 240);

  // Is it about the shot, about the spot, or only about the two together? The widest idea counts.
  const others = [...field, ...all.slice(16, 40)];
  const rival = (same: (a: Choice, b: Choice) => boolean): Try | undefined => {
    const list = others.filter((t) => !same(t.choice, best.choice)).sort(by).slice(0, 5);
    return list.map((t) => t.run(r, seed, 240)).sort(by)[0];
  };
  const next = [rival(sameJob), rival(samePlace), rival(sameIdea)].find((t) => t && best.value - t.value >= CLEAR);
  if (!next) return null;

  // The winner of a selection has been lucky. From here on only new play-outs count.
  const fresh = (c: Choice): Try => new Try(c).run(r, hash(seed, 99), 1000);
  const answer = fresh(best.choice);
  const second = fresh(next.choice);
  const ahead = lead(answer, second);
  if (ahead.mean < CLEAR || ahead.mean < 3.5 * ahead.se) return null;
  if (lead(answer, fresh(plain.choice)).mean < CLEAR) return null;

  const room = roomFor(ahead.mean);
  if (lightIsEnough(p, r, plain.choice, answer, hash(seed, 99), room)) return null;
  if (!forgiving(r, answer, hash(seed, 99), room)) return null;
  const crowd = ask(p, r, seed, answer, room);
  if (!crowd) return null;
  const cost = lead(answer, fresh(crowd.tempting)).mean;
  if (cost < CLEAR) return null;
  return { best: best.choice, value: answer.value, second: second.choice, gap: ahead.mean, room, tempting: crowd.tempting, cost, found: crowd.found };
}

/**
 * Is the idea enough? Somebody who sees it but aims a step to the side, or hits a little harder, has
 * to be right as well. A puzzle is not a test of a steady thumb.
 */
function forgiving(r: Rally, answer: Try, seed: number, room: number): boolean {
  const near = around(r, answer.choice).map((c) => {
    const { mean, se } = lead(answer, new Try(c).run(r, seed, 300));
    return markOf(mean, se, room);
  });
  return near.filter((m) => m === 'solved').length >= 4 && near.filter((m) => m === 'missed').length <= 1;
}

/** Where the light on the floor is brightest for this choice, as I see it on my screen. */
function brightest(p: Position, r: Rally, c: Choice, fields: readonly [Field, Field]): { x: number; y: number } | null {
  const blur = blurFor(r.ctx.seats[p.me]!);
  return lightOf(...theirReach(r, c, fields), blur, facing(teamOf(r.hitter)), newLight()).spot;
}

/**
 * Does it take no more than dragging the shot that the screen starts with onto the light? Then the
 * screen gives the answer away. Tried with a steady thumb and with an unsteady one.
 */
function lightIsEnough(p: Position, r: Rally, plain: Choice, answer: Try, seed: number, room: number): boolean {
  const spot = brightest(p, r, plain, [newField(), newField()]);
  if (!spot) return false;
  const solves = ([dx, dy]: readonly [number, number], runs = 400, doubt = 0): boolean => {
    const [tx, ty] = clampTarget(r, plain.shot, spot.x + dx, spot.y + dy, plain.contact);
    const { mean, se } = lead(answer, new Try(withSpot(r, withPower({ ...plain, tx, ty }, powerOf(plain)))).run(r, seed, runs));
    return markOf(mean - doubt * se, se, room) === 'solved';
  };
  // Exactly on the light it must not even be nearly right, or other luck on the phone calls it solved.
  return solves([0, 0], 1000, 1.5) || ([[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const).filter((d) => solves(d)).length > 1;
}

/** How many people get an invented crowd of puzzlers. */
const CROWD = 32;

/**
 * Puts the position to a crowd that plays like people with a screen in front of them: the shot that
 * comes to mind, aimed at the light on the floor or at a usual target, never exactly.
 */
function ask(p: Position, r: Rally, seed: number, answer: Try, room: number): { tempting: Choice; found: number } | null {
  const here = rewind(p.setup, p.me, p.log, p.at).rally;
  const rng = new Rng(hash(seed, 8));
  const plain = startChoice(r);
  const fields = [newField(), newField()] as const;
  const wrong: Try[] = [];
  let found = 0;
  for (let k = 0; k < CROWD; k++) {
    here.seed = hash(seed, k, 8);
    const c = rng.next() < 0.3 ? { ...plain } : { ...decide(here, newChoice()) };
    const spot = rng.next() < 0.6 ? brightest(p, r, c, fields) : null;
    const [tx, ty] = clampTarget(r, c.shot, (spot?.x ?? c.tx) + 0.7 * rng.gauss(), (spot?.y ?? c.ty) + 0.7 * rng.gauss(), c.contact);
    const t = new Try(withSpot(r, withPower({ ...c, tx, ty }, powerOf(c)))).run(r, hash(seed, 99), 140);
    const { mean, se } = lead(answer, t);
    const mark = markOf(mean, se, room);
    const half = sameJob(t.choice, answer.choice) || samePlace(t.choice, answer.choice);
    found += mark === 'solved' ? 1 : mark === 'close' ? 0.5 : half ? 0.2 : 0;
    if (mark !== 'solved' && mean >= CLEAR && !sameIdea(t.choice, answer.choice)) wrong.push(t);
  }
  if (!wrong.length) return null;
  // The mistake that most of them have in common, in its most popular form.
  const alike = (t: Try): number => wrong.filter((x) => sameIdea(x.choice, t.choice)).length;
  const tempting = wrong.reduce((a, t) => (alike(t) > alike(a) ? t : a)).choice;
  return { tempting, found: found / CROWD };
}
