import { describe, expect, test } from 'vitest';
import { mySeat, prepareMatch } from '../../src/team/day.ts';
import { picksFor } from '../../src/team/recruit.ts';
import { chemistryOf } from '../../src/team/squad.ts';
import { bestSix, clubOf, meIn, mySquad, withMe } from '../../src/career/clubs.ts';
import { botLineUp, botStep, GOOD_BOT } from '../../src/career/bot.ts';
import { bookOwnMatch, confirmLineUp, finishMatchDay, matchDayOf, nextTie, opponentOf, conditionsOf, playOtherTies, type OtherTie } from '../../src/career/day.ts';
import { divisionRating, tableOf } from '../../src/career/league.ts';
import { acceptOffer, answerMate, canLetGo, chooseCandidates, computerBreak, interest, letGo, startBreak, startCompetition } from '../../src/career/market.ts';
import { spendWeek } from '../../src/career/training.ts';
import { ME, type Career } from '../../src/career/types.ts';
import { start, withResults } from './helpers.ts';

/** The other ties of the round without simulating them: the home team wins 3-0. */
const quick = (c: Career): OtherTie[] =>
  c.pool.rounds[c.calendar.week]!.flatMap((t, index) =>
    t.home === c.club || t.away === c.club
      ? []
      : [{ index, home: clubOf(c, t.home).squad, away: clubOf(c, t.away).squad, result: { points: [4, 0], matches: [3, 0], sets: [6, 0], games: [36, 20] } }],
  );

/** Plays the league part of a competition with made-up scores, up to and including the break. */
function competition(c: Career, wins: readonly number[]): Career {
  let next = c;
  for (let i = 0; i < 5; i++) next = finishMatchDay(withResults(spendWeek(next, { kind: 'rest' }).career, wins), quick(next)).career;
  return startBreak(spendWeek(next, { kind: 'rest' }).career);
}

describe('a match day', () => {
  const week = spendWeek(start(), { kind: 'rest' }).career;

  test('comes after the week, against the team and in the weather that were announced', () => {
    const c = start();
    const day = matchDayOf(week);
    expect(day.them.id).toBe(opponentOf(c)!.squad.id);
    expect(day.conditions).toEqual(conditionsOf(c));
    expect(matchDayOf(week)).toEqual(day);
    expect(() => matchDayOf(c)).toThrow();
  });

  test('starts with the legs that are left after training', () => {
    const tired = { ...week, fatigue: 0.9 };
    const day = matchDayOf(tired);
    const lineUp = botLineUp(day);
    const { match, seat } = mySeat(day, lineUp);
    const { setup, state } = prepareMatch(day, lineUp, match);
    expect(setup.fatigue![seat]).toBeGreaterThan(0.1);
    expect(state.fatigue[seat]).toBe(setup.fatigue![seat]);
    expect(setup.fatigue!.filter((f) => f > 0)).toHaveLength(1);
  });

  test('moves the table, the rating and the calendar', () => {
    const c = withResults(week, [0, 1, 2]);
    const before = structuredClone(c);
    const { career, report } = finishMatchDay(c, quick(c));
    expect(c).toEqual(before);
    expect(career).toMatchObject({ phase: 'week', day: null, calendar: { week: 1, count: 1 } });
    const row = tableOf(career.pool).find((r) => r.club === c.club)!;
    expect(row).toMatchObject({ played: 1, points: 4, matches: 3, sets: 6 });
    expect(meIn(career).player.rating).toBeLessThan(8.4);
    expect(report.mine.story.after).toBeCloseTo(meIn(career).player.rating, 10);
    expect(career.matches[0]).toMatchObject({ week: 0, kind: 'league', won: true, rating: 8.4 });
    for (const p of career.matches[0]!.opponents) expect(career.knowledge[p.id]).toBeGreaterThan(0.3);
    expect(career.fatigue).toBeGreaterThan(c.fatigue);
    expect(JSON.parse(JSON.stringify(career))).toEqual(career);
  });

  test('refuses a day that is not finished, and a second line-up', () => {
    expect(() => finishMatchDay(week, [])).toThrow('not finished');
    const lineUp = botLineUp(matchDayOf(week));
    const c = confirmLineUp(week, lineUp);
    expect(() => confirmLineUp(c, lineUp)).toThrow('already');
  });

  test('has two other ties, played by the engine', () => {
    const others = playOtherTies(week);
    expect(others).toHaveLength(2);
    for (const o of others) expect(o.result.points[0] + o.result.points[1]).toBe(4);
    expect(others.map((o) => o.index)).not.toContain(week.pool.rounds[0]!.indexOf(nextTie(week)!));
  });
});

describe('a match outside the league', () => {
  test('counts for the rating, the level and the record', () => {
    const c = withMe(start(), (m) => ({ ...m, player: { ...m.player, rating: 7.53 } }));
    const partner = mySquad(c).members[0]!.player;
    const [a, b] = clubOf(c, 'c0-1').squad.members.map((m) => m.player);
    const { career, mine } = bookOwnMatch(c, { kind: 'tournament', partner, opponents: [a!, b!], won: true, sets: [[6, 1], [6, 1]] });
    expect(mine.levels).toEqual([7]);
    expect(career.bestLevel).toBe(7);
    expect(career.signatures.toChoose).toEqual([7]);
    expect(career.phase).toBe('week');
    const moved = clubOf(career, 'c0-1').squad.members[0]!.player.rating - a!.rating;
    expect(moved).toBeCloseTo(-mine.record.change, 10);
    expect(mySquad(career).members[0]!.player.rating).toBeCloseTo(partner.rating + mine.record.change, 10);
  });
});

describe('between competitions', () => {
  const won = competition(start(), [0, 1, 2]);
  const lost = competition(start(), []);

  test('the winner goes up, and staying at the bottom is possible', () => {
    expect(won.break).toMatchObject({ outcome: 'promoted', place: 1 });
    expect(clubOf(won).division).toBe(1);
    expect(won.seasons[0]).toMatchObject({ division: 0, place: 1, won: 5, lost: 0 });
    expect(lost.break!.outcome).toBe('stayed');
    expect(clubOf(lost).division).toBe(0);
    expect(won.bond).toBeGreaterThan(lost.bond);
  });

  test('leads to a new competition with six teams of the right level', () => {
    for (const c of [won, lost]) {
      let next = c;
      for (const id of c.break!.asking) next = answerMate(next, id, true).career;
      const { min, max } = picksFor(mySquad(next));
      expect(next.break!.candidates!.length).toBeGreaterThanOrEqual(2);
      const picked = next.break!.candidates!.slice(0, Math.max(min, 1)).map((x) => x.member.player.id);
      if (max > 0) next = chooseCandidates(next, picked);
      if (max > 0) for (const id of picked) expect(mySquad(next).members.some((m) => m.player.id === id)).toBe(true);
      next = startCompetition(next);
      expect(next).toMatchObject({ phase: 'week', break: null, calendar: { year: 1, season: 'spring', week: 0 } });
      expect(new Set(next.pool.clubs).size).toBe(6);
      expect(next.pool.clubs).toContain(next.club);
      for (const id of next.pool.clubs) {
        const club = clubOf(next, id);
        expect(club.division).toBe(next.pool.division);
        expect(club.squad.members.length).toBeGreaterThanOrEqual(6);
        if (id !== next.club) expect(Math.abs(bestSix(club.squad) - divisionRating(club.division))).toBeLessThan(0.75);
      }
    }
  });

  test('a stronger rating, a missing side and good results make teams call', () => {
    const better = withMe(won, (m) => ({ ...m, player: { ...m.player, rating: 7.5 } }));
    expect(interest(better, 2, false)).toBeGreaterThan(interest(won, 2, false));
    expect(interest(won, 2, true)).toBeGreaterThan(interest(won, 2, false));
    expect(interest(won, 1, false)).toBeGreaterThan(interest(won, 3, false));
    expect(interest(won, 1, false)).toBeGreaterThan(interest({ ...won, matches: lost.matches }, 1, false));
  });

  test('there are teams for everybody, however far above their own', () => {
    for (const rating of [6.5, 5, 3.5, 2]) {
      let calls = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const c = { ...start(seed), phase: 'tournament' as const, calendar: { ...start(seed).calendar, week: 5, count: 5 } };
        const { offers } = startBreak(withMe(c, (m) => ({ ...m, player: { ...m.player, rating } }))).break!;
        calls += offers.length > 0 ? 1 : 0;
        for (const o of offers) {
          const count = (side: string): number => o.club.squad.members.filter((m) => m.player.side === side).length;
          expect(o.lacks !== null).toBe(count('left') < 3);
        }
      }
      expect(calls).toBeGreaterThanOrEqual(8);
    }
  });

  test('somebody can be sent away, also when that leaves a place to fill', () => {
    let c = won;
    for (const id of c.break!.asking) c = answerMate(c, id, false).career;
    const gone = mySquad(c).members.find((m) => m.player.id !== ME)!.player.id;
    const next = letGo(c, gone);
    expect(mySquad(next).members.some((m) => m.player.id === gone)).toBe(false);
    for (const m of mySquad(next).members)
      if (m.player.id !== ME) expect(m.mood).toBeLessThan(mySquad(c).members.find((x) => x.player.id === m.player.id)!.mood);
    let few = next;
    while (canLetGo(few)) few = letGo(few, mySquad(few).members.find((m) => m.player.id !== ME)!.player.id);
    expect(() => letGo(few, mySquad(few).members.find((m) => m.player.id !== ME)!.player.id)).toThrow('too few');
    expect(() => startCompetition(few)).toThrow('new players first');
    const ids = few.break!.candidates!.slice(0, 1).map((x) => x.member.player.id);
    const full = chooseCandidates(few, ids);
    const here = mySquad(full).members.map((m) => m.player.id);
    for (const k of Object.keys(mySquad(full).chemistry)) expect(k.split('|').every((id) => here.includes(id))).toBe(true);
    expect(startCompetition(full).phase).toBe('week');
    expect(() => letGo(c, ME)).toThrow();
  });

  test('moving leaves friends, chemistry and bond behind', () => {
    let c = start();
    c = withMe(c, (m) => ({ ...m, player: { ...m.player, rating: 6.4 } }));
    c = competition(c, [0, 1, 2]);
    expect(c.break!.offers.length).toBeGreaterThan(0);
    const offer = c.break!.offers.at(-1)!;
    expect(offer.club.division).toBeGreaterThan(clubOf(c).division);
    const old = c.club;
    const next = acceptOffer(c, offer.club.squad.id);
    expect(next.club).toBe(offer.club.squad.id);
    expect(next.bond).toBe(0);
    expect(mySquad(next).members.length).toBeLessThanOrEqual(9);
    for (const m of mySquad(next).members) expect(chemistryOf(mySquad(next), ME, m.player.id)).toBe(0);
    expect(clubOf(next, old).squad.members.some((m) => m.player.id === ME)).toBe(false);
    expect(clubOf(next, old).squad.members.length).toBeGreaterThanOrEqual(6);
    expect(next.break!.candidates!.length).toBeGreaterThanOrEqual(2);
    const spring = startCompetition(next);
    expect(spring.pool.division).toBe(offer.club.division);
    expect(spring.clubs[old]).toBeDefined();
    for (const m of mySquad(c).members) if (m.player.id !== ME && spring.clubs[old]!.squad.members.some((x) => x.player.id === m.player.id)) expect(spring.knowledge[m.player.id]).toBeGreaterThan(0.6);
  });

  test('nobody is a stranger to somebody they played with', () => {
    const partnered = (c: Career, p: { id: string; name: string; rating: number }): Career =>
      ({ ...c, matches: [...c.matches, ...Array.from({ length: 6 }, () => ({ ...c.matches[0]!, partner: p }))] });
    let c = start();
    c = competition(withMe(c, (m) => ({ ...m, player: { ...m.player, rating: 6.4 } })), [0, 1, 2]);
    // Moving to the club of an old partner.
    const { club } = c.break!.offers.at(-1)!;
    const old = club.squad.members.reduce((a, m) => (m.player.rating < a.player.rating ? m : a)).player;
    const moved = mySquad(acceptOffer(partnered(c, old), club.squad.id));
    expect(chemistryOf(moved, ME, old.id)).toBeGreaterThan(0.3);
    for (const m of moved.members) if (m.player.id !== old.id) expect(chemistryOf(moved, ME, m.player.id)).toBe(0);
    // An old partner who joins.
    for (const id of c.break!.asking) c = answerMate(c, id, false).career;
    while (picksFor(mySquad(c)).max < 1) c = letGo(c, mySquad(c).members.find((m) => m.player.id !== ME)!.player.id);
    const joins = c.break!.candidates![0]!.member.player;
    const { min } = picksFor(mySquad(c));
    const ids = c.break!.candidates!.slice(0, Math.max(1, min)).map((x) => x.member.player.id);
    expect(chemistryOf(mySquad(chooseCandidates(partnered(c, joins), ids)), ME, joins.id)).toBeGreaterThan(0.3);
  });

  test('a computer team that is far too strong and loses people can still play', () => {
    for (let seed = 0; seed < 60; seed++) {
      const club = clubOf(start(seed), 'c0-1');
      const members = club.squad.members.slice(0, 6).map((m) => ({ ...m, mood: -1, player: { ...m.player, rating: 6 } }));
      expect(computerBreak({ ...club, squad: { ...club.squad, members } }, seed).squad.members.length).toBeGreaterThanOrEqual(6);
    }
  });

  test('computer teams stay near the strength of their division', () => {
    let club = clubOf(start(), 'c0-1');
    for (let i = 0; i < 40; i++) {
      club = computerBreak(club, i);
      expect(club.squad.members.length).toBeGreaterThanOrEqual(6);
      expect(club.squad.members.length).toBeLessThanOrEqual(9);
      expect(Math.abs(bestSix(club.squad) - divisionRating(0))).toBeLessThan(0.7);
    }
  });
});

test('a bot plays a full year without getting stuck, and the same seed gives the same start', () => {
  const until = (done: (c: Career) => boolean): Career => {
    let c = start(3);
    while (!done(c)) c = botStep(c, { ...GOOD_BOT, training: 'random' });
    return c;
  };
  const c = until((x) => x.calendar.year === 2);
  expect(c.seasons).toHaveLength(4);
  expect(c.calendar).toEqual({ year: 2, season: 'winter', week: 0, count: 52 });
  expect(c.matches.filter((m) => m.kind === 'league')).toHaveLength(20);
  const again = until((x) => x.calendar.week === 2);
  expect(again.matches).toEqual(c.matches.slice(0, 2));
});
