/**
 * Makes the set of puzzles: npm run puzzles
 *
 * Plays invented points, keeps the moments with one clearly best idea, picks a varied set, and
 * writes src/puzzles/set.ts, with the rules they were found with. Not needed after a change to the engine: see docs/PUZZLES.md.
 *
 *   -- --count=60    another number of puzzles
 *   -- --hits=file   keeps what was found in a file, and goes on from there the next time
 *   -- --check       only looks whether the answers of the present set still hold
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { SET } from '../src/puzzles/set.ts';
import { pointOf, positionOf, printOf, rallyAt } from '../src/puzzles/position.ts';
import { CLEAR, study, type Found } from '../src/puzzles/study.ts';
import { compare } from '../src/match/review.ts';
import { flawOf, type Flaw } from '../src/match/explain.ts';
import { offered, withSpot } from '../src/match/options.ts';
import type { Choice } from '../src/sim/rally.ts';
import { NOW } from '../src/sim/craft.ts';
import { hash } from '../src/sim/rng.ts';
import { Kind, type ContactKind } from '../src/sim/contact.ts';
import type { Puzzle } from '../src/puzzles/types.ts';
import { parallel, serve } from './pool.ts';

type Job = { kind: 'search'; seed: number; back: boolean } | { kind: 'check'; puzzle: Puzzle };
const HIGH: readonly ContactKind[] = [Kind.Overhead, Kind.High];
const LOW: readonly ContactKind[] = [Kind.Ground, Kind.Glass];
/** Share of the candidates that has to be played from the bounce or the glass. More takes hours: from there many balls are about as good. */
const FROM_THE_BACK = 0.07;

interface Hit extends Found {
  seed: number;
  at: number;
  print: number;
  /** Why the tempting ball is not the one. */
  why: Flaw['kind'] | 'rest';
}
type Checked = 'fine' | 'moved' | 'unclear';

/** `back` only looks for balls to play from the bounce or the glass, and skips what I can smash. */
function search(seed: number, back: boolean): Hit[] {
  const p = pointOf(seed, NOW);
  const { steps } = p.log;
  const mine = steps.flatMap((s, i) => (s.hitter === p.me && s.choice.shot !== 'serve' ? [i] : []));
  // One moment of a point is enough: the others look a lot like it.
  for (const at of mine.slice(0, 3)) {
    const position = { ...p, at, log: { ...p.log, steps: steps.slice(0, at) } };
    const r = rallyAt(position);
    if (back && (HIGH.some((k) => r.contacts[k]!.ok) || !LOW.some((k) => r.contacts[k]!.ok))) continue;
    const found = study(position);
    if (!found || !offered(r, found.best.contact) || (back && !LOW.includes(found.best.contact))) continue;
    const { a, b, gain } = compare(r, found.best, found.tempting, hash(seed, 6), 400);
    const why = flawOf(b, a, gain, { me: p.me, names: ['', '', '', ''] })?.kind ?? 'rest';
    return [{ ...found, seed, at, print: printOf(r), why }];
  }
  return [];
}

function check(p: Puzzle): Checked {
  try {
    const r = rallyAt(positionOf(p.seed, p.at));
    if (printOf(r) !== p.print) return 'moved';
    const { gain, se } = compare(r, withSpot(r, p.best), withSpot(r, p.tempting), hash(p.seed, 5), 800);
    return gain - 2 * se > p.room ? 'fine' : 'unclear';
  } catch {
    return 'moved';
  }
}

async function main(): Promise<void> {
  const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}`))?.split('=')[1] ?? (process.argv.includes(`--${name}`) ? '' : undefined);
  const file = import.meta.filename;
  const start = Date.now();
  const minutes = (): string => `${((Date.now() - start) / 60_000).toFixed(1)} min`;

  if (arg('check') !== undefined) {
    const all = await parallel<Job, Checked>(file, SET.map((puzzle) => ({ kind: 'check', puzzle })));
    const count = (c: Checked): number => all.filter((x) => x === c).length;
    console.log(`${count('fine')} of ${SET.length} answers hold, ${count('moved')} positions changed with the engine, ${count('unclear')} are no longer clear. ${minutes()}`);
    process.exitCode = count('moved') ? 1 : 0;
    return;
  }

  const count = Number(arg('count') ?? 365);
  // Some are left over, so there is something to choose from.
  const wanted = Math.ceil(count * 1.25);
  const kept = arg('hits');
  const hits: Hit[] = kept && existsSync(kept) ? (JSON.parse(readFileSync(kept, 'utf8')) as Hit[]) : [];
  let looked = hits.at(-1)?.seed ?? 0;
  // At the net one ball is often clearly the best, from the back hardly ever. Without help a year would be all smashes.
  const fromTheBack = (): number => hits.filter((h) => LOW.includes(h.best.contact)).length;
  while (hits.length < wanted) {
    const back = fromTheBack() < hits.length * FROM_THE_BACK;
    const jobs = Array.from({ length: back ? 192 : 48 }, (): Job => ({ kind: 'search', seed: ++looked, back }));
    hits.push(...(await parallel<Job, Hit[]>(file, jobs)).flat());
    if (kept) writeFileSync(kept, JSON.stringify(hits));
    console.log(`${hits.length} of ${wanted}, ${fromTheBack()} from the back, after ${looked} points, ${minutes()}`);
  }
  const set = order(pick(hits, count));
  writeFileSync(new URL('../src/puzzles/set.ts', import.meta.url), print(set));
  report(set, hits.length, looked);
  console.log(minutes());
}

/** What makes two puzzles feel alike: the ball I get, and what I should do with it. */
const kindOf = (h: Hit): string => `${h.best.contact} ${h.best.shot}`;

/** The clearest ones, but never too many of a kind or with the same explanation. */
function pick(hits: Hit[], count: number): Hit[] {
  const left = [...hits];
  const out: Hit[] = [];
  const taken = new Map<string, number>();
  const shots = new Map<string, number>();
  const whys = new Map<string, number>();
  const cost = (h: Hit): number => (whys.get(h.why) ?? 0) * 0.25 + (taken.get(kindOf(h)) ?? 0) + (shots.get(h.best.shot) ?? 0) * 0.5 - 12 * Math.min(0.3, h.gap);
  while (out.length < count && left.length) {
    const next = left.reduce((a, h) => (cost(h) < cost(a) ? h : a));
    left.splice(left.indexOf(next), 1);
    out.push(next);
    taken.set(kindOf(next), (taken.get(kindOf(next)) ?? 0) + 1);
    shots.set(next.best.shot, (shots.get(next.best.shot) ?? 0) + 1);
    whys.set(next.why, (whys.get(next.why) ?? 0) + 1);
  }
  return out;
}

/** The order of the days: by lot, so no rhythm gives the shot away, but not the same shot twice within three days. */
function order(set: Hit[]): Hit[] {
  const left = [...set];
  const out: Hit[] = [];
  while (left.length) {
    const other = (days: number) => (h: Hit): boolean => out.slice(-days).every((r) => r.best.shot !== h.best.shot);
    const lot = (h: Hit): number => hash(h.seed, out.length) >>> 0;
    left.sort((a, b) => lot(a) - lot(b));
    const next = left.find(other(2)) ?? left.find(other(1)) ?? left[0]!;
    left.splice(left.indexOf(next), 1);
    out.push(next);
  }
  return out;
}

const odds = (found: number): number => {
  const p = Math.max(0.02, Math.min(0.9, found));
  return 400 * Math.log10((1 - p) / p);
};
/** On the scale of chess ratings, with the middle one at 1000: where a new player starts. */
function rater(set: Hit[]): (h: Hit) => number {
  const all = set.map((h) => odds(h.found)).sort((a, b) => a - b);
  const middle = all[all.length >> 1]!;
  return (h) => Math.round(1000 + odds(h.found) - middle);
}

const n = (v: number, d = 2): string => String(Number(v.toFixed(d)));
const choice = (c: Choice): string => `[${c.contact},'${c.shot}',${n(c.power ?? 0)},${n(c.tx)},${n(c.ty)}${c.spin === undefined ? '' : `,${n(c.spin)}`}]`;
const print = (set: Hit[], rate = rater(set)): string => `/** Made by \`npm run puzzles\`. Do not edit by hand. */
import { unpack, type Packed } from './unpack.ts';
import type { Rules } from '../sim/craft.ts';

/** \`Rules\` of the engine that these answers were found with. The puzzles keep being played by them. */
export const MADE_BY: Rules = ${NOW};

const PACKED: readonly Packed[] = [
${set.map((h) => `  [${h.seed},${h.at},${h.print},${choice(h.best)},${choice(h.tempting)},${n(h.room, 3)},${rate(h)}],`).join('\n')}
];

export const SET = PACKED.map(unpack);
`;

function report(set: Hit[], found: number, looked: number): void {
  const share = (f: (h: Hit) => string): string => {
    const m = new Map<string, number>();
    for (const h of set) m.set(f(h), (m.get(f(h)) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((100 * v) / set.length)}%`).join(', ');
  };
  const middle = (f: (h: Hit) => number): string => {
    const v = set.map(f).sort((a, b) => a - b);
    return [0.1, 0.5, 0.9].map((q) => n(v[Math.floor(q * (v.length - 1))]!)).join(' / ');
  };
  console.log(`${set.length} puzzles, from ${found} in ${looked} points. Every answer is at least ${CLEAR} ahead of every other idea.`);
  console.log(`Best shot: ${share((h) => h.best.shot)}`);
  console.log(`Tempting:  ${share((h) => h.tempting.shot)}`);
  console.log(`Why not:   ${share((h) => h.why)}`);
  console.log(`Way:       ${share((h) => ['overhead', 'volley', 'bounce', 'glass', 'high', 'serve', 'outside', 'behind'][h.best.contact]!)}`);
  console.log(`Chance with the answer (10% / 50% / 90%): ${middle((h) => h.value)}. Ahead by ${middle((h) => h.gap)}. The crowd scores ${middle((h) => h.found)}. Rating ${middle(rater(set))}.`);
}

if (!serve((j: Job) => (j.kind === 'search' ? search(j.seed, j.back) : check(j.puzzle)))) await main();
