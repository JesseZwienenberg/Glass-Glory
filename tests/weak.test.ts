/** A ball that goes wrong often still comes back, but weakly (`Rules.Kept`): high over the net, or as a short lob. */
import { beforeAll, describe, expect, test } from 'vitest';
import { weakSays } from '../src/match/explain.ts';
import { newFilm, shoot } from '../src/match/film.ts';
import { Kind } from '../src/sim/contact.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, netHeight, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { Flight, losesPoint, simulate } from '../src/sim/physics.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice, type StrokeRecord } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { newStroke, strokeOf } from '../src/sim/shots.ts';
import { KEPT, keptOf } from '../src/sim/weak.ts';
import { setupFor } from './helpers.ts';

interface Hit {
  rec: StrokeRecord;
  r: Rally;
  missed: boolean;
  won: boolean;
}
/** Every stroke but the serves of `n` points between equals. */
function strokes(rating: number, n: number, rules: Rules): Hit[] {
  const out: Hit[] = [];
  const ch = newChoice();
  for (let [g, seed] = [0, 1]; g < n; seed++) {
    const m = new Match(setupFor(seed, rating));
    for (; !m.over && g < n; g++) {
      const r = m.startPoint({ ...m.plan(), rules });
      r.history = [];
      while (!r.over) r.play(decide(r, ch));
      r.history.forEach((rec, k) => {
        if (rec.choice.shot !== 'serve') out.push({ rec, r, missed: losesPoint(rec.end) && k === r.history!.length - 1, won: r.winner === teamOf(rec.hitter) });
      });
      m.finishPoint();
    }
  }
  return out;
}
const share = <T>(list: readonly T[], is: (v: T) => boolean): number => list.filter(is).length / list.length;

describe('a ball that goes wrong', () => {
  // With half as many it is a matter of luck which points those are.
  const N = 1400;
  const now = new Map<number, Hit[]>();
  const before = new Map<number, Hit[]>();
  const first = new Map<number, Hit[]>();
  beforeAll(() => {
    for (const level of [0, 3, 7]) {
      now.set(level, strokes(level, N, NOW));
      before.set(level, strokes(level, N, Rules.Tape));
      first.set(level, strokes(level, N, Rules.Lively));
    }
  });

  test('is a miss a lot less often than before, most of all at level 0', () => {
    const left = [0, 3, 7].map((l) => share(now.get(l)!, (h) => h.missed) / share(before.get(l)!, (h) => h.missed));
    expect(left[0]).toBeLessThan(0.5);
    expect(left[1]).toBeLessThan(0.65);
    expect(left[2]).toBeLessThan(0.85);
    // But they do still miss.
    for (const v of left) expect(v).toBeGreaterThan(0.15);
    expect(before.get(0)!.some((h) => h.rec.weak)).toBe(false);
  });

  test('and less often again since `Rules.Surer`, above all after a hard swing', () => {
    // Over 6,000 points 0.61, 0.76 and 0.88 of what it was. Since `Rules.Blocks` 0.7 at level 0 over 4,200: last-ditch blocks often go wrong.
    const left = [0, 3, 7].map((l) => share(now.get(l)!, (h) => h.missed) / share(first.get(l)!, (h) => h.missed));
    expect(left[0]).toBeLessThan(0.92);
    expect(left[1]).toBeLessThan(0.92);
    const hard = (from: Map<number, Hit[]>): number => share([0, 3].flatMap((l) => from.get(l)!.filter((h) => (h.missed || h.rec.weak) && (h.rec.choice.power ?? 0) > 0.9)), (h) => !!h.rec.weak);
    // Over 5,000 points 35 in 100 of those come back at both levels, and 20 before. Here it is two hundred balls on each side.
    expect(hard(now)).toBeGreaterThan(hard(first));
    expect(hard(now)).toBeLessThan(0.7);
  });

  test('comes back high over the net or as a short lob, and lands in', () => {
    const flight = new Flight();
    const heights: number[] = [];
    let lobs = 0;
    for (const { rec, r } of [0, 3, 7].flatMap((l) => now.get(l)!.filter((h) => h.rec.weak))) {
      const team = teamOf(rec.hitter);
      simulate(flight, r.ctx.physics, team, rec.launch, new Rng(rec.seed), null);
      expect(losesPoint(flight.end)).toBe(false);
      expect(Math.abs(flight.bounceX)).toBeLessThan(HALF_WIDTH);
      // One that clips the tape can come down right behind the net.
      expect(flight.bounceY * facing(team)).toBeGreaterThan(flight.clipT < flight.bounceT ? 0 : 1);
      expect(flight.bounceY * facing(team)).toBeLessThan(HALF_LENGTH);
      const at = flight.y.findIndex((y, i) => i > 0 && y * facing(team) >= 0);
      heights.push(flight.z[at]! - netHeight(flight.x[at]!));
      if (rec.weak === 'lob') lobs++;
    }
    expect(heights.length).toBeGreaterThan(300);
    heights.sort((a, b) => a - b);
    expect(heights[Math.floor(heights.length / 10)]).toBeGreaterThan(0.45);
    expect(heights[Math.floor(heights.length / 2)]).toBeGreaterThan(0.9);
    // Over 9,000 points 23 in 100, as many as by the rules before. Here it is some four hundred balls.
    expect(lobs / heights.length).toBeGreaterThan(0.15);
    expect(lobs / heights.length).toBeLessThan(0.55);
  });

  test('is punished: at level 0 they lose the point three times out of four or more', () => {
    const weak = (level: number): Hit[] => now.get(level)!.filter((h) => h.rec.weak);
    // Over 6,000 points 20, 29 and 42 in 100.
    expect(share(weak(0), (h) => h.won)).toBeLessThan(0.32);
    expect(share(weak(3), (h) => h.won)).toBeLessThan(0.42);
    // And no more than half of them where nobody hits that hard.
    expect(share(weak(7), (h) => h.won)).toBeLessThan(0.53);
  });
});

describe('how often it comes back', () => {
  test('goes by the trouble that the ball gives, by the swing and by the level', () => {
    const m = new Match(setupFor(3, 0));
    const r = m.startPoint();
    r.play(decide(r, newChoice()));
    const c = r.contacts.find((k) => k.ok && k.kind !== Kind.Serve)!;
    c.calm = 0;
    const { skills } = r.ctx.seats[r.hitter]!;
    const drive = (power: number) => strokeOf(skills, { shot: 'ground', risk: 'normal', power, spin: 0 }, newStroke());
    const usual = drive(0);
    const kept = (f: number, s = usual, green = 0): number => keptOf(c, s, f * s.spread, green, NOW);
    expect(kept(1)).toBeCloseTo(KEPT.plain, 5);
    expect(kept(4)).toBeCloseTo(KEPT.hard, 5);
    expect(kept(1.6)).toBeGreaterThan(kept(1.2));
    expect(kept(4, drive(1))).toBeLessThan(0.7 * kept(4));
    expect(kept(4, drive(-0.5))).toBeCloseTo(kept(4), 5);
    expect(kept(4, usual, 1)).toBeLessThan(0.7 * kept(4));
    c.kind = Kind.Outside;
    expect(kept(4)).toBe(0);
  });

  test('is what the screen promises', () => {
    let [seen, off, weak, played] = [0, 0, 0, 0];
    for (const level of [0, 5]) {
      const m = new Match(setupFor(level + 2, level));
      for (let g = 0; g < 14; g++) {
        const r = m.startPoint();
        const ch: Choice = newChoice();
        for (let k = 0; !r.over; k++) {
          decide(r, ch);
          if (k > 1 && ch.shot !== 'serve') {
            const p = previewShot(r, ch);
            expect(p.weak).toBeLessThanOrEqual(p.chanceIn);
            const T = 150;
            let [good, only] = [0, 0];
            for (let q = 0; q < T; q++) {
              const again = new Rally(r.ctx).copyFrom(r);
              again.seed = hash(r.seed, 77, q);
              again.history = [];
              again.play(ch);
              const rec = again.history[0]!;
              if (!losesPoint(rec.end)) good++;
              if (rec.weak) only++;
            }
            seen++;
            off += p.chanceIn - good / T;
            weak += p.weak;
            played += only / T;
          }
          r.play(ch);
        }
        m.finishPoint();
      }
    }
    expect(seen).toBeGreaterThan(80);
    expect(Math.abs(off / seen)).toBeLessThan(0.02);
    expect(Math.abs(weak - played) / seen).toBeLessThan(0.015);
    expect(weak / seen).toBeGreaterThan(0.01);
  });

  test('is what the sentence under the shot says', () => {
    const says = { mostly: 0, harder: 0, either: 0 };
    for (const level of [0, 3, 6]) {
      const m = new Match(setupFor(level + 3, level));
      for (let g = 0; g < 16; g++) {
        const r = m.startPoint();
        const ch = newChoice();
        while (!r.over) {
          decide(r, ch);
          if (ch.shot !== 'serve') for (const power of [-0.5, 0, 0.5, 1]) {
            const hit = { ...ch, power, tx: 4.6 * Math.sign(ch.tx || 1) };
            const p = previewShot(r, hit);
            const text = weakSays(hit, p);
            if (!text) expect(p.weak).toBeLessThan(0.12);
            else if (/mostly still comes back/.test(text)) {
              expect(p.weak).toBeGreaterThan(1 - p.chanceIn);
              says.mostly++;
            } else {
              expect(p.weak).toBeLessThanOrEqual(1 - p.chanceIn);
              if (/mostly a miss/.test(text)) {
                // And the softer one that it speaks of does save more of them.
                const saved = ({ weak, chanceIn }: typeof p): number => weak / (weak + 1 - chanceIn);
                expect(saved(previewShot(r, { ...hit, power: 0 }))).toBeGreaterThan(saved(p) - 0.05);
                says.harder++;
              } else says.either++;
            }
          }
          r.play(ch);
        }
        m.finishPoint();
      }
    }
    // The rarest of them 106 times at first, and 25 since `Rules.Measured`.
    for (const n of Object.values(says)) expect(n).toBeGreaterThan(12);
  });

  test('a drive that becomes a short lob looks like one', () => {
    const ch = newChoice();
    let found = 0;
    for (let seed = 1; seed < 40 && found < 5; seed++) {
      const m = new Match(setupFor(seed, 5));
      for (let g = 0; g < 40 && !m.over && found < 5; g++) {
        const r = m.startPoint();
        r.history = [];
        const film = newFilm(r);
        while (!r.over) {
          const s = shoot(film, r, decide(r, ch));
          const rec = r.history.at(-1)!;
          if (!rec.weak) expect(s.shot).toBe(rec.choice.shot);
          else if (rec.weak !== rec.choice.shot) {
            expect(s.shot).toBe('lob');
            expect(r.incoming).toBe('lob');
            found++;
          }
        }
        m.finishPoint();
      }
    }
    // The last rally may have two.
    expect(found).toBeGreaterThanOrEqual(5);
  });
});
