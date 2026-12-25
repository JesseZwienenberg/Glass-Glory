import { describe, expect, test } from 'vitest';
import { Match, autoMatch } from '../../src/sim/match.ts';
import { NORMAL_CONDITIONS } from '../../src/sim/physics.ts';
import { attributeLevel, mindOf } from '../../src/sim/players.ts';
import { ratingChange } from '../../src/sim/rating.ts';
import { comfortOf, fieldedPair, fieldedPlayer } from '../../src/team/comfort.ts';
import { absentees, createMatchDay, mySeat, playFixture, prepareMatch, resultOf, settleDay } from '../../src/team/day.ts';
import { benchOf, captainsLineUp, idsOf, naiveLineUp, pairRating, pairings, problemsWith } from '../../src/team/lineup.ts';
import { granted, makeRequests } from '../../src/team/requests.ts';
import { chemistryOf, pairKey, passWeek, practise } from '../../src/team/squad.ts';
import type { LineUp, MatchDay, MatchResult, Request, Squad, Trait } from '../../src/team/types.ts';
import { dayOf, squad } from './helpers.ts';

const lost = (match: number, l: LineUp, day: MatchDay): MatchResult => ({
  match,
  ours: [l[match]!.left, l[match]!.right],
  theirs: [day.theirLineUp[match]!.left, day.theirLineUp[match]!.right],
  won: false,
  sets: [[3, 6], [4, 6]],
});
const won = (match: number, l: LineUp, day: MatchDay): MatchResult => ({ ...lost(match, l, day), won: true, sets: [[6, 3], [3, 6], [10, 8]] });

describe('the line-up', () => {
  const day: MatchDay = { ...dayOf(), absent: ['a7'], requests: [] };
  const good = naiveLineUp(day.us, 'a2', ['a7']);

  test('accepts three pairs with me in one of them', () => {
    expect(problemsWith(day, good)).toEqual([]);
    expect(benchOf(day, good).map((m) => m.player.id)).toEqual(['a6']);
  });

  test('names everything that is wrong', () => {
    const codes = (change: (l: LineUp) => void): string[] => {
      const l = structuredClone(good);
      change(l);
      return problemsWith(day, l).map((p) => p.code);
    };
    const mine = good.findIndex((p) => p.left === 'a2' || p.right === 'a2');
    const other = (mine + 1) % 3;
    const mySide = good[mine]!.left === 'a2' ? 'left' : 'right';
    expect(codes((l) => (l[mine]![mySide] = 'a6'))).toEqual(['meMissing']);
    expect(codes((l) => (l[other]!.left = 'a2'))).toEqual(['twice']);
    expect(codes((l) => (l[other]!.left = 'a7'))).toEqual(['absent']);
    expect(codes((l) => (l[other]!.left = 'b1'))).toEqual(['unknown']);
    expect(codes((l) => (l[other]!.left = ''))).toEqual(['empty']);
    expect(codes((l) => (l[other]!.tactic = 'targetOne'))).toEqual(['noTarget']);
  });

  test('there are fifteen ways to pair six people', () => {
    const all = pairings([1, 2, 3, 4, 5, 6]);
    expect(new Set(all.map((p) => JSON.stringify(p))).size).toBe(15);
    for (const p of all) expect(p.flat().sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('captains put their strongest pair in match 1', () => {
    const s = squad('c', 9);
    for (let seed = 0; seed < 40; seed++) {
      const l = captainsLineUp(s, seed, ['c0']);
      const ratings = l.map((p) => pairRating(s, p));
      expect([...ratings].sort((x, y) => x - y)).toEqual(ratings);
      expect(new Set(idsOf(l)).size).toBe(6);
      expect(idsOf(l)).not.toContain('c0');
    }
  });

  test('at least five of our own turn up, and I am one of them', () => {
    const s = squad('a', 9);
    for (const m of s.members) m.availability = 0.2;
    for (let seed = 0; seed < 50; seed++) {
      const away = absentees(s, seed, 'a2');
      expect(away.length).toBeLessThanOrEqual(4);
      expect(away).not.toContain('a2');
    }
  });

  test.each([6, 7, 8])('being away does not depend on the place in a squad of %i', (size) => {
    for (const at of [0, size - 1]) {
      const s = squad('a', size);
      s.members.forEach((m, i) => (m.availability = i === at ? 0.66 : 0.84));
      let n = 0;
      for (let seed = 0; seed < 8000; seed++) if (absentees(s, seed, 'a2').includes(`a${at}`)) n++;
      expect(Math.abs(n / 8000 - 0.34)).toBeLessThan(0.025);
    }
  });

  test('somebody from the second team fills in for one day', () => {
    const us = squad('a', 6);
    us.members[4]!.availability = 0;
    const day = createMatchDay({ seed: 1, me: 'a2', us, them: squad('b'), conditions: NORMAL_CONDITIONS });
    expect(day.absent).toEqual(['a4']);
    const guest = day.us.members.find((m) => m.guest)!;
    expect(guest.player.rating).toBeGreaterThan(us.members[5]!.player.rating);
    const l = naiveLineUp(day.us, 'a2', day.absent);
    expect(problemsWith(day, l)).toEqual([]);
    const { us: after, result } = settleDay(day, l, [won(0, l, day), won(1, l, day), won(2, l, day)]);
    expect(after.members.map((m) => m.player.id)).toEqual(us.members.map((m) => m.player.id));
    expect(Object.keys(after.chemistry).some((k) => k.includes('guest'))).toBe(false);
    expect(result.chemistry.length).toBe(2);
    expect(result.moods.some((m) => m.id === guest.player.id)).toBe(false);
  });

  test('a rating that lags behind does not change how somebody plays, and neither does a mood', () => {
    const m = squad('a').members[0]!;
    const usual = fieldedPlayer(m, 'left', 'a3');
    const behind = { ...m, player: { ...m.player, rating: m.player.rating + 1.5 } };
    expect(mindOf(fieldedPlayer(behind, 'left', 'a3'))).toEqual(mindOf(usual));
    expect(fieldedPlayer({ ...m, mood: -1, form: -1 }, 'right', 'a3').level).toBe(usual.level);
  });

  test('opponents who were not there have not been benched', () => {
    const them = squad('b');
    for (const m of them.members) m.availability = 0.5;
    const day = createMatchDay({ seed: 4, me: 'a2', us: squad('a'), them, conditions: NORMAL_CONDITIONS });
    expect(day.theirAbsent!.length).toBeGreaterThan(0);
    const l = naiveLineUp(day.us, 'a2', day.absent);
    const after = settleDay(day, l, [won(0, l, day), won(1, l, day), won(2, l, day)]).them;
    for (const id of day.theirAbsent!) expect(after.members.find((m) => m.player.id === id)).toMatchObject({ satOut: 0, benchRun: 0 });
  });
});

describe('preferences', () => {
  test('the favourite side and partner help a little, the wrong side costs a little', () => {
    const s = squad('a');
    const m = { ...s.members[0]!, oneSided: 1, favourite: 'a1', mood: 0, form: 0 };
    m.player = { ...m.player, side: 'left' };
    const net = (side: 'left' | 'right', partner: string): number => fieldedPlayer(m, side, partner).attributes.net;
    expect(net('left', 'a3')).toBeGreaterThan(m.player.attributes.net);
    expect(net('left', 'a1')).toBeGreaterThan(net('left', 'a3'));
    expect(net('right', 'a3')).toBeLessThan(m.player.attributes.net);
    // Slightly: less than one level, all together.
    expect(net('left', 'a1') - net('right', 'a3')).toBeLessThan(attributeLevel(0) - attributeLevel(1));
    expect(fieldedPlayer(m, 'right', 'a3').attributes.speed).toBe(m.player.attributes.speed);
    expect(comfortOf(m, 'right', 'a1').map((c) => c.what)).toEqual(['side', 'partner']);
  });

  test('fielding somebody leaves the squad as it was', () => {
    const s = squad('a');
    const before = structuredClone(s);
    fieldedPair(s, { left: 'a0', right: 'a1', tactic: 'balanced' });
    expect(s).toEqual(before);
  });
});

describe('chemistry', () => {
  test('six matches make strangers a pair', () => {
    let s = squad('a');
    s = { ...s, chemistry: {} };
    s.members.forEach((m) => (m.personality = 'calm'));
    for (let i = 0; i < 12; i++) s = practise(s, 'a0', 'a1');
    expect(chemistryOf(s, 'a1', 'a0')).toBeGreaterThan(0.4);
    expect(chemistryOf(s, 'a1', 'a0')).toBeLessThan(0.6);
    expect(chemistryOf(s, 'a0', 'a2')).toBe(0);
    for (let i = 0; i < 500; i++) s = practise(s, 'a0', 'a1');
    expect(chemistryOf(s, 'a0', 'a1')).toBeLessThanOrEqual(1);
  });
});

describe('a match day', () => {
  test('has the same people and requests for the same seed', () => {
    expect(dayOf(5)).toEqual(dayOf(5));
    expect(JSON.parse(JSON.stringify(dayOf(5)))).toEqual(dayOf(5));
  });

  test('prepares a match with us as team 0 and with what we know', () => {
    const day = { ...dayOf(), knowledge: { [dayOf().theirLineUp[1]!.right]: 0.8 } };
    const l = naiveLineUp(day.us, 'a2', day.absent);
    const { setup, state } = prepareMatch(day, l, 1);
    expect(setup.pairs[0].players.map((p) => p.id)).toEqual([l[1]!.left, l[1]!.right]);
    expect(setup.pairs[1].players.map((p) => p.id)).toEqual([day.theirLineUp[1]!.left, day.theirLineUp[1]!.right]);
    expect(state.known[0]).toEqual([0, 0.8]);
    expect(new Match(setup, state).ctx.memory[0].known).toEqual([0, 0.8]);
    const me = mySeat(day, l);
    expect(prepareMatch(day, l, me.match).setup.pairs[0].players[me.seat].id).toBe('a2');
  });

  test('gives a point per match and one for the day', () => {
    const day = { ...dayOf(), absent: [], requests: [] };
    const l = naiveLineUp(day.us, 'a2');
    const points = (...w: boolean[]): unknown => settleDay(day, l, w.map((x, i) => (x ? won(i, l, day) : lost(i, l, day)))).result.points;
    expect(points(true, true, true)).toEqual({ us: 4, them: 0 });
    expect(points(true, false, true)).toEqual({ us: 3, them: 1 });
    expect(points(false, false, true)).toEqual({ us: 1, them: 3 });
    expect(points(false, false, false)).toEqual({ us: 0, them: 4 });
  });

  test('books ratings with the federation formula, chemistry and the bench', () => {
    const day = { ...dayOf(), absent: ['a7'], requests: [] };
    const before = structuredClone(day);
    const l = naiveLineUp(day.us, 'a2', ['a7']);
    const { us, them, result } = settleDay(day, l, [won(0, l, day), lost(1, l, day), lost(2, l, day)]);
    expect(day).toEqual(before);
    const r = (s: Squad, id: string): number => s.members.find((m) => m.player.id === id)!.player.rating;
    const ours = [r(day.us, l[0].left), r(day.us, l[0].right)] as const;
    const theirs = [r(day.them, day.theirLineUp[0].left), r(day.them, day.theirLineUp[0].right)] as const;
    const change = ratingChange(ours, theirs, [[6, 3], [3, 6], [10, 8]]);
    expect(r(us, l[0].left)).toBeCloseTo(ours[0] + change.winners, 10);
    expect(r(them, day.theirLineUp[0].left)).toBeCloseTo(theirs[0] + change.losers, 10);
    expect(result.ratings[l[1].left]).toBeGreaterThan(0);
    expect(us.chemistry[pairKey(l[0].left, l[0].right)]).toBeGreaterThan(chemistryOf(day.us, l[0].left, l[0].right));
    const benched = us.members.find((m) => m.player.id === 'a6')!;
    const home = us.members.find((m) => m.player.id === 'a7')!;
    expect([benched.satOut, benched.benchRun, benched.played]).toEqual([1, 1, 0]);
    expect([home.satOut, home.benchRun]).toEqual([0, 0]);
    expect(benched.mood).toBeLessThan(day.us.members[6]!.mood);
    expect(result.moods.some((m) => m.id === 'a2')).toBe(false);
  });

  test('nobody asks the same thing on the same day', () => {
    for (let seed = 0; seed < 60; seed++) {
      const kinds = dayOf(seed, 9).requests.map((r) => r.kind);
      expect(new Set(kinds).size).toBe(kinds.length);
    }
  });

  test('a request is worth something when granted and costs something when refused', () => {
    const base = { ...dayOf(), absent: [] };
    const l = naiveLineUp(base.us, 'a2');
    const results = [won(0, l, base), won(1, l, base), won(2, l, base)];
    const mood = (from: string, requests: Request[]): number =>
      settleDay({ ...base, requests }, l, results).us.members.find((m) => m.player.id === from)!.mood;
    const ask = (from: string): Request => ({ from, kind: 'start', line: '' });
    expect(mood('a0', [ask('a0')])).toBeGreaterThan(mood('a0', []));
    expect(mood('a7', [ask('a7')])).toBeLessThan(mood('a7', []));
    expect(granted({ from: l[0].left, kind: 'partner', partner: l[0].right, line: '' }, base.us, l)).toBe(true);
    expect(granted({ from: l[0].left, kind: 'avoidTop', line: '' }, base.us, l)).toBe(false);
    expect(granted({ from: 'a7', kind: 'rest', line: '' }, base.us, l)).toBe(true);
    // Whoever sits out does not play match 1 either.
    expect(granted({ from: 'a7', kind: 'avoidTop', line: '' }, base.us, l)).toBe(true);
  });

  test('a headliner wants match 1, and somebody loud blames the partner', () => {
    const day = { ...dayOf(), absent: [], requests: [] };
    const l = naiveLineUp(day.us, 'a2');
    const other = l[1].left === 'a2' ? l[2] : l[1];
    const mood = (id: string, traits?: Trait[]): number => {
      const d = structuredClone(day);
      if (traits) d.us.members.find((m) => m.player.id === other.left)!.traits = traits;
      return settleDay(d, l, [won(0, l, d), lost(1, l, d), lost(2, l, d)]).us.members.find((m) => m.player.id === id)!.mood;
    };
    expect(mood(other.left, ['headliner'])).toBeLessThan(mood(other.left) - 0.1);
    expect(mood(other.right, ['loud'])).toBeLessThan(mood(other.right) - 0.1);
  });

  test('whoever got the blame wants another partner, until the two win together', () => {
    const day = { ...dayOf(), absent: [], requests: [] };
    const l = naiveLineUp(day.us, 'a2');
    const i = l[1].left === 'a2' || l[1].right === 'a2' ? 2 : 1;
    const { left: loud, right: victim } = l[i]!;
    day.us.members.find((m) => m.player.id === loud)!.traits = ['loud'];
    const find = (s: Squad, id: string) => s.members.find((m) => m.player.id === id)!;
    const all = (f: typeof won): MatchResult[] => [0, 1, 2].map((k) => f(k, l, day));

    const after = settleDay(day, l, all(lost)).us;
    expect(after.members.filter((m) => m.sore).map((m) => [m.player.id, m.sore])).toEqual([[victim, loud]]);
    const m = { ...find(after, victim), mood: 0 };
    expect(fieldedPlayer(m, 'right', loud).attributes.net).toBeLessThan(fieldedPlayer({ ...m, sore: 'nobody' }, 'right', loud).attributes.net);

    const asked = Array.from({ length: 40 }, (_, seed) => makeRequests(after, 'a2', [], seed)).flat().filter((r) => r.kind === 'apart');
    expect(asked.length).toBeGreaterThan(10);
    expect(asked[0]).toMatchObject({ from: victim, partner: loud });
    expect(granted(asked[0]!, after, l)).toBe(false);
    const swapped = l.map((p) => ({ ...p })) as LineUp;
    const j = 3 - i;
    [swapped[i]!.right, swapped[j]!.right] = [swapped[j]!.right, swapped[i]!.right];
    expect(granted(asked[0]!, after, swapped)).toBe(true);

    expect(find(settleDay({ ...day, us: after }, l, all(won)).us, victim).sore).toBeUndefined();
  });

  test('refuses to settle a day that is not finished', () => {
    const day = { ...dayOf(), absent: [] };
    const l = naiveLineUp(day.us, 'a2');
    expect(() => settleDay(day, l, [won(0, l, day)])).toThrow('Match 2 has no result');
  });

  test('computer teams play a whole day, the same one every time', () => {
    const once = playFixture(squad('x'), squad('y'), 9, NORMAL_CONDITIONS);
    expect(once).toEqual(playFixture(squad('x'), squad('y'), 9, NORMAL_CONDITIONS));
    expect(once.result.points.us + once.result.points.them).toBe(4);
  });

  test('results come straight from the engine', () => {
    const day = dayOf();
    const l = naiveLineUp(day.us, 'a2', day.absent);
    const m = autoMatch(prepareMatch(day, l, 0).setup);
    expect(resultOf(day, l, 0, m.score)).toMatchObject({ match: 0, won: m.score.winner === 0, sets: m.score.sets });
    expect(() => resultOf(day, l, 0, new Match(prepareMatch(day, l, 0).setup).score)).toThrow();
  });

  test('a bad mood fades and form stays within bounds', () => {
    let s = squad('a');
    s.members[0]!.mood = -1;
    for (let w = 0; w < 30; w++) s = passWeek(s, w);
    expect(s.members[0]!.mood).toBeGreaterThan(-0.1);
    for (const m of s.members) expect(Math.abs(m.form)).toBeLessThanOrEqual(1);
  });
});
