/** A ball that somebody has to run for (`Rules.Moved`): it is harder to play well, more so for whoever has to run again, and good players at the net volley to where nobody stands. */
import { describe, expect, test } from 'vitest';
import { explain, hurrySays } from '../src/match/explain.ts';
import { heightSays } from '../src/match/height.ts';
import type { Aftermath, Judgement } from '../src/match/review.ts';
import { Contact, FRESH, Kind, ranFor, type ContactKind } from '../src/sim/contact.ts';
import { contextOf, type PointContext } from '../src/sim/context.ts';
import { facing, partnerOf, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimate, estimateTwice } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { MOVED, gauge, movedOf, standsOf } from '../src/sim/shots.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const context = (rating: number): PointContext => {
  const p = (k: number) => makePlayer({ id: `t${k}`, rating, traits: null });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Every ball of `n` points out of matches, right before it is played. */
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
/** A pair at the net against two at the back. */
const besieged = (r: Rally, c: Contact): boolean => {
  const first = teamOf(r.hitter) === 0 ? 2 : 0;
  return Math.abs(c.y) < 5 && Math.abs(r.bodyOf(partnerOf(r.hitter), c.t).y) < 5 && [first, first + 1].every((i) => Math.abs(r.bodyOf(i, c.t).y) > 5.5);
};

describe('a ball that they have to run for', () => {
  const ctx = context(0);
  const ball = (o: Partial<Contact>, rules: Rules = NOW, kind: ContactKind = Kind.Glass): Contact =>
    gauge(ctx.seats[2]!.player, Object.assign(new Contact(), { ok: true, kind, x: 1, y: 8, z: 0.8, vy: -7, heavy: 0.2, slack: 0.5, time: 1.4, chased: 0, ...o }), rules);

  test('is harder to play well and comes back higher than one that comes to them', () => {
    const [stands, runs] = [ball({ ran: 0.5 }), ball({ ran: 3 })];
    expect(stands.moved).toBe(0);
    expect(runs.moved).toBeGreaterThan(0.9);
    expect(runs.trouble).toBeGreaterThan(stands.trouble * 1.5);
    expect(runs.floats).toBeGreaterThan(stands.floats + 0.6);
  });

  test('costs more when they had to run for the last one as well, and nothing when their partner played that', () => {
    const [fresh, first, second] = [FRESH, 0, 1].map((chased) => ball({ ran: 2.6, chased }).trouble) as [number, number, number];
    expect(fresh).toBeLessThan(first);
    expect(first).toBeLessThan(second);
    expect(movedOf(3, 0.5, 9)).toBe(MOVED.most);
  });

  test('costs nothing with time to spare, for the return of a serve, or for a volley at the net', () => {
    expect(ball({ ran: 4, slack: 2 }).moved).toBe(0);
    expect(ball({ ran: 4, served: true }).moved).toBe(0);
    expect(ball({ ran: 4, y: 3 }, NOW, Kind.Volley).moved).toBe(0);
    for (const kind of [Kind.Overhead, Kind.Outside]) expect(ball({ ran: 4 }, NOW, kind).moved).toBe(0);
  });

  test('is also one that they volley from halfway up the court, above all while they are still walking up', () => {
    const volley = (o: Partial<Contact>): number => ball({ y: 5.4, z: 1, ran: 1.4, ...o }, NOW, Kind.Volley).moved;
    expect(volley({})).toBe(0);
    expect(volley({ ran: 3 })).toBeGreaterThan(0.6);
    expect(volley({ walk: 0.8 })).toBeGreaterThan(0.6);
    // Whoever has the time for it, behind a good lob, is not.
    expect(volley({ walk: 0.8, slack: 1.5 })).toBe(0);
    // They do it to themselves, whoever played the last ball.
    expect(volley({ walk: 0.8, chased: FRESH })).toBeGreaterThan(0.6);
  });

  test('is only easy for whoever stands there with some time', () => {
    expect(standsOf(0.5, 1)).toBe(1);
    expect(standsOf(0.5, 0)).toBe(0);
    expect(standsOf(0.5, 0.1)).toBeLessThan(0.3);
    expect(standsOf(2, 1)).toBe(0);
    expect(ball({ ran: 0.5, slack: 0.9 }).trouble).toBeLessThan(ball({ ran: MOVED.from, slack: 0.9 }).trouble);
  });

  test('is what it was in points from before', () => {
    const [near, far] = [0.5, 4].map((ran) => ball({ ran }, Rules.Onward)) as [Contact, Contact];
    expect(far.trouble).toBe(near.trouble);
    expect(far.floats).toBe(near.floats);
    expect(far.moved).toBe(0);
  });

  test('a step into the ball is half as much of a run as one to the side', () => {
    expect(ranFor(2, 0)).toBe(2);
    expect(ranFor(0, 2)).toBe(1);
  });

  test('is counted for whoever played the last ball of their pair', () => {
    let seen = 0;
    balls(0, 40, (r, ch) => {
      const next = new Rally(r.ctx).copyFrom(r);
      const [h, c] = [r.hitter, r.contacts[ch.contact]!];
      const before = r.chased[h]!;
      expect(ch.shot === 'serve' ? before : c.chased).toBe(before);
      next.play(ch);
      // A serve that has to be hit again is no ball yet.
      if (next.shots === r.shots) return;
      expect(next.chased[partnerOf(h)]).toBe(FRESH);
      expect(next.chased[h]).toBe(c.moved > MOVED.counts ? Math.max(0, before) + 1 : 0);
      if (c.moved > MOVED.counts) seen++;
    });
    expect(seen).toBeGreaterThan(10);
  });
});

describe('a pair at the net', () => {
  /** How often the next volley goes to the same corner three times in a row, and how often whoever answered the last one has to run for it, in 100 of them. */
  const follow = (rules: Rules): { corner: number; again: number } => {
    let [n, corner, again, row, last] = [0, 0, 0, 0, NaN];
    let who = -1;
    let before: Rally | null = null;
    balls(0, 1400, (r, ch) => {
      const c = r.contacts[ch.contact]!;
      if (ch.shot === 'serve') [row, last, who, before] = [0, NaN, -1, null];
      else if (besieged(r, c)) {
        const wide = Math.abs(ch.tx) > 2.2;
        row = !wide ? 0 : Math.abs(ch.tx - last) < 1.3 ? row + 1 : 1;
        last = ch.tx;
        if (row === 3) corner++;
        before = who >= 0 ? new Rally(r.ctx).copyFrom(r) : null;
        if (before) n++;
      } else {
        if (before && who === r.hitter && c.ran > 1.5) again++;
        [who, before] = [r.hitter, null];
      }
    }, rules);
    return { corner: (100 * corner) / n, again: (100 * again) / n };
  };

  test('makes the same defender run instead of volleying into the same corner', () => {
    const [was, now] = [follow(Rules.Tapped), follow(NOW)];
    // Over 14,000 points 3.1 in 100 before and 0.9 now (0.8 by the rules of 94 and 96).
    expect(now.corner).toBeLessThan(was.corner / 2);
    expect(now.again).toBeGreaterThan(was.again * 1.3);
  });

  test('thinks more of a volley to the open side than of one to where the defender stands, compared to before', () => {
    const by: number[] = [];
    balls(0, 200, (r, ch) => {
      const c = r.contacts[ch.contact]!;
      const first = teamOf(r.hitter) === 0 ? 2 : 0;
      const one = [first, first + 1].find((i) => r.chased[i] !== FRESH);
      if (ch.shot !== 'volley' || !besieged(r, c) || one === undefined) return;
      const [a, b] = [one, partnerOf(one)].map((i) => r.bodyOf(i, c.t).x) as [number, number];
      if (Math.abs(a) < 2.5) return;
      const y = 6.8 * facing(teamOf(r.hitter));
      const [there, open] = [a, a + 0.4 * (b - a)].map((tx) => ({ ...ch, power: 0.3, tx, ty: y })) as [Choice, Choice];
      for (const worth of [estimate, estimateTwice]) by.push(worth(r, open) - worth(r, there));
    });
    expect(by.length).toBeGreaterThan(60);
    expect(by.reduce((s, v) => s + v, 0) / by.length).toBeGreaterThan(0.02);
  });
});

describe('what I read when I have to run', () => {
  test('is that, and not that the ball is hard', () => {
    let [high, lob] = [0, 0];
    balls(2, 160, (r, ch) => {
      const c = r.contacts[ch.contact]!;
      // And one that clipped the tape is told first.
      if (c.moved < 0.7 || c.lunge > 0 || c.reflex > 0.5 || c.pinned > 0.3 || c.fooled > 0 || c.shaken > 0) return;
      const says = heightSays(c, previewShot(r, ch));
      if (says) {
        expect(says).toMatch(c.walk > 0.5 ? /walking up/ : /run/);
        high++;
      }
      expect(hurrySays(r, { ...ch, shot: 'lob' })).toMatch(/^On the run a lob/);
      lob++;
    });
    expect(high).toBeGreaterThan(3);
    expect(lob).toBeGreaterThan(3);
  });
});

describe('what the coach says about a volley', () => {
  test('is that somebody already stood there, before that it came off the glass, but not before that it missed', () => {
    const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };
    let seen = 0;
    balls(0, 60, (r, ch) => {
      const c = r.contacts[ch.contact]!;
      if (ch.shot !== 'volley' || r.hitter !== 0 || !besieged(r, c)) return;
      const [cas, dee] = [2, 3].map((i) => r.bodyOf(i, c.t).x) as [number, number];
      if (Math.abs(cas - dee) < 3) return;
      const to = (tx: number, value: number, after: Partial<Aftermath>): Judgement['mine'] => ({
        choice: { ...ch, tx, ty: 6.8, px: NaN, py: NaN }, value, after: { miss: 0, winner: 0, next: [0.9, 0.1], overhead: 0, volley: 0, glass: 0, comfort: 0.5, ...after },
      });
      const says = (mine: Partial<Aftermath>, next: [number, number], winner = 0, where = cas): string =>
        explain({ key: 0, step: 0, label: 'Mistake', mine: to(where, 0.4, mine), best: to((cas + dee) / 2, 0.7, { next, winner }), loss: 0.3, se: 0, cost: 0, n: 1 }, names, r);
      expect(says({}, [0.6, 0.1])).toContain('Cas already stands there, and would have to run for the better one');
      expect(says({ glass: 0.8, next: [1, 0] }, [0.1, 0.6], 0.3)).toContain('Cas already stands there, and the better one makes Dee run');
      expect(says({ comfort: 0.9 }, [0.35, 0.35])).toContain('Cas already stands there, and nobody does where the better one goes');
      expect(says({ miss: 0.5 }, [0.6, 0.1])).toContain('misses 50% of the time');
      expect(says({ glass: 0.8, next: [1, 0] }, [0.6, 0.1], 0.3, (cas + dee) / 2)).toContain('can play it off the glass');
      seen++;
    });
    expect(seen).toBeGreaterThan(5);
  });
});
