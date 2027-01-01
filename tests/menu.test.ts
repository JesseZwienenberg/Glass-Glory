/** Choosing four players for a friendly: who stands where, who belongs with whom, and who is found by name. */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { PARTNER, RIVALS } from '../src/data/cast.ts';
import { PROFESSIONALS } from '../src/data/professionals.ts';
import { playPoint } from '../src/match/auto.ts';
import { YOU, friendly, type Four } from '../src/match/friendly.ts';
import { endingOf, stakesOf } from '../src/match/story.ts';
import { Session, newSave } from '../src/match/session.ts';
import type { Known } from '../src/players/known.ts';
import { readPeople } from '../src/players/list.ts';
import { Roster } from '../src/players/roster.ts';
import { Match } from '../src/sim/match.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
vi.mock('../src/view/director.ts', () => ({ Director: class {}, VIEWS: [] }));
vi.mock('../src/app/intro.ts', () => ({ introduce: () => {}, endIntro: () => {} }));
vi.mock('../src/audio/sound.ts', () => ({ setRackets: () => {} }));
vi.mock('../src/app/lab.ts', () => ({ lab: { clear: () => {} } }));
const { mine } = await import('../src/app/people.ts');
const { change, settings } = await import('../src/app/settings.ts');
const { matesOf, peopleIn, tabs, tabOf } = await import('../src/app/find.ts');
const { choose, fourNow, pick, placeOf, plannedFrom, putIn, seatsOf } = await import('../src/app/state.ts');

const START = structuredClone(pick.value);
const pro = (last: string): string => PROFESSIONALS.find((p) => p.last === last)!.id;
const [GALAN, CHINGOTTO, TAPIA, COELLO] = ['Galán', 'Chingotto', 'Tapia', 'Coello'].map(pro) as [string, string, string, string];
const [WIM, RUBEN] = RIVALS[0]!.players.map((p) => p.id) as [string, string];
/** People as they could come from the server. All of them are made up here. */
const own = (i: number, o: Partial<Known> = {}): Known => ({ id: `own-${i}`, group: 'own', first: 'Testa', last: 'Probeer', rating: 5, ...o });

beforeEach(() => {
  pick.value = structuredClone(START);
  mine.value = [];
  const { four: _, ...rest } = settings.value;
  settings.value = { ...rest, groups: { pros: true, own: true, random: true } };
});

describe('who somebody plays with', () => {
  test('is the partner of a professional', () => {
    expect(matesOf(GALAN)[0]!.id).toBe(CHINGOTTO);
    expect(matesOf(CHINGOTTO)[0]!.id).toBe(GALAN);
    for (const p of PROFESSIONALS) if (p.partner) expect(matesOf(p.id).map((m) => m.id), p.last).toContain(p.partner);
  });

  test('is whoever they have played the most matches with, whichever of the two says so', () => {
    const all = new Roster([own(1, { partner: 'own-2' }), own(2), own(3, { mates: [{ id: 'own-1', times: 31 }, { id: 'own-2', times: 4 }, { id: 'own-9', times: 50 }] })]);
    expect(all.matesOf('own-1')).toEqual([{ id: 'own-3', times: 31 }, { id: 'own-2', times: 0 }]);
    expect(all.matesOf('own-2').map((m) => m.id)).toEqual(['own-3', 'own-1']);
    expect(all.matesOf('own-9')).toEqual([]);
  });

  test('comes in with the list, without what makes no sense', () => {
    const mates = [{ id: 'own-2', times: 3 }, { id: 'own-3', times: 12 }, { id: 'own-1', times: 99 }, { id: 'own-2', times: 5 }, { id: 'pro-x', times: 4 }, { id: 'own-4' }, 7, { id: 'own-5', times: -2 }];
    expect(readPeople([{ id: 'own-1', first: 'Testa', rating: 5, mates }])[0]!.mates).toEqual([{ id: 'own-3', times: 12 }, { id: 'own-2', times: 5 }]);
  });

  test('knows the club as well', () => {
    expect(matesOf(YOU)[0]!.id).toBe(PARTNER.id);
    expect(matesOf(WIM)[0]!.id).toBe(RUBEN);
  });
});

describe('finding somebody', () => {
  test('goes by any part of the name, without accents', () => {
    expect(peopleIn('pros', { query: 'galan', level: 5 }).list).toEqual([GALAN]);
    expect(peopleIn('club', { query: 'WI', level: 5 }).list).toEqual([WIM]);
    expect(peopleIn('pros', { query: 'nobody at all', level: 5 })).toEqual({ list: [], all: 0 });
  });

  test('is quick in a very long list, and shows who starts with it first', () => {
    mine.value = Array.from({ length: 100_000 }, (_, i) => own(i, { first: i % 2 ? 'Probea' : 'Testa', last: 'Zonder', rating: (i % 900) / 100 }));
    peopleIn('own', { level: 5 });
    const from = performance.now();
    const { list, all } = peopleIn('own', { query: 'p', level: 5 });
    expect(performance.now() - from).toBeLessThan(400);
    expect(all).toBe(50_000);
    expect(list).toHaveLength(60);
    for (const id of list) expect(Number(id.slice(4)) % 2, id).toBe(1);
  });

  test('finds a last name of which only the letter is shown, after the first names that fit', () => {
    mine.value = [own(1, { first: 'Anna', last: 'Nepberg' }), own(2, { first: 'Nepomuk', last: 'Anders' }), own(3, { first: 'Hans', last: 'Kanep' })];
    expect(peopleIn('own', { query: 'nep', level: 5 }).list).toEqual(['own-2', 'own-1', 'own-3']);
    expect(peopleIn('own', { query: 'anna nep', level: 5 }).list).toEqual(['own-1']);
    // Only the letter can be seen, so that is what counts first.
    mine.value = [own(1, { first: 'Anna', last: 'Schijnman' }), own(2, { first: 'Anna', last: 'Nepberg', rating: 8 })];
    expect(peopleIn('own', { query: 'anna n', level: 5 }).list).toEqual(['own-2', 'own-1']);
  });

  test('puts men next to men, and people of a level next to that level', () => {
    const { list } = peopleIn('pros', { beside: GALAN, not: GALAN, level: 5 });
    expect(list).not.toContain(GALAN);
    expect(list.slice(0, 19).every((id) => !PROFESSIONALS.find((p) => p.id === id)!.woman)).toBe(true);
    mine.value = [own(1, { rating: 3 }), own(2, { rating: 7 }), own(3, { rating: 3.2 })];
    expect(peopleIn('own', { beside: 'own-1', not: 'own-1', level: 7 }).list).toEqual(['own-3', 'own-2']);
  });

  test('only shows groups that are on', () => {
    expect(tabs.value).toEqual(['pros', 'random', 'club']);
    change({ groups: { pros: false, own: true, random: true } });
    mine.value = [own(1)];
    expect(tabs.value).toEqual(['own', 'random', 'club']);
    expect(tabOf('own-1')).toBe('own');
  });
});

describe('the four', () => {
  test('are me and the club until somebody is chosen', () => {
    expect(fourNow()).toEqual([YOU, PARTNER.id, WIM, RUBEN]);
  });

  test('are remembered for the next time', () => {
    choose([GALAN, CHINGOTTO, TAPIA, COELLO]);
    pick.value = structuredClone(START);
    expect(fourNow()).toEqual([GALAN, CHINGOTTO, TAPIA, COELLO]);
  });

  test('swap places when somebody is chosen who is there already', () => {
    const four: Four = [GALAN, CHINGOTTO, TAPIA, COELLO];
    expect(putIn(four, 0, TAPIA)).toEqual({ four: [TAPIA, CHINGOTTO, GALAN, COELLO], place: 0 });
    // My own pair is the one in front.
    expect(putIn(four, 2, YOU)).toEqual({ four: [YOU, COELLO, GALAN, CHINGOTTO], place: 0 });
  });

  test('make place for somebody of the club when their group is switched off', () => {
    choose([GALAN, CHINGOTTO, WIM, COELLO]);
    change({ groups: { pros: false, own: true, random: true } });
    const four = fourNow();
    expect(new Set(four).size).toBe(4);
    expect(four[2]).toBe(WIM);
    for (const id of four) expect([GALAN, CHINGOTTO, COELLO]).not.toContain(id);
  });

  test('all stand on their own side', () => {
    choose([CHINGOTTO, GALAN, COELLO, TAPIA]);
    const { setup, me } = plannedFrom(-1, 4);
    expect(me).toBe(-1);
    expect(seatsOf(setup).map((p) => p.id)).toEqual([GALAN, CHINGOTTO, TAPIA, COELLO]);
    expect(setup.pairs.map((p) => p.chemistry)).toEqual([0.9, 0.9]);
  });

  test('give a side to whoever wants it most', () => {
    mine.value = [own(1, { side: 'left' }), own(2, { side: 'left', insists: 2 })];
    choose(['own-1', 'own-2', TAPIA, COELLO]);
    expect(seatsOf(plannedFrom(-1, 4).setup).map((p) => p.id).slice(0, 2)).toEqual(['own-2', 'own-1']);
  });

  test('can each be mine to play, and my pair always comes first', () => {
    choose([CHINGOTTO, GALAN, TAPIA, COELLO]);
    expect(placeOf(fourNow())).toBe(0);
    for (const id of [CHINGOTTO, GALAN, TAPIA, COELLO]) {
      pick.value = { ...pick.value, as: id };
      const { setup, me } = plannedFrom(placeOf(fourNow()), 4, 'lobFirst');
      expect(seatsOf(setup)[me]!.id).toBe(id);
      expect(me).toBeLessThan(2);
      expect(setup.pairs.map((p) => p.tactic)).toEqual(['lobFirst', 'balanced']);
      const s = new Session(newSave(setup, me));
      expect(s.watch().length, id).toBeGreaterThan(0);
    }
  });

  test('are the usual friendly when it is me against a pair of the club', () => {
    const { setup, me } = plannedFrom(0, 9, 'balanced', 5);
    expect(me).toBe(0);
    expect({ ...setup, format: undefined }).toEqual({ ...friendly(RIVALS[0]!, ['counterpuncher'], 'balanced', 9, 5), format: undefined });
  });

  test('play a whole match without me', () => {
    choose([GALAN, CHINGOTTO, TAPIA, COELLO]);
    const m = new Match(plannedFrom(-1, 11).setup);
    while (m.score.winner === null) playPoint(m);
    expect([0, 1]).toContain(m.score.winner);
  });
});

test('whoever watches four others hears no "you"', () => {
  choose([GALAN, CHINGOTTO, TAPIA, COELLO]);
  const names = { me: -1, names: ['Ada', 'Bea', 'Cas', 'Dee'] };
  const s = new Session(newSave(plannedFrom(-1, 5).setup, 0));
  for (let i = 0; i < 6; i++) for (const film of s.watch()) {
    const { shout, line } = endingOf(film, names);
    expect(`${shout} ${line}`).not.toMatch(/\byou|unlucky|too good/i);
  }
  const m = new Match(plannedFrom(-1, 5).setup);
  for (const why of ['matchPoint', 'setPoint', 'breakPoint'] as const) expect(stakesOf({ ...m.plan(), why }, m.score, 0, -1).title).not.toMatch(/against|you/i);
});

test('there is a portrait of everybody who comes with the game', async () => {
  const sheet = JSON.parse(await (await import('node:fs/promises')).readFile('src/ui/portraits/portraits.json', 'utf8')) as unknown;
  const there = new Set(Array.isArray(sheet) ? sheet : Object.values(sheet as object).flat());
  for (const tab of ['pros', 'random', 'club'] as const) for (const id of peopleIn(tab, { level: 5 }).list) if (id !== YOU) expect(there.has(id), id).toBe(true);
});
