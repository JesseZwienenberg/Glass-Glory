/** A kick after a boast (`Rules.Lent`): that ball already turns the way that a kick turns it, so it gets a lot more topspin and jumps higher off their glass. */
import { describe, expect, test } from 'vitest';
import { FLAT, KICK as USUAL, smashNote, smashSays, spunBy, withBar } from '../src/match/smash.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { HOMEWARD, LENT, SHOT_SPECS, SPINS, homeward, legalShots, outOver, strokeAt, strokeOf } from '../src/sim/shots.ts';

/** Moments with a ball above the head that can be kicked, after this shot. */
function high(rating: number, points: number, after: (r: Rally) => boolean, rules: Rules = NOW): Rally[] {
  const out: Rally[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `l${seed}-${k}`, rating });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const c = r.contacts[Kind.Overhead]!;
      if (after(r) && c.ok && legalShots(c, r.isReturn).includes(SHOT_SPECS.kick)) out.push(new Rally(ctx).copyFrom(r));
      r.play(decide(r, newChoice()));
    }
  }
  return out;
}
/** Not one that has clipped the tape of the net: that takes the spin off it. */
const boasted = (r: Rally): boolean => r.incoming === 'boast' && ball(r).lent > 0;
const ball = (r: Rally): Contact => r.contacts[Kind.Overhead]!;
const kick = (r: Rally, to: 'home' | 'out', o: Partial<Choice> = {}): Choice => {
  const { x } = ball(r);
  const [tx, deep] = to === 'home' ? [homeward(x), HOMEWARD] : outOver(x, x > 0 ? 1 : -1);
  return { contact: Kind.Overhead, shot: 'kick', risk: 'normal', power: 0, spin: SPINS.kick.usual, tx, ty: deep * facing(teamOf(r.hitter)), px: NaN, py: NaN, ...o };
};
/** The same moment, for a ball without that spin. */
const plain = (r: Rally): Rally => {
  const q = new Rally(r.ctx).copyFrom(r);
  for (const c of q.contacts) c.lent = 0;
  return q;
};
/** They boast a ball in front of them less often since `Rules.Knows`: about one in nine points is left. Over 1,500 of them 81 in 100 fly home and 49 without the spin. */
const balls = high(1, 700, boasted);
const hands = (r: Rally) => r.ctx.seats[r.hitter]!.skills;

describe('the spin of a boast', () => {
  test('is on the ball, the way that a kick turns it, and only after a boast off the back glass', () => {
    expect(balls.length).toBeGreaterThan(15);
    for (const r of balls) {
      expect(ball(r).lent).toBeGreaterThan(100);
      expect(ball(r).lent).toBeLessThan(350);
      expect(spunBy(r, Kind.Overhead)).toBe(true);
    }
    const others = high(1, 60, (r) => !boasted(r));
    expect(others.length).toBeGreaterThan(40);
    for (const r of others) {
      expect(ball(r).lent).toBe(0);
      expect(spunBy(r, Kind.Overhead)).toBe(false);
    }
  });

  test('comes on top of that of a kick: a third more or better', () => {
    for (const r of balls) {
      const swing = { shot: 'kick', risk: 'normal', power: 0, spin: SPINS.kick.usual } as const;
      const [without, now] = [strokeOf(hands(r), swing), strokeAt(hands(r), swing, ball(r))];
      expect(now.top * now.spin).toBeCloseTo(without.top * without.spin + LENT.share * ball(r).lent, 6);
      expect(now.top).toBeGreaterThan(1.12 * without.top);
      // It costs nothing: no speed and no accuracy. And it is harder to return.
      expect([now.pace, now.spread]).toEqual([without.pace, without.spread]);
      expect(now.heavy).toBeGreaterThan(without.heavy);
    }
  });

  test('is of no use to a flat smash, and of more use with every bit of topspin on the bar', () => {
    const r = balls[0]!;
    const lent = [0, FLAT, 0.3, 0.45, 0.6, USUAL, 1].map((bar) => strokeAt(hands(r), withBar(kick(r, 'home'), bar), ball(r)).lent);
    expect(lent.slice(0, 2)).toEqual([0, 0]);
    for (let i = 2; i < 5; i++) expect(lent[i]!).toBeGreaterThan(lent[i - 1]! + 10);
    for (const v of lent.slice(4)) expect(v).toBeCloseTo(LENT.share * ball(r).lent, 6);
    for (const shot of ['bandeja', 'vibora', 'rulo', 'volley', 'lob'] as const) {
      const swing = { shot, risk: 'normal', power: 0, spin: SPINS[shot].usual } as const;
      expect({ ...strokeAt(hands(r), swing, ball(r)) }).toEqual({ ...strokeOf(hands(r), swing) });
    }
  });
});

describe('a kick after a boast', () => {
  test('flies home more often, and higher over the net', () => {
    let [home, before, over, both] = [0, 0, 0, 0];
    for (const r of balls) {
      const [now, then] = [perfectFlight(r, kick(r, 'home')), perfectFlight(plain(r), kick(r, 'home'))];
      if (now.backT < Infinity) home++;
      if (then.backT < Infinity) before++;
      if (now.backT === Infinity || then.backT === Infinity) continue;
      const at = (f: typeof now): number => f.z[f.t.subarray(0, f.n).findIndex((t) => t >= f.backT)]!;
      both++;
      if (at(now) > at(then) + 0.2) over++;
    }
    expect(home).toBeGreaterThan(before + 0.2 * balls.length);
    expect(over).toBeGreaterThan(0.8 * both);
  });

  test('is one that the computer sees: at level 1 it kicks more of them than without that spin', () => {
    const kicks = (list: Rally[]): number => list.filter((r) => decide(r, newChoice()).shot === 'kick').length;
    expect(kicks(balls)).toBeGreaterThan(kicks(balls.map(plain)));
  });

  test('is a reason not to boast a ball that is still in front of you, and none for whoever has been passed', () => {
    const boasts = { front: [0, 0], passed: [0, 0] };
    let other = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating: 2 });
      const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
      const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const [then, now] = [(Rules.Knows - 1) as Rules, Rules.Knows].map((rules) => {
          playBy(ctx, rules);
          return { ...decide(r, newChoice()) };
        }) as [Choice, Choice];
        [then, now].forEach((c, k) => c.shot === 'boast' && boasts[c.contact === Kind.Behind ? 'passed' : 'front'][k as 0 | 1]!++);
        if (then.shot !== 'boast' && now.shot === 'boast') other++;
        r.play(then);
      }
    }
    expect(boasts.front[0]).toBeGreaterThan(15);
    expect(boasts.front[1]).toBeLessThan(0.4 * boasts.front[0]!);
    expect(boasts.passed[1]).toBeGreaterThanOrEqual(boasts.passed[0]!);
    expect(other).toBe(0);
  });

  test('says so on the screen, in one short line', () => {
    for (const bar of [0, FLAT, 0.3, 0.6, 0.7, USUAL, 1])
      for (const home of [null, 'does', 'out', 'could'] as const) {
        expect(smashSays(bar, 1, 1, home, true)).toContain('spin of their boast');
        expect(smashSays(bar, 1, 1, home, true).length).toBeLessThan(75);
        expect(smashNote(bar, 1, home, true).length).toBeLessThan(50);
      }
    expect(smashNote(USUAL, 1, null, true)).toContain('boast');
    expect(smashNote(USUAL, 1, null)).not.toContain('boast');
    // Without the time for a kick that is still the first thing to know.
    expect(smashSays(0.33, 0.33, 0, null, true)).toContain('No time for a kick');
  });
});

test('points from before that keep a kick like any other', () => {
  const old = high(1, 120, (r) => r.incoming === 'boast', Rules.Tape);
  expect(old.length).toBeGreaterThan(5);
  for (const r of old) expect(ball(r).lent).toBe(0);
});
