/**
 * Plays many careers without the engine and shows what the story does in them.
 *
 *   npm run story                       40 careers of 8 years, choices at random
 *   npm run story -- --careers=10
 *   npm run story -- --choose=greedy    always takes what teaches the most
 */
import { fileURLToPath } from 'node:url';
import { meIn } from '../src/career/clubs.ts';
import { newCareer } from '../src/career/create.ts';
import type { Career } from '../src/career/types.ts';
import { EVENTS } from '../src/content/events/index.ts';
import { RIVALS } from '../src/content/rivals.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { USUAL_FORMAT } from '../src/sim/score.ts';
import { STYLES } from '../src/sim/types.ts';
import { liveStory } from '../src/story/bot.ts';
import { followStory } from '../src/story/follow.ts';
import { regardOf, tallyWith } from '../src/story/rivals.ts';
import { RIVAL_IDS, type EventChoice, type Outcome } from '../src/story/types.ts';
import { trueLevel } from '../src/team/squad.ts';
import { parallel, serve } from './pool.ts';
import { quickStep, setsFor, shareOf, wonBy } from './quick.ts';

interface Job {
  seed: number;
  years: number;
  /** `none` plays the same career without a story. */
  choose: 'random' | 'greedy' | 'none';
}
interface Trace extends Job {
  /** Strength and rating at the end of each year. */
  trail: [strength: number, rating: number][];
  events: { id: string; week: number }[];
  mirror: { year: number; won: boolean } | null;
  rivals: { id: string; matches: number; together: number; regard: number }[];
  /** Of the story in the save, in kB. */
  size: number;
}

/** Points a choice teaches me, for a player who looks at nothing else. */
function lesson({ result }: EventChoice): number {
  const of = (o: Outcome): number => {
    const sum = (list: Outcome['effects']): number => list.reduce((t, e) => t + (e.kind === 'learn' && e.who === 'me' ? e.by : 0), 0);
    return sum(o.effects) + (o.lasting ? o.lasting.weeks * sum(o.lasting.effects) : 0);
  };
  return 'good' in result ? result.chance * of(result.good) + (1 - result.chance) * of(result.bad) : of(result);
}

function run(job: Job): Trace {
  let c: Career = { ...newCareer(hash(job.seed, 17), { name: 'Bot', side: job.seed % 2 ? 'left' : 'right', style: STYLES[job.seed % STYLES.length]! }), format: USUAL_FORMAT };
  const t: Trace = { ...job, trail: [], events: [], mirror: null, rivals: [], size: 0 };
  while (c.calendar.year <= job.years) {
    if (job.choose !== 'none') {
      const before = c.matches.length;
      c = liveStory(c, {
        choose: (e, now) => {
          t.events.push({ id: e.id, week: now.calendar.count });
          if (job.choose === 'random') return new Rng(hash(now.seed, now.calendar.count, 5)).int(e.choices.length);
          const worth = EVENTS.find((x) => x.id === e.id)!.choices.map(lesson);
          return worth.indexOf(Math.max(...worth));
        },
        play: ({ setup, seat }) => {
          const sets = setsFor(shareOf(setup.pairs[0], setup.pairs[1], 0.45), new Rng(setup.seed + seat));
          return { winner: wonBy(sets) ? 0 : 1, sets };
        },
      });
      if (c.matches.length > before) t.mirror = { year: c.calendar.year, won: c.matches.at(-1)!.won };
    }
    c = quickStep(c, 0.45, job.choose === 'none' ? undefined : followStory);
    if (c.calendar.year - 1 > t.trail.length) t.trail.push([trueLevel(meIn(c).player), meIn(c).player.rating]);
  }
  t.size = JSON.stringify(c.story).length / 1024;
  t.rivals = RIVAL_IDS.map((id) => {
    const { won, lost, together } = tallyWith(c, id);
    return { id, matches: won + lost, together, regard: regardOf(c, id) };
  });
  return t;
}

if (!serve(run)) {
  const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  const careers = Number(arg('careers') ?? 40);
  const years = Number(arg('years') ?? 8);
  const choose = arg('choose') === 'greedy' ? 'greedy' : 'random';
  const jobs = Array.from({ length: careers }, (_, i) => i + 1).flatMap((seed): Job[] => [{ seed, years, choose }, { seed, years, choose: 'none' }]);
  const all = await parallel<Job, Trace>(fileURLToPath(import.meta.url), jobs, () => {});
  const told = all.filter((t) => t.choose !== 'none');
  const plain = all.filter((t) => t.choose === 'none');
  const mean = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);

  const steps = new Set(EVENTS.filter((e) => e.step).map((e) => e.id));
  const gaps = told.flatMap((t) => t.events.flatMap((e, i) => {
    const next = steps.has(e.id) ? undefined : t.events.slice(i + 1).find((x) => x.id === e.id);
    return next ? [next.week - e.week] : [];
  }));
  const mirror = told.flatMap((t) => t.mirror ?? []);
  console.log(`${careers} careers of ${years} years, ${choose} choices\n`);
  console.log(`Events per year        ${mean(told.map((t) => t.events.length / years)).toFixed(1)}`);
  console.log(`Weeks between repeats  shortest ${Math.min(...gaps)}, average ${mean(gaps).toFixed(0)}`);
  for (const [name, k] of [['Strength', 0], ['Rating', 1]] as const) {
    const row = (list: Trace[]): string => Array.from({ length: years }, (_, y) => mean(list.map((t) => t.trail[y]![k])).toFixed(2)).join('  ');
    console.log(`${`${name} per year`.padEnd(22)} ${row(told)}  with the story\n${' '.repeat(22)} ${row(plain)}  without`);
  }
  console.log(`The Mirror             in ${mirror.length} careers, year ${mean(mirror.map((m) => m.year)).toFixed(1)}, won ${Math.round(100 * mean(mirror.map((m) => Number(m.won))))}%`);
  console.log(`Largest story in save  ${Math.max(...told.map((t) => t.size)).toFixed(1)} kB\n`);
  for (const id of RIVAL_IDS) {
    const of = told.map((t) => t.rivals.find((r) => r.id === id)!);
    console.log(`${RIVALS[id].name.padEnd(20)} matches against ${mean(of.map((r) => r.matches)).toFixed(1)}, regard ${mean(of.map((r) => r.regard)).toFixed(2)}, team-mate in ${of.filter((r) => r.together > 0).length}`);
  }
  console.log();
  const rows = EVENTS.map((e) => ({ id: e.id, n: told.reduce((t, x) => t + x.events.filter((y) => y.id === e.id).length, 0), in: told.filter((x) => x.events.some((y) => y.id === e.id)).length }));
  for (const r of rows.sort((a, b) => a.n - b.n)) console.log(`${r.id.padEnd(20)} ${(r.n / careers).toFixed(2)} per career, in ${Math.round((100 * r.in) / careers)}%`);
}
