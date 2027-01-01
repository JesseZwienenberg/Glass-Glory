/**
 * Plays whole careers with bots: how long is the climb, does training matter, are there dead ends?
 *
 *   npm run calibrate:career              full run with bots that search for the best shot, writes docs/BALANCE_CAREER.md
 *   npm run calibrate:career -- --quick   shorter careers with the standard AI, prints only
 *   npm run calibrate:career -- --only=good,loyal --careers=4
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { botStep, type CareerBot } from '../src/career/bot.ts';
import { meIn } from '../src/career/clubs.ts';
import { newCareer } from '../src/career/create.ts';
import type { Career } from '../src/career/types.ts';
import { hash } from '../src/sim/rng.ts';
import { USUAL_FORMAT } from '../src/sim/score.ts';
import { liveStory } from '../src/story/bot.ts';
import { STYLES } from '../src/sim/types.ts';
import { trueLevel } from '../src/team/recruit.ts';
import { kitLevels } from '../src/data/kit.ts';
import { parallel, serve } from './pool.ts';

const BOTS = {
  good: { points: 'strong', training: 'balanced', moves: true },
  average: { points: 'average', training: 'balanced', moves: true },
  random: { points: 'average', training: 'random', moves: true },
  loyal: { points: 'average', training: 'balanced', moves: false },
  attacker: { points: 'average', training: ['smash', 'overhead', 'volley', 'legs', 'touch'], moves: true },
  defender: { points: 'average', training: ['glass', 'lob', 'legs', 'reading', 'drive'], moves: true },
} as const satisfies Record<string, CareerBot>;
type BotName = keyof typeof BOTS;

interface Job {
  bot: BotName;
  seed: number;
  years: number;
}
interface Trace extends Job {
  /** At the end of each year. */
  rating: number[];
  strength: number[];
  /** What the racket and the signatures add to that, in levels. */
  kit: number[];
  /** Own matches played and won per year. */
  played: number[];
  won: number[];
  /** Tournaments entered and won, and matches played in them. */
  cups: { entered: number; won: number; matches: number };
  /** Years until level 1, or null. */
  top: number | null;
  clubs: number;
  promotions: number;
  relegations: number;
  offers: number;
  /** Longest run of competitions in one division, and of lost matches. */
  stuck: number;
  losses: number;
  /** Size of the save in kB. */
  size: number;
}

function run(job: Job): Trace {
  let c: Career = { ...newCareer(hash(job.seed, 17), { name: 'Bot', side: job.seed % 2 ? 'left' : 'right', style: STYLES[job.seed % STYLES.length]! }), format: USUAL_FORMAT };
  const t: Trace = { ...job, rating: [], strength: [meIn(c).player].map(trueLevel), kit: [0], played: [], won: [], cups: { entered: 0, won: 0, matches: 0 }, top: null, clubs: 0, promotions: 0, relegations: 0, offers: 0, stuck: 0, losses: 0, size: 0 };
  let counted = 0;
  while (c.calendar.year <= job.years && t.top === null) {
    const { phase } = c;
    c = botStep(liveStory(c), BOTS[job.bot]);
    if (c.phase === 'break') t.offers += c.break!.offers.length;
    if (c.bestLevel === 1 && t.top === null) t.top = c.calendar.year - 1 + c.calendar.week / 24 + ['winter', 'spring', 'summer', 'autumn'].indexOf(c.calendar.season) / 4;
    if (phase === 'break' && c.calendar.season === 'winter') {
      const year = c.matches.slice(counted);
      counted = c.matches.length;
      t.rating.push(meIn(c).player.rating);
      t.strength.push(trueLevel(meIn(c).player));
      t.kit.push(kitLevels(meIn(c).player));
      t.played.push(year.length);
      t.won.push(year.filter((m) => m.won).length);
    }
  }
  t.clubs = new Set(c.seasons.map((s) => s.club)).size;
  t.promotions = c.seasons.filter((s) => s.outcome === 'promoted').length;
  t.relegations = c.seasons.filter((s) => s.outcome === 'relegated').length;
  const cups = c.seasons.flatMap((s) => s.cup ?? []);
  t.cups = { entered: cups.length, won: cups.filter((x) => x.reached === 'won').length, matches: c.matches.filter((m) => m.kind === 'tournament').length };
  let same = 0;
  c.seasons.forEach((s, i) => {
    same = i > 0 && c.seasons[i - 1]!.division === s.division ? same + 1 : 1;
    t.stuck = Math.max(t.stuck, same);
  });
  let lost = 0;
  for (const m of c.matches) {
    lost = m.won ? 0 : lost + 1;
    t.losses = Math.max(t.losses, lost);
  }
  t.size = Math.round(JSON.stringify(c).length / 1000);
  return t;
}

const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

interface Row {
  what: string;
  target: string;
  measured: string;
  ok: boolean;
}

/** Levels gained per year by training and playing. */
const learned = (t: Trace): number => (t.strength[0]! - t.strength.at(-1)!) / (t.strength.length - 1);
/** Levels of strength gained per year: what you learned, and what you play with. */
const growth = (t: Trace): number => learned(t) + t.kit.at(-1)! / (t.kit.length - 1);

function report(all: Trace[], quick: boolean): Row[] {
  const of = (bot: BotName): Trace[] => all.filter((t) => t.bot === bot);
  const rows: Row[] = [];
  const inside = (what: string, v: number, lo: number, hi: number, digits = 1): void => {
    rows.push({ what, target: `${lo} to ${hi}`, measured: v.toFixed(digits), ok: v >= lo && v <= hi });
  };
  const good = of('good');
  if (good.length > 0) {
    const tops = good.map((t) => t.top ?? 99);
    const all = good.every((t) => t.top !== null);
    rows.push({ what: 'A good player reaches level 1', target: 'always', measured: `${good.filter((t) => t.top !== null).length} of ${good.length}`, ok: all });
    rows.push({ what: 'Years to level 1, median', target: '7 to 9', measured: `${median(tops).toFixed(1)} (${Math.min(...tops).toFixed(1)} to ${Math.max(...tops).toFixed(1)})`, ok: median(tops) >= 7 && median(tops) <= 9 });
    inside('Levels of strength per year, good player, with kit', mean(good.map(growth)), 0.8, 1, 2);
    inside('Share of own matches won, good player', mean(good.map((t) => sum(t.won) / sum(t.played))), 0.5, 0.7, 2);
  }
  const average = of('average');
  inside('Own matches per year', mean(all.flatMap((t) => t.played)), 25, 30);
  const cups = (k: keyof Trace['cups']): number => sum(average.map((t) => t.cups[k])) / sum(average.map((t) => t.cups.entered));
  inside('Tournament matches per weekend, average player', cups('matches'), 1.6, 2.4, 2);
  inside('Share of tournaments won, average player', cups('won'), 0.1, 0.35, 2);
  inside('Levels of strength per year, average player, with kit', mean(average.map(growth)), 0.7, 1, 2);
  rows.push({ what: 'Longest losing streak', target: 'at most 12 (typical career)', measured: `${median(average.map((t) => t.losses))} (worst ${Math.max(...all.map((t) => t.losses))})`, ok: median(average.map((t) => t.losses)) <= 12 });
  rows.push({ what: 'Longest time in one division', target: 'at most 8 competitions', measured: `${median(average.map((t) => t.stuck))} (worst ${Math.max(...average.map((t) => t.stuck))})`, ok: median(average.map((t) => t.stuck)) <= 8 });
  const after = (bot: BotName): number => mean(of(bot).map((t) => 8.4 - t.rating[(quick ? 4 : 6) - 1]!));
  const base = after('average');
  const n = quick ? 4 : 6;
  rows.push({ what: `Rating won in ${n} years, sensible training`, target: 'reference', measured: base.toFixed(2), ok: true });
  for (const [bot, what, lo, hi] of [
    ['loyal', 'the same, never changes team', 0.5, 1.15],
    ['attacker', 'the same, only attacking sessions', 0.65, 1.2],
    ['defender', 'the same, only defending sessions', 0.65, 1.2],
  ] as const) {
    if (of(bot).length === 0) continue;
    const share = after(bot) / base;
    rows.push({ what: `... ${what}`, target: `${lo} to ${hi} of it`, measured: `${after(bot).toFixed(2)} (${share.toFixed(2)})`, ok: share >= lo && share <= hi });
  }
  if (of('random').length > 0) {
    // Strength, because ratings of a few careers are mostly luck.
    const share = mean(of('random').map(learned)) / mean(average.map(learned));
    rows.push({ what: 'Strength won with random weeks', target: '0.5 to 0.85 of sensible ones', measured: share.toFixed(2), ok: share >= 0.5 && share <= 0.85 });
  }
  rows.push({ what: 'Size of the save', target: 'below 400 kB', measured: `${Math.max(...all.map((t) => t.size))} kB`, ok: all.every((t) => t.size < 400) });
  return rows;
}
const sum = (v: number[]): number => v.reduce((a, b) => a + b, 0);

if (!serve(run)) {
  const quick = process.argv.includes('--quick');
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const most = Number(process.argv.find((a) => a.startsWith('--careers='))?.slice(10) ?? 8);
  const started = performance.now();
  // Read at the start: a full run takes long enough for the code to move on.
  const commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  const seeds = (bot: BotName, n: number, years: number): Job[] => Array.from({ length: Math.min(n, most) }, (_, i) => ({ bot, seed: i + 1, years }));
  const jobs: Job[] = (
    quick
      ? [...seeds('average', 4, 4), ...seeds('random', 4, 4), ...seeds('loyal', 4, 4)]
      : [...seeds('good', 8, 14), ...(['average', 'random', 'loyal', 'attacker', 'defender'] as const).flatMap((b) => seeds(b, 8, 6))]
  ).filter((j) => !only || only.includes(j.bot) || j.bot === 'average');
  const all = await parallel<Job, Trace>(fileURLToPath(import.meta.url), jobs, (done, total) => {
    if (!quick) console.error(`${done} of ${total}`);
  });
  const rows = report(all, quick);
  const line = (t: Trace): string =>
    `${t.bot.padEnd(9)} ${String(t.seed).padStart(2)}  rating ${t.rating.map((r) => r.toFixed(1)).join(' ')} | strength ${t.strength.at(-1)!.toFixed(1)}, kit ${t.kit.at(-1)!.toFixed(1)} | level 1 ${t.top?.toFixed(1) ?? '-'} | clubs ${t.clubs}, up ${t.promotions}, down ${t.relegations}, offers ${t.offers}`;
  for (const t of all) console.log(line(t));
  console.log();
  for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'MISS'} ${r.what.padEnd(54)} ${r.target.padEnd(28)} ${r.measured}`);
  const missed = rows.filter((r) => !r.ok).length;
  console.log(`\n${rows.length - missed} of ${rows.length} targets met in ${((performance.now() - started) / 60000).toFixed(1)} minutes`);
  if (!quick && !only && most >= 8) {
    writeFileSync(
      new URL('../docs/BALANCE_CAREER.md', import.meta.url),
      [
        '# Balance of the career',
        '',
        `Written by \`npm run calibrate:career\` on ${new Date().toISOString().slice(0, 10)}, commit ${commit}. ${rows.length - missed} of ${rows.length} targets met.`,
        '',
        'Bots play whole careers, and every match in them is played by the engine. The good player picks the best shot by rollouts at each key point; all others use the standard AI.',
        '',
        '| | Target | Measured | |',
        '| --- | --- | --- | --- |',
        ...rows.map((r) => `| ${r.what} | ${r.target} | ${r.measured} | ${r.ok ? 'pass' : '**miss**'} |`),
        '',
        '## Every career',
        '',
        '```',
        ...all.map(line),
        '```',
        '',
      ].join('\n'),
    );
  }
  process.exitCode = missed > 0 && !quick ? 1 : 0;
}
