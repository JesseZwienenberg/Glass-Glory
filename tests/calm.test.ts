/** Good players keep a difficult ball under control by giving it height, and a volley stays a volley (`CALM`, `Rules.Surer`). */
import { beforeAll, describe, expect, test } from 'vitest';
import { startChoice } from '../src/match/read.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type StrokeRecord } from '../src/sim/rally.ts';
import { CALM, allTrouble, floatOf, gauge, newStroke, spreadFactor, strokeAt } from '../src/sim/shots.ts';
import { setupFor } from './helpers.ts';

interface Ball {
  /** How wide it goes and how much higher it is hit over the net, by these rules and by the ones before. */
  wide: number;
  was: number;
  up: number;
  upWas: number;
  trouble: number;
  /** How much of it they keep under control: less from the third strong ball in a row on, and nothing off a smash. */
  calm: number;
  /** An answer from the back to a volley of 11 to 20 m/s. */
  good: boolean;
}
const middle = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]!;

/** Every ball that is hit in `n` points between equals, and the strokes themselves. */
function balls(rating: number, n: number, rules: Rules = NOW, power?: number): { all: Ball[]; strokes: StrokeRecord[] } {
  const all: Ball[] = [];
  const strokes: StrokeRecord[] = [];
  const ch = newChoice();
  const before = new Contact();
  const [s, old] = [newStroke(), newStroke()];
  for (let [g, seed] = [0, 1]; g < n; seed++) {
    const m = new Match(setupFor(seed, rating));
    for (; !m.over && g < n; g++) {
      const r: Rally = m.startPoint({ ...m.plan(), rules });
      r.history = [];
      while (!r.over) {
        decide(r, ch);
        const c = r.contacts[ch.contact]!;
        const last = r.history.at(-1);
        if (ch.shot === 'ground' || ch.shot === 'volley' || ch.shot === 'return') {
          const { player, skills } = r.ctx.seats[r.hitter]!;
          const hit = { ...ch, power: power ?? ch.power };
          before.copy(c);
          gauge(player, before, Rules.Bolts);
          strokeAt(skills, hit, c, s);
          strokeAt(skills, hit, before, old);
          const pace = last ? Math.hypot(last.launch.vx, last.launch.vy) : 0;
          all.push({
            wide: spreadFactor(s, c, 1, ch.tx, ch.ty), was: spreadFactor(old, before, 1, ch.tx, ch.ty), up: floatOf(c, s), upWas: floatOf(before, old), trouble: allTrouble(c, s), calm: c.calm,
            good: last?.choice.shot === 'volley' && pace > 11 && pace < 20 && Math.abs(c.y) > 5 && c.kind !== Kind.Volley,
          });
        }
        r.play(ch);
      }
      strokes.push(...r.history);
      m.finishPoint();
    }
  }
  return { all, strokes };
}

describe('a difficult ball that is not crazy', () => {
  let best: Ball[];
  beforeAll(() => {
    best = balls(0, 350).all;
  });

  test('goes a lot less wide at level 0 than it did, after a good volley too', () => {
    const good = best.filter((b) => b.good && b.calm > 0.9 && b.trouble > 2.5);
    expect(good.length).toBeGreaterThan(40);
    expect(middle(good.map((b) => b.wide / b.was))).toBeLessThan(0.72);
    // Never wider than before, and an easy ball is what it was.
    for (const b of best) expect(b.wide).toBeLessThan(b.was * 1.001);
    const easy = best.filter((b) => b.trouble < CALM.from);
    expect(easy.length).toBeGreaterThan(60);
    expect(middle(easy.map((b) => b.wide / b.was))).toBeCloseTo(1, 5);
  });

  test('goes higher over the net instead', () => {
    const hard = best.filter((b) => b.trouble > 5 && b.calm > 0.9);
    expect(hard.length).toBeGreaterThan(60);
    expect(hard.reduce((a, b) => a + b.up - b.upWas, 0) / hard.length).toBeGreaterThan(0.07);
  });

  test('and a crazy one still goes a lot wider than a good one', () => {
    const [good, crazy] = [best.filter((b) => b.trouble > 2.5 && b.trouble < 6), best.filter((b) => b.trouble > 14)];
    expect(crazy.length).toBeGreaterThan(20);
    expect(middle(crazy.map((b) => b.wide))).toBeGreaterThan(2 * middle(good.map((b) => b.wide)));
  });

  test('is something that a beginner can not do yet', () => {
    for (const b of balls(7, 40).all) {
      expect(b.wide).toBeCloseTo(b.was, 9);
      expect(b.up).toBeLessThanOrEqual(b.upWas);
    }
  });
});

describe('a volley', () => {
  /** How high it gets. */
  const top = ({ launch: l }: StrokeRecord): number => l.z + Math.max(0, l.vz) ** 2 / 19.62;
  const volleys = (rules: Rules): StrokeRecord[] => [0, 4, 7].flatMap((level) => balls(level, 150, rules).strokes.filter((s) => s.choice.shot === 'volley'));

  test('never goes up like a lob', () => {
    const now = volleys(NOW);
    expect(now.length).toBeGreaterThan(600);
    for (const v of now) {
      expect(v.weak).not.toBe('lob');
      // One that only just comes back from deep has to climb a little steeper, and one in 1,000 that is picked up from the turf right behind the net a lot.
      if (v.weak && v.contact.z < 0.3 && Math.abs(v.contact.y) < 0.6) continue;
      // The same goes for one in 10,000 from a little higher up there.
      expect(top(v)).toBeLessThan(v.weak ? (Math.abs(v.contact.y) < 0.6 ? 3.8 : 3.5) : Math.max(CALM.volley.top, v.contact.z + CALM.volley.over) + CALM.volley.luck + 0.01);
    }
    // It did, 4 in 100 times at level 0.
    expect(volleys(Rules.Bolts).filter((v) => top(v) > 3.3).length).toBeGreaterThan(10);
  });

  test('is what stands ready for a hard ball low at the feet, and not a lob that could land anywhere', () => {
    let hard = 0;
    for (let seed = 1; hard < 40; seed++) {
      const m = new Match(setupFor(seed, 0));
      for (let g = 0; g < 30 && !m.over; g++) {
        const r = m.startPoint();
        while (!r.over) {
          const c = r.contacts[Kind.Volley]!;
          if (c.ok && c.lunge === 0 && c.z < 0.6 && Math.abs(c.y) > 5 && c.trouble > 7) {
            const ready = startChoice(r, [c]);
            expect(ready.shot === 'lob' ? previewShot(r, ready).ellipse.long : 0).toBeLessThan(1.6);
            hard++;
          }
          r.play(decide(r, newChoice()));
        }
        m.finishPoint();
      }
    }
  });
});
