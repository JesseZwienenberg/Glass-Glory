/** Strong volleys that tell (`Rules.Tapped`): the pair at the net steps in behind them, taps a weak ball out over the side, and every next one in a row is harder to get back. */
import { beforeAll, describe, expect, test } from 'vitest';
import { newFilm, shoot } from '../src/match/film.ts';
import { chancesOf, clampTarget, describeContact, dialsOn, plainTarget, whenOf } from '../src/match/options.ts';
import { startChoice } from '../src/match/read.ts';
import { momentsOf } from '../src/match/replay.ts';
import { endingOf } from '../src/match/story.ts';
import { ARM, Contact, HANGS, Kind, SHORT_OF_NET, scrambled } from '../src/sim/contact.ts';
import { contextOf, type PointContext } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { NET, lineDepth } from '../src/sim/formation.ts';
import { Match } from '../src/sim/match.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { CLOSES, Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { WORN, gauge } from '../src/sim/shots.ts';
import { swingOf } from '../src/view/motion.ts';
import { setupFor } from './helpers.ts';

const context = (rating: number): PointContext => {
  const p = (k: number) => makePlayer({ id: `t${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Every ball of `n` points out of matches, right before it is played. A pair at the net stands closer to it once they know how often the others lob. */
function balls(rating: number, n: number, see: (r: Rally, ch: Choice) => void, rules: Rules = NOW): void {
  const ch = newChoice();
  for (let [g, seed] = [0, 1]; g < n; seed++) {
    const m = new Match(setupFor(seed, rating));
    for (; !m.over && g < n; g++) {
      const r = m.startPoint({ ...m.plan(), rules });
      while (!r.over) {
        decide(r, ch);
        see(r, ch);
        r.play(ch);
      }
      m.finishPoint();
    }
  }
}
const tapOf = (r: Rally): Contact => r.contacts[Kind.Tap]!;
/** The tap as it stands ready for me. */
const tap = (r: Rally): Choice => {
  const [tx, ty] = plainTarget(r, Kind.Tap, 'tapout');
  return { ...newChoice(), contact: Kind.Tap, shot: 'tapout', tx, ty, px: NaN, py: NaN };
};

describe('a weak ball that hangs above the net', () => {
  const weak: Rally[] = [];
  beforeAll(() => {
    balls(0, 500, (r) => {
      if (tapOf(r).ok) weak.push(new Rally(r.ctx).copyFrom(r));
    });
  });

  test('is one to step in for: close behind the net, high, and with time to spare', () => {
    expect(weak.length).toBeGreaterThan(40);
    for (const r of weak) {
      const c = tapOf(r);
      const depth = -c.y * facing(teamOf(r.hitter));
      expect(depth).toBeGreaterThan(HANGS.near - 0.01);
      expect(depth).toBeLessThan(HANGS.far + 0.01);
      expect(c.z).toBeGreaterThan(HANGS.low - 0.01);
      expect(c.z).toBeLessThan(ARM.reach + 0.01);
      expect(c.slack).toBeGreaterThan(HANGS.time - 0.01);
      expect(c.reflex).toBe(0);
      expect(c.walls).toBe(0);
    }
  });

  test('is tapped out over the side by the best, and that wins nearly every time', () => {
    let [won, out] = [0, 0];
    for (const r of weak) {
      const next = new Rally(r.ctx).copyFrom(r);
      const h = next.hitter;
      next.play(tap(next));
      expect(Math.abs(next.bodies[h]!.y)).toBeGreaterThan(SHORT_OF_NET - 0.01);
      if (next.over && next.reason === 'leftCourt') out++;
      while (!next.over) next.play(decide(next, newChoice()));
      if (next.winner === teamOf(h)) won++;
    }
    expect(won / weak.length).toBeGreaterThan(0.85);
    expect(out / weak.length).toBeGreaterThan(0.7);
  });

  test('is something for good players, and not from before there were rules for it', () => {
    const count = (rating: number, rules: Rules = NOW): number => {
      let n = 0;
      balls(rating, 250, (r, ch) => {
        if (ch.contact === Kind.Tap) n++;
        if (rules < Rules.Tapped) expect(tapOf(r).ok).toBe(false);
      }, rules);
      return n;
    };
    const [best, good, weaker] = [count(0), count(3), count(7)];
    expect(best).toBeGreaterThan(10);
    expect(good).toBeLessThan(best);
    expect(weaker).toBeLessThan(3);
    expect(count(0, Rules.Sharp)).toBe(0);
  });

  test('stands ready for me, with words that fit, and is not shown again every time', () => {
    for (const r of weak.slice(0, 25)) {
      const c = tapOf(r);
      expect(whenOf(c)).toBe('air');
      const [now] = chancesOf(r);
      expect(now!.best.kind).toBe(Kind.Tap);
      expect(startChoice(r, now!.ways.map((w) => w.contact))).toMatchObject({ contact: Kind.Tap, shot: 'tapout' });
      expect(describeContact(c)).toMatch(/^(Forehand|Backhand)/);
      expect(dialsOn('tapout')).toBe(false);
      const [, y] = clampTarget(r, 'tapout', 0, 9 * facing(teamOf(r.hitter)), Kind.Tap);
      expect(Math.abs(y)).toBeLessThan(5.01);
      expect(swingOf('tapout', c)).toBe(!c.forehand ? 'tapout' : c.z > 1.95 ? 'overhead' : 'vol');
      const mine = new Rally(r.ctx).copyFrom(r);
      mine.history = [];
      const film = newFilm(mine);
      shoot(film, mine, tap(mine));
      if (!mine.over || mine.reason !== 'leftCourt') continue;
      expect(momentsOf(film)).toEqual([]);
      const { shout, line } = endingOf(film, { me: r.hitter, names: ['A', 'B', 'C', 'D'] } as Parameters<typeof endingOf>[1]);
      expect(shout).toBe('Tapped out!');
      expect(line).toContain('step in');
    }
  });
});

describe('behind a strong volley', () => {
  test('the pair at the net steps in, and only then', () => {
    let [closer, usual, n, m] = [0, 0, 0, 0];
    balls(0, 300, (r, ch) => {
      if (ch.shot !== 'volley' || Math.abs(r.contacts[ch.contact]!.y) > 4) return;
      const us = teamOf(r.hitter);
      const next = new Rally(r.ctx).copyFrom(r);
      next.play(ch);
      if (next.over || next.line !== NET) return;
      const o = next.contacts.reduce((best, k) => (k.ok && (!best.ok || k.comfort > best.comfort) ? k : best));
      const at = (i: number): number => Math.abs(next.spotOf(i)[1]) - lineDepth(next.ctx, i, NET, 0);
      const by = at(2 * us) + at(2 * us + 1);
      if (scrambled(o) >= CLOSES.to) [closer, n] = [closer + by / 2, n + 1];
      else if (scrambled(o) <= CLOSES.from) [usual, m] = [usual + by / 2, m + 1];
    });
    expect(n).toBeGreaterThan(20);
    expect(m).toBeGreaterThan(20);
    expect(closer / n).toBeLessThan(usual / m - 0.5);
  });

  test('the third one in a row is a lot harder to get back', () => {
    const ctx = context(0);
    const ball = (worn: number, z = 0.4): Contact => gauge(ctx.seats[2]!.player, Object.assign(new Contact(), { ok: true, kind: Kind.Glass, x: 1, y: 8, z, vy: -7, heavy: 0.2, slack: 0.6, time: 1.6, worn }), ctx.rules);
    const [first, second, third, fourth] = [ball(0), ball(1), ball(2), ball(3)] as [Contact, Contact, Contact, Contact];
    expect(second.trouble).toBe(first.trouble);
    expect(third.trouble).toBeGreaterThan(1.5 * second.trouble);
    expect(third.floats).toBeGreaterThan(second.floats + 0.2);
    expect(third.pressed).toBeGreaterThan(second.pressed);
    expect(fourth.trouble).toBeGreaterThan(third.trouble);
    // An easy ball is as easy as ever.
    expect(ball(2, 1).trouble).toBe(ball(0, 1).trouble);
  });

  test('that count starts all over after a ball that they have the time for', () => {
    let [most, before] = [0, [0, 0]];
    balls(0, 200, (r, ch) => {
      const c = r.contacts[ch.contact]!;
      const us = teamOf(r.hitter);
      if (r.shots === 0) before = [0, 0];
      expect(r.worn[us]).toBeCloseTo(before[us]!, 9);
      expect(ch.shot === 'serve' ? 0 : c.worn).toBe(ch.shot === 'serve' ? 0 : r.worn[us]);
      before[us] = scrambled(c) <= WORN.from ? 0 : Math.min(WORN.most, (before[us]! + 1) * Math.min(1, (scrambled(c) - WORN.from) / (WORN.to - WORN.from)));
      most = Math.max(most, before[us]!);
    });
    expect(most).toBeGreaterThan(1.5);
  });
});
