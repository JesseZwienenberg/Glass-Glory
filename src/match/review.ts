/**
 * The analysis. Every decision is compared with the alternatives by playing both on, many times,
 * with the same luck for each. It only knows what I could have known, and it separates the
 * choice from the result.
 */
import { Kind, type ContactKind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { asKnownBy, type MatchSetup } from '../sim/match.ts';
import { estimateTwice, eyeOf, playOut } from '../sim/policy.ts';
import { Rally, newChoice, type Choice } from '../sim/rally.ts';
import { hash } from '../sim/rng.ts';
import { LINES, listOptions, withLine } from '../sim/rollout.ts';
import { listed, powerOf, spinOf } from './options.ts';
import { openOptions, startChoice } from './read.ts';
import { packChoice, rewind, unpackChoice, type PointLog } from './session.ts';

export const LABELS = ['Brilliant', 'Best', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'] as const;
export type Label = (typeof LABELS)[number];

/**
 * Chance to win the point that a choice gave away, from which a label starts. The default choice
 * and the AI give away 0.12 on average and a strong bot 0.06: of their shots after the serve, 23%,
 * 23% and 5% are a mistake or a blunder.
 * `brilliant` is what a best choice has to win over the plain one.
 */
export const LOSS = { best: 0.04, inaccuracy: 0.1, mistake: 0.2, blunder: 0.33, brilliant: 0.2 } as const;

/** What happened right after a choice, as shares of all the times it was played on. */
export interface Aftermath {
  /** My own ball did not come back over, or went out. */
  miss: number;
  /** Nobody touched it. */
  winner: number;
  /** Who played the next ball: the opponents by seat, left first. */
  next: [number, number];
  overhead: number;
  volley: number;
  glass: number;
  /** How comfortable their next ball was, 0 to 1. */
  comfort: number;
}

export interface Weighed {
  choice: Choice;
  /** Chance to win the point. */
  value: number;
  after: Aftermath;
}

export interface Judgement {
  key: number;
  step: number;
  label: Label;
  mine: Weighed;
  best: Weighed;
  /** Chance to win the point that was given away; never below zero. */
  loss: number;
  se: number;
  /** The same in chance to win the match. */
  cost: number;
  /** How many times both were played on. */
  n: number;
}

const luck = 0x5eed;

class Candidate {
  readonly choice: Choice;
  prior: number;
  n = 0;
  sum = 0;
  results: number[] = [];
  after: Aftermath = { miss: 0, winner: 0, next: [0, 0], overhead: 0, volley: 0, glass: 0, comfort: 0 };

  constructor(choice: Choice, prior: number) {
    this.choice = choice;
    this.prior = prior;
  }

  get value(): number {
    return (this.sum + 20 * this.prior) / (this.n + 20);
  }
}

/** Plays candidates on from one position. */
class Bench {
  readonly r: Rally;
  private readonly work: Rally;
  private readonly scratch = newChoice();
  private readonly team: number;
  private readonly seed: number;

  constructor(r: Rally, seed: number) {
    this.r = r;
    this.seed = seed;
    this.work = new Rally(r.ctx);
    this.team = teamOf(r.hitter);
  }

  /** Brings a candidate up to `n` runs. Run k has the same luck for everybody. */
  run(c: Candidate, n: number): void {
    const { work: w, team } = this;
    for (let k = c.n; k < n; k++) {
      w.copyFrom(this.r);
      w.seed = hash(this.seed, k, luck);
      w.play(c.choice);
      const a = c.after;
      if (w.winner !== -1) {
        if (w.winner === team) a.winner++;
        else a.miss++;
      } else if (teamOf(w.hitter) !== team) {
        let best = null;
        for (const x of w.contacts) if (x.ok && (!best || x.comfort > best.comfort)) best = x;
        a.next[(w.hitter & 1) as 0 | 1]++;
        if (best!.kind === Kind.Overhead || (best!.kind === Kind.High && !best!.walls)) a.overhead++;
        else if (best!.kind === Kind.Volley) a.volley++;
        else if (best!.walls) a.glass++;
        a.comfort += best!.comfort;
      }
      playOut(w, this.scratch);
      const win = w.winner === team ? 1 : 0;
      c.results.push(win);
      c.sum += win;
    }
    c.n = Math.max(c.n, n);
  }
}

const same = (a: Choice, b: Choice): boolean =>
  a.contact === b.contact && a.shot === b.shot && Math.abs(powerOf(a) - powerOf(b)) < 0.01 && Math.abs(spinOf(a) - spinOf(b)) < 0.01 && Math.hypot(a.tx - b.tx, a.ty - b.ty) < 0.05 &&
  (Object.is(a.px, b.px) || Math.hypot(a.px - b.px, a.py - b.py) < 0.05);

/** Difference between two candidates over the runs from `from` on, with its standard error. */
function gap(a: Candidate, b: Candidate, from: number): { mean: number; se: number } {
  const n = Math.min(a.results.length, b.results.length) - from;
  if (n < 2) return { mean: 0, se: 1 };
  let s = 0;
  let s2 = 0;
  for (let i = from; i < from + n; i++) {
    const d = a.results[i]! - b.results[i]!;
    s += d;
    s2 += d * d;
  }
  const mean = s / n;
  // One imaginary disagreement keeps the error honest when both always end the same.
  return { mean, se: Math.sqrt(Math.max(1 / n, s2 / n - mean * mean) / n) };
}

export interface ReviewPlan {
  field: number;
  rounds: readonly [number, number, number];
  /** Runs in one step of the final comparison, and the most steps. */
  step: number;
  steps: number;
}

export const FULL_REVIEW: ReviewPlan = { field: 18, rounds: [36, 100, 220], step: 240, steps: 4 };
export const QUICK_REVIEW: ReviewPlan = { field: 10, rounds: [16, 40, 80], step: 100, steps: 2 };

/**
 * What a master needs less of: they think twice as long about every ball that is played on, but their first look at an option is that much better
 * (`estimateTwice`), so fewer options have to be played out, and less often, to find one that wins as much.
 */
export const LESS = { field: 0.55, runs: 0.35 };
/** The plan for whoever plays this ball. */
export function planFor(r: Rally, { field, rounds: [a, b, c], step, steps }: ReviewPlan): ReviewPlan {
  const runs = 1 - LESS.runs * eyeOf(r);
  const less = (n: number): number => Math.round(n * runs);
  return { field: Math.round(field * (1 - LESS.field * eyeOf(r))), rounds: [less(a), less(b), less(c)], step: less(step), steps };
}

/** The position as my team understood it. */
export function asSeen(r: Rally): Rally {
  const ctx = asKnownBy(r.ctx, teamOf(r.hitter));
  const seen = new Rally(ctx).copyFrom(r);
  seen.ctx = ctx;
  return seen;
}

/** Narrows the field down. `keep` always stays in. The best candidate comes first. */
function sift(bench: Bench, plan: ReviewPlan, keep: Candidate[]): Candidate[] {
  const { r } = bench;
  const by = (a: Candidate, b: Candidate): number => b.value - a.value;
  const promising = (options: Choice[]): Candidate[] => options
    .map((o) => new Candidate(o, estimateTwice(r, o)))
    .sort((a, b) => b.prior - a.prior)
    .slice(0, plan.field);
  // Only what is on the list: the usual targets, and for each shot the place where they are least at ease.
  const onScreen = (o: Choice): boolean => listed(r.contacts[o.contact]!, r.isReturn).includes(o.shot);
  let field = [...promising(listOptions(r).filter(onScreen)), ...promising(openOptions(r))];
  const all = [...field, ...keep];
  for (const c of all) bench.run(c, plan.rounds[0]);
  // The estimate ranks well, but its level is off.
  const shift = all.reduce((s, c) => s + c.sum / c.n - c.prior, 0) / all.length;
  for (const c of all) c.prior += shift;
  field = field.sort(by).slice(0, 6);
  // In matches from before I could choose that later, where to go afterwards is part of the decision.
  const placed = keep.length > 0 && !Number.isNaN(keep[0]!.choice.px);
  const spots = !placed ? [] : [...field.slice(0, 3), ...keep.slice(0, 1)].flatMap((c) =>
    c.choice.shot === 'serve' && field.length === 0 ? [] : LINES.map((line) => new Candidate(withLine(r, c.choice, line), c.prior)),
  );
  for (const c of spots) bench.run(c, plan.rounds[0]);
  field = [...field, ...spots].sort(by).slice(0, 8);
  for (const c of [...field, ...keep]) bench.run(c, plan.rounds[1]);
  field = field.sort(by).slice(0, 3);
  for (const c of [...field, ...keep]) bench.run(c, plan.rounds[2]);
  return [...field, ...keep].sort(by);
}

const weigh = (c: Candidate): Weighed => {
  const n = Math.max(1, c.n);
  const a = c.after;
  const played = Math.max(1, a.next[0] + a.next[1]);
  return {
    choice: packChoice(c.choice),
    value: c.sum / n,
    after: {
      miss: a.miss / n, winner: a.winner / n, next: [a.next[0] / n, a.next[1] / n],
      overhead: a.overhead / n, volley: a.volley / n, glass: a.glass / n, comfort: a.comfort / played,
    },
  };
};

export function labelFor(loss: number, se: number, chosen: boolean, overPlain: number, plainSe: number): Label {
  const sure = loss > 2 * se;
  if (chosen || loss < LOSS.best) return overPlain >= LOSS.brilliant && overPlain > 2 * plainSe ? 'Brilliant' : 'Best';
  if (!sure || loss < LOSS.inaccuracy) return 'Good';
  return loss >= LOSS.blunder ? 'Blunder' : loss >= LOSS.mistake ? 'Mistake' : 'Inaccuracy';
}

/** Judges one of my decisions. */
export function judge(setup: MatchSetup, me: number, log: PointLog, key: number, step: number, full: ReviewPlan = FULL_REVIEW): Judgement {
  const { rally } = rewind(setup, me, log, step);
  const r = asSeen(rally);
  const plan = planFor(r, full);
  const choice = unpackChoice(log.steps[step]!.choice);
  const bench = new Bench(r, hash(setup.seed, log.number, step));
  const mine = new Candidate(choice, estimateTwice(r, choice));
  const ready = startChoice(r);
  const plainOne = Number.isNaN(choice.px) ? { ...ready, px: NaN, py: NaN } : ready;
  const plain = same(plainOne, choice) ? mine : new Candidate(plainOne, estimateTwice(r, plainOne));
  const ranked = sift(bench, plan, plain === mine ? [mine] : [mine, plain]);
  const best = ranked[0]!;
  // The winner of a selection has been lucky, so the comparison itself uses fresh runs only.
  const from = Math.max(best.n, mine.n);
  let g = { mean: 0, se: 0 };
  if (best !== mine) {
    for (let i = 1; i <= plan.steps; i++) {
      bench.run(best, from + i * plan.step);
      bench.run(mine, from + i * plan.step);
      g = gap(best, mine, from);
      // Clear enough either way.
      if (i > 1 && (g.mean > 3.2 * g.se || g.mean < -g.se)) break;
    }
  }
  const loss = Math.max(0, g.mean);
  const p = gap(mine, plain, 0);
  const obvious = plain === mine || plain.choice.shot === choice.shot;
  const label = labelFor(loss, g.se, best === mine, obvious ? 0 : p.mean, p.se);
  const fine = label === 'Best' || label === 'Brilliant';
  return {
    key, step, label,
    mine: weigh(mine),
    best: fine ? weigh(mine) : weigh(best),
    loss: fine ? 0 : loss,
    se: g.se,
    cost: fine ? 0 : loss * log.plan.leverage,
    n: mine.n,
  };
}

/** Two choices from one position, played on with the same luck. `gain` is what `a` wins over `b`. */
export function compare(r: Rally, a: Choice, b: Choice, seed: number, runs = 600): { a: Weighed; b: Weighed; gain: number; se: number } {
  const bench = new Bench(r, seed);
  const [x, y] = [a, b].map((c) => new Candidate(c, 0.5)) as [Candidate, Candidate];
  bench.run(x, runs);
  bench.run(y, runs);
  const { mean, se } = gap(x, y, 0);
  return { a: weigh(x), b: weigh(y), gain: mean, se };
}

/** The coach's one hint: the best option after a decent look. `gone` are the ways to take the ball that have gone by. */
export function advise(setup: MatchSetup, me: number, log: PointLog, gone: readonly ContactKind[] = [], plan: ReviewPlan = FULL_REVIEW): Weighed {
  const { rally } = rewind(setup, me, log, log.steps.length);
  for (const k of gone) rally.contacts[k]!.ok = false;
  const r = asSeen(rally);
  const bench = new Bench(r, hash(setup.seed, log.number, log.steps.length));
  return weigh(sift(bench, planFor(r, plan), [])[0]!);
}

/** My decisions in a key point, as step numbers. */
export const mySteps = (log: PointLog, me: number): number[] => log.steps.flatMap((s, i) => (s.hitter === me ? [i] : []));

/**
 * 0 to 100: how close my choices were to the best ones. Uncertain differences count for little.
 * Always pressing Play gives 73, a strong bot 87.
 */
export function accuracy(all: readonly Judgement[]): number {
  if (!all.length) return 100;
  const one = (j: Judgement): number => Math.exp(-4.5 * Math.max(0, j.loss - j.se));
  return Math.round((100 * all.reduce((s, j) => s + one(j), 0)) / all.length);
}

/**
 * Points won beyond what the play deserved. A key point counts from my last choice on, any other
 * point from what the ratings promise.
 */
export function luckOf(swings: readonly { p: number; leverage: number; winner: 0 | 1; key: boolean }[], keys: readonly PointLog[], all: readonly Judgement[], me: number): { points: number; chance: number } {
  const team = teamOf(me);
  let points = 0;
  let chance = 0;
  let key = -1;
  for (const s of swings) {
    let expected = team === 0 ? s.p : 1 - s.p;
    if (s.key) {
      key++;
      const log = keys[key];
      const last = log && mySteps(log, me).at(-1);
      const j = all.find((x) => x.key === key && x.step === last);
      if (j) expected = j.mine.value;
    }
    const d = (s.winner === team ? 1 : 0) - expected;
    points += d;
    chance += d * s.leverage;
  }
  return { points, chance };
}
