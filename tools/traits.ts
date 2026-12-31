/**
 * What every trait is worth, so that a rating means the same for everybody: `TRAIT_WORTH` in `src/sim/traits.ts`.
 *
 *   node tools/traits.ts <level> <points> [part]      plays points between people of one level with traits drawn at random, and prints one line per four people
 *   node tools/traits.ts --fit <files...>             what everybody with a trait wins more than somebody without, in points out of a hundred and in attribute points
 *
 * Run the four levels of `RUNGS` for a minute each, on as many cores as there are, and add what comes out to `TRAIT_WORTH`. Twice is enough.
 */
import { readFileSync } from 'node:fs';
import { contextOf, refreshSeat } from '../src/sim/context.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { TRAITS, goTogether, type Trait } from '../src/sim/traits.ts';
import { ATTRIBUTES, type SimPair, type SimPlayer } from '../src/sim/types.ts';

/** Points by the same four people. */
const EACH = 40;
/** How much better or worse than the level somebody can be, to see what an attribute point is worth. */
const SPREAD = 0.8;

const [first, ...rest] = process.argv.slice(2);
if (first === '--fit') fit(rest);
else play(Number(first), Number(rest[0]), Number(rest[1] ?? 0));

function play(level: number, points: number, part: number): void {
  const rng = new Rng(hash(Math.round(level * 10), part, 977));
  for (let n = 0; n < points; n += EACH) {
    const seed = hash(n, part, 31);
    const people = [0, 1, 2, 3].map((k): SimPlayer => {
      const traits: Trait[] = [];
      const many = rng.next() < 0.6 ? 2 : 1;
      while (traits.length < many) {
        const t = rng.pick(TRAITS);
        if (traits.every((x) => goTogether(x, t))) traits.push(t);
      }
      return makePlayer({ id: `worth-${level}-${part}-${n}-${k}`, rating: level + SPREAD * (2 * rng.next() - 1), side: k % 2 ? 'right' : 'left', traits });
    });
    // They all think at the same level: what is measured is what their game is worth.
    for (const p of people) p.rating = level;
    const pair = (a: number): SimPair => ({ players: [people[a]!, people[a + 1]!], chemistry: 0.5, tactic: 'balanced' });
    const ctx = contextOf([pair(0), pair(2)], mindOf);
    for (const m of ctx.memory) m.known = [0.6, 0.6];
    const r = new Rally(ctx);
    const ch = newChoice();
    let won = 0;
    for (let k = 0; k < EACH; k++) {
      // Some points matter, some are at the start or at the end, and sometimes a pair has just lost a few.
      ctx.pressure = rng.next() < 0.5 ? 0 : rng.next() ** 2;
      const run = Math.floor(-Math.log(1 - rng.next()) / Math.LN2);
      ctx.course = { played: 110 * rng.next(), lost: rng.next() < 0.5 ? [run, 0] : [0, run] };
      ctx.seats.forEach((s) => refreshSeat(s, 0.12, ctx.pressure, ctx.course));
      r.start(hash(seed, k), [0, 2, 1, 3][k % 4]!, k % 8 < 4);
      while (r.winner === -1) {
        decide(r, ch);
        r.play(ch);
      }
      if (r.winner === 0) won++;
    }
    const mean = (p: SimPlayer): number => ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length;
    console.log(JSON.stringify({ won, of: EACH, traits: people.map((p) => p.traits), better: mean(people[0]!) + mean(people[1]!) - mean(people[2]!) - mean(people[3]!) }));
  }
}

/** Least squares, with a little pull to 0 for a trait that hardly anybody had. */
function fit(files: string[]): void {
  const size = TRAITS.length + 2;
  const a = Array.from({ length: size }, () => new Array<number>(size + 1).fill(0));
  for (const f of files)
    for (const line of readFileSync(f, 'utf8').trim().split('\n')) {
      const { won, of, traits, better } = JSON.parse(line) as { won: number; of: number; traits: Trait[][]; better: number };
      const x = [1, better, ...TRAITS.map((t) => traits.reduce((s, list, i) => s + (list.includes(t) ? (i < 2 ? 1 : -1) : 0), 0))];
      const y = (100 * won) / of - 50;
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) a[i]![j]! += x[i]! * x[j]!;
        a[i]![size]! += x[i]! * y;
      }
    }
  const seen = TRAITS.map((_, i) => a[i + 2]![i + 2]!);
  for (let i = 0; i < size; i++) a[i]![i]! += i < 2 ? 1e-6 : 3;
  for (let i = 0; i < size; i++) {
    let p = i;
    for (let k = i + 1; k < size; k++) if (Math.abs(a[k]![i]!) > Math.abs(a[p]![i]!)) p = k;
    [a[i], a[p]] = [a[p]!, a[i]!];
    for (let k = 0; k < size; k++) {
      if (k === i) continue;
      const by = a[k]![i]! / a[i]![i]!;
      for (let j = i; j <= size; j++) a[k]![j]! -= by * a[i]![j]!;
    }
  }
  const out = a.map((row, i) => row[size]! / row[i]!);
  const per = out[1]!;
  // With a trait or without, everybody has the same `ANYBODY`, so what counts is how far they are from nothing at all.
  console.log(`one attribute point is ${per.toFixed(2)} points out of a hundred`);
  console.log(JSON.stringify(Object.fromEntries(TRAITS.map((t, i) => [t, [round(out[i + 2]!), round(out[i + 2]! / per), Math.round(seen[i]!)]]))));
}
function round(v: number): number {
  return Math.round(100 * v) / 100;
}
