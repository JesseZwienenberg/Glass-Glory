/**
 * Measures what every signature is worth, and to whom.
 *
 *   npm run calibrate:signatures              full run (about 15 minutes), writes src/data/signatureWorth.ts and docs/BALANCE_SIGNATURES.md
 *   npm run calibrate:signatures -- --quick   a quarter of the matches (4 minutes), prints only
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
import { fitOf, signatureFrom } from '../src/data/kit.ts';
import { SIGNS } from '../src/data/signatures.ts';
import { STYLE_TEXT } from '../src/data/shots.ts';
import { botChoice } from '../src/sim/bots.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { STYLE_SPECS, makePlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { strayOn } from '../src/sim/racket.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { ATTRIBUTES, STYLES, type Attributes, type Side, type SimPair, type SimPlayer, type Style } from '../src/sim/types.ts';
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
  /** How strong each of those is with this player. */
  fits: number[];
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
    const us = (['left', 'right'] as const).map((side, s) => one(side, s === seat ? STYLES[style] : undefined));
    const me = us[seat]!;
    us[seat] = { ...me, signatures: set.map((k) => signatureFrom(SIGNS[k]!, me)) };
    const pair = (players: SimPlayer[]): SimPair => ({ players: players as SimPair['players'], chemistry: 0.2 + 0.6 * rng.next(), tactic: 'balanced' });
    const fatigue: [number, number, number, number] = [0, 0, 0, 0];
    fatigue[seat] = TIRED * rng.next();
    const m = new Match({ seed, pairs: [pair(us), pair([one('left'), one('right')])], serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1], conditions, me: seat, fatigue });
    const row: Row = { style, set, fits: set.map((k) => fitOf(SIGNS[k]!, me)), stray: strayOn(conditions), fatigue: fatigue[seat]!, points: 0, won: 0, match: false };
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

const round = (v: number): number => Math.round(v * 100) / 100;
/** The ones that are about the weather. */
const OUTSIDE = SIGNS.filter((s) => s.gains.weather);

/** For every signature: what it is worth at usual strength, what one more whole signature adds, and what wind and wet add. */
function measure(rows: readonly Row[]): { usual: Fit; stronger: Fit; wind: Record<string, number> } {
  const fitIn = (r: Row, k: number): number => r.fits[r.set.indexOf(k)] ?? 0;
  const { value, error } = regress(rows, (r) => [
    ...SIGNS.map((_, k) => Number(r.set.includes(k))),
    ...SIGNS.map((_, k) => (r.set.includes(k) ? fitIn(r, k) - 1 : 0)),
    ...OUTSIDE.map((s) => fitIn(r, SIGNS.indexOf(s)) * (r.stray - 1)),
    ...STYLES.map((_, k) => Number(r.style === k)), r.fatigue - TIRED / 2,
  ]);
  const n = SIGNS.length;
  const part = (from: number): Fit => ({ value: value.slice(from, from + n), error: error.slice(from, from + n) });
  return { usual: part(0), stronger: part(n), wind: Object.fromEntries(OUTSIDE.map((s, i) => [s.id, round(value[2 * n + i]!)])) };
}

/** How strong each signature is with somebody who has exactly the strong and weak points of this style. */
const typical = (style: Style): number[] => {
  const attributes = Object.fromEntries(ATTRIBUTES.map((k) => [k, STYLE_SPECS[style].attributes[k] ?? 0])) as Attributes;
  return SIGNS.map((s) => fitOf(s, { attributes }));
};

// ---- The report ------------------------------------------------------------------------------

const signed = (v: number, digits = 2): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(digits)}`;
const table = (head: string[], rows: string[][]): string[] => [`| ${head.join(' | ')} |`, `|${' --- |'.repeat(head.length)}`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''];
/** Every signature has to be worth taking for somebody who is as good at it as at the rest. */
const USUAL = { from: 0.1, to: 0.8 };
/** Who you are has to matter: this much for somebody with a real strength (seven tenths more), and never too much. */
const STRONGER = { from: 0.3, to: 1.5 };
/** The best four for somebody have to matter, and matter less than playing well (about 4 points). */
const FOUR = { from: 1.2, to: 4 };
/** Nothing is among the best four for more than half of the styles. */
const FOR_MOST = STYLES.length / 2;

if (!serve(run)) {
  const quick = process.argv.includes('--quick');
  const strong = process.argv.includes('--strong');
  const started = performance.now();
  const play = async (jobs: Job[]): Promise<Row[][]> => parallel<Job, Row[]>(fileURLToPath(import.meta.url), jobs);
  const total = strong ? 2400 : quick ? 14000 : 56000;
  const batch = strong ? 8 : 50;
  const rows = (await play(Array.from({ length: total / batch }, (_, i) => ({ seed: hash(i, 4243), n: batch, strong })))).flat();
  const { usual, stronger, wind } = measure(rows);
  const within = (f: Fit, i: number, range: { from: number; to: number }): boolean => f.value[i]! + f.error[i]! >= range.from && f.value[i]! - f.error[i]! <= range.to;
  const worthFor = (i: number, fit: number): number => usual.value[i]! + stronger.value[i]! * (fit - 1);
  const worth = STYLES.map((style) => typical(style).map((fit, i) => worthFor(i, fit)));
  const best = worth.map((own) => SIGNS.map((_, i) => i).sort((a, b) => own[b]! - own[a]!).slice(0, 4));
  const single = SIGNS.map((_, i) => ({ i, styles: best.filter((b) => b.includes(i)).length })).sort((a, b) => usual.value[b.i]! - usual.value[a.i]!)
    .map((x) => ({ ...x, ok: within(usual, x.i, USUAL) && within(stronger, x.i, STRONGER) && x.styles <= FOR_MOST }));
  const told = (f: Fit, i: number): string => `${signed(f.value[i]!)} ± ${f.error[i]!.toFixed(2)}`;
  console.log(`${rows.length} matches${strong ? ', key points only' : ''}`);
  for (const { i, styles, ok } of single)
    console.log(`${ok ? '    ' : 'MISS'} ${SIGNS[i]!.name.padEnd(16)} ${told(usual, i)}, stronger ${told(stronger, i)} | ${worth.map((w) => signed(w[i]!, 1)).join(' ')} | ${styles}`);
  console.log('In the wind:', wind);
  if (!strong) {
    // The best four for every style, played for real: adding them up has to be allowed.
    const n = quick ? 4 : 24;
    const fours = await play(STYLES.flatMap((_, style) => [best[style]!, []].flatMap((set, k) => Array.from({ length: n }, (_, i): Job => ({ seed: hash(i, k, 978), n: 50, strong, fixed: { style, set } })))));
    const share = (from: number): { played: number; points: number; matches: number } => {
      const r = fours.slice(from, from + n).flat();
      const played = r.reduce((t, x) => t + x.points, 0);
      return { played, points: (100 * r.reduce((t, x) => t + x.won, 0)) / played, matches: (100 * r.filter((x) => x.match).length) / r.length };
    };
    const sets = STYLES.map((style, k) => {
      const [withFour, without] = [share(2 * k * n), share((2 * k + 1) * n)];
      const promised = best[k]!.reduce((t, i) => t + worth[k]![i]!, 0);
      const gain = withFour.points - without.points;
      const error = 50 * Math.sqrt(1 / withFour.played + 1 / without.played);
      return { style, names: best[k]!.map((i) => SIGNS[i]!.name).join(', '), gain, error, promised, matches: `${without.matches.toFixed(0)}% to ${withFour.matches.toFixed(0)}%`, ok: gain + error >= FOUR.from && gain - error <= FOUR.to };
    });
    for (const s of sets) console.log(`${s.ok ? '    ' : 'MISS'} ${s.style.padEnd(15)} ${signed(s.gain)} ± ${s.error.toFixed(2)} (added up ${signed(s.promised)}), matches ${s.matches}: ${s.names}`);
    if (!quick) {
      const file = (name: string): URL => new URL(name, import.meta.url);
      writeFileSync(file('../src/data/signatureWorth.ts'), `/** Written by \`npm run calibrate:signatures\`. Do not change it by hand. */

/** Points out of a hundred that a signature wins: at usual strength, and what every whole signature on top of that adds (\`fitOf\`). */
export const WORTH: Readonly<Record<string, { usual: number; stronger: number }>> = {
${SIGNS.map((s, i) => `  ${s.id}: { usual: ${round(usual.value[i]!)}, stronger: ${round(stronger.value[i]!)} },`).join('\n')}
};

/** For a signature that is about the weather: points on top of that, per unit of \`strayOn\` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
${Object.entries(wind).map(([id, v]) => `  ${id}: ${v},`).join('\n')}
};
`);
      const verdict = (ok: boolean): string => (ok ? 'pass' : '**miss**');
      const met = single.filter((x) => x.ok).length + sets.filter((x) => x.ok).length;
      const range = ({ from, to }: { from: number; to: number }): string => `between ${signed(from, 1)} and ${signed(to, 1)}`;
      writeFileSync(file('../docs/BALANCE_SIGNATURES.md'), [
        '# Signatures', '', `Written by \`npm run calibrate:signatures\` on ${new Date().toISOString().slice(0, 10)}. ${met} of ${single.length + sets.length} targets met.`, '',
        'One of four equally strong players has signatures, and the standard AI plays everybody. "Points" is what their pair wins more out of a hundred. For comparison: a player who is one level better wins 2.4 more, and playing the key points as well as possible is worth about 4.', '',
        '## Every signature', '', `From ${rows.length} matches with a random set of four, on evenings as a career has them. Every signature leans on something you can do. "Usual" is for somebody who is as good at that as at the rest of their game, target ${range(USUAL)}. "Stronger" is what a whole signature on top of that adds (a real strength gets 0.7 of it, a weak spot loses as much), target ${range(STRONGER)}. Then what it is worth with the strong and weak points of each style, and for how many styles it is one of the best four: at most ${FOR_MOST}.`, '',
        ...table(['', 'Usual', 'Stronger', '', ...STYLES.map((s) => STYLE_TEXT[s].name), 'Best four'], single.map(({ i, styles, ok }) => [SIGNS[i]!.name, told(usual, i), told(stronger, i), verdict(ok), ...worth.map((w) => signed(w[i]!, 1)), String(styles)])),
        '## What the weather adds', '', ...OUTSIDE.map((x) => `- ${x.name}: ${signed(wind[x.id]! * 0.6)} points on a windy, wet evening, and ${signed(wind[x.id]! * -0.34)} in a hall.`), '',
        '## The best four', '', `The four that suit each style best, played for real: ${n * 50} matches with them and as many without. Target: ${range(FOUR)} points, within the error.`, '',
        ...table(['', 'Points', 'Added up', '', 'Matches won', 'Which'], sets.map((s) => [STYLE_TEXT[s.style].name, `${signed(s.gain)} ± ${s.error.toFixed(2)}`, signed(s.promised), verdict(s.ok), s.matches, s.names])),
      ].join('\n'));
    }
  }
  console.log(`${((performance.now() - started) / 60000).toFixed(1)} minutes`);
}
