/**
 * How good the professionals of `src/data/professionals.ts` are on court, and `fit` there: what has to be added to somebody's level so that they are as good as the ranking says.
 *
 *   node tools/pros.ts --sheet [name]            every stat of everybody (or of one of them); what was set by hand has a *
 *   node tools/pros.ts <points> [part]           points between professionals, mixed with people of a known level without anything special, one line per four people
 *   node tools/pros.ts --fit <files...>          how many points in a hundred somebody is better than they should be, and the new `fit`. Do it two or three times
 *   node tools/pros.ts --pairs <matches> [part] [name]   whole matches between the pairs that really play together, or only those of the pair with this name in it
 *
 * 120,000 points say it to about a point in a hundred, and take ten minutes on two cores. Whole matches between the pairs say more
 * about what is seen in the game: 18 of each, on three cores, take five minutes.
 */
import { readFileSync } from 'node:fs';
import { PRO_FITS, PROFESSIONALS } from '../src/data/professionals.ts';
import { STATS, statsOf } from '../src/data/stats.ts';
import { personFrom, type Known } from '../src/players/known.ts';
import { contextOf, refreshSeat } from '../src/sim/context.ts';
import { autoMatch } from '../src/sim/match.ts';
import { mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import type { SimPair, SimPlayer } from '../src/sim/types.ts';

const EACH = 40;
/** So many points in a hundred a level is worth, below 0 and above it. */
const STEP = { below: 2.5, above: 6 };
/** Further than this it changes nothing any more. */
const LIMIT = 5;
/** How many of the four are somebody of a known level, and between which levels. */
const PLAIN = 0.4;
const [LOW, HIGH] = [-1.7, 0.2];
const goalOf = (k: Known): number => Math.round(100 * (k.level! - (PRO_FITS[k.id] ?? 0))) / 100;

const [first, ...rest] = process.argv.slice(2);
if (first === '--sheet') sheet(rest[0]);
else if (first === '--fit') fit(rest);
else if (first === '--pairs') pairs(Number(rest[0]), Number(rest[1] ?? 0), rest[2]);
else play(Number(first), Number(rest[0] ?? 0));

function sheet(name?: string): void {
  for (const k of PROFESSIONALS) {
    if (name && !k.id.includes(name)) continue;
    const all = statsOf(personFrom(k));
    const list = STATS.map(({ id }) => ({ id, v: all[id], set: k.stats?.[id] !== undefined })).sort((a, b) => b.v - a.v);
    const mean = list.reduce((s, x) => s + x.v, 0) / list.length;
    console.log(`#${k.rank} ${k.last} (${k.level}) ${k.traits?.join('+')} mean ${mean.toFixed(0)}\n   ${list.map((x) => `${x.id} ${x.v}${x.set ? '*' : ''}`).join(', ')}`);
  }
}

function pairOf(a: SimPlayer, b: SimPlayer): SimPair {
  return { players: [a, b], chemistry: 0.6, tactic: 'balanced' };
}

function play(points: number, part: number): void {
  const rng = new Rng(hash(part, 4099));
  const made = new Map(PROFESSIONALS.map((k) => [k.id, personFrom(k)]));
  for (let n = 0; n < points; n += EACH) {
    const women = rng.next() < 0.5;
    const taken = new Set<string>();
    const who = [0, 1, 2, 3].map((seat): { id: string; level: number; p: SimPlayer } => {
      const side = seat % 2 ? 'right' : 'left';
      if (rng.next() < PLAIN) {
        const level = LOW + (HIGH - LOW) * rng.next();
        return { id: '', level, p: personFrom({ id: `plain-${part}-${n}-${seat}`, group: 'pros', first: 'Plain', last: '', rating: 0, level, side, traits: [] }) };
      }
      const k = rng.pick(PROFESSIONALS.filter((x) => !!x.woman === women && x.side === side && !taken.has(x.id)));
      taken.add(k.id);
      return { id: k.id, level: 0, p: made.get(k.id)! };
    });
    const people = who.map((w) => w.p);
    const ctx = contextOf([pairOf(people[0]!, people[1]!), pairOf(people[2]!, people[3]!)], mindOf);
    for (const m of ctx.memory) m.known = [0.6, 0.6];
    const r = new Rally(ctx);
    const ch = newChoice();
    let won = 0;
    for (let k = 0; k < EACH; k++) {
      ctx.pressure = rng.next() < 0.5 ? 0 : rng.next() ** 2;
      const run = Math.floor(-Math.log(1 - rng.next()) / Math.LN2);
      ctx.course = { played: 110 * rng.next(), lost: rng.next() < 0.5 ? [run, 0] : [0, run] };
      ctx.seats.forEach((s) => refreshSeat(s, 0.12, ctx.pressure, ctx.course));
      r.start(hash(n, part, k), [0, 2, 1, 3][k % 4]!, k % 8 < 4);
      while (r.winner === -1) {
        decide(r, ch);
        r.play(ch);
      }
      if (r.winner === 0) won++;
    }
    console.log(JSON.stringify({ won, who: who.map((w) => w.id || Math.round(100 * w.level) / 100) }));
  }
}

/** Least squares: everybody has a strength in points won out of a hundred, and for people of a known level that is a curve over the levels. */
function fit(files: string[]): void {
  const ids = PROFESSIONALS.map((k) => k.id);
  const size = ids.length + 3;
  const a = Array.from({ length: size }, () => new Array<number>(size + 1).fill(0));
  const seen = new Array<number>(size).fill(0);
  for (const f of files)
    for (const line of readFileSync(f, 'utf8').trim().split('\n')) {
      const { won, who } = JSON.parse(line) as { won: number; who: (string | number)[] };
      const x = new Array<number>(size).fill(0);
      who.forEach((w, i) => {
        const sign = i < 2 ? 1 : -1;
        if (typeof w === 'number') {
          x[0]! += sign * w;
          x[1]! += sign * w * w;
        } else {
          // Everybody counts from somebody of level 0, so a professional is a strength of their own.
          x[3 + ids.indexOf(w)]! += sign;
          seen[3 + ids.indexOf(w)]!++;
        }
      });
      x[2] = 1;
      const y = (100 * won) / EACH - 50;
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) a[i]![j]! += x[i]! * x[j]!;
        a[i]![size]! += x[i]! * y;
      }
    }
  for (let i = 0; i < size; i++) a[i]![i]! += 1e-6;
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
  const [one, two] = [out[0]!, out[1]!];
  const worth = (level: number): number => one * level + two * level * level;
  console.log(`somebody of level -1 wins ${worth(-1).toFixed(1)} points more out of a hundred than one of level 0, one of level -1.35 ${worth(-1.35).toFixed(1)}`);
  for (const [i, k] of PROFESSIONALS.entries()) {
    // A step in points and not in levels: far below 0 a level is worth next to nothing, and a measurement that is off by a point would say anything there.
    const over = out[i + 3]! - worth(goalOf(k));
    const step = over / (k.level! + over / STEP.below > 0 ? STEP.above : STEP.below);
    const more = Math.round(100 * Math.max(-LIMIT, Math.min(LIMIT, (PRO_FITS[k.id] ?? 0) + step))) / 100;
    console.log(`#${k.rank} ${k.id.slice(4).padEnd(20)} ${over.toFixed(1)} points too good (${seen[i + 3]! * EACH} played)  fit: ${more}`);
  }
}

function pairs(matches: number, part: number, name = ''): void {
  const by = new Map(PROFESSIONALS.map((k) => [k.id, k]));
  const list = PROFESSIONALS.filter((k) => k.partner && k.side === 'left').map((k) => ({ woman: k.woman, name: `${k.last} / ${by.get(k.partner!)!.last}`, pair: pairOf(personFrom(k), personFrom(by.get(k.partner!)!)) }));
  for (const women of [false, true]) {
    const those = list.filter((x) => !!x.woman === women);
    for (const [i, one] of those.entries())
      for (const [j, two] of those.entries()) {
        if (j <= i || !(one.name + two.name).includes(name)) continue;
        let won = 0;
        for (let n = 0; n < matches; n++) {
          const flip = n % 2 === 1;
          const m = autoMatch({ seed: hash(hash(n, part), i, j), pairs: flip ? [two.pair, one.pair] : [one.pair, two.pair] });
          if ((m.score.winner === 0) !== flip) won++;
        }
        console.log(JSON.stringify({ one: one.name, two: two.name, won, of: matches }));
      }
  }
}
