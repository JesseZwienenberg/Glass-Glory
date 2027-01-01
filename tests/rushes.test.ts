/** One of the pair always runs in for a smash that they see coming (`Rules.Rushes`): also for one from further back, and as soon as they see it. */
import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot } from '../src/match/film.ts';
import { awaits } from '../src/sim/contact.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';

interface Smash {
  /** Seconds that the ball was in the air before it, and metres from the net at which it was hit. */
  slow: number;
  from: number;
  /** How many of the others ran in for it. */
  ran: number;
  /** Metres from the net of whoever is closest to it, when it is hit and 0.4 seconds before that. */
  there: number;
  before: number;
  won: boolean;
}
function smashes(rating: number, points: number, rules: Rules = NOW): Smash[] {
  const out: Smash[] = [];
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `r${seed >> 2}-${k}`, rating });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    const ran: number[] = [];
    while (!r.over) {
      const them = teamOf(r.hitter) === 0 ? [2, 3] : [0, 1];
      ran.push(them.filter((k) => r.later[k] && awaits(true, r.later[k]!)).length);
      shoot(film, r, { ...decide(r, newChoice()) });
    }
    film.strokes.forEach((s, k) => {
      if (k === 0 || (s.shot !== 'kick' && s.shot !== 'smash')) return;
      const them = teamOf(s.hitter) === 0 ? [2, 3] : [0, 1];
      const nearest = (t: number): number => Math.min(...them.map((seat) => Math.abs((place(film, seat, t, spot), spot.y))));
      out.push({ slow: s.contact.t, from: Math.abs(s.contact.y), ran: ran[k]!, there: nearest(s.at), before: nearest(s.at - 0.4), won: teamOf(s.hitter) === r.winner });
    });
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
const slow = (all: Smash[]): Smash[] => all.filter((s) => s.slow >= 1.3);

describe('a smash off a slow ball at level 0', () => {
  const [now, before] = [slow(smashes(0, 900)), slow(smashes(0, 900, Rules.Fakes))];

  test('always finds somebody at the net or well on the way there', () => {
    expect(now.length).toBeGreaterThan(300);
    expect(share(now, (s) => s.there < 5.5)).toBeGreaterThan(0.93);
    expect(share(before, (s) => s.there < 5.5)).toBeLessThan(0.9);
  });

  test('has them on their way while somebody still lines up for it', () => {
    expect(share(now, (s) => s.before < 5.5)).toBeGreaterThan(0.68);
    expect(share(before, (s) => s.before < 5.5)).toBeLessThan(0.55);
  });

  test('brings only one of them, also when it comes from behind the service line', () => {
    expect(share(now, (s) => s.ran === 2)).toBeLessThan(0.02);
    const far = (all: Smash[]): Smash[] => all.filter((s) => s.from > 6.8);
    // Over 7,200 points about 40 in 900, and one of them runs in for 47 in 100 of those (20 before). Since `Rules.Measured` computer players of level 0 hardly smash from there, so this is with the rules before that.
    const were = slow(smashes(0, 900, Rules.Gains));
    expect(far(were).length).toBeGreaterThan(14);
    // Since `Rules.Gains` both of them are at the net already more often, and then nobody has to.
    const met = (s: Smash): boolean => s.ran === 1 || s.there < 4.5;
    expect(share(far(were), met)).toBeGreaterThan(share(far(before), met) + 0.05);
  });

  test('wins as much as it did', () => {
    // Later rules made the smash itself better: `Rules.Bullet`.
    const then = slow(smashes(0, 900, Rules.Rushes));
    expect(Math.abs(share(then, (s) => s.won) - share(before, (s) => s.won))).toBeLessThan(0.07);
  });
});

test('at level 3 somebody also goes for one from further back, and it still wins as much (`Rules.Everywhere`)', () => {
  const far = (rules: Rules): Smash[] => slow(smashes(3, 1200, rules)).filter((s) => s.from > 4 && s.from < 8);
  const [now, before] = [far(NOW), far(Rules.Bullet)];
  expect(now.length).toBeGreaterThan(150);
  const back = (all: Smash[]): number => share(all, (s) => s.there > 5.5);
  expect(back(now)).toBeLessThan(0.13);
  expect(back(before)).toBeGreaterThan(back(now) + 0.05);
  expect(share(now, (s) => s.ran === 2)).toBeLessThan(0.02);
  // Of some 200 smashes, so chance alone makes it 0.05. Against the same pair without it the one who runs in wins 50.2 in 100 (±0.5).
  expect(Math.abs(share(now, (s) => s.won) - share(before, (s) => s.won))).toBeLessThan(0.14);
});

test('beginners still hardly ever run in, because there is nothing to catch', () => {
  const few = slow(smashes(7, 500));
  expect(few.length).toBeGreaterThan(60);
  expect(share(few, (s) => s.ran > 0)).toBeLessThan(0.1);
});

test('and whoever stays back for it runs there no faster than their legs go', () => {
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  /** Who stays back, and who of them is faster than that. */
  const runs = (rules: Rules): [number, number] => {
    let [stays, flies] = [0, 0];
    for (let seed = 1; seed <= 500; seed++) {
      const ctx = contextOf([0, 1].map((t) => ({ players: [0, 1].map((k) => makePlayer({ id: `f${seed >> 2}-${t}${k}`, rating: 2 })), chemistry: 0.5, tactic: 'balanced' as const })) as never, mindOf);
      playBy(ctx, rules);
      const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        for (const seat of [0, 1, 2, 3]) {
          const b = r.later[seat];
          if (!b || Math.abs(b.ty) < 7.8 || !r.later[seat ^ 1] || !awaits(true, r.later[seat ^ 1]!)) continue;
          stays++;
          const { legs } = ctx.seats[seat]!;
          for (let t = b.since; t < b.since + 2; t += 0.05) {
            const { vx, vy } = bodyAt(b, legs, t, spot);
            // On their way back in from outside they run harder (`Rules.Sprints`), and somebody who has just come through the gate still has that speed.
            if (Math.hypot(vx, vy) > Math.max(legs.topSpeed * (b.out ? legs.sprint : 1) * 1.1, Math.min(Math.hypot(b.vx, b.vy), legs.topSpeed * legs.sprint) + 0.01)) {
              flies++;
              break;
            }
          }
        }
        r.play(decide(r, newChoice()));
      }
    }
    return [stays, flies];
  };
  const [stays, flies] = runs(NOW);
  expect(stays).toBeGreaterThan(30);
  expect(flies).toBe(0);
  expect(runs(Rules.Crossed)[1]).toBeGreaterThan(0);
});
