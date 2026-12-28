/**
 * Measures the balance of the engine against the targets in docs/SPEC.md, section 3.
 *
 *   npm run calibrate              full run, writes docs/BALANCE.md
 *   npm run calibrate -- --quick   a fifth of the matches, prints only
 *   npm run calibrate -- --only=gap,bots
 *
 * Every number comes from matches played by the engine. Nothing here feeds back into it.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clampTarget, withSpot } from '../src/match/options.ts';
import { blurOf, lightOf, newField, newLight, startChoice, theirReach } from '../src/match/read.ts';
import { botChoice, type Bot } from '../src/sim/bots.ts';
import { Kind } from '../src/sim/contact.ts';
import { matchChance } from '../src/sim/markov.ts';
import { Match, autoMatch, type MatchSetup } from '../src/sim/match.ts';
import { attributeLevel, makePlayer, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice, type Choice, type Rally } from '../src/sim/rally.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { listOptions, search, weakSpots } from '../src/sim/rollout.ts';
import { ATTRIBUTES, RISKS, SHOTS, STYLES, TACTICS, type Attribute, type Side, type SimPair, type Style, type Tactic } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';

/** The engine's bots, somebody who presses Play on whatever the screen starts with, and somebody who drags that to the light. */
type Hand = Bot | 'default' | 'light' | keyof typeof SAME;

type Job =
  | { kind: 'match'; seed: number; n: number; rating: number; gap: number; bot: Hand; every: boolean; style?: Style; boost?: Attribute; spot?: Spot }
  | { kind: 'best'; seed: number; n: number };

/** A pair with a plan, in the kind of match the plan is or is not made for. */
interface Spot {
  tactic: Tactic;
  /** Levels between the two players of the pair, and of the other pair. */
  own: number;
  other: number;
  /** The other pair are strangers who both want the middle. */
  clash: boolean;
}

interface Tally {
  matches: number;
  wins: number;
  /** Sum and sum of squares of the result with the luck of the AI-only points taken out. */
  steady: number;
  steady2: number;
  points: number;
  pointsWon: number;
  keyPoints: number[];
  lengths: number[];
  best: Record<string, number>;
  risks: Record<string, number>;
  positions: number;
  ms: number;
}

const newTally = (): Tally => ({
  matches: 0,
  wins: 0,
  steady: 0,
  steady2: 0,
  points: 0,
  pointsWon: 0,
  keyPoints: [],
  lengths: [],
  best: {},
  risks: {},
  positions: 0,
  ms: 0,
});

const HABITS: readonly (readonly [Hand, string])[] = [
  ['alwaysLob', 'Always lob'],
  ['alwaysSmash', 'Always smash'],
  ['alwaysBold', 'Always bold'],
  ['alwaysSafe', 'Always safe'],
  ['default', 'Always the choice the screen starts with'],
  ['sameKick', 'The same hard kick smash through the middle on every high ball'],
  ['sameRulo', 'The same rulo across the court on every high ball'],
  ['sameLob', 'The same lob to the middle on every low ball'],
];

/**
 * One way to play a kind of ball, without looking, for the rest of the match. These win most of all the places on the
 * dials; the bots only know the usual ones, so without these rows nobody sees what a stubborn player can do. `across`
 * is how far from the middle, on the other side of the court.
 */
const SAME = {
  sameKick: { high: true, shot: 'kick', power: 0.5, spin: 0.75, across: 0, deep: 6 },
  sameRulo: { high: true, shot: 'rulo', power: 0.4, spin: 0.5, across: 4.1, deep: 3.6 },
  sameLob: { high: false, shot: 'lob', power: 0, spin: 0.35, across: 0, deep: 7.3 },
} as const;

/** Two invented players whose ratings average out exactly on `rating`. */
function invented(rng: Rng, rating: number, style?: Style): SimPair {
  const split = rng.range(0, 0.5);
  const gap = rng.next() < 0.5 ? split : -split;
  const one = (r: number, side: Side): SimPair['players'][0] => makePlayer({ id: `cal${rng.int(1e9)}`, rating: r, side, ...(style ? { style } : {}) });
  return { players: [one(rating - gap, 'left'), one(rating + gap, 'right')], chemistry: 0.5, tactic: 'balanced' };
}

/** Two equal pairs at any level; the first one has the plan. The right-hand player is the weaker one. */
function planned(rng: Rng, spot: Spot): [SimPair, SimPair] {
  const rating = rng.range(2.4, 7);
  const pair = (split: number, tactic: Tactic, clash: boolean): SimPair => ({
    players: [
      makePlayer({ id: `cal${rng.int(1e9)}`, rating: rating - split / 2, side: 'left' }),
      makePlayer({ id: `cal${rng.int(1e9)}`, rating: rating + split / 2, side: clash ? 'left' : 'right' }),
    ],
    chemistry: clash ? 0 : 0.5,
    tactic,
    target: 1,
  });
  return [pair(spot.own, spot.tactic, false), pair(spot.other, 'balanced', spot.clash)];
}

const plain = (rating: number, boost?: Attribute): SimPair => {
  const one = (id: Side): SimPair['players'][0] => {
    const p = plainPlayer(id, rating, id);
    if (boost) p.attributes[boost] += 20;
    return p;
  };
  return { players: [one('left'), one('right')], chemistry: 0.5, tactic: 'balanced' };
};

function run(job: Job): Tally {
  const t = newTally();
  const rng = new Rng(hash(job.seed, 77));
  const started = performance.now();
  if (job.kind === 'best') bestShots(job.seed, job.n, rng, t);
  else {
    for (let i = 0; i < job.n; i++) {
      // Team 0 is the measured side. A positive gap means it is the weaker one.
      const own = job.boost ? plain(job.rating, job.boost) : invented(rng, job.rating + job.gap / 2, job.style);
      const other = job.boost ? plain(job.rating) : invented(rng, job.rating - job.gap / 2);
      const setup: MatchSetup = {
        seed: hash(job.seed, i, 3),
        pairs: job.spot ? planned(rng, job.spot) : [own, other],
        serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1],
      };
      playMatch(setup, job.bot, job.every, i % 4 < 2 ? 0 : 1, t);
    }
  }
  t.ms = performance.now() - started;
  return t;
}

/** The easiest ball and the shot that is ready, aimed at the biggest patch of floor they hardly reach. */
function toTheLight(r: Rally): Choice {
  const plain = startChoice(r);
  if (plain.shot === 'serve') return plain;
  const [a, b] = theirReach(r, plain, [newField(), newField()]);
  // As blurred as this player sees it on the screen.
  const at = lightOf(a, b, blurOf(r.ctx.seats[r.hitter]!.player.attributes.anticipation), facing(teamOf(r.hitter)), newLight()).spot;
  if (!at) return plain;
  const [tx, ty] = clampTarget(r, plain.shot, at.x, at.y, plain.contact);
  return withSpot(r, { ...plain, tx, ty });
}

function stubborn(r: Rally, same: (typeof SAME)[keyof typeof SAME]): Choice {
  const plain = decide(r, newChoice());
  if (plain.shot === 'serve') return plain;
  const kind = same.high ? Kind.Overhead : plain.contact;
  if (!r.contacts[kind]!.ok || (!same.high && kind !== Kind.Ground && kind !== Kind.Glass)) return plain;
  const tx = -Math.sign(r.contacts[kind]!.x) * same.across;
  return { ...plain, contact: kind, shot: same.shot, power: same.power, spin: same.spin, tx, ty: same.deep * facing(teamOf(r.hitter)) };
}

function playMatch(setup: MatchSetup, bot: Hand, every: boolean, seat: number, t: Tally): void {
  const m = new Match({ ...setup, me: seat });
  let luck = 0;
  while (!m.over) {
    const plan = m.plan();
    let r;
    if (bot === 'average' || (!plan.key && !every)) r = m.autoPoint(plan);
    else {
      r = m.startPoint(plan);
      const ch = newChoice();
      while (!r.over) r.play(r.hitter !== seat ? decide(r, ch) : bot === 'default' ? startChoice(r) : bot === 'light' ? toTheLight(r) : bot in SAME ? stubborn(r, SAME[bot as keyof typeof SAME]) : botChoice(bot as Bot, r));
      m.finishPoint();
    }
    const won = r.winner === 0 ? 1 : 0;
    t.points++;
    t.pointsWon += won;
    t.lengths[r.shots] = (t.lengths[r.shots] ?? 0) + 1;
    // Points the bot had no hand in are pure chance around the level's average: a control variate.
    if (bot !== 'average' && !plan.key && !every) luck += plan.leverage * (won - m.model.a);
  }
  const win = m.score.winner === 0 ? 1 : 0;
  t.matches++;
  t.wins += win;
  t.steady += win - luck;
  t.steady2 += (win - luck) ** 2;
  t.keyPoints.push(m.keyPoints);
}

/** Which shot a deep search prefers, over positions from AI matches at every level. */
function bestShots(seed: number, n: number, rng: Rng, t: Tally): void {
  const ch = newChoice();
  while (t.positions < n) {
    const rating = rng.range(1.2, 8.2);
    const m = new Match({ seed: rng.int(1e9), pairs: [invented(rng, rating), invented(rng, rating)] });
    for (let point = 0; point < 8 && t.positions < n; point++) {
      const r = m.startPoint();
      while (!r.over) {
        decide(r, ch);
        if (r.shots > 0 && rng.next() < 0.12 && t.positions < n) {
          t.positions++;
          const best = search(r, [...listOptions(r), ...weakSpots(r)], hash(seed, t.positions), {
            rounds: [8, 16, 40, 80],
            keep: [16, 6, 2, 1],
            lines: true,
          })[0]!.choice;
          t.best[best.shot] = (t.best[best.shot] ?? 0) + 1;
          t.risks[best.risk] = (t.risks[best.risk] ?? 0) + 1;
        }
        r.play(ch);
      }
      m.finishPoint();
    }
  }
}

function merge(list: Tally[]): Tally {
  const out = newTally();
  for (const t of list) {
    out.matches += t.matches;
    out.wins += t.wins;
    out.steady += t.steady;
    out.steady2 += t.steady2;
    out.points += t.points;
    out.pointsWon += t.pointsWon;
    out.positions += t.positions;
    out.ms += t.ms;
    out.keyPoints.push(...t.keyPoints);
    t.lengths.forEach((v, i) => (out.lengths[i] = (out.lengths[i] ?? 0) + v));
    for (const [k, v] of Object.entries(t.best)) out.best[k] = (out.best[k] ?? 0) + v;
    for (const [k, v] of Object.entries(t.risks)) out.risks[k] = (out.risks[k] ?? 0) + v;
  }
  return out;
}

const percentile = (values: number[], q: number): number => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * q)] ?? 0;

function lengthAt(lengths: number[], q: number): number {
  const total = lengths.reduce((a, b) => a + (b ?? 0), 0);
  let seen = 0;
  for (let i = 0; i < lengths.length; i++) {
    seen += lengths[i] ?? 0;
    if (seen >= total * q) return i;
  }
  return lengths.length;
}

const pct = (v: number, digits = 1): string => `${(100 * v).toFixed(digits)}%`;
const matchRate = (t: Tally): number => t.wins / t.matches;
const matchError = (t: Tally): number => Math.sqrt((matchRate(t) * (1 - matchRate(t))) / t.matches);
const pointRate = (t: Tally): number => t.pointsWon / t.points;
const steadyRate = (t: Tally): number => t.steady / t.matches;
const steadyError = (t: Tally): number =>
  Math.sqrt(Math.max(0, t.steady2 / t.matches - steadyRate(t) ** 2) / t.matches);

interface Row {
  what: string;
  target: string;
  measured: string;
  ok: boolean;
}
interface Section {
  id: string;
  title: string;
  note: string;
  jobs: { label: string; job: Job; n: number; batch: number }[];
  report: (get: (label: string) => Tally) => Row[];
}

const match = (extra: Partial<Extract<Job, { kind: 'match' }>>): Job => ({
  kind: 'match',
  seed: 0,
  n: 0,
  rating: 4.5,
  gap: 0,
  bot: 'average',
  every: false,
  ...extra,
});

const GAPS = [0, 0.5, 1, 2] as const;
const POINT_TARGETS = { 0: 0.5, 0.5: 0.525, 1: 0.55, 2: 0.59 } as const;
/** Pairs play at both ends of the ladder, so a level is worth the same everywhere. */
const PLACES = [2.3, 4.5, 6.8] as const;
/** Where styles are weighed: friendlies go up to level 0, and a career starts near the other end. */
const RUNGS = [0, 3, 7.4] as const;

const within = (v: number, lo: number, hi: number): boolean => v >= lo && v <= hi;

const botRow = (what: string, t: Tally, lo: number, hi: number): Row => ({
  what,
  target: `${pct(lo, 0)} to ${pct(hi, 0)}`,
  measured: `${pct(steadyRate(t))} ± ${pct(steadyError(t))} (raw ${pct(matchRate(t), 0)} of ${t.matches})`,
  ok: within(steadyRate(t), lo, hi),
});

const spotJob = (label: string, spot: Spot): Section['jobs'][number] => ({ label, job: match({ spot }), n: 800, batch: 50 });

const MOMENTS: { id: string; what: string; spot: Spot }[] = [
  { id: 'protect', what: 'protectPartner, partner 2.5 levels weaker', spot: { tactic: 'protectPartner', own: 2.5, other: 0, clash: false } },
  { id: 'target', what: 'targetOne, one opponent 2.5 levels weaker', spot: { tactic: 'targetOne', own: 0, other: 2.5, clash: false } },
  { id: 'middle', what: 'playMiddle, two strangers who both want it', spot: { tactic: 'playMiddle', own: 0, other: 0, clash: true } },
];

const SECTIONS: Section[] = [
  {
    id: 'gap',
    title: 'What a level is worth',
    note: 'AI against AI, invented players of mixed styles, at three places on the ladder. The match target is the curve 1 / (1 + exp(-1.65 D)); a row passes within 4 points for matches and 1 point for points.',
    jobs: PLACES.flatMap((rating) =>
      GAPS.map((gap) => ({ label: `${rating}/${gap}`, job: match({ rating, gap: -gap }), n: 1600, batch: 100 })),
    ),
    report: (get) =>
      GAPS.flatMap((gap) => {
        const all = merge(PLACES.map((r) => get(`${r}/${gap}`)));
        const each = PLACES.map((r) => get(`${r}/${gap}`));
        const want = matchChance(gap);
        const name = gap === 0 ? 'Equal pairs' : `${gap} level${gap === 1 ? '' : 's'} better`;
        return [
          {
            what: `${name}, matches won`,
            target: pct(want, 0),
            measured: `${pct(matchRate(all))} ± ${pct(matchError(all))} (level 2: ${pct(matchRate(each[0]!), 0)}, 4 to 5: ${pct(matchRate(each[1]!), 0)}, 7: ${pct(matchRate(each[2]!), 0)})`,
            ok: Math.abs(matchRate(all) - want) <= 0.04,
          },
          {
            what: `${name}, points won`,
            target: pct(POINT_TARGETS[gap]),
            measured: `${pct(pointRate(all))} (${each.map((t) => pct(pointRate(t))).join(', ')})`,
            ok: Math.abs(pointRate(all) - POINT_TARGETS[gap]) <= 0.01,
          },
        ];
      }),
  },
  {
    id: 'bots',
    title: 'What my choices are worth',
    note: 'One player of team 0 is replaced at the key points only. The luck of the points the bot did not play is taken out as a control variate; the raw share of matches won is shown next to it. "Into the light" reads the court but does not think: the easiest ball, the plain shot, aimed at the middle of the biggest patch of floor they hardly reach. That should help, and choosing well should help clearly more.',
    jobs: [
      { label: 'strong0', job: match({ bot: 'strong', gap: 0 }), n: 320, batch: 8 },
      { label: 'strong5', job: match({ bot: 'strong', gap: 0.5 }), n: 320, batch: 8 },
      { label: 'strong10', job: match({ bot: 'strong', gap: 1 }), n: 320, batch: 8 },
      { label: 'light0', job: match({ bot: 'light', gap: 0 }), n: 640, batch: 16 },
      { label: 'random0', job: match({ bot: 'random', gap: 0 }), n: 2000, batch: 100 },
    ],
    report: (get) => [
      botRow('Strong bot, equal strength', get('strong0'), 0.7, 0.8),
      botRow('Strong bot, half a level weaker', get('strong5'), 0.48, 0.6),
      botRow('Strong bot, one level weaker', get('strong10'), 0.28, 0.38),
      {
        what: 'Always into the light, equal strength',
        target: 'more than a level opponent, at least 4 points below the strong bot',
        measured: `${pct(steadyRate(get('light0')))} ± ${pct(steadyError(get('light0')))} (raw ${pct(matchRate(get('light0')), 0)} of ${get('light0').matches})`,
        ok: within(steadyRate(get('light0')), 0.5, steadyRate(get('strong0')) - 0.04),
      },
      botRow('Random bot, equal strength', get('random0'), 0.2, 0.35),
    ],
  },
  {
    id: 'habits',
    title: 'One-trick players',
    note: 'The same seat plays every point of the match with one habit. Winning more than 53% would mean the habit beats normal play. The screen starts with the easiest ball and the plain shot deep through the middle. The last three play one ball in one way without looking, the ways that win most of all there are.',
    jobs: HABITS.map(([bot]) => ({
      label: bot,
      job: match({ bot, every: true }),
      n: 800,
      batch: 50,
    })),
    report: (get) =>
      HABITS.map(([bot, what]) => {
        const t = get(bot);
        return {
          what,
          target: 'at most 53%',
          measured: `${pct(matchRate(t))} ± ${pct(matchError(t))}`,
          ok: matchRate(t) <= 0.53,
        };
      }),
  },
  {
    id: 'rally',
    title: 'Rally length',
    note: 'Strokes per rally, the serve included.',
    jobs: [8, 5, 2].map((rating) => ({ label: String(rating), job: match({ rating }), n: 400, batch: 50 })),
    report: (get) => {
      const med = [8, 5, 2].map((r) => lengthAt(get(String(r)).lengths, 0.5));
      return [
        ...[8, 5, 2].map((r, i) => ({
          what: `Median at level ${r}`,
          target: '6 to 10',
          measured: `${med[i]} (one in ten is longer than ${lengthAt(get(String(r)).lengths, 0.9)})`,
          ok: within(med[i]!, 6, 10),
        })),
        {
          what: 'Longer at higher levels',
          target: 'yes',
          measured: med.join(' → '),
          ok: med[0]! < med[2]! && med[0]! <= med[1]! && med[1]! <= med[2]!,
        },
      ];
    },
  },
  {
    id: 'best',
    title: 'No shot dominates',
    note: 'How often a deep search prefers each shot, over positions from matches at every level.',
    jobs: [1].map(() => ({ label: 'best', job: { kind: 'best', seed: 0, n: 0 } as Job, n: 1600, batch: 20 })),
    report: (get) => {
      const t = get('best');
      const rows: Row[] = SHOTS.filter((s) => s !== 'serve')
        .map((s) => ({ s, v: (t.best[s] ?? 0) / t.positions }))
        .sort((a, b) => b.v - a.v)
        .map(({ s, v }) => ({ what: s, target: 'more than 0%, at most 30%', measured: pct(v), ok: v > 0 && v <= 0.3 }));
      const risks = RISKS.map((r) => (t.risks[r] ?? 0) / t.positions);
      rows.push({
        what: 'safe / normal / bold',
        target: 'each at least 10%',
        measured: risks.map((v) => pct(v, 0)).join(' / '),
        ok: risks.every((v) => v >= 0.1),
      });
      return rows;
    },
  },
  {
    id: 'attributes',
    title: 'Every attribute matters',
    note: `Two plain pairs of level 4.5 (all attributes ${attributeLevel(4.5).toFixed(0)}); one pair gets 20 points extra in a single attribute. A row passes when that is worth at least 0.5% of the points and more than twice its standard error.`,
    jobs: ATTRIBUTES.map((boost) => ({ label: boost, job: match({ boost }), n: 700, batch: 50 })),
    report: (get) =>
      ATTRIBUTES.map((a) => {
        const t = get(a);
        const gain = pointRate(t) - 0.5;
        const error = 0.5 / Math.sqrt(t.points);
        return {
          what: a,
          target: 'more than +0.5% points',
          measured: `+${pct(gain, 2)} ± ${pct(error, 2)} points, ${pct(matchRate(t), 0)} of matches`,
          ok: gain > 0.005 && gain > 2 * error,
        };
      }),
  },
  {
    id: 'styles',
    title: 'Styles are different, not better',
    note: 'A pair with one style against pairs of mixed styles with the same rating, among the very best, strong players and beginners.',
    jobs: STYLES.flatMap((style) => RUNGS.map((rating) => ({ label: `${style}/${rating}`, job: match({ style, rating }), n: 500, batch: 50 }))),
    report: (get) =>
      STYLES.map((s) => {
        const all = RUNGS.map((rating) => get(`${s}/${rating}`));
        return {
          what: s,
          target: '42% to 58% of matches at every level',
          measured: all.map((t, i) => `level ${RUNGS[i]}: ${pct(matchRate(t))} ± ${pct(matchError(t))}, ${pct(pointRate(t))} of points`).join('; '),
          ok: all.every((t) => within(matchRate(t), 0.42, 0.58)),
        };
      }),
  },
  {
    id: 'tactics',
    title: 'Every tactic has its moment',
    note: 'A pair with a plan against a balanced pair of the same strength. Against an average pair no plan may be a trap or a free win. In the match it is made for, a plan has to beat playing balanced in that same match.',
    jobs: [
      ...TACTICS.filter((t) => t !== 'balanced').map((tactic) => spotJob(tactic, { tactic, own: 0, other: 0, clash: false })),
      ...MOMENTS.flatMap(({ id, spot }) => [
        spotJob(`${id}/plan`, spot),
        spotJob(`${id}/balanced`, { ...spot, tactic: 'balanced' }),
      ]),
    ],
    report: (get) => [
      ...TACTICS.filter((t) => t !== 'balanced').map((t) => ({
        what: t,
        target: '40% to 60% of matches',
        measured: `${pct(matchRate(get(t)))} ± ${pct(matchError(get(t)))}, ${pct(pointRate(get(t)))} of points`,
        ok: within(matchRate(get(t)), 0.4, 0.6),
      })),
      ...MOMENTS.map(({ id, what }) => {
        const plan = get(`${id}/plan`);
        const same = get(`${id}/balanced`);
        return {
          what,
          target: 'more points than balanced',
          measured: `${pct(pointRate(plan))} against ${pct(pointRate(same))} of points, ${pct(matchRate(plan), 0)} against ${pct(matchRate(same), 0)} of matches`,
          ok: pointRate(plan) > pointRate(same),
        };
      }),
    ],
  },
  {
    id: 'keys',
    title: 'Key points and speed',
    note: 'Key points per match. The match time is on one busy core of the machine that ran this report. It passes below 60 ms, which allows for a phone that is two and a half times slower; it still has to be measured on a real one.',
    jobs: [
      { label: 'even', job: match({}), n: 600, batch: 50 },
      { label: 'far', job: match({ gap: -2.5 }), n: 600, batch: 50 },
    ],
    report: (get) => {
      const even = get('even');
      const far = get('far');
      const m = percentile(even.keyPoints, 0.5);
      const f = percentile(far.keyPoints, 0.5);
      return [
        { what: 'Median at equal strength', target: '12 to 14, never above 15', measured: `${m} (most: ${Math.max(...even.keyPoints)})`, ok: within(m, 12, 14) && Math.max(...even.keyPoints) <= 15 },
        { what: 'Median in a one-sided match', target: `fewer than ${m}`, measured: `${f}`, ok: f < m },
        { what: 'Fewest in any match', target: 'at least 5', measured: `${Math.min(...even.keyPoints, ...far.keyPoints)}`, ok: Math.min(...even.keyPoints, ...far.keyPoints) >= 5 },
        { what: 'AI match', target: 'under 150 ms on a phone', measured: `${(even.ms / even.matches).toFixed(0)} ms here, ${(even.points / even.matches).toFixed(0)} points`, ok: even.ms / even.matches < 60 },
      ];
    },
  },
];

if (!serve(run)) {
  const args = process.argv.slice(2);
  const quick = args.includes('--quick');
  const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const scale = quick ? 0.2 : 1;
  const file = fileURLToPath(import.meta.url);
  const started = performance.now();
  // Warm-up, so the time per match is not the time of the compiler.
  autoMatch({ seed: 1, pairs: [plain(5), plain(5)] });
  const chosen = SECTIONS.filter((s) => !only || only.includes(s.id));
  const lines: string[] = [];
  let missed = 0;
  let checked = 0;
  for (const section of chosen) {
    const jobs: Job[] = [];
    const owner: string[] = [];
    section.jobs.forEach(({ label, job, n, batch }, k) => {
      const total = Math.max(batch, Math.round(n * scale));
      for (let i = 0; i * batch < total; i++) {
        jobs.push({ ...job, seed: hash(k, i, section.id.length * 100 + 5), n: batch });
        owner.push(label);
      }
    });
    const results = await parallel<Job, Tally>(file, jobs);
    const cache = new Map<string, Tally>();
    const get = (label: string): Tally => {
      let t = cache.get(label);
      if (!t) {
        t = merge(results.filter((_, i) => owner[i] === label));
        cache.set(label, t);
      }
      return t;
    };
    const rows = section.report(get);
    console.log(`\n${section.title}`);
    for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'MISS'} ${r.what.padEnd(34)} ${r.target.padEnd(28)} ${r.measured}`);
    checked += rows.length;
    missed += rows.filter((r) => !r.ok).length;
    lines.push(`## ${section.title}`, '', section.note, '', '| | Target | Measured | |', '| --- | --- | --- | --- |');
    for (const r of rows) lines.push(`| ${r.what} | ${r.target} | ${r.measured} | ${r.ok ? 'pass' : '**miss**'} |`);
    lines.push('');
  }
  const minutes = ((performance.now() - started) / 60000).toFixed(1);
  console.log(`\n${checked - missed} of ${checked} targets met in ${minutes} minutes`);
  if (!quick && !only) {
    const head = [
      '# Balance report',
      '',
      `Written by \`npm run calibrate\` on ${new Date().toISOString().slice(0, 10)}. ${checked - missed} of ${checked} targets met.`,
      '',
      'Every number is measured on matches played by the engine. There is no hidden correction to any win chance.',
      '',
    ];
    writeFileSync(new URL('../docs/BALANCE.md', import.meta.url), [...head, ...lines].join('\n'));
  }
  process.exitCode = missed > 0 && !quick ? 1 : 0;
}
