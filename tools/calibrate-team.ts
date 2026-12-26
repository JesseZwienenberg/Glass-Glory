/**
 * Measures the line-up puzzle on real engine matches: does a smart line-up pay, does every choice
 * in it matter, and are the ranges on screen honest?
 *
 *   npm run calibrate:team              full run, writes docs/BALANCE_TEAM.md
 *   npm run calibrate:team -- --quick   a quarter of the work, prints only
 *   npm run calibrate:team -- --only=lineup,choices
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MatchModel } from '../src/sim/markov.ts';
import { Match, autoMatch, type MatchSetup } from '../src/sim/match.ts';
import { NORMAL_CONDITIONS } from '../src/sim/physics.ts';
import { makePlayer } from '../src/sim/players.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { currentServer, newScore } from '../src/sim/score.ts';
import { TACTICS, type SimPair, type Tactic } from '../src/sim/types.ts';
import { fieldedPair } from '../src/team/comfort.ts';
import { createMatchDay, prepareMatch } from '../src/team/day.ts';
import { BLIND_SPOT, Estimator, FIT, firstIdea } from '../src/team/estimate.ts';
import { naiveLineUp, pairings, sidesFor } from '../src/team/lineup.ts';
import { newSquad } from '../src/team/squad.ts';
import type { Call, LineUp, MatchDay, PairPlan, Squad } from '../src/team/types.ts';
import { BenchMatch } from '../src/team/watch.ts';
import { parallel, serve } from './pool.ts';

const CHOICES = ['wrongSides', 'strangers', 'oldCouple', 'favourites', 'inForm', 'badMood', ...TACTICS.filter((t) => t !== 'balanced')] as const;
type Choice = (typeof CHOICES)[number];

type Job =
  | { kind: 'lineup'; seed: number }
  | { kind: 'choice'; choice: Choice; seed: number; n: number }
  | { kind: 'range'; seed: number }
  | { kind: 'shout'; seed: number };

/** Chance to win a match, from the share of points won in `n` matches, and the matches really won. */
function measure(setup: MatchSetup, state: ReturnType<Match['save']> | undefined, seed: number, n: number): { chance: number; wins: number; share: number } {
  const played = [0, 0];
  const won = [0, 0];
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const m = new Match({ ...setup, seed: hash(seed, i, 7), serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1] }, state && structuredClone(state));
    if (state) m.score.serveOrder = i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1];
    while (!m.over) {
      const serving = currentServer(m.score) < 2 ? 0 : 1;
      const r = m.autoPoint({ number: 0, key: false, leverage: m.model.leverage(m.score), why: 'swing', holds: true });
      played[serving]!++;
      if (r.winner === 0) won[serving]!++;
    }
    if (m.score.winner === 0) wins++;
  }
  const share = (s: 0 | 1): number => (won[s]! + 2) / (played[s]! + 4);
  return { chance: new MatchModel(share(0), share(1)).win(newScore()), wins, share: (won[0]! + won[1]!) / (played[0]! + played[1]!) };
}

/** Two teams with the same spread of ratings, so the tie is balanced. */
function tie(seed: number): MatchDay {
  const rng = new Rng(hash(seed, 5));
  const level = rng.range(2.5, 7);
  const ratings = Array.from({ length: 7 }, () => level + rng.range(-0.6, 0.6)).sort((a, b) => a - b);
  const make = (id: string): Squad => newSquad(id, id, ratings.map((rating, i) => makePlayer({ id: `${id}-${i}`, rating })));
  const us = make(`us${seed}`);
  const them = make(`them${seed}`);
  // Halfway a career, pairs know each other a little better than in a new squad.
  for (const s of [us, them]) {
    for (const k of Object.keys(s.chemistry)) s.chemistry[k] = Math.min(1, s.chemistry[k]! + 0.1);
    // Everybody is there: absence is luck, and this measures choices.
    for (const m of s.members) m.availability = 1;
  }
  const knowledge = Object.fromEntries(them.members.map((m) => [m.player.id, 0.7]));
  const day = createMatchDay({ seed, me: `us${seed}-2`, us, them, conditions: NORMAL_CONDITIONS, knowledge });
  return { ...day, requests: [] };
}

const dayChance = ([a, b, c]: readonly number[]): number => a! * b! + a! * c! + b! * c! - 2 * a! * b! * c!;

/**
 * Somebody who tries things out: every pair against every opponent, then tactics for the best few
 * line-ups. Only sees what scouting shows. Uses estimates, so it can be wrong.
 */
function smartLineUp(day: MatchDay): LineUp {
  const seen = new Map<string, Estimator>();
  const chance = (plan: PairPlan, match: number, n: number): number => {
    const key = `${match}|${plan.left}|${plan.right}|${plan.tactic}|${plan.target ?? ''}`;
    let e = seen.get(key);
    if (!e) {
      const l = [plan, plan, plan] as LineUp;
      e = new Estimator(day, l, match);
      seen.set(key, e);
    }
    if (e.matches < n) e.step(n - e.matches);
    return e.chance;
  };
  const value = (l: LineUp, n: number): number => dayChance(l.map((p, i) => chance(p, i, n)));
  const members = day.us.members;
  const all: LineUp[] = [];
  for (const out of members) {
    if (out.player.id === day.me) continue;
    for (const pairs of pairings(members.filter((m) => m !== out))) {
      const plans = pairs.map(([a, b]): PairPlan => {
        const [l, r] = sidesFor(a, b);
        return { left: l.player.id, right: r.player.id, tactic: 'balanced' };
      });
      for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const)
        all.push([plans[i]!, plans[j]!, plans[k]!]);
    }
  }
  let field = all;
  for (const [n, keep] of [[3, 60], [8, 12], [20, 3]] as const)
    field = field.map((l) => ({ l, v: value(l, n) })).sort((a, b) => b.v - a.v).slice(0, keep).map((x) => x.l);
  const best = field.map((l) => ({ l, v: value(l, 30) })).sort((a, b) => b.v - a.v)[0]!.l;
  return best.map((plan, i) => {
    const options: PairPlan[] = TACTICS.flatMap((tactic): PairPlan[] =>
      tactic === 'targetOne' ? [{ ...plan, tactic, target: 0 }, { ...plan, tactic, target: 1 }] : [{ ...plan, tactic }]);
    const rank = (list: PairPlan[], n: number): PairPlan[] => list.map((p) => ({ p, v: chance(p, i, n) })).sort((a, b) => b.v - a.v).map((x) => x.p);
    return rank(rank(options, 8).slice(0, 3), 30)[0]!;
  }) as LineUp;
}

const trueDay = (day: MatchDay, l: LineUp, seed: number, n: number): number =>
  dayChance([0, 1, 2].map((i) => {
    const { setup, state } = prepareMatch(day, l, i);
    return measure(setup, state, hash(seed, i), n).chance;
  }));

function choiceMatch(choice: Choice, seed: number, n: number): number[] {
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const rng = new Rng(hash(seed, i));
    const rating = rng.range(2, 7.5);
    const make = (id: string): Squad => {
      const s = newSquad(id, id, [0, 1].map((k) => makePlayer({ id: `${id}${rng.int(1e9)}${k}`, rating, side: k ? 'right' : 'left' })));
      for (const m of s.members) Object.assign(m, { mood: 0, form: 0, favourite: null, oneSided: 0.8 });
      s.chemistry = { [s.members.map((m) => m.player.id).sort().join('|')]: 0.4 };
      return s;
    };
    const us = make('us');
    const them = make('them');
    const [a, b] = us.members.map((m) => m.player.id) as [string, string];
    let plan: PairPlan = { left: a, right: b, tactic: 'balanced' };
    const set = (o: object): void => us.members.forEach((m) => Object.assign(m, o));
    if (choice === 'wrongSides') plan = { ...plan, left: b, right: a };
    else if (choice === 'strangers') us.chemistry = {};
    else if (choice === 'oldCouple') us.chemistry = { [Object.keys(us.chemistry)[0]!]: 1 };
    else if (choice === 'favourites') us.members.forEach((m, k) => (m.favourite = k ? a : b));
    else if (choice === 'inForm') set({ form: 1 });
    else if (choice === 'badMood') set({ mood: -1 });
    else plan = { ...plan, tactic: choice as Tactic, ...(choice === 'targetOne' ? { target: rng.int(2) as 0 | 1 } : {}) };
    const [c, d] = them.members.map((m) => m.player.id) as [string, string];
    const theirs: SimPair = fieldedPair(them, { left: c, right: d, tactic: 'balanced' });
    const m = autoMatch({ seed: hash(seed, i, 3), pairs: [fieldedPair(us, plan), theirs], serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1] });
    if (m.score.winner === 0) wins++;
  }
  return [wins];
}

/** Scouting and number of simulations to look at. */
const RANGES = [[0, 12], [0.5, 12], [1, 12], [1, 40], [0, 40]] as const;
/** Error in the real chance itself, from eighty matches in an even tie. */
const TRUTH_ERROR = 0.04;

function run(job: Job): number[] {
  if (job.kind === 'choice') return choiceMatch(job.choice, job.seed, job.n);
  const day = tie(job.seed);
  const naive = naiveLineUp(day.us, day.me);
  if (job.kind === 'lineup') {
    const smart = smartLineUp(day);
    const plain = smart.map((p) => ({ left: p.left, right: p.right, tactic: 'balanced' })) as LineUp;
    return [trueDay(day, naive, 1, 40), trueDay(day, smart, 2, 40), trueDay(day, plain, 3, 40)];
  }
  const match = job.seed % 3;
  if (job.kind === 'range') {
    // Any tactic, because the range has to be honest for all of them.
    naive[match] = { ...naive[match]!, tactic: TACTICS[job.seed % TACTICS.length]!, target: 0 };
    const prepared = prepareMatch(day, naive, match);
    const truth = measure(prepared.setup, prepared.state, 11, 80);
    const out = [truth.chance, truth.wins / 80, truth.share, firstIdea(prepared.setup.pairs)];
    for (const [known, sims] of RANGES) {
      const knowledge = Object.fromEntries(day.them.members.map((m) => [m.player.id, known]));
      const e = new Estimator({ ...day, knowledge }, naive, match).step(sims);
      out.push(e.chance, e.doubt, e.estimate.low / 100, e.estimate.high / 100);
    }
    return out;
  }
  const prepared = prepareMatch(day, naive, match);
  // Shouts: the same match with silence, a random shout, and the shout that works best by trying.
  const wins = [0, 0];
  for (let k = 0; k < 8; k++) {
    const p = { ...prepared, setup: { ...prepared.setup, seed: hash(job.seed, k, 9) } };
    [0, 1].forEach((mode) => {
      const b = new BenchMatch(p);
      const rng = new Rng(hash(job.seed, k));
      for (let m = b.play(); m; m = b.play()) {
        const calls: (Call | null)[] = m.options.map((o) => o.call);
        b.answer(mode === 0 ? null : rng.pick(calls.slice(0, -1)));
      }
      if (b.match.score.winner === 0) wins[mode]!++;
    });
  }
  return [wins[0]! / 8, wins[1]! / 8];
}

interface Row {
  what: string;
  target: string;
  measured: string;
  ok: boolean;
}
const pct = (v: number, digits = 1): string => `${(100 * v).toFixed(digits)}%`;
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v: number[]): number => Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2)));
const error = (v: number[]): number => sd(v) / Math.sqrt(v.length);

interface Section {
  id: string;
  title: string;
  note: string;
  jobs: (scale: number) => Job[];
  report: (jobs: Job[], results: number[][]) => Row[];
}

const seeds = <T>(n: number, scale: number, job: (seed: number) => T): T[] => Array.from({ length: Math.max(8, Math.round(n * scale)) }, (_, i) => job(i + 1));

const CHOICE_TEXT: Record<Choice, [string, number, number]> = {
  wrongSides: ['Both on the wrong side', 0.3, 0.48],
  strangers: ['Never played together', 0.3, 0.48],
  oldCouple: ['Years together', 0.52, 0.72],
  favourites: ['Favourite partners', 0.505, 0.65],
  inForm: ['Both in top form', 0.52, 0.72],
  badMood: ['Both in the worst mood', 0.3, 0.485],
  netEarly: ['Tactic: take the net early', 0.35, 0.6],
  lobFirst: ['Tactic: lob first', 0.35, 0.6],
  targetOne: ['Tactic: target one (at random)', 0.35, 0.6],
  playMiddle: ['Tactic: play the middle', 0.35, 0.6],
  slowDown: ['Tactic: slow it down', 0.35, 0.6],
  protectPartner: ['Tactic: protect my partner', 0.35, 0.6],
};

const SECTIONS: Section[] = [
  {
    id: 'lineup',
    title: 'A smart line-up pays',
    note: 'Two squads of seven with the same ratings. The naive line-up sorts by rating; the smart one tries out pairs, matches and tactics with the estimates a player sees, at 70% scouting. Both are then measured with fresh matches.',
    jobs: (scale) => seeds(48, scale, (seed) => ({ kind: 'lineup', seed })),
    report: (_, r) => {
      const gain = r.map((x) => x[1]! - x[0]!);
      const noTactics = r.map((x) => x[2]! - x[0]!);
      return [
        { what: 'Naive line-up wins the day', target: '40% to 60%', measured: pct(mean(r.map((x) => x[0]!))), ok: Math.abs(mean(r.map((x) => x[0]!)) - 0.5) <= 0.1 },
        { what: 'Smart line-up adds', target: '10 to 20 points', measured: `${pct(mean(gain))} ± ${pct(error(gain))}`, ok: mean(gain) >= 0.1 && mean(gain) <= 0.2 },
        { what: 'Of which without tactics', target: 'most of it', measured: `${pct(mean(noTactics))} ± ${pct(error(noTactics))}`, ok: mean(noTactics) > mean(gain) / 2 },
      ];
    },
  },
  {
    id: 'choices',
    title: 'Every part of the choice matters, a little',
    note: 'One pair against an equal one, with a single thing changed. Preferences and moods should be felt without deciding a match; no tactic should be good against everybody.',
    jobs: (scale) => CHOICES.flatMap((choice) => Array.from({ length: Math.max(2, Math.round(24 * scale)) }, (_, k): Job => ({ kind: 'choice', choice, seed: hash(k, 13), n: 50 }))),
    report: (jobs, results) =>
      CHOICES.map((choice) => {
        const mine = results.filter((_, i) => (jobs[i] as { choice?: Choice }).choice === choice);
        const n = mine.length * 50;
        const p = mine.reduce((s, x) => s + x[0]!, 0) / n;
        const [what, lo, hi] = CHOICE_TEXT[choice];
        return { what, target: `${pct(lo, 0)} to ${pct(hi, 0)}`, measured: `${pct(p)} ± ${pct(Math.sqrt((p * (1 - p)) / n))}`, ok: p >= lo && p <= hi };
      }),
  },
  {
    id: 'ranges',
    title: 'The ranges on screen are honest',
    note: 'The estimate a player sees against the real chance, measured with eighty matches, with any tactic. The error should be as large as the estimate itself says: 1.0 is exactly honest, more is too sure of itself, less is too modest.',
    jobs: (scale) => seeds(160, scale, (seed) => ({ kind: 'range', seed })),
    report: (_, r) => {
      const at = (i: number): Row => {
        const [known, sims] = RANGES[i]!;
        const o = 4 + 4 * i;
        const claimed = Math.sqrt(mean(r.map((x) => x[o + 1]! ** 2)) + TRUTH_ERROR ** 2);
        const real = Math.sqrt(mean(r.map((x) => (x[o]! - x[0]!) ** 2)));
        const width = mean(r.map((x) => x[o + 3]! - x[o + 2]!));
        const hit = mean(r.map((x) => (x[0]! >= x[o + 2]! - 1e-9 && x[0]! <= x[o + 3]! + 1e-9 ? 1 : 0)));
        return {
          what: `${pct(known, 0)} scouted, ${sims} simulations`,
          target: 'error 0.8 to 1.2 times',
          measured: `${(real / claimed).toFixed(2)} (range ${pct(width, 0)} wide, real chance inside ${pct(hit, 0)})`,
          ok: real / claimed >= 0.8 && real / claimed <= 1.2,
        };
      };
      const gap = r.map((x) => x[2]! - x[3]!);
      const fit = Math.sqrt(Math.max(0, mean(gap.map((v) => v * v)) - 0.25 / (80 * 120)));
      // Without the part that comes from too few simulations.
      const off = r.map((x) => (x[20]! - x[0]!) ** 2 - (x[16]! - x[0]!) ** 2);
      const hopeful = mean(r.map((x) => x[20]! - x[0]!));
      const blind = Math.sqrt(Math.max(0, mean(off)));
      return [
        ...RANGES.map((_, i) => at(i)),
        { what: 'Too hopeful without scouting', target: 'less than 4 points', measured: `${pct(hopeful)} ± ${pct(error(r.map((x) => x[20]! - x[0]!)))}`, ok: Math.abs(hopeful) < 0.04 },
        { what: 'Points that strength alone cannot explain', target: `${pct(FIT)} ± 0.4`, measured: pct(fit, 2), ok: Math.abs(fit - FIT) <= 0.004 },
        { what: 'Surprise without scouting', target: `${pct(BLIND_SPOT, 0)} ± 3`, measured: pct(blind), ok: Math.abs(blind - BLIND_SPOT) <= 0.03 },
        { what: 'Chance from points against matches won', target: 'the same within 3 points', measured: `${pct(mean(r.map((x) => x[0]!)))} and ${pct(mean(r.map((x) => x[1]!)))}`, ok: Math.abs(mean(r.map((x) => x[0]! - x[1]!))) <= 0.03 },
      ];
    },
  },
  {
    id: 'shouts',
    title: 'Shouting is no magic',
    note: 'The same matches with silence and with a random shout from the list. Shouting just anything should not help or hurt much.',
    jobs: (scale) => seeds(120, scale, (seed) => ({ kind: 'shout', seed })),
    report: (_, r) => {
      const d = r.map((x) => x[1]! - x[0]!);
      return [{ what: 'Random shout against silence', target: 'within 6 points', measured: `${pct(mean(d))} ± ${pct(error(d))}`, ok: Math.abs(mean(d)) <= 0.06 }];
    },
  },
];

if (!serve(run)) {
  const args = process.argv.slice(2);
  const quick = args.includes('--quick');
  const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const file = fileURLToPath(import.meta.url);
  const started = performance.now();
  const lines: string[] = [];
  let missed = 0;
  let checked = 0;
  for (const s of SECTIONS.filter((x) => !only || only.includes(x.id))) {
    const jobs = s.jobs(quick ? 0.25 : 1);
    const rows = s.report(jobs, await parallel<Job, number[]>(file, jobs));
    console.log(`\n${s.title}`);
    for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'MISS'} ${r.what.padEnd(40)} ${r.target.padEnd(26)} ${r.measured}`);
    checked += rows.length;
    missed += rows.filter((r) => !r.ok).length;
    lines.push(`## ${s.title}`, '', s.note, '', '| | Target | Measured | |', '| --- | --- | --- | --- |');
    for (const r of rows) lines.push(`| ${r.what} | ${r.target} | ${r.measured} | ${r.ok ? 'pass' : '**miss**'} |`);
    lines.push('');
  }
  console.log(`\n${checked - missed} of ${checked} targets met in ${((performance.now() - started) / 60000).toFixed(1)} minutes`);
  if (!quick && !only) {
    const head = [
      '# Balance of the team',
      '',
      `Written by \`npm run calibrate:team\` on ${new Date().toISOString().slice(0, 10)}. ${checked - missed} of ${checked} targets met.`,
      '',
      'Every number is measured on matches played by the engine. Nothing is added to any win chance.',
      '',
    ];
    writeFileSync(new URL('../docs/BALANCE_TEAM.md', import.meta.url), [...head, ...lines].join('\n'));
  }
  process.exitCode = missed > 0 && !quick ? 1 : 0;
}
