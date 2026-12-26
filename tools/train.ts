/**
 * Fits what the AI expects from each option on rollouts: `npm run train`.
 *
 * It samples positions from AI rallies at every level, plays a handful of random options from each
 * position with the same luck, and solves a ridge regression on the differences within a position.
 * Run it again after changing physics, spread or movement.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { contextOf } from '../src/sim/context.ts';
import { KINDS } from '../src/sim/contact.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { F, FEATURES, FEATURE_COUNT, decide, estimate, loadWeights } from '../src/sim/policy.ts';
import { WEIGHTS } from '../src/sim/policyWeights.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { listOptions, rollOnce } from '../src/sim/rollout.ts';
import { FAMILIES, SHOT_SPECS } from '../src/sim/shots.ts';
import { SHOTS, type SimPair } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';

const PHYSICAL = FEATURE_COUNT * FAMILIES.length;
const DIM = PHYSICAL + SHOTS.length + KINDS;
const OPTIONS = 14;
const ROLLOUTS = 14;
const LEVEL = 0.3;

interface Job {
  seed: number;
  states: number;
  weights: typeof WEIGHTS;
}
interface Sums {
  xx: Float64Array;
  xy: Float64Array;
  /** Sum of squares of the differences to explain. */
  yy: number;
  n: number;
}

function sample({ seed, states, weights }: Job): Sums {
  Object.assign(WEIGHTS, weights);
  loadWeights();
  const rng = new Rng(seed);
  const xx = new Float64Array(DIM * DIM);
  const xy = new Float64Array(DIM);
  let n = 0;
  let yy = 0;
  const ch = newChoice();
  let made = 0;
  while (made < states) {
    const rating = rng.range(0.2, 8.6);
    const pair = (tag: string): SimPair => ({
      players: [
        makePlayer({ id: `${tag}${rng.int(1e9)}`, rating: rating + rng.range(-0.6, 0.6) }),
        makePlayer({ id: `${tag}${rng.int(1e9)}`, rating: rating + rng.range(-0.6, 0.6) }),
      ],
      chemistry: rng.next(),
      tactic: 'balanced',
    });
    const rally = new Rally(contextOf([pair('a'), pair('b')], mindOf));
    for (let point = 0; point < 12 && made < states; point++) {
      rally.start(hash(seed, made, point), rng.int(4), rng.next() < 0.5);
      while (!rally.over) {
        decide(rally, ch);
        if (rally.shots > 0 && rng.next() < 0.22) {
          made++;
          const all = listOptions(rally);
          const rows: number[][] = [];
          const ys: number[] = [];
          // Mostly options the AI is tempted by, because that is where its judgement has to be right.
          const tempting = all
            .map((o) => ({ o, v: estimate(rally, o) }))
            .sort((a, b) => b.v - a.v)
            .slice(0, 16)
            .map((e) => e.o);
          for (let k = 0; k < OPTIONS; k++) {
            const o = rng.pick(k < 10 ? tempting : all);
            estimate(rally, o);
            const row = new Array<number>(DIM).fill(0);
            const at = SHOT_SPECS[o.shot].family * FEATURE_COUNT;
            for (let j = 0; j < FEATURE_COUNT; j++) row[at + j] = F[j]!;
            const p = F[0]!;
            row[PHYSICAL + SHOTS.indexOf(o.shot)] = p;
            row[PHYSICAL + SHOTS.length + o.contact] = p;
            let wins = 0;
            for (let i = 0; i < ROLLOUTS; i++) wins += rollOnce(rally, o, hash(seed, made, i));
            rows.push(row);
            ys.push(wins / ROLLOUTS);
          }
          const mean = rows[0]!.map((_, j) => rows.reduce((s, r) => s + r[j]!, 0) / OPTIONS);
          const my = ys.reduce((s, y) => s + y, 0) / OPTIONS;
          // The differences say nothing about the overall level, and without that level a miss would
          // look too cheap. One light row with the plain averages pins it down.
          for (let a = 0; a < DIM; a++) {
            xy[a] = xy[a]! + LEVEL * mean[a]! * my;
            for (let b = 0; b < DIM; b++) xx[a * DIM + b] = xx[a * DIM + b]! + LEVEL * mean[a]! * mean[b]!;
          }
          rows.forEach((r, k) => {
            const y = ys[k]! - my;
            n++;
            yy += y * y;
            for (let a = 0; a < DIM; a++) {
              const xa = r[a]! - mean[a]!;
              if (xa === 0) continue;
              xy[a] = xy[a]! + xa * y;
              for (let b = 0; b < DIM; b++) xx[a * DIM + b] = xx[a * DIM + b]! + xa * (r[b]! - mean[b]!);
            }
          });
        }
        rally.play(ch);
      }
    }
  }
  return { xx, xy, yy, n };
}

/** Gaussian elimination with partial pivoting. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r]![i]!) > Math.abs(a[p]![i]!)) p = r;
    [a[i], a[p]] = [a[p]!, a[i]!];
    [b[i], b[p]] = [b[p]!, b[i]!];
    for (let r = i + 1; r < n; r++) {
      const f = a[r]![i]! / a[i]![i]!;
      for (let c = i; c < n; c++) a[r]![c] = a[r]![c]! - f * a[i]![c]!;
      b[r] = b[r]! - f * b[i]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let c = i + 1; c < n; c++) s -= a[i]![c]! * x[c]!;
    x[i] = s / a[i]![i]!;
  }
  return x;
}

if (!serve(sample)) {
  const rounds = Number(process.argv[2] ?? 3);
  const states = Number(process.argv[3] ?? 4000);
  const file = fileURLToPath(import.meta.url);
  for (let round = 1; round <= rounds; round++) {
    const jobs = Array.from({ length: 16 }, (_, i) => ({ seed: hash(round, i, 5), states: Math.ceil(states / 16), weights: WEIGHTS }));
    const parts = await parallel<Job, Sums>(file, jobs);
    const xx = Array.from({ length: DIM }, () => new Array<number>(DIM).fill(0));
    const xy = new Array<number>(DIM).fill(0);
    let n = 0;
    let yy = 0;
    for (const p of parts) {
      n += p.n;
      yy += p.yy;
      for (let a = 0; a < DIM; a++) {
        xy[a] = xy[a]! + p.xy[a]!;
        for (let b = 0; b < DIM; b++) xx[a]![b] = xx[a]![b]! + p.xx[a * DIM + b]!;
      }
    }
    // The group terms (shot, moment) are shrunk harder, so the physical features do the explaining.
    for (let a = 0; a < DIM; a++) xx[a]![a] = xx[a]![a]! + (a < PHYSICAL ? 1e-4 : 1e-3) * n;
    const plainXX = xx.map((r) => [...r]);
    for (let a = 0; a < DIM; a++) plainXX[a]![a] = plainXX[a]![a]! - (a < PHYSICAL ? 1e-4 : 1e-3) * n;
    const w = solve(xx.map((r) => [...r]), [...xy]);
    let left = yy;
    for (let a = 0; a < DIM; a++) {
      left -= 2 * w[a]! * xy[a]!;
      for (let b = 0; b < DIM; b++) left += w[a]! * plainXX[a]![b]! * w[b]!;
    }
    // Most of the rest is the luck of so few rollouts.
    console.log(`explains ${((1 - left / yy) * 100).toFixed(1)}% of the differences between options (spread ${Math.sqrt(yy / n).toFixed(3)}, explained ${Math.sqrt((yy - left) / n).toFixed(3)})`);
    const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;
    WEIGHTS.features = FAMILIES.map((_, f) => w.slice(f * FEATURE_COUNT, (f + 1) * FEATURE_COUNT).map(round4));
    SHOTS.forEach((s, i) => {
      WEIGHTS.shot[s] = round4(w[PHYSICAL + i]!);
    });
    WEIGHTS.kind = w.slice(PHYSICAL + SHOTS.length).map(round4);
    console.log(`round ${round}: ${n} options`);
    console.log(`  ${'feature'.padEnd(16)}${FAMILIES.map((f) => f.padStart(10)).join('')}`);
    FEATURES.forEach((f, i) => console.log(`  ${f.padEnd(16)}${WEIGHTS.features.map((v) => v[i]!.toFixed(3).padStart(10)).join('')}`));
    console.log('  shots', JSON.stringify(WEIGHTS.shot), 'moments', JSON.stringify(WEIGHTS.kind));
  }
  const target = new URL('../src/sim/policyWeights.ts', import.meta.url);
  writeFileSync(
    target,
    `import type { Shot } from './types.ts';

/**
 * What the AI expects from a shot that lands in, in chance to win the point.
 * Fitted on rollouts by \`npm run train\`; do not edit by hand.
 */
export const WEIGHTS: {
  /** One list per family: drives, lobs and overheads. */
  features: number[][];
  shot: Partial<Record<Shot, number>>;
  kind: number[];
} = ${JSON.stringify(WEIGHTS, null, 2).replace(/"(\w+)":/g, '$1:')};
`,
  );
}
