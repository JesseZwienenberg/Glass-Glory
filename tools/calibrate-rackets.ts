/**
 * Measures what the rackets are worth: for whom, and on which evening.
 *
 *   npm run calibrate:rackets              full run, writes docs/BALANCE_RACKETS.md
 *   npm run calibrate:rackets -- --quick   a fifth of the matches, prints only
 *   npm run calibrate:rackets -- --only=evenings,styles
 *
 * One of the four has the racket, everybody is played by the standard AI, and all four are equally
 * strong. The gain is in points won: one level better is worth 2.4 points in a hundred when only
 * one of the pair is.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { racketFrom, powerTonight } from '../src/career/rackets.ts';
import { LOANER, MODELS, STEP, TRAITS, TRAIT_WORDS, WEIGHTS, WEIGHT_SPECS, modelOf, type Trait } from '../src/data/rackets.ts';
import { Match } from '../src/sim/match.ts';
import { NORMAL_CONDITIONS, type Conditions } from '../src/sim/physics.ts';
import { makePlayer } from '../src/sim/players.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import type { Racket, Side, SimPair, Style } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';

const EVENINGS = {
  normal: {},
  hot: { temperature: 32, ballWear: 0 },
  cold: { temperature: 3, ballWear: 0.8 },
  wet: { indoor: false, temperature: 9, damp: 0.9 },
  windy: { indoor: false, windX: 5, windY: 3 },
} as const satisfies Record<string, Partial<Conditions>>;
type Evening = keyof typeof EVENINGS;

interface Job {
  seed: number;
  n: number;
  /** Every level is somewhere on the ladder. */
  rating: number;
  racket: Racket | null;
  evening: Evening;
  style: Style | null;
}
interface Tally {
  matches: number;
  won: number;
  points: number;
  pointsWon: number;
}

function run(job: Job): Tally {
  const t: Tally = { matches: 0, won: 0, points: 0, pointsWon: 0 };
  const rng = new Rng(hash(job.seed, 5));
  const plan = { number: 0, key: false, leverage: 0, why: 'swing' as const };
  for (let i = 0; i < job.n; i++) {
    const one = (side: Side, style?: Style | null) => makePlayer({ id: `racket-${rng.int(1e9)}`, rating: job.rating, side, ...(style ? { style } : {}) });
    const seat = i % 4 < 2 ? 0 : 1;
    const us = (['left', 'right'] as const).map((side, s) => {
      const p = one(side, s === seat ? job.style : null);
      return s === seat && job.racket ? { ...p, racket: job.racket } : p;
    }) as unknown as SimPair['players'];
    const pair = (players: SimPair['players']): SimPair => ({ players, chemistry: 0.5, tactic: 'balanced' });
    const m = new Match({
      seed: hash(job.seed, i, 3), pairs: [pair(us), pair([one('left'), one('right')])],
      serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1], conditions: { ...NORMAL_CONDITIONS, ...EVENINGS[job.evening] },
    });
    while (!m.over) {
      plan.leverage = m.model.leverage(m.score);
      t.points++;
      if (m.autoPoint(plan).winner === 0) t.pointsWon++;
    }
    t.matches++;
    if (m.score.winner === 0) t.won++;
  }
  return t;
}

interface Row { what: string; target: string; measured: string; ok: boolean }
interface Test { racket?: Racket | null; evening?: Evening; style?: Style }
interface Section { id: string; title: string; note: string; tests: Record<string, Test>; n: number; report: (gain: (label: string) => number, text: (label: string) => string, error: number) => Row[] }

const only = (t: Trait, steps: number): Racket => ({ id: 'one', power: 0, control: 0, sweet: 0, [t]: steps * STEP[t] });
const shop = (model: string, weight: (typeof WEIGHTS)[number] = 'even'): Racket | null => racketFrom({ model, jobs: [], weight }) ?? null;
const nameIn = (id: string): string => modelOf(id).name;
const TOP = MODELS.filter((m) => m.shelf === 3).map((m) => m.id);
const POWER = TOP.find((id) => modelOf(id).kind === 'power')!;
const OTHERS = TOP.filter((id) => id !== POWER);
const SOLD = MODELS.filter((m) => m.shelf > 0);
const LINE: readonly Evening[] = ['hot', 'normal', 'windy', 'cold', 'wet'];

const SECTIONS: Section[] = [
  {
    id: 'steps', title: 'What a step is worth',
    note: 'Ten steps of one thing and nothing else, on a normal evening. A step of each should win about as much, or the numbers on the screen lie. The weights in the frame move steps around, so they should change little on average.',
    tests: { none: {}, ...Object.fromEntries(TRAITS.map((t) => [t, { racket: only(t, 10) }])), ...Object.fromEntries((['head', 'grip'] as const).map((w) => [w, { racket: { id: 'w', power: WEIGHT_SPECS[w].steps.power * STEP.power, control: WEIGHT_SPECS[w].steps.control * STEP.control, sweet: WEIGHT_SPECS[w].steps.sweet * STEP.sweet } }])) },
    n: 3000,
    report: (gain, text) => [
      ...TRAITS.map((t) => ({ what: `Ten steps of ${TRAIT_WORDS[t].name.toLowerCase()}`, target: '+1.2 to +2.3 points', measured: text(t), ok: gain(t) >= 1.2 && gain(t) <= 2.3 })),
      ...(['head', 'grip'] as const).map((w) => ({ what: `Weights ${WEIGHT_SPECS[w].name.toLowerCase()}`, target: '−0.6 to +0.6 points', measured: text(w), ok: Math.abs(gain(w)) <= 0.6 })),
    ],
  },
  {
    id: 'rackets', title: 'Every racket',
    note: 'As it comes from the shop, on a normal evening, for players of every style. A better shelf has to be worth more.',
    tests: { [LOANER]: {}, ...Object.fromEntries(SOLD.map((m) => [m.id, { racket: shop(m.id) }])) },
    n: 1800,
    report: (gain, text, error) => SOLD.map((m) => {
      const below = MODELS.find((x) => x.kind === m.kind && x.shelf === m.shelf - 1 && !x.prize && x.shelf > 0);
      const least = below && !m.prize ? gain(below.id) - error : -0.3;
      return { what: `${m.name} (${m.prize ? 'prize' : `shelf ${m.shelf}`}, ${m.kind})`, target: below && !m.prize ? `better than ${below.name}` : 'no worse than the loaner', measured: text(m.id), ok: gain(m.id) > least };
    }),
  },
  {
    id: 'evenings', title: 'Which racket on which evening',
    note: 'The three of the top shelf, compared with the loaner on the same evening. The power racket has to be the best on a lively evening and the worst when the ball is dead, or there would be nothing to choose. "Power tonight" is what the game tells the player about.',
    tests: Object.fromEntries(LINE.flatMap((evening) => [[`${evening}/${LOANER}`, { evening }], ...TOP.map((id) => [`${evening}/${id}`, { evening, racket: shop(id) }])])),
    n: 1800,
    report: (gain, text) => LINE.map((e) => {
      const over = (id: string): number => gain(`${e}/${id}`) - gain(`${e}/${LOANER}`);
      const best = Math.max(...OTHERS.map(over));
      const dead = powerTonight({ ...NORMAL_CONDITIONS, ...EVENINGS[e] }) < 0.6;
      return {
        what: `${e[0]!.toUpperCase()}${e.slice(1)} (power tonight ${powerTonight({ ...NORMAL_CONDITIONS, ...EVENINGS[e] }).toFixed(2)})`,
        target: e === 'hot' ? `${nameIn(POWER)} is the best` : dead ? `${nameIn(POWER)} is the worst` : 'all better than the loaner',
        measured: `${TOP.map((id) => `${nameIn(id)} ${signed(over(id))}`).join(', ')} (loaner ${text(`${e}/${LOANER}`)})`,
        ok: e === 'hot' ? over(POWER) > best - 0.15 : dead ? over(POWER) < Math.min(...OTHERS.map(over)) : TOP.every((id) => over(id) > 0),
      };
    }),
  },
  {
    id: 'styles', title: 'Which racket for whom',
    note: 'The same three on a normal evening. A racket should fit somebody better than somebody else.',
    tests: Object.fromEntries((['bomber', 'netHunter', 'wall', 'magician'] as const).flatMap((style) => [[`${style}/${LOANER}`, { style }], ...TOP.map((id) => [`${style}/${id}`, { style, racket: shop(id) }])])),
    n: 1800,
    report: (gain) => (['bomber', 'netHunter', 'wall', 'magician'] as const).map((s) => {
      const over = (id: string): number => gain(`${s}/${id}`) - gain(`${s}/${LOANER}`);
      const best = Math.max(...OTHERS.map(over));
      return {
        what: s, target: s === 'bomber' ? `${nameIn(POWER)} is the best` : s === 'wall' ? `${nameIn(POWER)} is the worst` : 'anything goes',
        measured: TOP.map((id) => `${nameIn(id)} ${signed(over(id))}`).join(', '),
        ok: s === 'bomber' ? over(POWER) > best : s === 'wall' ? over(POWER) < best : true,
      };
    }),
  },
];

const signed = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;

if (!serve(run)) {
  const args = process.argv.slice(2);
  const quick = args.includes('--quick');
  const wanted = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const started = performance.now();
  const lines: string[] = [];
  let [checked, missed] = [0, 0];
  for (const s of SECTIONS.filter((x) => !wanted || wanted.includes(x.id))) {
    const labels = Object.keys(s.tests);
    const [batch, levels] = [40, [2.3, 4.5, 6.8]];
    const rounds = Math.ceil((s.n * (quick ? 0.2 : 1)) / batch / levels.length);
    const jobs: Job[] = [];
    const owner: string[] = [];
    // Every row plays the same matches with the same people, only the racket is another one.
    for (const label of labels) {
      const { racket = null, evening = 'normal', style = null } = s.tests[label]!;
      for (let i = 0; i < rounds; i++) for (const [k, rating] of levels.entries()) {
        jobs.push({ seed: hash(i, k, 977), n: batch, rating, racket, evening, style });
        owner.push(label);
      }
    }
    const results = await parallel<Job, Tally>(fileURLToPath(import.meta.url), jobs);
    const total = new Map<string, Tally>(labels.map((l) => [l, { matches: 0, won: 0, points: 0, pointsWon: 0 }]));
    results.forEach((r, i) => {
      const t = total.get(owner[i]!)!;
      for (const k of ['matches', 'won', 'points', 'pointsWon'] as const) t[k] += r[k];
    });
    const gain = (l: string): number => 100 * (total.get(l)!.pointsWon / total.get(l)!.points - 0.5);
    const error = 50 / Math.sqrt(total.get(labels[0]!)!.points);
    const text = (l: string): string => `${signed(gain(l))} ± ${error.toFixed(2)} points, ${((100 * total.get(l)!.won) / total.get(l)!.matches).toFixed(0)}% of matches`;
    const rows = s.report(gain, text, error);
    console.log(`\n${s.title} (± ${error.toFixed(2)})`);
    for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'MISS'} ${r.what.padEnd(34)} ${r.target.padEnd(28)} ${r.measured}`);
    checked += rows.length;
    missed += rows.filter((r) => !r.ok).length;
    lines.push(`## ${s.title}`, '', s.note, '', '| | Target | Measured | |', '| --- | --- | --- | --- |', ...rows.map((r) => `| ${r.what} | ${r.target} | ${r.measured} | ${r.ok ? 'pass' : '**miss**'} |`), '');
  }
  console.log(`\n${checked - missed} of ${checked} targets met in ${((performance.now() - started) / 60000).toFixed(1)} minutes`);
  if (!quick && !wanted) {
    const head = [
      '# Rackets', '', `Written by \`npm run calibrate:rackets\` on ${new Date().toISOString().slice(0, 10)}. ${checked - missed} of ${checked} targets met.`, '',
      'One of four equally strong players has the racket, and the standard AI plays everybody. "Points" is what their pair wins above fifty in a hundred. For comparison: a player who is one level better wins 2.4 more.', '',
    ];
    writeFileSync(new URL('../docs/BALANCE_RACKETS.md', import.meta.url), [...head, ...lines].join('\n'));
  }
  process.exitCode = missed > 0 && !quick ? 1 : 0;
}
