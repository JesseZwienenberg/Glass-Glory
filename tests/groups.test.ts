import { describe, expect, test, vi } from 'vitest';
import { newCareer } from '../src/career/create.ts';
import { callNames } from '../src/career/people.ts';
import { ME } from '../src/career/types.ts';
import { PARTNER, RIVALS, bodyOf } from '../src/data/cast.ts';
import { PROFESSIONALS } from '../src/data/professionals.ts';
import { statsOf } from '../src/data/stats.ts';
import { FRIENDLY_LEVELS, friendly } from '../src/match/friendly.ts';
import { tryOut } from '../src/match/tryout.ts';
import { CROWD } from '../src/players/crowd.ts';
import { calledOf, hasWholeName, letterOf, nameIn, personFrom, type Known } from '../src/players/known.ts';
import { readPeople } from '../src/players/list.ts';
import { newcomers } from '../src/players/people.ts';
import { Roster, pairId, pairOf, pairsAt, playerOf, seated } from '../src/players/roster.ts';
import { trueLevel } from '../src/team/squad.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { callThem, mine, rivalsBy, shownIn, titleToKeep } = await import('../src/app/people.ts');
const { settings } = await import('../src/app/settings.ts');

/** People as they could come from the server. All of them are made up here. */
const FIRSTS = ['Testa', 'Testo', 'Probea', 'Probeo', 'Voorbeelda', 'Voorbeeldo'];
const list = (n: number, from = 0, to = 9): Known[] =>
  Array.from({ length: n }, (_, i): Known => ({ id: `own-${i}`, group: 'own', first: `${FIRSTS[i % 6]}${i}`, last: 'van der Probeer', woman: i % 2 === 0, rating: Math.round((from + ((to - from) * i) / (n - 1)) * 100) / 100 }));
const spread = (k: Known): number => {
  const all = Object.values(statsOf(personFrom(k)));
  const mean = all.reduce((s, v) => s + v, 0) / all.length;
  return Math.sqrt(all.reduce((s, v) => s + (v - mean) ** 2, 0) / all.length);
};
const mean = (k: Known): number => Object.values(statsOf(personFrom(k))).reduce((s, v) => s + v, 0) / 29;

describe('the random players', () => {
  test('are sixty people with a name of their own, six of every level', () => {
    expect(CROWD).toHaveLength(60);
    expect(new Set(CROWD.map((k) => k.id)).size).toBe(60);
    expect(new Set(CROWD.map((k) => k.first)).size).toBe(60);
    expect(CROWD.filter((k) => k.woman)).toHaveLength(30);
    for (const k of CROWD) expect(k.rating >= 0 && k.rating <= 9 && k.last.length > 1, k.id).toBe(true);
    for (let level = 0; level <= 9; level++) expect(CROWD.filter((k) => Math.abs(k.rating - level) <= 0.5).length, `${level}`).toBeGreaterThanOrEqual(6);
  });
});

describe('somebody who is not described', () => {
  test('always plays the same way, and not like somebody else', () => {
    const [a, b] = list(2, 5, 5.1) as [Known, Known];
    expect(personFrom(a)).toEqual(personFrom({ ...a }));
    expect(statsOf(personFrom(a))).not.toEqual(statsOf(personFrom({ ...b, rating: a.rating })));
  });

  test('is balanced, but not all the same', () => {
    const spreads = list(200, 3, 7).map(spread);
    expect(Math.max(...spreads)).toBeLessThan(16);
    expect(Math.min(...spreads)).toBeGreaterThan(2.5);
    expect(spreads.reduce((s, v) => s + v, 0) / 200).toBeLessThan(10);
  });

  test('is as good as the rating says', () => {
    for (const k of list(60)) expect(Math.abs(trueLevel(personFrom(k)) - k.rating), k.id).toBeLessThan(0.4);
    for (let r = 0; r < 9; r++) {
      const at = (rating: number): number => list(30, rating, rating + 0.01).reduce((s, k) => s + mean(k), 0) / 30;
      expect(at(r)).toBeGreaterThan(at(r + 1) + 3);
    }
  });
});

describe('what is said about somebody', () => {
  const who: Known = { id: 'own-x', group: 'own', first: 'Testa', last: 'Probeer', rating: 5, traits: ['smasher', 'glassShy'], stats: { lob: 85, backhand: 15 }, leftHanded: true, side: 'right' };

  test('is what they are, and the rest makes room for it', () => {
    const p = personFrom(who);
    expect(p).toMatchObject({ traits: ['smasher', 'glassShy'], leftHanded: true, side: 'right', rating: 5 });
    const s = statsOf(p);
    expect(Math.abs(s.lob - 85)).toBeLessThanOrEqual(2);
    expect(Math.abs(s.backhand - 15)).toBeLessThanOrEqual(2);
    expect(s.smash).toBeGreaterThan(s.offGlass + 20);
    expect(Math.abs(mean(who) - mean({ id: 'own-x', group: 'own', first: 'Testa', last: 'Probeer', rating: 5 }))).toBeLessThan(6);
  });

  test('can also be how good they really are, next to the rating that everybody sees', () => {
    const p = personFrom({ ...who, traits: [], stats: {}, level: 3 });
    expect([p.rating, p.level]).toEqual([5, 3]);
    expect(Math.abs(trueLevel(p) - 3)).toBeLessThan(0.4);
    expect(personFrom(who).level).toBeUndefined();
  });

  test('and what they look like', () => {
    const drawn = bodyOf('own-x', 'Testa P.');
    expect(bodyOf('own-x', 'Testa P.', { headband: '#ff0000' })).toEqual({ ...drawn, headband: '#ff0000' });
    expect(bodyOf('own-x', 'Testa P.', { woman: true })).toMatchObject({ woman: true, face: expect.stringMatching(/^w/) });
    expect(bodyOf('own-x', 'Testa P.', { woman: false })).toMatchObject({ woman: false, face: expect.stringMatching(/^m/) });
    expect(bodyOf('own-x', 'Testa P.', { face: 'm06' })).toMatchObject({ woman: false, face: 'm06', hair: 'bald' });
  });
});

describe('names', () => {
  test('of people I know are a first name and one letter, unless they may be whole', () => {
    expect(['Probeer', 'van der Probeer', "van 't Hof", 'de Bie', 'P.', 'öztest', 'Proef-Test', 'van', ''].map(letterOf)).toEqual(['P.', 'P.', 'H.', 'B.', 'P.', 'Ö.', 'P.', 'V.', '']);
    const k = list(2)[0]!;
    expect(nameIn(k)).toBe('Testa0 P.');
    expect(nameIn(k, true)).toBe('Testa0 van der Probeer');
    expect(personFrom(k).name).toBe('Testa0 P.');
    expect([hasWholeName(k), hasWholeName({ ...k, last: 'P.' }), hasWholeName({ ...k, last: '' })]).toEqual([true, false, false]);
  });

  test('on court are the last one for a professional, the letter for people I know, and otherwise the first', () => {
    const base = { id: 'x', first: 'Testa', last: 'Probeer', rating: 3 };
    expect(calledOf({ ...base, group: 'pros' })).toBe('Probeer');
    expect(calledOf({ ...base, group: 'own' })).toBe('Testa P.');
    expect(calledOf({ ...base, group: 'random' })).toBeUndefined();
    expect(callNames([{ id: 'a', name: 'Testa Probeer', called: 'Probeer' }, { id: 'b', name: 'Testo Test' }])).toEqual({ a: 'Probeer', b: 'Testo' });
    // Two who would be called the same get apart.
    const two = callNames([{ id: 'a', name: 'Testa Probeer', called: 'Probeer' }, { id: 'b', name: 'Testo Probeer', called: 'Probeer' }]);
    expect(two.a).not.toBe(two.b);
  });
});

describe('friendlies against people of the groups', () => {
  const all = new Roster([...CROWD, ...list(300)]);

  test('there are pairs at every level, without anybody twice, and everybody near it', () => {
    for (const { level } of FRIENDLY_LEVELS) {
      const pairs = pairsAt(all, true, level, 1).filter((id) => !RIVALS.some((r) => r.id === id));
      expect(pairs).toHaveLength(pairsAt(new Roster(CROWD), true, level, 1).length - RIVALS.length + 6);
      const people = pairs.flatMap((id) => pairOf(id, all)!.players);
      expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
      for (const p of people) expect(Math.abs(p.known!.rating - level)).toBeLessThanOrEqual(0.5);
    }
  });

  test('the regulars of the club fill up a level that has too few, and random players only come when they are on', () => {
    const few = pairsAt(new Roster(list(3, 4.9, 5.1)), false, 5, 1);
    expect(few).toHaveLength(RIVALS.length + 1);
    expect(few.some((id) => id.startsWith('rnd-'))).toBe(false);
    expect(pairsAt(new Roster([]), false, 2, 1)).toEqual(RIVALS.map((r) => r.id));
    const many = pairsAt(new Roster(list(300)), false, 5, 1);
    expect(many.every((id) => id.startsWith('own-'))).toBe(true);
  });

  test('two who belong together play together, the left one first', () => {
    const [a, b, ...others] = list(9, 5, 5.2) as [Known, Known, ...Known[]];
    const roster = new Roster([{ ...a, partner: b.id, side: 'right' }, { ...b, partner: a.id, side: 'left' }, ...others]);
    const id = pairsAt(roster, false, 5, 1)[0]!;
    expect(id).toBe(`${b.id}+${a.id}`);
    expect(pairOf(id, roster)).toMatchObject({ title: 'Testo1 P. & Testa0 P.', chemistry: 0.9 });
    expect(pairOf(id, roster, true)!.title).toBe('Testo1 van der Probeer & Testa0 van der Probeer');
  });

  test('they play at their own level, the regulars at the one that was chosen', () => {
    const k = CROWD.find((x) => x.rating > 4)!;
    const rivals = pairOf(pairId(k.id, 'wim-blom'), all)!;
    const mate = CROWD.at(-1)!;
    const players = friendly(rivals, [], 'balanced', 1, 2, {}, pairOf(`${mate.id}+wim-blom`, all)!.players[0]).pairs.flatMap((p) => p.players);
    expect(players.map((p) => p.rating)).toEqual([2, mate.rating, k.rating, 2]);
    expect(players[1]).toEqual(playerOf(mate));
    expect(pairOf('own-gone+wim-blom', all)).toBeNull();
    expect(pairId(RIVALS[0]!.players[0].id, RIVALS[0]!.players[1].id)).toBe(RIVALS[0]!.id);
    expect(PARTNER.known).toBeUndefined();
  });

  test('the random ones are an even match at level 0 as well', () => {
    const top = new Roster(CROWD.slice(0, 40).map((k) => ({ ...k, rating: 0 })));
    let [won, played] = [0, 0];
    for (let i = 0; i < 4; i++) {
      const t = tryOut(friendly(pairOf(`${CROWD[i * 5]!.id}+${CROWD[i * 5 + 21]!.id}`, top)!, [], 'balanced', i, 0), 0, 8);
      won += t.won;
      played += t.played;
    }
    expect(won / played).toBeGreaterThan(0.465);
    expect(won / played).toBeLessThan(0.535);
  });

  test('a level 9 is a game too, and a level 8 is better at it', () => {
    for (const r of RIVALS) {
      const { won, played } = tryOut(friendly(r, [], 'balanced', 5, 9), 0, 12);
      expect(won / played, r.id).toBeGreaterThan(0.42);
      expect(won / played, r.id).toBeLessThan(0.58);
    }
    const pair = (from: number, rating: number) => ({ players: [0, 1].map((i) => personFrom({ ...CROWD[from + i]!, rating, side: i ? 'right' : 'left' })) as [ReturnType<typeof personFrom>, ReturnType<typeof personFrom>], chemistry: 0.5, tactic: 'balanced' as const });
    const { won, played } = tryOut({ seed: 3, pairs: [pair(0, 8), pair(2, 9)], serveOrder: [0, 2, 1, 3] }, 0, 20);
    expect(won / played).toBeGreaterThan(0.51);
  });

  test('whoever takes the place of somebody else stands on their own side', () => {
    const [left, right] = (['left', 'right'] as const).map((side) => ({ id: `own-${side}`, side }));
    expect([seated(left!, right!), seated(right!, left!)]).toEqual(['own-left+own-right', 'own-left+own-right']);
    expect(seated({ id: 'a', side: 'right' }, { id: 'b', side: 'right' })).toBe('a+b');
  });

  test('say how good they are', () => {
    const two = [8.9, 8].map((rating, i): Known => ({ id: `own-${i}`, group: 'own', first: `Testa${i}`, last: '', rating }));
    expect(pairOf('own-0+own-1', new Roster(two))!.line).toBe('Testa0 is an 8.9, Testa1 an 8.0.');
    expect(pairOf('own-1+own-2', new Roster([two[1]!, { ...two[0]!, id: 'own-2', first: 'Testo', rating: 0.3 }]))!.line).toBe('Testa1 is an 8.0, Testo a 0.3.');
  });
});

describe('the names of people I know', () => {
  const two = [6.1, 6.4].map((rating, i): Known => ({ id: `own-${i}`, group: 'own', first: 'Testa', last: ['Probeer', 'Proef'][i]!, rating }));

  test('are never kept in full, also not when they are shown that way', () => {
    mine.value = two;
    settings.value = { ...settings.value, fullNames: true };
    expect(rivalsBy('own-0+own-1')!.title).toBe('Testa Probeer & Testa Proef');
    const kept = titleToKeep('own-0+own-1')!;
    expect(kept).toBe('Testa P. & Testa P.');
    expect(JSON.stringify(friendly(rivalsBy('own-0+own-1')!, [], 'balanced', 1, 6))).not.toMatch(/Probeer|Proef/);
    expect(shownIn('Testa P. & Milan, level 6', [{ id: 'own-1', name: 'Testa P.' }, { id: 'milan', name: 'Milan' }])).toBe('Testa Proef & Milan, level 6');
  });

  test('stay apart when the first name and the letter are the same', () => {
    mine.value = two;
    settings.value = { ...settings.value, fullNames: false };
    expect(callThem([...two.map((k) => ({ id: k.id, name: nameIn(k) })), { id: 'x', name: 'Milan Sluis' }])).toEqual({ 'own-0': 'Testa P. 6.1', 'own-1': 'Testa P. 6.4', x: 'Milan' });
  });
});

describe('a career with people of the groups', () => {
  test('gives them a place that fits, once, and makes up the rest', () => {
    const roster = new Roster([...CROWD, ...list(400)]);
    const c = newCareer(3, { name: 'Robin', side: 'left', style: 'wall' }, newcomers(roster));
    const people = Object.values(c.clubs).flatMap((x) => x.squad.members.map((m) => m.player)).filter((p) => p.id !== ME);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
    const known = people.filter((p) => roster.get(p.id));
    expect(known.length).toBeGreaterThan(30);
    for (const p of known) expect(p).toMatchObject({ name: nameIn(roster.get(p.id)!), rating: roster.get(p.id)!.rating });
    // A full last name never gets into a career, and so never into a file.
    expect(JSON.stringify(c)).not.toContain('Probeer');
  });

  test('another career has other people', () => {
    const ids = (seed: number): string => Object.values(newCareer(seed, { name: 'Robin', side: 'left', style: 'wall' }, newcomers(new Roster(list(900)))).clubs).flatMap((x) => x.squad.members.map((m) => m.player.id)).sort().join();
    expect(ids(1)).toBe(ids(1));
    expect(ids(1)).not.toBe(ids(2));
  });

  test('somebody who is better than their rating only gets a place for how good they are', () => {
    const star: Known = { id: 'pro-x', group: 'pros', first: 'Testa', last: 'Probeer', rating: 0, level: -1 };
    expect(new Roster([star]).find({ id: 'a', rating: 0.1 }, new Set())).toBeNull();
    expect(new Roster([{ ...star, level: 0.2 }]).find({ id: 'a', rating: 0.4 }, new Set())!.id).toBe('pro-x');
  });
});

describe('the list from outside', () => {
  test('comes through as it is when it is right', () => {
    const good = [...list(20), { id: 'own-y', group: 'own', first: 'Testa', last: 'P.', rating: 4, leftHanded: true, traits: ['wall'], stats: { lob: 80 }, body: { face: 'm06', height: 2, headband: '#ffffff', manner: 'cool' }, side: 'left', partner: 'own-3' } satisfies Known];
    expect(readPeople(JSON.parse(JSON.stringify(good)))).toEqual(good.map((k) => ({ woman: false, leftHanded: false, ...k })));
  });

  test('only holds what we know how to use', () => {
    const ok = { id: 'own-a', first: ' Testa ', rating: 12, group: 'pros', evil: 1, side: 'up', traits: ['wall', 'aggressive', 'nonsense'], stats: { lob: 400, nothing: 3, smash: 'x' }, body: { height: 40, face: 'nobody', skin: 'url(x)', manner: 'constructor', shirt: '#fff' } };
    expect(readPeople([ok, { ...ok, first: 'Second' }, null, 4, 'x', { id: 'me', first: 'A', rating: 3 }, { id: 'own-a|b', first: 'A', rating: 3 }, { id: 'pro-a', first: 'A', rating: 3 }, { id: 'own-b', first: '', rating: 3 }, { id: 'own-c', first: 'A', rating: NaN }])).toEqual([
      { id: 'own-a', group: 'own', first: 'Testa', last: '', rating: 9, woman: false, leftHanded: false, traits: ['wall'], stats: { lob: 100 }, body: { height: 2.2 } },
    ]);
    for (const bad of [null, undefined, {}, 'x', 3]) expect(readPeople(bad)).toEqual([]);
  });
});

test('the professionals have ids and partners that exist', () => {
  const ids = new Set(PROFESSIONALS.map((k) => k.id));
  expect(ids.size).toBe(PROFESSIONALS.length);
  for (const k of PROFESSIONALS) {
    expect(k).toMatchObject({ id: expect.stringMatching(/^pro-/), group: 'pros' });
    if (k.partner) expect(ids.has(k.partner), k.id).toBe(true);
  }
});
