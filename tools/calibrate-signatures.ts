/**
 * Measures what every signature is worth, and to whom.
 *
 *   npm run calibrate:signatures              full run (about 15 minutes), writes src/data/signatureWorth.ts and docs/BALANCE_SIGNATURES.md
 *   npm run calibrate:signatures -- --quick   an eighth of the matches, prints only
 *   npm run calibrate:signatures -- --strong  somebody who plays the key points well, prints only (about an hour)
 *
 * One of four equally strong players has a random set of four signatures, and a regression tells what
 * each of them did. That takes far fewer matches than measuring them one by one, and it measures
 * them in the company they will have in the game.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { conditionsOn } from '../src/career/conditions.ts';
import { newCareer } from '../src/career/create.ts';
import { SEASONS, type HomeCourt } from '../src/career/types.ts';
import { SIGNS, signatureFrom, type Sign } from '../src/data/signatures.ts';
import { STYLE_TEXT } from '../src/data/shots.ts';
import { botChoice } from '../src/sim/bots.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { strayOn } from '../src/sim/racket.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { STYLES, type Side, type SimPair, type SimPlayer, type Style } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';

interface Job {
  seed: number;
  n: number;
  strong: boolean;
  /** Always these for this style, instead of a random set. */
  fixed?: { style: number; set: number[] };
}
/** One match: who, with what, on what evening, and how many points were won. */
interface Row {
  style: number;
  set: number[];
  stray: number;
  fatigue: number;
  points: number;
  won: number;
  match: boolean;
}

/** One in this many plays without any signature: the zero of the scale. */
const PLAIN = 6;
/** What somebody brings from the days before, at most. */
const TIRED = 0.25;
let courts: HomeCourt[] | null = null;

function run(job: Job): Row[] {
  courts ??= [1, 2, 3, 4].flatMap((s) => Object.values(newCareer(s, { name: 'Robin', side: 'left', style: 'wall' }).clubs).map((c) => c.court));
  const rng = new Rng(hash(job.seed, 5));
  const plan: PointPlan = { number: 0, key: false, leverage: 0, why: 'swing' };
  return Array.from({ length: job.n }, (_, i) => {
    const seed = hash(job.seed, i, 3);
    const weather = new Rng(hash(seed, 8));
    const conditions = conditionsOn(weather.pick(courts!), weather.pick(SEASONS), seed);
    const rating = rng.range(1.5, 7.2);
    const style = job.fixed?.style ?? rng.int(STYLES.length);
    const seat = i % 4 < 2 ? 0 : 1;
    const set: number[] = job.fixed ? [...job.fixed.set] : [];
    if (!job.fixed && rng.int(PLAIN) > 0) while (set.length < 4) {
      const k = rng.int(SIGNS.length);
      if (!set.includes(k)) set.push(k);
    }
    const one = (side: Side, own?: Style): SimPlayer => makePlayer({ id: `sign-${rng.int(1e9)}`, rating, side, ...(own ? { style: own } : {}) });
    const us = (['left', 'right'] as const).map((side, s) => (s === seat ? { ...one(side, STYLES[style]!), signatures: set.map((k) => signatureFrom(SIGNS[k]!)) } : one(side)));
    const pair = (players: SimPlayer[]): SimPair => ({ players: players as SimPair['players'], chemistry: 0.2 + 0.6 * rng.next(), tactic: 'balanced' });
    const fatigue: [number, number, number, number] = [0, 0, 0, 0];
    fatigue[seat] = TIRED * rng.next();
    const m = new Match({ seed, pairs: [pair(us), pair([one('left'), one('right')])], serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1], conditions, me: seat, fatigue });
    const row: Row = { style, set, stray: strayOn(conditions), fatigue: fatigue[seat]!, points: 0, won: 0, match: false };
    while (!m.over) {
      let winner: number | null;
      if (job.strong) {
        const p = m.plan();
        if (!p.key) {
          m.autoPoint(p);
          continue;
        }
        const r = m.startPoint(p);
        while (r.winner === -1) r.play(r.hitter === seat ? botChoice('strong', r) : decide(r, newChoice()));
        winner = r.winner;
        m.finishPoint();
      } else {
        plan.leverage = m.model.leverage(m.score);
        winner = m.autoPoint(plan).winner;
      }
      row.points++;
      if (winner === 0) row.won++;
    }
    row.match = m.score.winner === 0;
    return row;
  });
}

// ---- What each of them did -------------------------------------------------------------------

interface Fit {
  value: number[];
  error: number[];
}

/** Weighted least squares: every match counts for its points. */
function regress(rows: readonly Row[], columns: (r: Row) => number[]): Fit {
  const n = columns(rows[0]!).length;
  // [A | b | I], solved by elimination.
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: 2 * n + 1 }, (_, j) => (j === n + 1 + i ? 1 : 0)));
  const xs = rows.map(columns);
  const ys = rows.map((r) => (100 * r.won) / r.points - 50);
  rows.forEach((r, k) => {
    const x = xs[k]!;
    for (let i = 0; i < n; i++) {
      if (!x[i]) continue;
      for (let j = 0; j < n; j++) m[i]![j]! += r.points * x[i]! * x[j]!;
      m[i]![n]! += r.points * x[i]! * ys[k]!;
    }
  });
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i]![c]!) > Math.abs(m[p]![c]!)) p = i;
    [m[c], m[p]] = [m[p]!, m[c]!];
    const d = m[c]![c]!;
    for (let j = 0; j <= 2 * n; j++) m[c]![j]! /= d;
    for (let i = 0; i < n; i++) {
      const f = m[i]![c]!;
      if (i !== c && f) for (let j = 0; j <= 2 * n; j++) m[i]![j]! -= f * m[c]![j]!;
    }
  }
  const value = m.map((row) => row[n]!);
  const left = rows.reduce((t, r, k) => t + r.points * (ys[k]! - xs[k]!.reduce((s, x, i) => s + x * value[i]!, 0)) ** 2, 0) / (rows.length - n);
  return { value, error: m.map((row, i) => Math.sqrt(left * row[n + 1 + i]!)) };
}

const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
/** The ones that an evening can make or break, and by what. */
const SWINGS = { foul: 'stray', diesel: 'fatigue' } as const;
const at = (id: string): number => SIGNS.findIndex((s) => s.id === id);

/** What an evening adds, from all matches together: per unit of wind and wet, or of tiredness. */
function swingsIn(rows: readonly Row[]): Record<string, { by: 'stray' | 'fatigue'; usual: number; worth: number }> {
  const list = Object.entries(SWINGS);
  const usual = Object.fromEntries(list.map(([id, by]) => [id, mean(rows.map((r) => r[by]))]));
  const fit = regress(rows, (r) => [
    ...STYLES.map((_, k) => Number(r.style === k)), ...SIGNS.map((_, k) => Number(r.set.includes(k))), r.fatigue - TIRED / 2,
    ...list.map(([id, by]) => (r.set.includes(at(id)) ? r[by] - usual[id]! : 0)),
  ]);
  return Object.fromEntries(list.map(([id, by], i) => [id, { by, usual: round(usual[id]!), worth: round(Math.max(0, fit.value.at(i - list.length)!)) }]));
}
const round = (v: number): number => Math.round(v * 100) / 100;

const signs = (r: Row): number[] => SIGNS.map((_, k) => Number(r.set.includes(k)));
/** For players of every style together. */
const overall = (rows: readonly Row[]): Fit => {
  const f = regress(rows, (r) => [...signs(r), ...STYLES.map((_, k) => Number(r.style === k)), r.fatigue - TIRED / 2]);
  return { value: f.value.slice(0, SIGNS.length), error: f.error.slice(0, SIGNS.length) };
};
/** Per style. What is only luck is taken out again: a style may differ from the average as far as the numbers prove it. */
function perStyle(rows: readonly Row[], all: Fit): number[][] {
  const own = STYLES.map((_, k) => regress(rows.filter((r) => r.style === k), (r) => [...signs(r), 1, r.fatigue - TIRED / 2]));
  const gaps = own.flatMap((f) => SIGNS.map((_, i) => ({ gap: f.value[i]! - all.value[i]!, error: f.error[i]! })));
  const luck = mean(gaps.map((g) => g.error ** 2));
  const real = Math.max(0, mean(gaps.map((g) => g.gap ** 2)) - luck);
  const trust = real / (real + luck);
  console.log(`Styles differ by ${Math.sqrt(real).toFixed(2)} points, measured to within ${Math.sqrt(luck).toFixed(2)}`);
  return SIGNS.map((_, i) => own.map((f) => all.value[i]! + trust * (f.value[i]! - all.value[i]!)));
}

// ---- The report ------------------------------------------------------------------------------

const signed = (v: number, digits = 2): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(digits)}`;
const table = (head: string[], rows: string[][]): string[] => [`| ${head.join(' | ')} |`, `|${' --- |'.repeat(head.length)}`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''];
/** Every signature has to be worth taking, and none may be worth more than two of the others. */
const RANGE = { from: 0.1, to: 1.1 };
/** The best four for somebody have to matter, and matter less than playing well (about 4 points). */
const FOUR = { from: 1.2, to: 4 };

if (!serve(run)) {
  const quick = process.argv.includes('--quick');
  const strong = process.argv.includes('--strong');
  const started = performance.now();
  const play = async (jobs: Job[]): Promise<Row[][]> => parallel<Job, Row[]>(fileURLToPath(import.meta.url), jobs);
  const total = strong ? 2400 : quick ? 7000 : 56000;
  const batch = strong ? 8 : 50;
  const rows = (await play(Array.from({ length: total / batch }, (_, i) => ({ seed: hash(i, 4243), n: batch, strong })))).flat();
  const all = overall(rows);
  const worth = perStyle(rows, all);
  const order = SIGNS.map((_, i) => i).sort((a, b) => all.value[b]! - all.value[a]!);
  console.log(`${rows.length} matches${strong ? ', key points only' : ''}`);
  for (const i of order) {
    const ok = all.value[i]! + all.error[i]! >= RANGE.from && all.value[i]! - all.error[i]! <= RANGE.to;
    console.log(`${ok ? '    ' : 'MISS'} ${SIGNS[i]!.name.padEnd(18)} ${signed(all.value[i]!)} ± ${all.error[i]!.toFixed(2)} | ${worth[i]!.map((v) => signed(v, 1)).join(' ')}`);
  }
  if (!strong) {
    const extra = swingsIn(rows);
    console.log(JSON.stringify(extra));
    // The best four for every style, played for real: adding them up has to be allowed.
    const best = STYLES.map((_, k) => SIGNS.map((_, i) => i).sort((a, b) => worth[b]![k]! - worth[a]![k]!).slice(0, 4));
    const n = quick ? 4 : 24;
    const fours = await play(STYLES.flatMap((_, style) => [best[style]!, []].flatMap((set, k) => Array.from({ length: n }, (_, i): Job => ({ seed: hash(i, k, 978), n: 50, strong, fixed: { style, set } })))));
    const share = (from: number): { points: number; matches: number } => {
      const r = fours.slice(from, from + n).flat();
      return { points: (100 * r.reduce((t, x) => t + x.won, 0)) / r.reduce((t, x) => t + x.points, 0), matches: (100 * r.filter((x) => x.match).length) / r.length };
    };
    const sets = STYLES.map((style, k) => {
      const [withFour, without] = [share(2 * k * n), share((2 * k + 1) * n)];
      const promised = best[k]!.reduce((t, i) => t + worth[i]![k]!, 0);
      const gain = withFour.points - without.points;
      return { style, names: best[k]!.map((i) => SIGNS[i]!.name).join(', '), gain, promised, matches: `${without.matches.toFixed(0)}% to ${withFour.matches.toFixed(0)}%`, ok: gain >= FOUR.from && gain <= FOUR.to };
    });
    for (const s of sets) console.log(`${s.ok ? '    ' : 'MISS'} ${s.style.padEnd(15)} ${signed(s.gain)} (added up ${signed(s.promised)}), matches ${s.matches}: ${s.names}`);
    if (!quick) {
      const file = (name: string): URL => new URL(name, import.meta.url);
      const line = (s: Sign, i: number): string => `  ${s.id}: [${worth[i]!.map((v) => round(v)).join(', ')}],`;
      writeFileSync(file('../src/data/signatureWorth.ts'), `/** Written by \`npm run calibrate:signatures\`. Do not change it by hand. */

/** Points out of a hundred that a signature wins, per style in the order of \`STYLES\`. */
export const WORTH: Readonly<Record<string, readonly number[]>> = {
${SIGNS.map(line).join('\n')}
};

/** What an evening adds to that: per unit of \`strayOn\`, or of tiredness at the start. \`usual\` is the average. */
export const EXTRA: Readonly<Record<string, { by: 'stray' | 'fatigue'; usual: number; worth: number }>> = {
${Object.entries(extra).map(([id, e]) => `  ${id}: { by: '${e.by}', usual: ${e.usual}, worth: ${e.worth} },`).join('\n')}
};
`);
      const verdict = (ok: boolean): string => (ok ? 'pass' : '**miss**');
      const single = order.map((i) => ({ i, ok: all.value[i]! + all.error[i]! >= RANGE.from && all.value[i]! - all.error[i]! <= RANGE.to }));
      const met = single.filter((x) => x.ok).length + sets.filter((x) => x.ok).length;
      writeFileSync(file('../docs/BALANCE_SIGNATURES.md'), [
        '# Signatures', '', `Written by \`npm run calibrate:signatures\` on ${new Date().toISOString().slice(0, 10)}. ${met} of ${single.length + sets.length} targets met.`, '',
        'One of four equally strong players has signatures, and the standard AI plays everybody. "Points" is what their pair wins more out of a hundred. For comparison: a player who is one level better wins 2.4 more, and playing the key points as well as possible is worth about 4.', '',
        '## Every signature', '', `From ${rows.length} matches with a random set of four, on evenings as a career has them. Target: between ${signed(RANGE.from, 1)} and ${signed(RANGE.to, 1)}, within the error. The columns per style are pulled towards the average as far as luck could explain the difference.`, '',
        ...table(['', 'Points', '', ...STYLES.map((s) => STYLE_TEXT[s].name)], single.map(({ i, ok }) => [SIGNS[i]!.name, `${signed(all.value[i]!)} ± ${all.error[i]!.toFixed(2)}`, verdict(ok), ...worth[i]!.map((v) => signed(v, 1))])),
        '## What the evening adds', '', ...Object.entries(extra).map(([id, e]) => `- ${SIGNS[at(id)]!.name}: ${e.by === 'stray' ? `${signed(e.worth * (1.6 - e.usual))} points on a windy, wet evening and ${signed(e.worth * (0.66 - e.usual))} in a hall` : `${signed(e.worth * (0.25 - e.usual))} points for somebody who starts tired and ${signed(-e.worth * e.usual)} for somebody who starts fresh`}.`), '',
        '## The best four', '', `The four that measured best for each style, played for real: ${n * 50} matches with them and as many without. Target: between ${signed(FOUR.from, 1)} and ${signed(FOUR.to, 1)} points.`, '',
        ...table(['', 'Points', 'Added up', '', 'Matches won', 'Which'], sets.map((s) => [STYLE_TEXT[s.style].name, signed(s.gain), signed(s.promised), verdict(s.ok), s.matches, s.names])),
      ].join('\n'));
    }
  }
  console.log(`${((performance.now() - started) / 60000).toFixed(1)} minutes`);
}
