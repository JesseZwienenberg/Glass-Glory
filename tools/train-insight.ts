/**
 * Teaches the best players what an option is worth: `npm run train:insight`.
 *
 * It samples positions from AI rallies between good players, plays a number of options from each position with the same luck, and fits the network of `src/sim/insight.ts` on the
 * differences within a position. Run it again after changing physics, spread, movement or formation. The options come from what the present players think of, so a second round looks at the positions
 * that the new ones get into.
 *
 *   node tools/train-insight.ts [rounds] [minutes of rallies per round] [epochs]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { contextOf } from '../src/sim/context.ts';
import { LOOKS, filled, loadInsight, seen } from '../src/sim/insight.ts';
import { INSIGHT } from '../src/sim/insightWeights.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimate, notice } from '../src/sim/policy.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { listOptions, rollOnce } from '../src/sim/rollout.ts';
import { SPINS } from '../src/sim/shots.ts';
import type { SimPair } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';

const OPTIONS = 16;
const ROLLOUTS = 2;
/** How often somebody does something else than they would in the rallies that it learns from. */
const STRANGE = 0.12;
/** The weakest players that it is for. A level 0 has to look at other things than a level 5, so it sees them all. */
const WEAKEST = 6.5;
/** What counts of the plain level, apart from the differences between options. */
const LEVEL = 0.1;

interface Look { seed: number; seconds: number; net: typeof INSIGHT }
interface Looked { x: Float32Array; y: Float32Array; n: number }
interface Fit { x: Float32Array; y: Float32Array; seed: number; sizes: number[]; epochs: number; rate: number }
interface Fitted { net: typeof INSIGHT; known: number; unknown: number }
type Job = { look: Look } | { fit: Fit };

function look({ seed, seconds, net }: Look): Looked {
  Object.assign(INSIGHT, net);
  loadInsight();
  const rng = new Rng(seed);
  const xs: number[] = [];
  const ys: number[] = [];
  const ch = newChoice();
  const until = Date.now() + seconds * 1000;
  let made = 0;
  let n = 0;
  while (Date.now() < until) {
    const rating = WEAKEST * rng.next() ** 1.5;
    const one = (): ReturnType<typeof makePlayer> => makePlayer({ id: `i${rng.int(1e9)}`, rating: Math.max(0, rating + rng.range(-0.3, 0.3)) });
    const pair = (): SimPair => ({ players: [one(), one()], chemistry: rng.next(), tactic: 'balanced' });
    const ctx = contextOf([pair(), pair()], mindOf);
    const rally = new Rally(ctx);
    for (let point = 0; point < 10 && Date.now() < until; point++) {
      rally.start(hash(seed, made, point), rng.int(4), rng.next() < 0.5);
      while (!rally.over) {
        decide(rally, ch);
        if (rally.shots > 0 && notice(rally, ch) && rng.next() < 0.4) {
          made++;
          const all = listOptions(rally).filter((o) => notice(rally, o)).map((o) => ({ o, v: estimate(rally, o) })).sort((a, b) => b.v - a.v);
          const picked: Choice[] = [{ ...ch }];
          // Mostly what looks good, a few variations on that, and now and then something that doesn't.
          for (let k = 1; k < OPTIONS; k++) {
            const { o } = all[Math.min(all.length - 1, Math.floor(rng.next() ** (k < 13 ? 2.5 : 1) * all.length))]!;
            const power = rng.next() < 0.5 && o.power !== undefined ? Math.max(-1, Math.min(o.power > 1 ? 1.5 : 1, o.power + rng.pick([-0.5, 0.5]))) : o.power;
            picked.push({ ...o, power, spin: rng.next() < 0.3 && SPINS[o.shot].tries.length > 0 ? rng.pick(SPINS[o.shot].tries) : o.spin });
          }
          const wins = picked.map((o) => {
            let w = 0;
            for (let i = 0; i < ROLLOUTS; i++) w += rollOnce(rally, o, hash(seed, made, i));
            return w / ROLLOUTS;
          });
          picked.forEach((o, k) => {
            notice(rally, o);
            if (filled !== LOOKS) throw new Error(`insight.ts looks at ${filled} things and says ${LOOKS}`);
            for (let j = 0; j < LOOKS; j++) xs.push(seen[j]!);
            ys.push(wins[k]!);
          });
          n += picked.length;
        }
        // Now and then something else that looks good: whoever plays against them does other things than they would.
        if (rally.shots > 0 && rng.next() < STRANGE) {
          const all = listOptions(rally).filter((o) => notice(rally, o)).map((o) => ({ o, v: estimate(rally, o) })).sort((a, b) => b.v - a.v);
          if (all.length > 0) Object.assign(ch, all[Math.floor(rng.next() ** 2 * all.length)]!.o);
        }
        rally.play(ch);
      }
    }
  }
  return { x: Float32Array.from(xs), y: Float32Array.from(ys), n };
}

/** How strongly the weights are kept small: without it the network learns the luck in the rallies by heart. */
const DECAY = 0.03;
const BATCH = 48;

/**
 * Plain Adam on the squared error of the differences within a position. The inputs are first brought to one scale, and at the end that scale goes into the first layer, so the game doesn't have to know it.
 * A twelfth of the positions is kept apart to see how well it does on new ones.
 */
function fit({ x, y, seed, sizes, epochs, rate }: Fit): Fitted {
  const L = sizes.length - 1;
  const groups = y.length / OPTIONS;
  const held = Math.floor(groups / 12);
  const rng = new Rng(seed);
  const mean = new Float64Array(LOOKS);
  const wide = new Float64Array(LOOKS);
  for (let i = 0; i < x.length; i++) mean[i % LOOKS]! += x[i]! / y.length;
  for (let i = 0; i < x.length; i++) wide[i % LOOKS]! += (x[i]! - mean[i % LOOKS]!) ** 2 / y.length;
  for (let j = 0; j < LOOKS; j++) wide[j] = Math.max(0.05, Math.sqrt(wide[j]!));
  for (let i = 0; i < x.length; i++) x[i] = (x[i]! - mean[i % LOOKS]!) / wide[i % LOOKS]!;

  // Per neuron the bias first, and then what every input counts for.
  const w = sizes.slice(1).map((to, l) => {
    const from = sizes[l]!;
    const scale = Math.sqrt((l === L - 1 ? 0.05 : 2) / from);
    return Float64Array.from({ length: to * (from + 1) }, (_, p) => (p % (from + 1) === 0 ? 0 : rng.gauss() * scale));
  });
  const zeros = (): Float64Array[] => w.map((l) => new Float64Array(l.length));
  const [m, v, g] = [zeros(), zeros(), zeros()];
  const act = Array.from({ length: OPTIONS }, () => sizes.map((s) => new Float64Array(s)));
  const err = sizes.map((s) => new Float64Array(s));
  const run = (at: number, k: number): number => {
    const a = act[k]!;
    const row = (at * OPTIONS + k) * LOOKS;
    for (let j = 0; j < LOOKS; j++) a[0]![j] = x[row + j]!;
    for (let l = 0; l < L; l++) {
      const from = a[l]!;
      const to = a[l + 1]!;
      const ww = w[l]!;
      let p = 0;
      for (let j = 0; j < to.length; j++) {
        let s = ww[p++]!;
        for (let i = 0; i < from.length; i++) s += ww[p++]! * from[i]!;
        to[j] = l < L - 1 && s < 0 ? 0 : s;
      }
    }
    return a[L]![0]!;
  };
  const out = new Float64Array(OPTIONS);
  const slope = new Float64Array(OPTIONS);
  /** The error of one position, and in `slope` which way every option has to go. */
  const wrong = (at: number): number => {
    let real = 0;
    let said = 0;
    for (let k = 0; k < OPTIONS; k++) {
      out[k] = run(at, k);
      said += out[k]! / OPTIONS;
      real += y[at * OPTIONS + k]! / OPTIONS;
    }
    let e = 0;
    for (let k = 0; k < OPTIONS; k++) {
      const d = out[k]! - said - (y[at * OPTIONS + k]! - real);
      e += (d * d) / OPTIONS;
      slope[k] = d + LEVEL * (said - real);
    }
    return e;
  };
  const back = (): void => {
    for (let k = 0; k < OPTIONS; k++) {
      const a = act[k]!;
      err[L]![0] = slope[k]!;
      for (let l = L - 1; l >= 0; l--) {
        const from = a[l]!;
        const to = a[l + 1]!;
        const up = err[l + 1]!;
        const down = err[l]!;
        const ww = w[l]!;
        const gg = g[l]!;
        down.fill(0);
        let p = 0;
        for (let j = 0; j < to.length; j++) {
          const e = l < L - 1 && to[j] === 0 ? 0 : up[j]!;
          if (e === 0) {
            p += from.length + 1;
            continue;
          }
          gg[p++]! += e;
          for (let i = 0; i < from.length; i++, p++) {
            gg[p]! += e * from[i]!;
            if (l > 0) down[i]! += e * ww[p]!;
          }
        }
      }
    }
  };

  const rest = Array.from({ length: groups - held }, (_, i) => held + i);
  const steps = Math.ceil(rest.length / BATCH) * epochs;
  let step = 0;
  let known = 0;
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = rest.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [rest[i], rest[j]] = [rest[j]!, rest[i]!];
    }
    known = 0;
    for (let b = 0; b < rest.length; b += BATCH) {
      for (const l of g) l.fill(0);
      const size = Math.min(BATCH, rest.length - b);
      for (let q = 0; q < size; q++) {
        known += wrong(rest[b + q]!) / rest.length;
        back();
      }
      step++;
      const pace = rate * 0.5 * (1 + Math.cos((Math.PI * step) / steps));
      const c1 = 1 - 0.9 ** step;
      const c2 = 1 - 0.999 ** step;
      for (let l = 0; l < L; l++) {
        const row = sizes[l]! + 1;
        for (let p = 0; p < w[l]!.length; p++) {
          const d = g[l]![p]! / (size * OPTIONS);
          m[l]![p] = 0.9 * m[l]![p]! + 0.1 * d;
          v[l]![p] = 0.999 * v[l]![p]! + 0.001 * d * d;
          const small = p % row === 0 ? 0 : DECAY * w[l]![p]!;
          w[l]![p]! -= pace * (m[l]![p]! / c1 / (Math.sqrt(v[l]![p]! / c2) + 1e-8) + small);
        }
      }
    }
  }
  let unknown = 0;
  for (let at = 0; at < held; at++) unknown += wrong(at) / held;
  const row = LOOKS + 1;
  for (let p = 0; p < w[0]!.length; p++) {
    const i = (p % row) - 1;
    if (i < 0) continue;
    w[0]![p]! /= wide[i]!;
    w[0]![p - i - 1]! -= w[0]![p]! * mean[i]!;
  }
  return { net: { sizes, layers: w.map((l) => Array.from(l, (q) => Number(q.toPrecision(4)))) }, known, unknown };
}

export { look, fit };

if (!serve((job: Job) => ('look' in job ? look(job.look) : fit(job.fit))) && process.argv[1] === fileURLToPath(import.meta.url)) {
  const [rounds = 2, minutes = 25, epochs = 10] = process.argv.slice(2).map(Number);
  const file = fileURLToPath(import.meta.url);
  let net = INSIGHT;
  const all: Looked[] = [];
  for (let round = 1; round <= rounds; round++) {
    const jobs = Array.from({ length: 16 }, (_, i): Job => ({ look: { seed: hash(round, i, 5), seconds: (minutes * 60) / 4, net } }));
    all.push(...(await parallel<Job, Looked>(file, jobs)));
    const n = all.reduce((s, p) => s + p.n, 0);
    const x = new Float32Array(n * LOOKS);
    const y = new Float32Array(n);
    let at = 0;
    for (const p of all) {
      x.set(p.x, at * LOOKS);
      y.set(p.y, at);
      at += p.n;
    }
    console.log(`round ${round}: ${n / OPTIONS} positions`);
    const [best] = (await parallel<Job, Fitted>(file, [1, 2].map((seed): Job => ({ fit: { x, y, seed, sizes: [LOOKS, 32, 16, 1], epochs, rate: 0.002 } })))).sort((a, b) => a.unknown - b.unknown);
    console.log(`  error on the positions it learned from ${best!.known.toFixed(5)}, on new ones ${best!.unknown.toFixed(5)}`);
    net = best!.net;
  }
  const rows = net.layers.map((l) => `    [${l.join(',')}],`).join('\n');
  const into = new URL('../src/sim/insightWeights.ts', import.meta.url);
  // What came before is for points that were played then, so it stays.
  const older = readFileSync(into, 'utf8').split('\n\n').slice(1).join('\n\n');
  writeFileSync(into, `/** What \`insight.ts\` thinks with. Fitted on rollouts by \`npm run train:insight\`; do not edit by hand. */
export const INSIGHT: { sizes: number[]; layers: number[][] } = {
  sizes: [${net.sizes.join(', ')}],
  layers: [
${rows}
  ],
};

${older}`);
}
