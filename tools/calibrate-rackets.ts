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
import { conditionsOn } from '../src/career/conditions.ts';
import { newCareer } from '../src/career/create.ts';
import { racketFrom, stepsOf } from '../src/career/rackets.ts';
import type { HomeCourt, Owned } from '../src/career/types.ts';
import { LOANER, MODELS, STEP, TRAITS, TRAIT_WORDS, WEIGHTS, WEIGHT_SPECS, levelsIn, modelOf, type Steps, type Trait } from '../src/data/rackets.ts';
import { Match } from '../src/sim/match.ts';
import { NORMAL_CONDITIONS, type Conditions } from '../src/sim/physics.ts';
import { makePlayer } from '../src/sim/players.ts';
import { tonight } from '../src/sim/racket.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { STYLES, type Racket, type Side, type SimPair, type Style } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';

/** `any` is a different evening every match, as a career has them. */
const EVENINGS = {
  any: null,
  'warm hall': { temperature: 32, ballWear: 0 },
  hall: {},
  wind: { indoor: false, windX: 4, windY: 2, damp: 0.05 },
  cold: { indoor: false, temperature: 3, windX: 1.5, windY: 1, damp: 0.2, ballWear: 0.6 },
  rain: { indoor: false, temperature: 9, damp: 0.9 },
} as const satisfies Record<string, Partial<Conditions> | null>;
type Evening = keyof typeof EVENINGS;

/** What is in the bag. With more than one the best for the evening is taken, as the bots do. */
type Bag = readonly Racket[] | 'finished';

interface Job {
  seed: number;
  n: number;
  /** Every level is somewhere on the ladder. */
  rating: number;
  bag: Bag;
  evening: Evening;
  style: Style | null;
}
interface Tally {
  matches: number;
  won: number;
  points: number;
  pointsWon: number;
}

const TOP = MODELS.filter((m) => m.shelf === 3).map((m) => m.id);
const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
let courts: HomeCourt[] | null = null;

/** A finished racket: its own strong side twice, and the next one once. */
function finished(model: string): Owned {
  const by = [...TRAITS].sort((a, b) => modelOf(model).steps[b] - modelOf(model).steps[a]);
  return { model, jobs: [by[0]!, by[0]!, by[1]!], weight: 'even' };
}
const bestOf = (style: Style, evening: Conditions): Racket =>
  racketFrom(TOP.flatMap((m) => WEIGHTS.map((weight) => ({ ...finished(m), weight })))
    .reduce((a, b) => (levelsIn(stepsOf(b), style, tonight(evening)) > levelsIn(stepsOf(a), style, tonight(evening)) ? b : a)))!;

function run(job: Job): Tally {
  courts ??= [1, 2, 3, 4].flatMap((s) => Object.values(newCareer(s, { name: 'Robin', side: 'left', style: 'wall' }).clubs).map((c) => c.court));
  const t: Tally = { matches: 0, won: 0, points: 0, pointsWon: 0 };
  const rng = new Rng(hash(job.seed, 5));
  const plan = { number: 0, key: false, leverage: 0, why: 'swing' as const, holds: true };
  for (let i = 0; i < job.n; i++) {
    const seed = hash(job.seed, i, 3);
    const fixed = EVENINGS[job.evening];
    const weather = new Rng(hash(seed, 8));
    const conditions = fixed ? { ...NORMAL_CONDITIONS, ...fixed } : conditionsOn(weather.pick(courts), weather.pick(SEASONS), seed);
    const one = (side: Side, style?: Style | null) => makePlayer({ id: `racket-${rng.int(1e9)}`, rating: job.rating, side, ...(style ? { style } : {}) });
    const seat = i % 4 < 2 ? 0 : 1;
    const us = (['left', 'right'] as const).map((side, s) => {
      const p = one(side, s === seat ? job.style : null);
      if (s !== seat) return p;
      const racket = job.bag === 'finished' ? bestOf(p.style, conditions) : job.bag[0];
      return racket ? { ...p, racket } : p;
    }) as unknown as SimPair['players'];
    const pair = (players: SimPair['players']): SimPair => ({ players, chemistry: 0.5, tactic: 'balanced' });
    const m = new Match({ seed, pairs: [pair(us), pair([one('left'), one('right')])], serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1], conditions });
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
interface Test { bag?: Bag; evening?: Evening; style?: Style }
interface Section { id: string; title: string; note: string; tests: Record<string, Test>; n: number; report: (gain: (label: string) => number, text: (label: string) => string, error: number) => Row[] }

/** What a level is worth in points out of a hundred, when one of the pair has it. */
const LEVEL = 2.4;
const made = (steps: Steps): Bag => [{ id: 'made', power: steps.power * STEP.power, control: steps.control * STEP.control, sweet: steps.sweet * STEP.sweet }];
const only = (t: Trait, steps: number): Bag => made({ power: 0, control: 0, sweet: 0, [t]: steps });
const sold = (model: string): Bag => [racketFrom({ model, jobs: [], weight: 'even' })!];
const nameIn = (id: string): string => modelOf(id).name;
const SOLD = MODELS.filter((m) => m.shelf > 0);
const NAMED = (Object.keys(EVENINGS) as Evening[]).filter((e) => e !== 'any');
const MOVED = WEIGHTS.filter((w) => w !== 'even');
/** What the game thinks a racket is worth to an all-rounder on this evening. */
const promised = (id: string, e: Evening): number => LEVEL * levelsIn(modelOf(id).steps, 'allRounder', tonight({ ...NORMAL_CONDITIONS, ...EVENINGS[e] }));

const SECTIONS: Section[] = [
  {
    id: 'steps', title: 'What a step is worth',
    note: 'Ten steps of one thing and nothing else, for players of every style, on evenings as a career has them. A step of each should win about as much, or the numbers on the screen lie. The weights in the frame move steps around, so they should change little on average.',
    tests: { none: {}, ...Object.fromEntries(TRAITS.map((t) => [t, { bag: only(t, 10) }])), ...Object.fromEntries(MOVED.map((w) => [w, { bag: made(WEIGHT_SPECS[w].steps) }])) },
    n: 3000,
    report: (gain, text) => [
      ...TRAITS.map((t) => ({ what: `Ten steps of ${TRAIT_WORDS[t].name.toLowerCase()}`, target: '+1.3 to +2.1 points', measured: text(t), ok: gain(t) >= 1.3 && gain(t) <= 2.1 })),
      ...MOVED.map((w) => ({ what: `Weights: ${WEIGHT_SPECS[w].name.toLowerCase()}`, target: '−0.4 to +0.4 points', measured: text(w), ok: Math.abs(gain(w)) <= 0.4 })),
    ],
  },
  {
    id: 'rackets', title: 'Every racket',
    note: 'As it comes from the shop, for players of every style, on evenings as a career has them. The first racket of your own has to be felt, and a better shelf has to be worth more.',
    tests: { [LOANER]: {}, ...Object.fromEntries(SOLD.map((m) => [m.id, { bag: sold(m.id) }])) },
    n: 4000,
    report: (gain, text, error) => SOLD.map((m) => {
      const below = MODELS.find((x) => x.kind === m.kind && x.shelf === m.shelf - 1 && !x.prize && x.shelf > 0);
      const least = below && !m.prize ? gain(below.id) : 0.35 - error;
      return { what: `${m.name} (${m.prize ? 'prize' : `shelf ${m.shelf}`}, ${m.kind})`, target: below && !m.prize ? `better than ${below.name}` : 'at least +0.35 points', measured: text(m.id), ok: gain(m.id) > least };
    }),
  },
  {
    id: 'evenings', title: 'Which racket on which evening',
    note: 'The three of the top shelf, compared with the loaner on the same evening, for players of every style. What the game says above a match (`tonight`) has to be true: the racket it favours has to be the best, or as good as the best.',
    tests: Object.fromEntries(NAMED.flatMap((evening) => [[`${evening}/${LOANER}`, { evening }], ...TOP.map((id) => [`${evening}/${id}`, { evening, bag: sold(id) }])])),
    n: 1800,
    report: (gain, text, error) => NAMED.map((e) => {
      const over = (id: string): number => gain(`${e}/${id}`) - gain(`${e}/${LOANER}`);
      const favourite = TOP.reduce((a, b) => (promised(b, e) > promised(a, e) ? b : a));
      return {
        what: e[0]!.toUpperCase() + e.slice(1), target: `${nameIn(favourite)} is the best`,
        measured: `${TOP.map((id) => `${nameIn(id)} ${signed(over(id))} (promised ${signed(promised(id, e))})`).join(', ')}, loaner ${text(`${e}/${LOANER}`)}`,
        ok: over(favourite) >= Math.max(...TOP.map(over)) - 1.5 * error,
      };
    }),
  },
  {
    id: 'styles', title: 'Which racket for whom',
    note: 'The same three on evenings as a career has them, next to what the game promises (`POWER_FOR`). "Finished" is somebody who owns all three, had three jobs done to each, and takes the right one with the weights in the right place every evening: the most that rackets can ever do. It should stay below what perfect decisions win (about 4 points); only the bomber may come close, because a lot of power late in a career is what rackets are for.',
    tests: Object.fromEntries(STYLES.flatMap((style) => [[`${style}/${LOANER}`, { style }], ...TOP.map((id) => [`${style}/${id}`, { style, bag: sold(id) }]), [`${style}/finished`, { style, bag: 'finished' as const }]])),
    n: 1800,
    report: (gain, _, error) => STYLES.map((s) => {
      const over = (id: string): number => gain(`${s}/${id}`) - gain(`${s}/${LOANER}`);
      const expected = (id: string): number => LEVEL * levelsIn(modelOf(id).steps, s);
      return {
        what: s, target: 'as promised, finished below +3.6',
        measured: `${TOP.map((id) => `${nameIn(id)} ${signed(over(id))} (promised ${signed(expected(id))})`).join(', ')}, finished ${signed(over('finished'))}`,
        ok: over('finished') < 3.6 && TOP.every((id) => Math.abs(over(id) - expected(id)) < 0.2 + 2.5 * error),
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
      const { bag = [], evening = 'any', style = null } = s.tests[label]!;
      for (let i = 0; i < rounds; i++) for (const [k, rating] of levels.entries()) {
        jobs.push({ seed: hash(i, k, 977), n: batch, rating, bag, evening, style });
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
