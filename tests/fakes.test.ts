/** Running to the net with both is dangerous against somebody who sees it (`Rules.Fakes`): the ball goes behind them. And behind a really short lob weaker players think of running in more often. */
import { describe, expect, test } from 'vitest';
import { waitedFor, type Mark, type Path } from '../src/match/film.ts';
import { awaits } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { DASH, RUSH } from '../src/sim/formation.ts';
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
function overheads(rating: number, points: number, rules: Rules, both = RUSH.both): High[] {
  const usual = [DASH.both, RUSH.both] as const;
  [DASH.both, RUSH.both] = [both, both];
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
  [DASH.both, RUSH.both] = usual;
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

test('nobody waits at the back to see how a smash that flies home comes off the fence beside the net', () => {
  const marks: Mark[] = [{ t: 0.34, x: 1, y: 8, z: 0, on: 'turf', speed: 20 }, { t: 0.53, x: 1.5, y: 10, z: 1, on: 'glass', speed: 20 }, { t: 2.05, x: 5, y: 0.6, z: 3.4, on: 'mesh', speed: 20, strays: 3 }];
  const path: Path = { keys: new Float32Array(), marks, dead: 2.59, out: null, eager: true };
  expect(waitedFor(path, true)).toBeUndefined();
  // Any other ball they do wait for, and one that comes back softly.
  expect(waitedFor(path, false)).toBe(2.05);
  expect(waitedFor({ ...path, eager: undefined }, true)).toBe(2.05);
});
