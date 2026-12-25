/** What the career screens stand on: making a line-up by hand, and keeping a match inside a career. */
import { describe, expect, it } from 'vitest';
import { decide } from '../../src/sim/policy.ts';
import { newChoice } from '../../src/sim/rally.ts';
import { confirmLineUp, matchDayOf } from '../../src/career/day.ts';
import { exchanged, firstDraft, swapped, withPlan } from '../../src/career/lineup.ts';
import { newCareer } from '../../src/career/create.ts';
import { spendWeek } from '../../src/career/training.ts';
import { ME, type Career } from '../../src/career/types.ts';
import { LOOKS, bodyFrom } from '../../src/data/looks.ts';
import { Session, newSave } from '../../src/match/session.ts';
import { mySeat, prepareMatch } from '../../src/team/day.ts';
import { benchOf, idsOf, problemsWith } from '../../src/team/lineup.ts';

const start = (seed: number): Career => spendWeek(newCareer(seed, { name: 'Robin', side: 'left', style: 'lobber' }), { kind: 'scout' }).career;

describe('a line-up by hand', () => {
  const c = start(5);
  const day = matchDayOf(c);
  const l = firstDraft(day);

  it('can be played from the start, also when somebody of last time is away', () => {
    for (let seed = 1; seed < 30; seed++) {
      const d = matchDayOf(start(seed));
      const first = firstDraft(d);
      expect(problemsWith(d, first)).toEqual([]);
      const mate = idsOf(first).find((id) => id !== ME)!;
      if (d.us.members.length - d.absent.length < 7) continue;
      const without = { ...d, absent: [...d.absent, mate] };
      const next = firstDraft(without, first);
      expect(problemsWith(without, next)).toEqual([]);
      // Everybody else keeps their place.
      expect(idsOf(next).filter((id, i) => id !== idsOf(first)[i])).toHaveLength(1);
    }
  });

  it('swaps two people, and never puts you on the bench', () => {
    const [a, b] = idsOf(l);
    expect(idsOf(swapped(swapped(l, a!, b!), a!, b!))).toEqual(idsOf(l));
    const spare = benchOf(day, l)[0];
    if (spare) {
      expect(swapped(l, ME, spare.player.id)).toBe(l);
      const other = idsOf(l).find((id) => id !== ME)!;
      expect(idsOf(swapped(l, other, spare.player.id))).toContain(spare.player.id);
    }
    expect(problemsWith(day, exchanged(swapped(l, a!, b!), 0, 2))).toEqual([]);
  });

  it('has a target only for the plan that needs one', () => {
    const aimed = withPlan(l, 1, { tactic: 'targetOne' });
    expect(aimed[1].target).toBe(0);
    expect(problemsWith(day, aimed)).toEqual([]);
    expect(withPlan(aimed, 1, { tactic: 'lobFirst' })[1]).not.toHaveProperty('target');
    // Other opponents next week.
    expect(firstDraft(day, aimed)[1].tactic).toBe('balanced');
  });
});

describe('my own match in a career', () => {
  it('starts with what scouting found out, and goes on after it was put away', () => {
    const c = start(5);
    const day = matchDayOf(c);
    const lineUp = firstDraft(day);
    const { match, seat } = mySeat(day, confirmLineUp(c, lineUp).day!.lineUp!);
    const { setup, state } = prepareMatch(day, lineUp, match);
    const save = newSave(setup, seat, state);
    expect(save.state.known).toEqual(state.known);
    expect(Math.max(...save.state.known[0])).toBeGreaterThan(0.3);
    const s = new Session(save);
    s.skip();
    s.begin();
    // Playing teaches more, and never makes us forget.
    save.open!.before.known[0].forEach((k, i) => expect(k).toBeGreaterThanOrEqual(state.known[0][i]!));
    if (s.moment().kind === 'shot') s.play(decide(s.rally!, newChoice()), null);
    const later = new Session(JSON.parse(JSON.stringify(save)));
    expect(later.moment()).toEqual(s.moment());
    expect(later.score).toEqual(s.score);
  });
});

describe('how you look', () => {
  it('follows from the ids, and forgives what no longer exists', () => {
    for (const p of LOOKS) expect(new Set(p.options.map((o) => o.id)).size).toBe(p.options.length);
    expect(bodyFrom({ hair: 'bun', build: 'gone' })).toEqual({ hair: 'bun' });
    expect(bodyFrom({ extra: 'cap' }).headband).toBeUndefined();
  });
});
