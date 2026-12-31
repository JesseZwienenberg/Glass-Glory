import { describe, expect, test } from 'vitest';
import { attributeLevel, talentOf } from '../../src/sim/players.ts';
import { ATTRIBUTES } from '../../src/sim/types.ts';
import { bestSix, meIn, mySquad } from '../../src/career/clubs.ts';
import { START_POINTS, newCareer } from '../../src/career/create.ts';
import { applyEffects } from '../../src/career/effects.ts';
import { divisionName, divisionRating, makePool, outcomeOf, tableOf, tieResult, turned } from '../../src/career/league.ts';
import { firstName } from '../../src/career/people.ts';
import { ME } from '../../src/career/types.ts';
import { chemistryOf } from '../../src/team/squad.ts';
import type { DayResult } from '../../src/team/types.ts';

const WHO = { name: 'Robin', side: 'left', style: 'allRounder' } as const;

describe('a new career', () => {
  const c = newCareer(5, WHO);

  test('starts in a team at the bottom, with a rating of 8.4', () => {
    expect(c.phase).toBe('week');
    expect(meIn(c).player).toMatchObject({ id: ME, name: 'Robin', rating: 8.4, side: 'left' });
    expect(mySquad(c).members).toHaveLength(7);
    expect(divisionName(c.pool.division)).toBe('8B');
    expect(c.bestLevel).toBe(8);
  });

  test('is plain data, and the same seed gives the same world', () => {
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
    expect(newCareer(5, WHO)).toEqual(c);
    expect(newCareer(6, WHO)).not.toEqual(c);
  });

  test('has its own people', () => {
    const people = [1, 2, 3].map((seed) => Object.values(newCareer(seed, WHO).clubs).flatMap((x) => x.squad.members.map((m) => m.player)).filter((p) => p.id !== ME));
    const ids = people.flat().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = people.map((x) => new Set(x.map((p) => p.name)));
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) expect([...names[a]!].filter((n) => names[b]!.has(n)).length).toBeLessThan(5);
  });

  test('has six clubs with their own name, and teams without two people of the same name', () => {
    const clubs = Object.values(c.clubs);
    expect(new Set(clubs.map((x) => x.squad.name)).size).toBe(6);
    const everybody = clubs.flatMap((x) => x.squad.members.map((m) => m.player.name));
    expect(new Set(everybody).size).toBe(everybody.length);
    for (const x of clubs) {
      const names = x.squad.members.filter((m) => m.player.id !== ME).map((m) => firstName(m.player.name));
      expect(new Set(names).size).toBe(names.length);
      expect(Math.abs(bestSix(x.squad) - divisionRating(0))).toBeLessThan(0.6);
    }
  });

  test('lets the player spend a few points, and no more', () => {
    const points = { lob: 6, glass: 6 };
    const p = meIn(newCareer(5, { ...WHO, points })).player.attributes;
    expect(p.lob).toBeCloseTo(meIn(c).player.attributes.lob + 6);
    expect(() => newCareer(5, { ...WHO, points: { lob: 6, glass: 6, net: 1 } })).toThrow(`${START_POINTS}`);
    expect(() => newCareer(5, { ...WHO, points: { lob: 7 } })).toThrow();
    const mean = ATTRIBUTES.reduce((s, k) => s + meIn(c).player.attributes[k], 0) / ATTRIBUTES.length;
    expect(Math.abs(mean - attributeLevel(8.4) - talentOf(meIn(c).player, 8.4))).toBeLessThan(1.5);
  });
});

describe('effects', () => {
  const c = newCareer(9, WHO);
  const [a, b] = mySquad(c).members.map((m) => m.player.id) as [string, string];

  test('change what they name and leave the rest alone', () => {
    const before = structuredClone(c);
    const next = applyEffects(c, [
      { kind: 'fatigue', by: 0.3 },
      { kind: 'mood', who: 'everybody', by: -0.2 },
      { kind: 'attribute', who: ME, attribute: 'lob', by: 1.25 },
      { kind: 'chemistry', a, b: ME, by: 0.2 },
      { kind: 'fact', name: 'sponsor', value: 1 },
    ]);
    expect(c).toEqual(before);
    expect(next.fatigue).toBe(0.3);
    expect(meIn(next).mood).toBe(meIn(c).mood);
    expect(mySquad(next).members[0]!.mood).toBeCloseTo(mySquad(c).members[0]!.mood - 0.2);
    expect(meIn(next).player.attributes.lob).toBeCloseTo(meIn(c).player.attributes.lob + 1.25);
    expect(chemistryOf(mySquad(next), a, ME)).toBeCloseTo(0.25);
    expect(chemistryOf(mySquad(next), a, b)).toBe(chemistryOf(mySquad(c), a, b));
    expect(next.story.facts.sponsor).toBe(1);
  });

  test('stay within bounds and forgive people who left', () => {
    expect(applyEffects(c, [{ kind: 'fatigue', by: -1 }]).fatigue).toBe(0);
    expect(applyEffects(c, [{ kind: 'mood', who: a, by: 9 }]).clubs[c.club]!.squad.members[0]!.mood).toBe(1);
    expect(applyEffects(c, [{ kind: 'mood', who: 'nobody', by: 1 }, { kind: 'chemistry', a, b: 'nobody', by: 1 }])).toEqual(c);
  });
});

describe('the league', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

  test('lets everybody meet everybody once, with two or three home matches', () => {
    for (let seed = 0; seed < 20; seed++) {
      const pool = makePool(3, ids, seed);
      const met = pool.rounds.flat().map((t) => [t.home, t.away].sort().join());
      expect(new Set(met).size).toBe(15);
      for (const round of pool.rounds) expect(new Set(round.flatMap((t) => [t.home, t.away])).size).toBe(6);
      for (const id of ids) expect([2, 3]).toContain(pool.rounds.flat().filter((t) => t.home === id).length);
    }
  });

  test('counts points, and breaks ties by matches, sets, games and the tie itself', () => {
    const pool = makePool(3, ids, 1);
    const day = (won: number): DayResult =>
      ({
        matches: [0, 1, 2].map((i) => ({ match: i, sets: i < won ? [[6, 4], [4, 6], [10, 5]] : [[3, 6], [2, 6]] })),
        matchesWon: won,
        points: { us: won + (won > 1 ? 1 : 0), them: 3 - won + (won > 1 ? 0 : 1) },
      }) as unknown as DayResult;
    expect(tieResult(day(1))).toEqual({ points: [1, 3], matches: [1, 2], sets: [2, 5], games: [6 + 4 + 1 + 5 + 5, 4 + 6 + 12 + 12] });
    expect(turned(turned(tieResult(day(1))))).toEqual(tieResult(day(1)));
    for (const t of pool.rounds.flat()) t.result = t.home === 'a' || (t.away !== 'a' && t.home < t.away) ? tieResult(day(3)) : tieResult(day(0));
    const table = tableOf(pool);
    expect(table.map((r) => r.club)).toEqual(ids);
    expect(table[0]).toMatchObject({ played: 5, points: 20, matches: 15 });
    expect(table.reduce((s, r) => s + r.points, 0)).toBe(15 * 4);
  });

  test('sends the first up and the last down, except at the ends', () => {
    const at = (division: number, place: number): string => outcomeOf({ division, clubs: ids, rounds: [] }, place);
    expect([at(4, 1), at(4, 3), at(4, 6)]).toEqual(['promoted', 'stayed', 'relegated']);
    expect(at(0, 6)).toBe('stayed');
    expect(at(15, 1)).toBe('stayed');
    expect([0, 1, 14, 15].map(divisionName)).toEqual(['8B', '8A', '1B', '1A']);
  });
});
