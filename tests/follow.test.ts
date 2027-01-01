/** Whoever has run in for a smash goes along with it to the side it goes to, and out after it (`Rules.Follow`). */
import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot, type Film } from '../src/match/film.ts';
import { hurrySays } from '../src/match/explain.ts';
import { FLIES, FOLLOWS, Kind, awaits, followTo } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import type { Body } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { legalShots } from '../src/sim/shots.ts';

interface Smash {
  film: Film;
  /** Which stroke of it, who has run in, and how they stood there when it was hit. */
  k: number;
  runner: number;
  body: Body;
  /** On which side of the court it went out, and whether that is their own. */
  side: number;
  own: boolean;
  /** Who still got to it, or -1. */
  got: number;
}

/** Every smash that goes out over the side in points between equals, after one of the others has run in for it. */
function smashes(rating: number, points: number, rules: Rules = NOW): Smash[] {
  const out: Smash[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r, false);
    const homes: (number | null)[] = [];
    while (!r.over) {
      const ch = decide(r, newChoice());
      const first = r.hitter < 2 ? 2 : 0;
      const runs = [first, first + 1].filter((i) => r.later[i] && Math.abs(r.later[i]!.ty) < FLIES.near);
      const home = runs.length === 1 && (ch.shot === 'kick' || ch.shot === 'smash') && ch.contact === Kind.Overhead ? r.later[runs[0]!]!.tx : null;
      homes.push(home);
      const k = film.strokes.length;
      shoot(film, r, ch);
      const s = film.strokes[k];
      if (home === null || !s?.path.out || !s.path.kick) continue;
      const side = Math.sign(s.path.out.x);
      out.push({ film, k, runner: runs[0]!, body: s.after[runs[0]!]!, side, own: side === Math.sign(home), got: r.over ? -1 : r.hitter });
    }
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;

const now = smashes(0, 1500);
const before = smashes(0, 1500, Rules.Hammer);
const [far, was] = [now, before].map((all) => all.filter((s) => !s.own)) as [Smash[], Smash[]];

describe('whoever has run in for a smash', () => {
  test('goes to the side it goes to as soon as they see it, and not when it has been to the glass', () => {
    expect(far.length).toBeGreaterThan(80);
    // The others are hit before they have set off. Good players wait with that until it is time (`Rules.Steps`): 85 in 100 over 8,000 points, and 89 when everybody ran.
    expect(share(far, (s) => Math.sign(s.body.tx) === s.side && Math.abs(s.body.tx) > 3)).toBeGreaterThan(0.8);
    // A moment later they are on their way there.
    const goes = ({ film, k, runner, side }: Smash): boolean => place(film, runner, film.strokes[k]!.at + 0.7, { x: 0, y: 0, vx: 0, vy: 0 }).vx * side > 1;
    expect(share(far, goes)).toBeGreaterThan(0.8);
  });

  test('gets to some of the ones on the far side, and most of those are still gone', () => {
    const gets = (all: Smash[]): number => share(all, (s) => s.got === s.runner);
    expect(gets(was)).toBeLessThan(0.12);
    expect(gets(smashes(0, 1500, Rules.Follow).filter((s) => !s.own))).toBeGreaterThan(gets(was) + 0.02);
    // Since `Rules.Eager` they run in more often, and get to as many of them in all.
    expect(gets(far)).toBeGreaterThan(0.03);
    // And since `Rules.Sprints` they run faster out there: 22 in 100 over 6,000 points, and 15 without it.
    expect(gets(far)).toBeLessThan(0.3);
    // Since `Rules.Blocks` whoever stays back blocks more of them before the glass when the runner can't be in time: over 7,500 points 17 in 100 (2 before), so 57 in 100 are gone (71), and the runner still gets to 25.
    expect(share(far, (s) => s.got < 0)).toBeGreaterThan(0.45);
    expect(share(far, (s) => s.got < 0)).toBeGreaterThan(2 * share(far, (s) => s.got >= 0 && s.got !== s.runner));
  });

  test('is the one who runs out after it when nobody gets there, and never beside the ball while it drops', () => {
    const lost = far.filter((s) => s.got < 0);
    let outside = 0;
    for (const { film, k, runner, side } of lost) {
      const s = film.strokes[k]!;
      expect(film.over!.chaser).toBe(runner);
      const { keys, dead } = s.path;
      const { x, y } = place(film, runner, s.at + dead, { x: 0, y: 0, vx: 0, vy: 0 });
      expect(Math.hypot(keys.at(-3)! - x, keys.at(-2)! - y)).toBeGreaterThan(0.9);
      expect(x * side).toBeGreaterThan(0);
      if (Math.abs(x) > HALF_WIDTH) outside++;
    }
    expect(outside / lost.length).toBeGreaterThan(0.4);
  });

  test('stays in the middle for one that goes straight', () => {
    expect(followTo(1, 4, 0, 20)).toBeCloseTo(1);
    expect(followTo(-1, 4, 1, 20)).toBeGreaterThan(-1);
    expect(followTo(0, 4, 12, 20)).toBe(FOLLOWS.most);
    expect(followTo(0, 4, -12, 20)).toBe(-FOLLOWS.most);
    expect(awaits(true, { tx: FOLLOWS.most, ty: FOLLOWS.y } as Body)).toBe(true);
  });
});

test('a lob on the run from outside the court easily falls short, and it says so', () => {
  let seen = 0;
  for (let seed = 1; seed <= 500 && seen < 5; seed++) {
    const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating: 0 });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const ch = decide(r, newChoice());
      const c = r.contacts[Kind.Outside]!;
      if (c.ok && legalShots(c, false).some((s) => s.name === 'lob')) {
        seen++;
        expect(c.pressed).toBeGreaterThan(1);
        const dir = facing(teamOf(r.hitter));
        expect(hurrySays(r, { ...ch, contact: Kind.Outside, shot: 'lob', power: 0, spin: 0, tx: 0, ty: 7 * dir })).toMatch(/safest way back in, but/);
      }
      r.play(ch);
    }
  }
  // Now and then there are two in one point.
  expect(seen).toBeGreaterThanOrEqual(5);
});
