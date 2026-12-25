import { beforeEach, describe, expect, test } from 'vitest';
import { newestVersion } from '../../src/app/migrate.ts';
import { drop, get, getEntry, put, putEntry, unsaved } from '../../src/app/store.ts';
import { bookResult, confirmLineUp, matchDayOf } from '../../src/career/day.ts';
import { spendWeek } from '../../src/career/training.ts';
import { botLineUp } from '../../src/career/bot.ts';
import { CAREER_VERSION } from '../../src/career/types.ts';
import { newSave } from '../../src/match/session.ts';
import { backup, contents, restore } from '../../src/save/backup.ts';
import { SLOTS, careerToFile, careersIn, keepCareer, openCareer, removeCareer, slotKey, viewSlots } from '../../src/save/careers.ts';
import { pack, renew, unpack, type Saves } from '../../src/save/file.ts';
import { start } from '../career/helpers.ts';
import { playMatch, setupFor } from '../helpers.ts';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const matchFile = (seed: number) => ({ title: 'Friday at the bar', save: copy(playMatch(seed).save), judgements: [] });
const open = (text: string | null): Saves => {
  const got = unpack(text!);
  if (!got.ok) throw new Error(got.problem);
  return got.saves;
};

// There is no IndexedDB here, so everything stays in the memory of the store.
beforeEach(async () => {
  for (const key of ['match', ...SLOTS.map(slotKey)]) await drop(key);
});

describe('the store', () => {
  test('what you get is a copy, and the last write wins', async () => {
    const data = { a: 1 };
    const first = put('match', data);
    data.a = 2;
    expect(await get('match')).toEqual({ a: 1 });
    await Promise.all([first, put('match', data)]);
    expect(await get('match')).toEqual({ a: 2 });
  });

  test('says so when the browser refuses to save', async () => {
    await put('match', {});
    expect(unsaved.value).toBe(true);
  });
});

describe('three careers', () => {
  test('the version of a career is the version of its save', () => {
    expect(newestVersion(slotKey(1))).toBe(CAREER_VERSION);
    expect(start().version).toBe(CAREER_VERSION);
  });

  test('live next to each other', async () => {
    await keepCareer(1, start(1));
    await keepCareer(3, spendWeek(start(3), { kind: 'rest' }).career);
    const views = await viewSlots();
    expect(views.map((v) => v.state)).toEqual(['ready', 'empty', 'ready']);
    expect(views[0]).toMatchObject({ card: { name: 'Robin', division: '8B', year: 1, season: 'winter' } });
    expect((await openCareer(3))!.phase).toBe('matchDay');
    await removeCareer(1);
    expect(await openCareer(1)).toBeNull();
    expect(await openCareer(3)).not.toBeNull();
  });

  test('a match day with a running match survives', async () => {
    let c = spendWeek(start(2), { kind: 'rest' }).career;
    const day = matchDayOf(c);
    const lineUp = botLineUp(day);
    c = confirmLineUp(c, lineUp);
    c = { ...c, day: { ...c.day!, live: newSave(setupFor(2), 0) } };
    await keepCareer(2, c);
    const back = (await openCareer(2))!;
    expect(back).toEqual(copy(c));
    expect(() => bookResult(back, { match: 0, ours: [lineUp[0].left, lineUp[0].right], theirs: [day.theirLineUp[0].left, day.theirLineUp[0].right], won: true, sets: [[6, 1], [6, 1]] })).not.toThrow();
  });

  test('a running match that cannot be opened does not take the career with it', async () => {
    const live = copy(newSave(setupFor(2), 0));
    const broken = { ...live, state: { ...live.state, fatigue: null, known: null } } as unknown as typeof live;
    const c = spendWeek(start(2), { kind: 'rest' }).career;
    const everywhere = {
      ...c,
      day: { ...c.day!, live: broken },
      tournament: { live: broken } as unknown as NonNullable<typeof c.tournament>,
      story: { ...c.story, showdown: { live: broken } as unknown as NonNullable<typeof c.story.showdown> },
    };
    await putEntry(slotKey(1), { version: CAREER_VERSION, at: 1, data: everywhere });
    await putEntry(slotKey(2), { version: CAREER_VERSION, at: 1, data: { ...c, day: { ...c.day!, live } } });
    expect((await viewSlots()).slice(0, 2)).toMatchObject([{ state: 'ready', restarted: true }, { state: 'ready', restarted: false }]);
    const back = (await openCareer(1))!;
    expect([back.day!.live, back.tournament!.live, back.story.showdown!.live]).toEqual([null, null, null]);
    expect(back.clubs).toEqual(copy(c.clubs));
  });

  test('only the point that was being played starts again when that is enough', () => {
    const save = copy(playMatch(4).save);
    const log = save.keys[0]!;
    const hurt = { ...save, state: log.before, open: { ...log, plan: null, steps: [], winner: null } } as unknown as typeof save;
    const now = renew('match', { version: 1, at: 1, data: { title: 'x', save: hurt, judgements: [] } });
    expect(now).toMatchObject({ data: { save: { open: null, keys: save.keys } } });
  });

  test('holes in the point that was being played cannot make the game hang', () => {
    const save = copy(playMatch(4).save);
    const log = save.keys.find((k) => k.steps.length > 1)!;
    const step = log.steps[0]!;
    for (const choice of [null, 'x', {}, { ...step.choice, tx: null }, { ...step.choice, px: 1, py: null }, { ...step.choice, power: null }]) {
      const open = { ...log, winner: null, steps: [{ ...step, choice }] };
      const now = renew('match', { version: 1, at: 1, data: { title: 'x', save: { ...save, state: log.before, open }, judgements: [] } });
      expect(now).toMatchObject({ data: { save: { keys: save.keys } } });
    }
  });

  test('a career this version cannot open is shown as such, and can still be put in a file', async () => {
    await putEntry(slotKey(1), { version: CAREER_VERSION + 1, at: 1, data: start() });
    await putEntry(slotKey(2), { version: CAREER_VERSION, at: 1, data: { half: 'a career' } });
    expect((await viewSlots()).map((v) => v.state)).toEqual(['newer', 'damaged', 'empty']);
    expect(await openCareer(1)).toBeNull();
    expect(await careerToFile(2)).toContain('half');
    expect(await getEntry(slotKey(2))).not.toBeNull();
  });
});

describe('a file', () => {
  test('brings everything to another phone', async () => {
    const match = matchFile(4);
    await put('match', match);
    await keepCareer(2, start(2));
    const text = await backup();
    await drop('match');
    await drop(slotKey(2));
    expect(await backup()).toBeNull();

    const saves = open(text);
    expect(contents(saves)).toHaveLength(2);
    expect(contents(saves)[0]).toMatch(/^Friday at the bar, \d/);
    expect(contents(saves)[1]).toMatch(/^Robin at .+, year 1, rating 8\.40$/);
    await keepCareer(1, start(1));
    await restore(saves);
    expect(await get('match')).toEqual(match);
    expect(await openCareer(2)).toEqual(copy(start(2)));
    // What is not in the file is not touched.
    expect(await openCareer(1)).toEqual(copy(start(1)));
  });

  test('with one career can go into any slot', async () => {
    await keepCareer(3, start(3));
    const [found, ...more] = careersIn(open(await careerToFile(3)));
    expect(more).toHaveLength(0);
    await keepCareer(1, found!.career);
    expect(await openCareer(1)).toEqual(await openCareer(3));
  });

  test('that is not right changes nothing and says what is wrong', async () => {
    await put('match', matchFile(4));
    const text = (await backup())!;
    const problem = (t: string): string => {
      const got = unpack(t);
      return got.ok ? 'fine' : got.problem;
    };
    expect(problem(text)).toBe('fine');
    expect(problem('')).toBe('notOurs');
    expect(problem('holiday photo')).toBe('notOurs');
    expect(problem('[1,2]')).toBe('notOurs');
    expect(problem('{"game":"another"}')).toBe('notOurs');
    expect(problem(text.slice(0, text.length / 2))).toBe('damaged');
    expect(problem(pack({}))).toBe('damaged');
    const entry = open(text).match!;
    expect(problem(pack({ match: { ...entry, version: entry.version + 1 } }))).toBe('newer');
    expect(problem(pack({ tournament: entry }))).toBe('newer');
    expect(problem(pack({ match: { ...entry, data: { title: 'x', save: {}, judgements: [] } } }))).toBe('damaged');
    expect(problem(pack({ match: { ...entry, version: 0 } }))).toBe('damaged');
    expect(problem(pack({ 'career-1': entry }))).toBe('damaged');
    // One bad save spoils the file, also next to a good one.
    expect(problem(pack({ match: entry, 'career-1': { ...entry, data: null } }))).toBe('damaged');
  });

  test('leaves out a broken match when there are careers to save', async () => {
    await putEntry('match', { version: 1, at: 1, data: { title: 'x' } });
    expect(await backup()).toContain('"match"');
    await keepCareer(1, start(1));
    expect(Object.keys(open(await backup()))).toEqual(['career-1']);
  });

  test('can hold a match at any moment', () => {
    const save = newSave(setupFor(9), 0);
    expect(contents(open(pack({ match: { version: 1, at: 1, data: { title: 'New', save, judgements: [] } } })))).toEqual(['New, 0-0']);
  });
});
