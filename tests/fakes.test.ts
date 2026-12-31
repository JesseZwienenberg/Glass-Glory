/** Running to the net with both is dangerous against somebody who sees it (`Rules.Fakes`): the ball goes behind them. And behind a really short lob weaker players think of running in more often. */
import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot } from '../src/match/film.ts';
import { awaits } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { DASH } from '../src/sim/formation.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';

function pointOf(seed: number, rating: number, rules: Rules): Rally {
  const p = (k: number) => makePlayer({ id: `e${seed >> 2}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, rules);
  return new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
}

interface High {
  shot: string;
  from: number;
  lob: boolean;
  /** How many of the others were on their way to the net. */
  ran: number;
  won: boolean;
}
/** Every overhead from close to the net that somebody has some time for. With `both` they always run in with two when they can. */
function overheads(rating: number, points: number, rules: Rules, both = DASH.both): High[] {
  const usual = DASH.both;
  DASH.both = both;
  const out: High[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const r = pointOf(seed, rating, rules);
    const mine: [High, number][] = [];
    while (!r.over) {
      const ch = { ...decide(r, newChoice()) };
      const c = r.contacts[ch.contact]!;
      const them = teamOf(r.hitter) === 0 ? [2, 3] : [0, 1];
      if (r.shots > 1 && c.kind === 0 && c.z > 1.9 && Math.abs(c.y) < 5.5 && c.comfort >= 0.4) {
        mine.push([{ shot: ch.shot, from: Math.abs(c.y), lob: r.incoming === 'lob', ran: them.filter((k) => r.later[k] && awaits(true, r.later[k]!)).length, won: false }, teamOf(r.hitter)]);
      }
      r.play(ch);
    }
    for (const [one, team] of mine) out.push({ ...one, won: team === r.winner });
  }
  DASH.both = usual;
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;

describe('running to the net with both', () => {
  const twice = (rules: Rules): High[] => overheads(0, 1400, rules, 1).filter((o) => o.ran === 2);
  const [now, before] = [twice(NOW), twice(Rules.Eager)];
  const fake = (o: High): boolean => o.shot === 'bandeja' || o.shot === 'vibora';

  test('is seen by whoever is about to smash, and costs them', () => {
    expect(now.length).toBeGreaterThan(150);
    expect(share(now, (o) => o.won)).toBeGreaterThan(share(before, (o) => o.won) + 0.04);
    expect(share(now, (o) => o.won)).toBeGreaterThan(0.68);
  });

  test('gets a ball behind them more often, but mostly still a smash', () => {
    expect(share(now, fake)).toBeGreaterThan(share(before, fake) + 0.05);
    expect(share(now, fake)).toBeLessThan(0.5);
  });
});

test('level 3 runs in behind most really short lobs', () => {
  const short = (rules: Rules): High[] => overheads(3, 1800, rules).filter((o) => o.lob && o.from < 4);
  const [now, before] = [short(NOW), short(Rules.Eager)];
  expect(now.length).toBeGreaterThan(80);
  expect(share(now, (o) => o.ran > 0)).toBeGreaterThan(0.68);
  expect(share(now, (o) => o.ran > 0)).toBeGreaterThan(share(before, (o) => o.ran > 0) + 0.08);
});

test('somebody always goes after a smash that flies home, also when the fence on the other side throws it off', () => {
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  let seen = 0;
  for (const seed of [2111, 3570, 100176, 103769]) {
    const r = pointOf(seed, 0, Rules.Eager);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    const s = film.strokes.at(-1)!;
    const them = teamOf(s.hitter) === 0 ? [2, 3] : [0, 1];
    if (film.over!.reason !== 'cameBack' || them.some((k) => awaits(true, s.after[k]!))) continue;
    seen++;
    const nearer = them.map((k) => {
      const y = (t: number): number => Math.abs((place(film, k, t, spot), spot.y));
      return y(s.at) - y(film.over!.at);
    });
    expect(Math.max(...nearer)).toBeGreaterThan(1);
  }
  // These points were found by looking for it. When players change, look for others.
  expect(seen).toBeGreaterThan(2);
});
