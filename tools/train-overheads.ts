/**
 * Fits what `npm run train` misses about overheads: `npm run train:overheads`, after it. About two minutes.
 *
 * It samples overheads from rallies between computer players of one level, plays the best and one other option of every shot, and fits
 * what is left between that and the estimate. `BY_HAND` is not fitted: whether to let a ball go is decided by matches, and what to do with two
 * people who walk up by the same lob played on twice. Fitted as well, they learned to like a rulo at those two.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Kind } from '../src/sim/contact.ts';
import { contextOf } from '../src/sim/context.ts';
import { facing, partnerOf, teamOf } from '../src/sim/court.ts';
import { NET, lineDepth, spotX } from '../src/sim/formation.ts';
import { OVERHEADS, type Worth } from '../src/sim/overheadWeights.ts';
import type { Body } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { F, decide, estimate, overheadSeen } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { listOptions, rollOnce } from '../src/sim/rollout.ts';
import type { Shot, SimPair } from '../src/sim/types.ts';
import { parallel, serve } from './pool.ts';
import { solve } from './solve.ts';

const LEVELS = [0, 1, 2, 3, 5, 7];
const SHOTS = Object.keys(OVERHEADS.shot) as Shot[];
const SEEN = ['past', 'volley', 'behind', 'long', 'back', 'close', 'calm'] as const;
/** Every one of them twice: at level 0, and what level 5 adds. */
const DIM = 2 * (SHOTS.length + SEEN.length);
const ROLLOUTS = 24;
/** Shots that also go at whoever is at the net, and how often a pair walks up behind a lob that they shouldn't walk up behind. */
const AT_THEM: readonly Shot[] = ['smash', 'vibora', 'bandeja'];
const CALM: readonly Shot[] = ['bandeja', 'vibora'];
const WALKS = 0.6;
/** A por tres is what people come to watch: that is worth a kick more often than the points alone would say, from where the ball can leave the court. */
const SHOW = 0.02;
const BY_HAND = ['air', 'met', 'stopped', 'slow', 'pinned'] as const;

interface Job {
  seed: number;
  level: number;
  states: number;
}
interface Row {
  x: number[];
  y: number;
  shot: number;
  best: boolean;
  level: number;
}

function sample({ seed, level, states }: Job): Row[] {
  for (const s of SHOTS) OVERHEADS.shot[s] = [0, 0];
  for (const k of SEEN) OVERHEADS[k] = [0, 0];
  for (const k of BY_HAND) OVERHEADS[k] = [0, 0];
  const rng = new Rng(seed);
  const rows: Row[] = [];
  const ch = newChoice();
  let made = 0;
  while (made < states) {
    const pair = (): SimPair => ({ players: [makePlayer({ id: `o${rng.int(1e9)}`, rating: level }), makePlayer({ id: `o${rng.int(1e9)}`, rating: level })], chemistry: 0.5, tactic: 'balanced' });
    const rally = new Rally(contextOf([pair(), pair()], mindOf));
    for (let point = 0; point < 12 && made < states; point++) {
      rally.start(hash(seed, made, point), rng.int(4), rng.next() < 0.5);
      while (!rally.over) {
        decide(rally, ch);
        const c = rally.contacts[ch.contact]!;
        if ((ch.contact === Kind.Overhead || ch.contact === Kind.High) && c.walls === 0) {
          made++;
          const all = listOptions(rally).filter((o) => o.contact === ch.contact);
          for (const at of [2 * (1 - teamOf(rally.hitter)), 2 * (1 - teamOf(rally.hitter)) + 1]) {
            const b = rally.bodies[at]!;
            for (const s of AT_THEM) {
              const from = all.filter((o) => o.shot === s);
              if (from.length) all.push({ ...rng.pick(from), tx: b.x, ty: b.y + 0.8 * Math.sign(b.y) });
            }
          }
          const [a, b] = [0, 1].map((k) => rally.bodies[2 * (1 - teamOf(rally.hitter)) + k]!) as [Body, Body];
          if (Math.max(Math.abs(a.y), Math.abs(b.y)) < 5.5)
            for (const s of CALM) for (const o of all.filter((o) => o.shot === s).filter((o, i, l) => l.findIndex((q) => q.power === o.power && q.spin === o.spin) === i)) all.push({ ...o, tx: (a.x + b.x) / 2, ty: (a.y + b.y) / 2 + 0.8 * Math.sign(a.y) });
          SHOTS.forEach((s, shot) => {
            const ways = all.filter((o) => o.shot === s).map((o) => ({ o, v: estimate(rally, o) })).sort((a, b) => b.v - a.v);
            if (!ways.length) return;
            // Its best idea, and one of the better half, so that it also learns what not to do.
            for (const [k, w] of [ways[0]!, rng.pick(ways.slice(0, Math.max(3, ways.length / 2)))].entries()) {
              const thought = estimate(rally, w.o);
              const p = F[0]!;
              const { far } = overheadSeen;
              const x = new Array<number>(DIM).fill(0);
              [x[2 * shot], x[2 * shot + 1]] = [p, p * far];
              SEEN.forEach((q, i) => ([x[2 * (SHOTS.length + i)], x[2 * (SHOTS.length + i) + 1]] = [overheadSeen[q], overheadSeen[q] * far]));
              let wins = 0;
              for (let i = 0; i < ROLLOUTS; i++) wins += rollOnce(rally, w.o, hash(seed, made, i));
              rows.push({ x, y: wins / ROLLOUTS - thought, shot, best: k === 0, level });
            }
          });
        }
        // People also walk up behind a lob that is not deep enough for that, and then somebody has to know what to do about it.
        if (ch.shot === 'lob' && rng.next() < WALKS) {
          const { hitter } = rally;
          const mate = partnerOf(hitter);
          const to = (i: number): [number, number] => [spotX(rally.ctx, i, NET, ch.tx), -facing(teamOf(i)) * lineDepth(rally.ctx, i, NET, ch.tx)];
          [ch.px, ch.py] = to(hitter);
          [rally.wish[2 * mate], rally.wish[2 * mate + 1]] = to(mate);
        }
        rally.play(ch);
      }
    }
  }
  return rows;
}

if (!serve(sample)) {
  const states = Number(process.argv[2] ?? 1000);
  const jobs = LEVELS.flatMap((level) => Array.from({ length: 8 }, (_, i) => ({ seed: hash(level, i, 6), level, states: Math.ceil(states / 8) })));
  const rows = (await parallel<Job, Row[]>(fileURLToPath(import.meta.url), jobs)).flat();
  const xx = Array.from({ length: DIM }, (_, a) => Array.from({ length: DIM }, (_, b) => rows.reduce((s, r) => s + r.x[a]! * r.x[b]!, a === b ? 5 : 0)));
  const w = solve(xx, Array.from({ length: DIM }, (_, a) => rows.reduce((s, r) => s + r.x[a]! * r.y, 0))).map((v, i) => Math.round((v + (i === 2 * SHOTS.indexOf('kick') ? SHOW : i === 2 * (SHOTS.length + SEEN.indexOf('long')) ? -SHOW : 0)) * 1e3) / 1e3);
  const off = (rs: Row[], fitted: boolean): string => ((100 * rs.reduce((s, r) => s + r.y - (fitted ? r.x.reduce((t, v, i) => t + v * w[i]!, 0) : 0), 0)) / rs.length).toFixed(1).padStart(6);
  console.log(`${rows.length} overheads. Points in 100 that the best idea wins more than it thought, before and after:`);
  SHOTS.forEach((s, i) => console.log(`  ${s.padEnd(10)}${LEVELS.map((l) => [l, rows.filter((r) => r.best && r.shot === i && r.level === l)] as const).map(([l, rs]) => `  level ${l}: ${off(rs, false)} ${off(rs, true)}`).join('')}`));
  const at = (i: number): Worth => [w[2 * i]!, w[2 * i + 1]!];
  const file = new URL('../src/sim/overheadWeights.ts', import.meta.url);
  const line = ([a, b]: Worth): string => `[${a}, ${b}]`;
  let text = readFileSync(file, 'utf8');
  for (const [k, v] of [...SHOTS.map((s, i) => [s, at(i)] as const), ...SEEN.map((s, i) => [s, at(SHOTS.length + i)] as const)]) text = text.replace(new RegExp(`(\\n +${k}: )\\[[^\\]]*\\]`), `$1${line(v)}`);
  writeFileSync(file, text);
}
