/**
 * Measures what every signature is worth, and to whom.
 *
 *   npm run calibrate:signatures              full run (about 15 minutes), writes src/data/signatureWorth.ts and docs/BALANCE_SIGNATURES.md
 *   npm run calibrate:signatures -- --quick   a quarter of the matches (4 minutes), prints only
 *   npm run calibrate:signatures -- --strong  somebody who plays the key points well, prints only (about an hour)
 *
 * One of four equally strong players comes out of a career and has a random set of four signatures,
 * each with its upside and its price at a random strength. A regression tells what every upside
 * brings and every price costs. That takes far fewer matches than measuring them one by one, and it
 * measures them in the company they will have in the game.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { conditionsOn } from '../src/career/conditions.ts';
import { newCareer } from '../src/career/create.ts';
import { GOOD_BOT, type CareerBot } from '../src/career/bot.ts';
import { meIn } from '../src/career/clubs.ts';
import { SESSION_SPECS } from '../src/career/content/training.ts';
import { SEASONS, SESSIONS, type HomeCourt, type Session } from '../src/career/types.ts';
import { fitOf, signatureWith, withKit } from '../src/data/kit.ts';
import { SIGNS } from '../src/data/signatures.ts';
import { STYLE_TEXT } from '../src/data/shots.ts';
import { botChoice } from '../src/sim/bots.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { STYLE_SPECS, makePlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { strayOn } from '../src/sim/racket.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { STYLES, type Side, type SimPair, type SimPlayer, type Style } from '../src/sim/types.ts';
import { trueLevel } from '../src/team/squad.ts';
import { parallel, serve } from './pool.ts';
import { quickStep } from './quick.ts';

/** For every signature what its upside brings at usual strength and what its price costs, in points out of a hundred. */
type Worth = [upside: number, price: number][];

interface Job {
  seed: number;
  n: number;
  strong: boolean;
  /** Everybody has this style, and either their own best four or nothing. */
  fixed?: { style: number; worth: Worth | null };
}
/** One match: who, with what, on what evening, and how many points were won. */
interface Row {
  style: number;
  set: number[];
  /** How strong the upside and the price of each of those were. */
  upside: number[];
  price: number[];
  /** How strong the upside of every signature is in the hands of this player. */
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
/** A signature is measured from nothing to twice its usual strength. */
const TWICE = 2;
let courts: HomeCourt[] | null = null;

/**
 * Somebody as a career makes them, once a year: trained in everything, mostly in what their style is
 * good at, or in anything. Signatures belong to people like that, not to fresh ones.
 */
function climber(seed: number, style: Style, side: Side): SimPlayer[] {
  let c = newCareer(seed, { name: 'Robin', side, style });
  const rng = new Rng(hash(seed, 9));
  const own = new Map<Session, number>(SESSIONS.map((s) => [s, (STYLE_SPECS[style].attributes[SESSION_SPECS[s].trains[0]![0]] ?? 0) + rng.next()]));
  const favourites = [...SESSIONS].sort((a, b) => own.get(b)! - own.get(a)!).slice(0, 4);
  const ways: CareerBot[] = [GOOD_BOT, { ...GOOD_BOT, training: favourites }, { ...GOOD_BOT, training: 'random' }];
  const years: SimPlayer[] = [];
  for (let { year } = c.calendar; year < 8; ) {
    // Even somebody with favourites does something else now and then.
    c = quickStep(c, undefined, undefined, c.calendar.count % 4 === 3 ? GOOD_BOT : ways[seed % 3]);
    if (c.calendar.year > year) {
      year = c.calendar.year;
      years.push(withKit(meIn(c).player));
    }
  }
  return years;
}

/** The best four for somebody. */
const bestFour = (worth: Worth, fits: readonly number[]): number[] => {
  const points = worth.map(([upside, price], k) => upside * fits[k]! - price);
  return points.map((_, k) => k).sort((a, b) => points[b]! - points[a]!).slice(0, 4);
};

function run(job: Job): Row[] {
  courts ??= [1, 2, 3, 4].flatMap((s) => Object.values(newCareer(s, { name: 'Robin', side: 'left', style: 'wall' }).clubs).map((c) => c.court));
  const rng = new Rng(hash(job.seed, 5));
  const plan: PointPlan = { number: 0, key: false, leverage: 0, why: 'swing', holds: true };
  const style = job.fixed?.style ?? rng.int(STYLES.length);
  const seat = rng.int(2);
  const years = climber(hash(job.seed, 6) % 1e6, STYLES[style]!, seat === 0 ? 'left' : 'right');
  return Array.from({ length: job.n }, (_, i) => {
    const seed = hash(job.seed, i, 3);
    const weather = new Rng(hash(seed, 8));
    const conditions = conditionsOn(weather.pick(courts!), weather.pick(SEASONS), seed);
    const me = years[i % years.length]!;
    const fits = SIGNS.map((s) => fitOf(s, me));
    const set = job.fixed?.worth ? bestFour(job.fixed.worth, fits) : [];
    if (!job.fixed && rng.int(PLAIN) > 0) while (set.length < 4) {
      const k = rng.int(SIGNS.length);
      if (!set.includes(k)) set.push(k);
    }
    const upside = set.map((k) => (job.fixed ? fits[k]! : TWICE * rng.next()));
    const price = set.map(() => (job.fixed ? 1 : TWICE * rng.next()));
    const rating = trueLevel(me);
    const one = (side: Side): SimPlayer => makePlayer({ id: `sign-${rng.int(1e9)}`, rating, side });
    const us = [one('left'), one('right')];
    us[seat] = { ...me, signatures: set.map((k, j) => signatureWith(SIGNS[k]!, upside[j]!, price[j])) };
    const pair = (players: SimPlayer[]): SimPair => ({ players: players as SimPair['players'], chemistry: 0.2 + 0.6 * rng.next(), tactic: 'balanced' });
    const fatigue: [number, number, number, number] = [0, 0, 0, 0];
    fatigue[seat] = TIRED * rng.next();
    const m = new Match({ seed, pairs: [pair(us), pair([one('left'), one('right')])], serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1], conditions, me: seat, fatigue });
    const row: Row = { style, set, upside, price, fits, stray: strayOn(conditions), fatigue: fatigue[seat]!, points: 0, won: 0, match: false };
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

/** For every signature: what it is worth at usual strength, what its upside brings, and what wind and wet add to that. */
function measure(rows: readonly Row[]): { usual: Fit; upside: Fit; wind: Record<string, number> } {
  const { value, error } = regress(rows, (r) => {
    const at = SIGNS.map((_, k) => r.set.indexOf(k));
    return [
      // upside × brings − price × costs, written so that the first number is the difference: brings − costs.
      ...at.map((i) => r.price[i] ?? 0),
      ...at.map((i) => (r.upside[i] ?? 0) - (r.price[i] ?? 0)),
      ...OUTSIDE.map((s) => (r.upside[at[SIGNS.indexOf(s)]!] ?? 0) * (r.stray - 1)),
      ...STYLES.map((_, k) => Number(r.style === k)), r.fatigue - TIRED / 2,
    ];
  });
  const n = SIGNS.length;
  const part = (from: number): Fit => ({ value: value.slice(from, from + n), error: error.slice(from, from + n) });
  return { usual: part(0), upside: part(n), wind: Object.fromEntries(OUTSIDE.map((s, i) => [s.id, round(value[2 * n + i]!)])) };
}

// ---- The report ------------------------------------------------------------------------------

const signed = (v: number, digits = 2): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(digits)}`;
const table = (head: string[], rows: string[][]): string[] => [`| ${head.join(' | ')} |`, `|${' --- |'.repeat(head.length)}`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''];
/** Every signature has to be worth taking for somebody who is no better at it than most people. */
const USUAL = { from: 0, to: 0.35 };
/** Who you are has to matter: a real strength adds up to seven tenths of this, a weak spot loses as much. */
const UPSIDE = { from: 0.35, to: 1 };
/** And there is always a price that shows. */
const PRICE = { from: 0.2, to: 1 };
/** The best four for somebody have to matter, and matter much less than playing well (about 4 points). */
const FOUR = { from: 0.8, to: 2.3 };
/** Nothing is among the best four of more than this share of all players. */
const FOR_MOST = 0.4;

if (!serve(run)) {
  const quick = process.argv.includes('--quick');
  const strong = process.argv.includes('--strong');
  const started = performance.now();
  const play = async (jobs: Job[]): Promise<Row[][]> => parallel<Job, Row[]>(fileURLToPath(import.meta.url), jobs);
  const total = strong ? 2400 : quick ? 14000 : 56000;
  const batch = strong ? 8 : 70;
  const rows = (await play(Array.from({ length: total / batch }, (_, i) => ({ seed: hash(i, 4243), n: batch, strong })))).flat();
  const { usual, upside, wind } = measure(rows);
  const within = (f: Fit, i: number, range: { from: number; to: number }): boolean => f.value[i]! + f.error[i]! >= range.from && f.value[i]! - f.error[i]! <= range.to;
  const price: Fit = { value: upside.value.map((v, i) => v - usual.value[i]!), error: upside.error };
  const worth: Worth = SIGNS.map((_, i) => [round(upside.value[i]!), round(price.value[i]!)]);
  const mean = (list: readonly number[]): number => list.reduce((t, x) => t + x, 0) / list.length;
  /** What each is worth to the average player of a style, after some years of training. */
  const byStyle = STYLES.map((_, k) => {
    const own = rows.filter((r) => r.style === k);
    return worth.map(([brings, costs], i) => brings * mean(own.map((r) => r.fits[i]!)) - costs);
  });
  const fours = rows.map((r) => ({ style: r.style, four: bestFour(worth, r.fits) }));
  const share = (i: number, own = fours): number => own.filter((x) => x.four.includes(i)).length / own.length;
  const single = SIGNS.map((_, i) => ({ i, share: share(i) })).sort((a, b) => usual.value[b.i]! - usual.value[a.i]!)
    .map((x) => ({ ...x, ok: within(usual, x.i, USUAL) && within(upside, x.i, UPSIDE) && within(price, x.i, PRICE) && x.share <= FOR_MOST }));
  const told = (f: Fit, i: number): string => `${signed(f.value[i]!)} ± ${f.error[i]!.toFixed(2)}`;
  const percent = (v: number): string => `${Math.round(100 * v)}%`;
  console.log(`${rows.length} matches${strong ? ', key points only' : ''}`);
  for (const { i, share: often, ok } of single)
    console.log(`${ok ? '    ' : 'MISS'} ${SIGNS[i]!.name.padEnd(16)} ${told(usual, i)}, upside ${told(upside, i)}, price ${price.value[i]!.toFixed(2)} | ${byStyle.map((w) => signed(w[i]!, 1)).join(' ')} | ${percent(often)}`);
  console.log('In the wind:', wind);
  if (!strong) {
    // Everybody with their own best four, played for real: adding them up has to be allowed.
    const n = quick ? 4 : 20;
    const played = await play(STYLES.flatMap((_, style) => [worth, null].flatMap((w) => Array.from({ length: n }, (_, i): Job => ({ seed: hash(i, style, 978), n: 70, strong, fixed: { style, worth: w } })))));
    const total = (from: number): { points: number; won: number; matches: number } => {
      const r = played.slice(from, from + n).flat();
      const points = r.reduce((t, x) => t + x.points, 0);
      return { points, won: (100 * r.reduce((t, x) => t + x.won, 0)) / points, matches: r.filter((x) => x.match).length / r.length };
    };
    const sets = STYLES.map((style, k) => {
      const [withFour, without] = [total(2 * k * n), total((2 * k + 1) * n)];
      const own = fours.filter((x) => x.style === k);
      const promised = mean(played.slice(2 * k * n, (2 * k + 1) * n).flat().map((r) => r.set.reduce((t, i) => t + worth[i]![0] * r.fits[i]! - worth[i]![1], 0)));
      const names = SIGNS.map((s, i) => ({ name: s.name, often: share(i, own) })).sort((a, b) => b.often - a.often).slice(0, 5).map((x) => `${x.name} ${percent(x.often)}`).join(', ');
      const gain = withFour.won - without.won;
      const error = 50 * Math.sqrt(1 / withFour.points + 1 / without.points);
      return { style, names, gain, error, promised, matches: `${percent(without.matches)} to ${percent(withFour.matches)}`, ok: gain + error >= FOUR.from && gain - error <= FOUR.to };
    });
    for (const s of sets) console.log(`${s.ok ? '    ' : 'MISS'} ${s.style.padEnd(15)} ${signed(s.gain)} ± ${s.error.toFixed(2)} (added up ${signed(s.promised)}), matches ${s.matches}: ${s.names}`);
    if (!quick) {
      const file = (name: string): URL => new URL(name, import.meta.url);
      writeFileSync(file('../src/data/signatureWorth.ts'), `/** Written by \`npm run calibrate:signatures\`. Do not change it by hand. */

/** Points out of a hundred: what the upside of a signature brings at usual strength (\`fitOf\` is 1), and what its price costs. */
export const WORTH: Readonly<Record<string, { upside: number; price: number }>> = {
${SIGNS.map((s, i) => `  ${s.id}: { upside: ${worth[i]![0]}, price: ${worth[i]![1]} },`).join('\n')}
};

/** For a signature that is about the weather: points on top of that, per unit of \`strayOn\` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
${Object.entries(wind).map(([id, v]) => `  ${id}: ${v},`).join('\n')}
};
`);
      const verdict = (ok: boolean): string => (ok ? 'pass' : '**miss**');
      const met = single.filter((x) => x.ok).length + sets.filter((x) => x.ok).length;
      const range = ({ from, to }: { from: number; to: number }): string => `between ${signed(from)} and ${signed(to)}`;
      writeFileSync(file('../docs/BALANCE_SIGNATURES.md'), [
        '# Signatures', '', `Written by \`npm run calibrate:signatures\` on ${new Date().toISOString().slice(0, 10)}. ${met} of ${single.length + sets.length} targets met.`, '',
        'One of four equally strong players has signatures, and the standard AI plays everybody. That one comes out of a simulated career of one to seven years, trained in everything, mostly in what their style is good at, or in anything. "Points" is what their pair wins more out of a hundred. For comparison: a player who is one level better wins 2.4 more, and playing the key points as well as possible is worth about 4.', '',
        '## Every signature', '', `From ${rows.length} matches with a random set of four, each with its upside and its price at a random strength, on evenings as a career has them. Every signature leans on something you can do. "Usual" is what is left after the price for somebody who is no better at that than most people, target ${range(USUAL)}. "Upside" is what it brings before the price, target ${range(UPSIDE)}: a real strength gets 1.7 times as much, a weak spot 0.3. "Price" is what it costs, the same for everybody, between ${PRICE.from} and ${PRICE.to}. Then what it is worth to the average player of each style, and how many players have it among their best four: at most ${percent(FOR_MOST)}.`, '',
        ...table(['', 'Usual', 'Upside', 'Price', '', ...STYLES.map((s) => STYLE_TEXT[s].name), 'Best four'], single.map(({ i, share: often, ok }) => [SIGNS[i]!.name, told(usual, i), told(upside, i), signed(-price.value[i]!), verdict(ok), ...byStyle.map((w) => signed(w[i]!, 1)), percent(often)])),
        '## What the weather adds', '', ...OUTSIDE.map((x) => `- ${x.name}: ${signed(wind[x.id]! * 0.6)} points on a windy, wet evening, and ${signed(wind[x.id]! * -0.34)} in a hall.`), '',
        '## The best four', '', `Everybody with the four that suit them best out of all of them, played for real: ${n * 70} matches with them and as many without. In a career you choose from three at a time, so you get there late or not quite. Target: ${range(FOUR)} points, within the error. Last which ones they were most often.`, '',
        ...table(['', 'Points', 'Added up', '', 'Matches won', 'Most often'], sets.map((s) => [STYLE_TEXT[s.style].name, `${signed(s.gain)} ± ${s.error.toFixed(2)}`, signed(s.promised), verdict(s.ok), s.matches, s.names])),
      ].join('\n'));
    }
  }
  console.log(`${((performance.now() - started) / 60000).toFixed(1)} minutes`);
}
