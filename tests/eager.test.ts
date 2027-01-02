/** Everybody sets off for a smash in time (`Rules.Eager`): one of the pair runs in before it, above all behind a really short lob, and whoever stayed back goes as soon as it is hit and not after it has been to the glass. */
import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot, type Film } from '../src/match/film.ts';
import { awaits, sprints } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';

interface Smash {
  /** Metres from the net at which it was hit, and with how much time. */
  from: number;
  comfort: number;
  /** Behind a lob. */
  lob: boolean;
  /** Metres from the net of the two others when it was hit, and which of them were on their way in. */
  stood: number[];
  ran: boolean[];
  /** Seconds after the hit at which each of them is half a metre closer to the net. */
  off: number[];
  home: boolean;
  /** Who caught it at the net when it flew home. */
  caught: number;
  won: boolean;
}

function smashes(rating: number, points: number, rules: Rules = NOW): Smash[] {
  const out: Smash[] = [];
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  const depth = (film: Film, seat: number, t: number): number => {
    place(film, seat, t, spot);
    return Math.abs(spot.y);
  };
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `e${seed >> 2}-${k}`, rating });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    film.strokes.forEach((s, k) => {
      if (k === 0 || (s.shot !== 'kick' && s.shot !== 'smash')) return;
      const next = film.strokes[k + 1];
      const them = teamOf(s.hitter) === 0 ? [2, 3] : [0, 1];
      const until = next ? next.at : film.over!.at;
      const stood = them.map((seat) => depth(film, seat, s.at));
      const caught = next && ['tapout', 'touch', 'hook'].includes(next.shot) ? them.indexOf(next.hitter) : -1;
      out.push({
        from: Math.abs(s.contact.y), comfort: s.contact.comfort, lob: film.strokes[k - 1]!.shot === 'lob', stood, ran: them.map((seat) => awaits(true, s.after[seat]!)),
        off: them.map((seat, j) => {
          for (let t = 0; s.at + t < until; t += 0.04) if (depth(film, seat, s.at + t) < stood[j]! - 0.5) return t;
          return Infinity;
        }),
        home: !next && film.over!.reason === 'cameBack', caught, won: teamOf(s.hitter) === r.winner,
      });
    });
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
const median = (all: number[]): number => [...all].sort((a, b) => a - b)[all.length >> 1]!;

const best = smashes(0, 2200);
const before = smashes(0, 1600, Rules.Onward);
/** Somebody with a good smash, close to the net, and with some time. */
const short = (all: Smash[]): Smash[] => all.filter((s) => s.from < 5.5 && s.comfort >= 0.4);
/** And behind a lob, which they see coming for longer. */
const lobbed = (all: Smash[]): Smash[] => short(all).filter((s) => s.lob);
const goes = (all: Smash[]): number => share(all, (s) => s.ran.some(Boolean));
const late = (all: Smash[]): Smash[] => all.filter((s) => s.home && !s.ran.some(Boolean));

describe('a smash of a level 0', () => {
  test('finds one of the others on the way to the net when the lob was really short', () => {
    expect(lobbed(best).length).toBeGreaterThan(80);
    expect(goes(lobbed(best))).toBeGreaterThan(0.75);
    expect(goes(lobbed(best))).toBeLessThan(0.97);
    expect(goes(short(best))).toBeGreaterThan(0.6);
    expect(goes(short(best))).toBeGreaterThan(goes(short(before)) + 0.1);
    // Both is still dangerous.
    expect(share(short(best), (s) => s.ran.every(Boolean))).toBeLessThan(0.2);
  });

  test('is run after as soon as it is hit when nobody had gone in before it, by whoever can still be in time', () => {
    const up = late(best).filter((s) => Math.min(...s.stood) < 5.5);
    expect(up.length).toBeGreaterThan(8);
    expect(median(up.map((s) => Math.min(...s.off)))).toBeLessThan(1);
    // And one of them always goes.
    for (const s of up) expect(Math.min(...s.off)).toBeLessThan(Infinity);
    // From the back it is mostly hopeless by then, and since `Rules.Blocks` they go for it before the glass instead of running after it.
    const back = late(best).filter((s) => Math.min(...s.stood) >= 5.5);
    expect(back.length).toBeGreaterThan(2);
    expect(share(back, (s) => Math.min(...s.off) === Infinity)).toBeGreaterThan(0.5);
  });

  test('that flies home is hardly ever caught by somebody who still stood at the back when it was hit', () => {
    const fly = best.filter((s) => s.home || s.caught >= 0);
    expect(fly.length).toBeGreaterThan(150);
    // Once in 2,500 times, with this rule and with the one before it, when the ball takes nearly two seconds to come back.
    expect(share(fly, (s) => s.caught >= 0 && !s.ran[s.caught] && s.stood[s.caught]! > 5.5)).toBeLessThan(0.005);
  });

  test('is still worth it', () => {
    expect(share(best, (s) => s.won)).toBeGreaterThan(0.65);
    expect(share(short(best), (s) => s.won)).toBeGreaterThan(0.75);
  });
});

test('weaker players take longer to see what a smash does', () => {
  const sees = [0, 3, 5].map((rating) => {
    const p = (k: number) => makePlayer({ id: `w${k}`, rating });
    const { seats } = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    return Math.min(...seats.map(({ legs }) => sprints(legs)));
  });
  expect(sees[1]).toBeGreaterThan(sees[0]!);
  expect(sees[2]).toBeGreaterThan(sees[1]!);
});
