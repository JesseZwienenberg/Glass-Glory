/** Golden point, star point or deuce, and a third set or a super tiebreak: what the rest of the game makes of them. */
import { describe, expect, test, vi } from 'vitest';
import { chances } from '../src/app/odds.ts';
import { botLineUp } from '../src/career/bot.ts';
import { confirmLineUp, matchDayOf } from '../src/career/day.ts';
import { tieResult } from '../src/career/league.ts';
import { spendWeek } from '../src/career/training.ts';
import type { Career } from '../src/career/types.ts';
import { RIVALS } from '../src/data/cast.ts';
import { DEUCES, THIRDS } from '../src/data/scoring.ts';
import { callFor } from '../src/match/call.ts';
import { friendly } from '../src/match/friendly.ts';
import { Session, newSave, type SessionSave } from '../src/match/session.ts';
import { stakesOf, whenOf } from '../src/match/story.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { ratingChange } from '../src/sim/rating.ts';
import { USUAL_FORMAT, addPoint, advantageOf, currentServer, deciderOf, newScore, wasSuper, type Format, type Score } from '../src/sim/score.ts';
import { greetingOf, termsWith } from '../src/story/rivals.ts';
import { headlineText } from '../src/team/content/stories.ts';
import { mySeat, prepareMatch } from '../src/team/day.ts';
import { Estimator } from '../src/team/estimate.ts';
import type { DayResult } from '../src/team/types.ts';
import { BenchMatch } from '../src/team/watch.ts';
import { start } from './career/helpers.ts';
import { setupFor, stepOn } from './helpers.ts';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
});

const FREE: Format = { deuce: 'advantage', third: 'set' };
const SHORT: Format = { deuce: 'golden', third: 'super' };
const after = (points: string, format: Format = USUAL_FORMAT): Score =>
  [...points].reduce((s, p) => addPoint(s, p === 'a' ? 0 : 1), newScore([0, 2, 1, 3], format));
const DEUCE = 'aaabbb';
const SET_ALL = 'a'.repeat(24) + 'b'.repeat(24);

describe('the words', () => {
  test('the umpire calls deuce, advantage and the star point', () => {
    expect(callFor(after(DEUCE))).toBe('Deuce.');
    expect(callFor(after(`${DEUCE}a`))).toBe('Advantage server.');
    expect(callFor(after(`${DEUCE}b`))).toBe('Advantage receivers.');
    expect(callFor(after(`${DEUCE}ab`))).toBe('Deuce.');
    expect(callFor(after(`${DEUCE}abba`))).toBe('Star point.');
    expect(callFor(after(`${DEUCE}ababab`, FREE))).toBe('Deuce.');
    expect(callFor(after(DEUCE, SHORT))).toBe('Golden point.');
    expect(callFor(after(SET_ALL))).toBe('Game and set. One set all. Third set.');
    expect(callFor(after(SET_ALL, SHORT))).toBe('Game and set. One set all. Super tiebreak.');
  });

  const stakes = (s: Score, me = 0): { title: string; swing: string } => {
    const m = new Match({ ...friendly(RIVALS[0]!, [], 'balanced', 2), format: s.format! });
    m.score = s;
    return stakesOf({ ...m.plan(), leverage: 0.1 }, s, currentServer(s), me);
  };

  test('before a point it says what it is about', () => {
    expect(stakes(after(DEUCE)).title).toBe('Deuce on your serve');
    expect(stakes(after(`${DEUCE}ab`), 2).title).toBe('Second deuce on their serve');
    expect(stakes(after(`${DEUCE}abab`, FREE)).title).toBe('Deuce again on your serve');
    expect(stakes(after(`${DEUCE}a`)).title).toBe('Game point');
    expect(stakes(after(`${DEUCE}b`)).title).toBe('Break point against you');
    expect(stakes(after(`${DEUCE}abab`))).toEqual({ title: 'Star point', swing: 'Break point against you, swings the match by 10%' });
    expect(stakes(after(`${DEUCE}abab`), 2)).toEqual({ title: 'Star point', swing: 'Break point, swings the match by 10%' });
    expect(stakes(after(DEUCE, SHORT)).title).toBe('Golden point');
    // A set point keeps its name.
    expect(stakes(after('a'.repeat(20) + DEUCE + 'abab'))).toEqual({ title: 'Set point', swing: 'Star point, swings the match by 10%' });
  });

  test('a match point needs the advantage, and at a star point it goes both ways', () => {
    // 6-0, 0-6 and 5-5 in the third set.
    const late = SET_ALL + 'aaaabbbb'.repeat(5);
    expect(stakes(after(`${late}${'aaaa'}${DEUCE}`)).title).toMatch(/^Deuce/);
    expect(stakes(after(`${late}aaaa${DEUCE}a`)).title).toBe('Match point');
    expect(stakes(after(`${late}aaaa${DEUCE}b`)).title).not.toMatch(/Match/);
    expect(stakes(after(`${late}aaaa${DEUCE}abab`))).toEqual({ title: 'Match point', swing: 'Star point, swings the match by 10%' });
    // And at 6-6 in the tiebreak of the third set.
    expect(stakes(after(`${late}aaaabbbb${'ab'.repeat(3)}aaa`)).title).toBe('Match point');
  });

  test('looking back knows the third set', () => {
    const s = after(`${SET_ALL}aaaab`);
    const plan: PointPlan = { number: 0, key: true, leverage: 0.1, why: 'swing' };
    expect(whenOf(plan, s, currentServer(s), 0)).toMatch(/, 1-0 in the third set$/);
  });

  test('a story about a third set says nothing about a tiebreak', () => {
    expect(headlineText(true, [[6, 4], [3, 6], [6, 2]], 1)).toBe('Won in the third set');
    expect(headlineText(false, [[4, 6], [6, 3], [6, 7]], 1)).toBe('One game short');
    expect(headlineText(true, [[6, 4], [3, 6], [10, 5]], 1)).toBe('Won in the super tiebreak');
    expect(headlineText(false, [[4, 6], [6, 3], [8, 10]], 1)).toBe('Two points short');
  });

  test('the settings explain every choice', () => {
    for (const x of [...Object.values(DEUCES), ...Object.values(THIRDS)]) expect(x.line.length).toBeGreaterThan(20);
    expect(DEUCES[USUAL_FORMAT.deuce].name).toBe('Star point');
    expect(THIRDS[USUAL_FORMAT.third].name).toBe('Third set');
  });
});

describe('what it counts for', () => {
  test('all games of a third set count for the rating and the table, a super tiebreak is one', () => {
    expect(ratingChange([5, 5], [5, 5], [[6, 4], [4, 6], [6, 1]]).margin).toBe(5);
    expect(ratingChange([5, 5], [5, 5], [[6, 4], [4, 6], [10, 1]]).margin).toBe(1);
    const match = (sets: [number, number][]): DayResult['matches'][number] => ({ match: 0, ours: ['a', 'b'], theirs: ['c', 'd'], won: true, sets });
    const day = { points: { us: 3, them: 1 }, matchesWon: 2, matches: [match([[6, 4], [4, 6], [6, 1]]), match([[6, 4], [4, 6], [10, 1]]), match([[6, 0], [6, 0]])] } as unknown as DayResult;
    expect(tieResult(day)).toMatchObject({ sets: [6, 2], games: [39, 21] });
  });

  test('the chance before the match is that of this scoring', () => {
    const t = { won: 5300, played: 10000, matchesWon: 60 };
    const middle = (f: Format): number => { const { low, high } = chances(0.5, t, 80, f); return low + high; };
    expect(middle(FREE)).toBeGreaterThan(middle(SHORT));
  });
});

test('a match played by hand goes on where it was, also halfway a third set', () => {
  const seen = new Set<string>();
  let longest = 0;
  // Not every four matches have a key point at advantage in them.
  for (let seed = 21; seed <= 24 || (seen.size < 3 && seed <= 36); seed++) {
    let s = new Session(newSave({ ...setupFor(seed), format: USUAL_FORMAT }, 0));
    for (;;) {
      s.skip();
      if (s.over) break;
      s.begin();
      if (deciderOf(s.score)) seen.add('star');
      if (advantageOf(s.score) !== null) seen.add('advantage');
      if (s.score.sets.length === 2) seen.add('third');
      stepOn(s);
      // The game is closed and opened again in the middle of the point.
      s = new Session(JSON.parse(JSON.stringify(s.save)) as SessionSave);
      expect(s.score.format).toEqual(USUAL_FORMAT);
      while (stepOn(s));
      s.finish();
    }
    longest = Math.max(longest, s.save.keys.length);
    expect(s.score.sets.every((x) => !wasSuper(x))).toBe(true);
    expect(Math.max(...[0, 1].map((t) => s.score.sets.filter((x) => x[t]! > x[1 - t]!).length))).toBe(2);
  }
  expect([...seen].sort()).toEqual(['advantage', 'star', 'third']);
  expect(longest).toBeLessThanOrEqual(36);
});

describe('in a career', () => {
  const week: Career = { ...spendWeek(start(), { kind: 'rest' }).career, format: USUAL_FORMAT };
  const lineUp = botLineUp(matchDayOf(week));

  test('the next match day is scored as the settings say, and nothing changes once the line-up is in', () => {
    expect(matchDayOf(week).format).toEqual(USUAL_FORMAT);
    expect(matchDayOf({ ...week, format: SHORT }).format).toEqual(SHORT);
    const c = { ...confirmLineUp(week, lineUp), format: SHORT };
    expect(matchDayOf(c).format).toEqual(USUAL_FORMAT);
    const { setup, state } = prepareMatch(matchDayOf(c), lineUp, mySeat(matchDayOf(c), lineUp).match);
    expect(setup.format).toEqual(USUAL_FORMAT);
    expect(state.score.format).toEqual(USUAL_FORMAT);
  });

  test('a match day from before there was a choice stays as it was', () => {
    const { format: _, ...old } = week;
    const c: Career = { ...confirmLineUp(old, lineUp), format: USUAL_FORMAT };
    expect(matchDayOf(c).format).toBeUndefined();
  });

  test('the estimate plays by it too', () => {
    const day = matchDayOf(week);
    const e = new Estimator(day, lineUp, 0);
    const short = new Estimator({ ...day, format: SHORT }, lineUp, 0);
    // The same idea of who is better, and a longer match to show it in.
    expect(Math.abs(e.chance - 0.5)).toBeGreaterThan(Math.abs(short.chance - 0.5));
  });

  test('the bench is asked once more when a third set starts', () => {
    const seen: string[] = [];
    for (let seed = 1; seed <= 6 && !seen.includes('third'); seed++) {
      const day = { ...matchDayOf(week), seed };
      for (const i of [0, 1, 2]) {
        const b = new BenchMatch(prepareMatch(day, lineUp, i));
        for (let m = b.play(); m; m = b.play()) {
          seen.push(m.why);
          if (m.why === 'third') expect(m.score.sets).toHaveLength(2);
          b.answer(null);
        }
      }
    }
    expect(seen).toContain('third');
    expect(seen).not.toContain('closing');
  });

  test('rivals remember which one it was', () => {
    const person = { id: 'rival-merel', name: 'Merel Drost', rating: 8.3 };
    const c = (third: [number, number]): Career => ({ ...week, matches: [{ week: 0, kind: 'league', partner: { ...person, id: 'x' }, opponents: [person, { ...person, id: 'y' }], won: false, sets: [[6, 3], [3, 6], third], rating: 8.4, change: 0 }] });
    expect(termsWith(c([8, 10]), 'rival-merel')).toBe('close');
    expect(termsWith(c([4, 6]), 'rival-merel')).toBe('third');
    expect(greetingOf(c([4, 6]), 'rival-merel')).toMatch(/set/);
  });
});

test('whoever has settings from before gets a star point and a third set', async () => {
  vi.doMock('../src/app/store.ts', () => ({ get: async () => ({ sound: false }), put: async () => 'kept' }));
  vi.resetModules();
  const { loadSettings, settings } = await import('../src/app/settings.ts');
  await loadSettings();
  expect(settings.value).toMatchObject({ sound: false, scoring: { deuce: 'star', third: 'set' } });
});
