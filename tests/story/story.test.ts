import { describe, expect, test } from 'vitest';
import { ATTRIBUTES } from '../../src/sim/types.ts';
import { botLineUp } from '../../src/career/bot.ts';
import { clubOf, meIn, mySquad, withMe, withSquad } from '../../src/career/clubs.ts';
import { finishMatchDay, matchDayOf, opponentOf } from '../../src/career/day.ts';
import { chooseCandidates, startBreak, startCompetition } from '../../src/career/market.ts';
import { drawOf, enterTournament, partnersFor } from '../../src/career/tournament.ts';
import { spendWeek } from '../../src/career/training.ts';
import { ME, type Career } from '../../src/career/types.ts';
import { carryOut, outcomeAt } from '../../src/story/apply.ts';
import { signed } from '../../src/career/signatures.ts';
import { liveStory } from '../../src/story/bot.ts';
import { answerEvent, chanceOf, eventOf, remindersOf } from '../../src/story/events.ts';
import { FACTS, followStory, readNews } from '../../src/story/follow.ts';
import { finishShowdown, planShowdown, showdownMatch, showdownOf } from '../../src/story/mirror.ts';
import { ageOf, clubWith, greetingOf, isRival, regardOf, renameRival, rivalLevel, rivalCard, rivalCards, rivalIn, rivalsAround, tallyWith, termsWith } from '../../src/story/rivals.ts';
import { told } from '../../src/story/words.ts';
import { RIVAL_IDS, type Cast, type RivalId } from '../../src/story/types.ts';
import { shifted, trueLevel } from '../../src/team/squad.ts';
import type { LineUp } from '../../src/team/types.ts';
import { quickStep } from '../../tools/quick.ts';
import { start, withResults } from '../career/helpers.ts';

/** Carries out one choice of an event, whether or not it would happen now. */
function choose(c: Career, event: string, choice: number, cast: Cast, good = true): Career {
  const ref = { event, choice, good, cast };
  return carryOut(c, ref, outcomeAt(ref)!);
}

/** Plays the match day of this week with made-up scores and keeps the story in step. */
function matchDay(c: Career, wins: readonly number[], lineUp?: (l: LineUp) => LineUp): Career {
  let day = spendWeek(c, { kind: 'rest' }).career;
  if (lineUp) day = { ...day, day: { ...day.day!, lineUp: lineUp(botLineUp(matchDayOf(day))) } };
  return followStory(finishMatchDay(withResults(day, wins), quiet(day)).career);
}

/** The other ties, without playing them. */
const quiet = (c: Career): Parameters<typeof finishMatchDay>[1] =>
  c.pool.rounds[c.calendar.week]!.flatMap((t, index) =>
    t.home === c.club || t.away === c.club
      ? []
      : [{ index, home: clubOf(c, t.home).squad, away: clubOf(c, t.away).squad, result: { points: [4, 0], matches: [3, 0], sets: [6, 0], games: [36, 20] } }]);

/** A whole competition without playing it for real, up to the break. */
function toBreak(c: Career): Career {
  let next = c;
  while (next.phase !== 'break') next = next.phase === 'tournament' ? followStory(startBreak(next)) : next.calendar.week < 5 ? matchDay(next, [0]) : spendWeek(next, { kind: 'rest' }).career;
  return next;
}

const everybodyThere = (c: Career): Career => {
  const squad = mySquad(c);
  return withSquad(c, { ...squad, members: squad.members.map((m) => ({ ...m, availability: 1 })) });
};
const moodOf = (c: Career, id: string): number => mySquad(c).members.find((m) => m.player.id === id)!.mood;

/** Level 5 has just been reached: people start talking about The Mirror. */
const at5 = followStory({ ...followStory(start()), bestLevel: 5, calendar: { year: 3, season: 'spring', week: 2, count: 118 } });

describe('keeping up with the career', () => {
  test('changes nothing the second time, never the original, and stays plain data', () => {
    const c = start();
    const before = structuredClone(c);
    const once = followStory(c);
    expect(c).toEqual(before);
    expect(followStory(once)).toEqual(once);
    expect(JSON.parse(JSON.stringify(once))).toEqual(once);
  });

  test('works on a career from before there was a story, in the middle of a competition', () => {
    const c = quickStep(quickStep(quickStep(start())));
    expect(c.story).toEqual({ seen: {}, facts: {} });
    expect(followStory(c).story.rivals).toBeUndefined();
    let next = c;
    while (next.calendar.count < 14) next = quickStep(next, 0, liveStory);
    expect(Object.keys(next.story.rivals!).length).toBeGreaterThan(0);
  });
});

describe('the event of the week', () => {
  /** The first week with an event. */
  let c = followStory(start(3));
  while (!eventOf(c)) c = quickStep(c, 0, followStory);

  test('is the same every time you look, and is gone once it is answered', () => {
    const event = eventOf(c)!;
    expect(eventOf(c)).toEqual(event);
    expect(event.text).not.toMatch(/[{}]/);
    const { career, answer } = answerEvent(c, 0);
    expect(answerEvent(c, 0).career).toEqual(career);
    expect(answer.line.length).toBeGreaterThan(5);
    expect(career).not.toEqual(c);
    expect(eventOf(career)).toBeNull();
    expect(() => answerEvent(career, 0)).toThrow();
    expect(() => answerEvent(c, 9)).toThrow();
  });

  test('only comes in a week, and never in the first two', () => {
    expect(eventOf(followStory(start()))).toBeNull();
    expect(eventOf(spendWeek(c, { kind: 'rest' }).career)).toBeNull();
  });

  test('works better when you are good at what it asks for', () => {
    const gamble = { chance: 0.5, lever: 'composure', good: { line: '', effects: [] }, bad: { line: '', effects: [] } } as const;
    const cool = (by: number): Career => withMe(c, (m) => ({ ...m, player: { ...m.player, attributes: { ...m.player.attributes, composure: m.player.attributes.composure + by } } }));
    expect(chanceOf(cool(15), gamble, {})).toBeGreaterThan(chanceOf(cool(0), gamble, {}) + 0.15);
    expect(chanceOf(cool(-15), gamble, {})).toBeLessThan(chanceOf(cool(0), gamble, {}) - 0.15);
  });
});

describe('names in a text', () => {
  test('start a sentence with a capital, but not what follows a quote', () => {
    const c = followStory(start());
    const say = (text: string): string => told(c, text, { rival: 'rival-merel' });
    expect(say('{they} waits. {they} hates leek. Ask {them}.')).toBe('She waits. She hates leek. Ask her.');
    expect(say('"Good." {they} nods.')).toBe('"Good." She nods.');
    expect(say('"Is that it?" asks {rival}. "Really?" {they} asks.')).toBe('"Is that it?" asks Merel. "Really?" she asks.');
  });
});

describe('a promise', () => {
  const c = everybodyThere(followStory(start()));
  const day = matchDayOf(spendWeek(c, { kind: 'rest' }).career);
  const plan = botLineUp(day);
  const playing = plan.flatMap((p) => [p.left, p.right]);
  const mate = playing.find((id) => id !== ME)!;
  const bench = mySquad(c).members.find((m) => !playing.includes(m.player.id))!.player.id;

  test('is remembered until the match day, and then kept', () => {
    const promised = choose(c, 'benchedFriend', 0, { mate });
    expect(remindersOf(promised)[0]).toMatch(/^You promised .+ a start\.$/);
    const { career, news } = readNews(matchDay(promised, [0, 1, 2], () => plan));
    expect(news).toHaveLength(1);
    expect(news[0]!.changes.some((x) => x.good)).toBe(true);
    expect(career.story.promises).toEqual([]);
    expect(moodOf(career, mate)).toBeGreaterThan(moodOf(matchDay(c, [0, 1, 2], () => plan), mate) + 0.25);
  });

  test('costs a friend when it is broken', () => {
    const { career, news } = readNews(matchDay(choose(c, 'benchedFriend', 0, { mate: bench }), [0], () => plan));
    expect(news[0]!.changes.every((x) => !x.good)).toBe(true);
    expect(moodOf(career, bench)).toBeLessThan(moodOf(matchDay(c, [0], () => plan), bench) - 0.25);
  });

  test('to play together or to win looks at what really happened', () => {
    const mine = plan.findIndex((p) => p.left === ME || p.right === ME);
    const partner = plan[mine]!.left === ME ? plan[mine]!.right : plan[mine]!.left;
    const other = playing.find((id) => id !== ME && id !== partner)!;
    const after = (x: Career, wins: number[]): string => readNews(matchDay(x, wins, () => plan)).news[0]!.line;
    expect(after(choose(c, 'keepUs', 0, { mate: partner }), [0])).toContain('as agreed');
    expect(after(choose(c, 'keepUs', 0, { mate: other }), [0])).toContain('read the line-up');
    expect(after(choose(c, 'crate', 0, { mate, foe: 'x' }), [mine])).toContain('carries the crate');
    expect(after(choose(c, 'crate', 0, { mate, foe: 'x' }), [0, 1, 2].filter((i) => i !== mine))).toContain('to your health');
    expect(after(choose(c, 'whistle', 1, { mate }), [0, 1])).toContain('serves breakfast');
    expect(after(choose(c, 'whistle', 1, { mate }), [2])).toContain('baker');
  });
});

describe('a bet with a rival', () => {
  const id = 'rival-merel';
  let c = followStory(start());
  while (!opponentOf(c)!.squad.members.some((m) => m.player.id === id)) c = matchDay(c, [0]);
  const club = opponentOf(c)!.squad;
  const withMerel = (availability: number): Career =>
    choose(withSquad(c, { ...club, members: club.members.map((m) => (m.player.id === id ? { ...m, availability } : m)) }), 'rival.bet', 0, { rival: id });
  /** Swaps pairs until I do, or do not, stand opposite her. */
  const meeting = (yes: boolean, theirs: readonly { left: string; right: string }[]) => (l: LineUp): LineUp => {
    const hers = theirs.findIndex((p) => p.left === id || p.right === id);
    const mine = l.findIndex((p) => p.left === ME || p.right === ME);
    const to = yes ? hers : (hers + 1) % 3;
    const next = [...l];
    [next[mine], next[to]] = [next[to]!, next[mine]!];
    return next as unknown as LineUp;
  };
  const after = (bet: Career, wins: number[], meet?: boolean): { career: Career; lines: string[] } => {
    const theirs = matchDayOf(spendWeek(bet, { kind: 'rest' }).career).theirLineUp;
    const { career, news } = readNews(matchDay(bet, wins, meet === undefined ? undefined : meeting(meet, theirs)));
    return { career, lines: news.map((n) => n.line) };
  };

  test('is off when the rival is not in their line-up', () => {
    const bet = withMerel(0);
    const { career, lines } = after(bet, [0]);
    expect(lines.join()).toContain('not in their line-up');
    expect(regardOf(career, id)).toBe(regardOf(bet, id));
  });

  test('is a promise when you could have met', () => {
    const bet = withMerel(1);
    expect(after(bet, [0, 1, 2], true).lines.join()).toContain('asks for the receipt');
    expect(after(bet, [], true).lines.join()).toContain('You pay');
    const avoided = after(bet, [0], false);
    expect(avoided.lines.join()).toContain('empty chair');
    expect(regardOf(avoided.career, id)).toBeLessThan(regardOf(bet, id));
  });
});

describe('what an event leaves behind', () => {
  const c = followStory(start());

  test('can come back every week, and ends', () => {
    let next = choose(c, 'committee', 0, {});
    const bonds = [next.bond];
    for (let i = 0; i < 5; i++) {
      next = matchDay(next, [0]);
      bonds.push(next.bond);
      expect(followStory(next)).toEqual(next);
    }
    for (let i = 1; i < bonds.length; i++) expect(bonds[i]!).toBeGreaterThan(bonds[i - 1]!);
    next = followStory(startCompetition(chosen(toBreak(next))));
    expect(next.story.running).toEqual([]);
    expect(next.story.news!.some((n) => n.line.includes('committee is over'))).toBe(true);
  });

  test('can lead to another event with the same people', () => {
    const mate = mySquad(c).members[0]!.player.id;
    let next = choose(c, 'niggle', 1, { mate }, false);
    expect(eventOf(next)?.id).not.toBe('niggleBack');
    next = matchDay(next, [0]);
    expect(eventOf(next)?.id).toBe('niggleBack');
  });

  test('can be a real offer from a better team', () => {
    const next = toBreak(choose(c, 'dinner', 0, {}));
    const division = clubOf(next).division + 2;
    expect(next.break!.offers.some((o) => o.club.division === division)).toBe(true);
    expect(new Set(next.break!.offers.map((o) => o.club.division)).size).toBe(next.break!.offers.length);
    expect(followStory(next)).toEqual(next);
  });
});

/** Takes nobody new, or as few people as possible. */
function chosen(c: Career): Career {
  const need = Math.max(0, 6 - mySquad(c).members.length);
  return chooseCandidates({ ...c, break: { ...c.break!, asking: [], candidates: c.break!.candidates ?? [] } }, (c.break!.candidates ?? []).slice(0, need).map((x) => x.member.player.id));
}

describe('rivals', () => {
  const c = followStory(start());

  test('Merel starts in our first pool, at our level, as an ordinary member of a club', () => {
    const merel = rivalIn(c, 'rival-merel')!;
    const club = clubWith(c, 'rival-merel')!;
    expect(club.squad.id).not.toBe(c.club);
    expect(c.pool.clubs).toContain(club.squad.id);
    expect(Math.abs(merel.player.rating - 8.4)).toBeLessThan(0.2);
    expect(merel.player.side).toBe('right');
    expect(club.squad.members).toHaveLength(start().clubs[club.squad.id]!.squad.members.length);
    expect(Object.keys(club.squad.chemistry).some((k) => k.includes('rival-merel'))).toBe(true);
    expect(rivalCard(c, 'rival-merel')).toMatchObject({ where: 'here', tally: { won: 0, lost: 0 } });
    expect(rivalCard(c, 'rival-bo')).toBeNull();
  });

  test('remember every match, and talk differently after it', () => {
    const id = 'rival-merel';
    const person = { id, name: 'Merel Drost', rating: 8.3 };
    const other = { ...person, id: 'x' };
    const match = (won: boolean, sets: [number, number][]): Career['matches'][number] =>
      ({ week: 0, kind: 'league', partner: other, opponents: [person, other], won, sets, rating: 8.4, change: 0 });
    const first = greetingOf(c, id);
    const lost = followStory({ ...c, matches: [match(true, [[6, 3], [6, 4]])] });
    expect(tallyWith(lost, id)).toMatchObject({ won: 1, lost: 0 });
    expect(greetingOf(lost, id)).not.toBe(first);
    const close = followStory({ ...c, matches: [match(false, [[6, 3], [3, 6], [8, 10]])] });
    expect(greetingOf(close, id)).toMatch(/tiebreak|two points/);
    expect(regardOf(close, id)).toBeGreaterThan(regardOf(lost, id));
    expect(regardOf(followStory(close), id)).toBe(regardOf(close, id));
  });

  test('grow along, one or two in every pool, and never twice at the same time', () => {
    let next = c;
    const met = new Set<string>();
    while (next.calendar.year <= 4) {
      next = quickStep(next, 0.45, liveStory);
      const ids = Object.values(next.clubs).flatMap((x) => x.squad.members.map((m) => m.player.id)).filter(isRival);
      expect(new Set(ids).size).toBe(ids.length);
      for (const x of Object.values(next.clubs)) expect(x.squad.members.length).toBeGreaterThanOrEqual(5);
      if (next.phase !== 'week' || next.calendar.week !== 0) continue;
      const here = next.pool.clubs.filter((id) => id !== next.club).flatMap((id) => clubOf(next, id).squad.members.map((m) => m.player.id)).filter(isRival);
      expect(here.length).toBeLessThanOrEqual(2);
      for (const id of here) {
        met.add(id);
        expect(Math.abs(rivalIn(next, id)!.player.rating - meIn(next).player.rating)).toBeLessThan(1.8);
      }
    }
    expect(met.size).toBeGreaterThanOrEqual(4);
    expect(trueLevel(rivalIn(next, 'rival-merel')!.player)).toBeLessThan(7);
    for (const card of rivalCards(next)) expect(card.plays.length).toBeGreaterThan(5);
  });

  test('can join the team after a promise, and mind when they are passed over', () => {
    const id: RivalId = 'rival-merel';
    const ready = toBreak(choose(c, 'rival.join', 0, { rival: id }));
    const open = followStory({ ...ready, break: { ...ready.break!, asking: [], candidates: ready.break!.candidates ?? [] } });
    const candidate = open.break!.candidates!.find((x) => x.member.player.id === id)!;
    expect(candidate.catch.length).toBeGreaterThan(20);
    expect(clubWith(open, id)).toBeNull();
    expect(followStory(open)).toEqual(open);

    const taken = followStory(startCompetition(chooseCandidates(open, [id])));
    expect(clubWith(taken, id)!.squad.id).toBe(taken.club);
    expect(taken.story.facts[FACTS.joined]).toBe(1);
    expect(rivalCard(taken, id)!.where).toBe('mate');

    const passed = followStory(startCompetition(chosen({ ...open, break: { ...open.break!, candidates: open.break!.candidates!.filter((x) => x !== candidate) } })));
    expect(regardOf(passed, id)).toBeLessThan(regardOf(open, id) - 0.4);
  });

  test('turn up in the draw of a tournament', () => {
    let next = c;
    while (next.phase !== 'tournament') next = quickStep(next, 0.45, liveStory);
    const around = rivalsAround(next);
    expect(around).toContain('rival-merel');
    const options = partnersFor(next, around);
    const mate = options.find((p) => !isRival(p.member.player.id))!;
    const draw = drawOf(enterTournament(next, mate.member.player.id, around))!;
    expect(JSON.stringify(draw)).toContain('rival-merel');
  });

  test('only think that it is long ago when they really have not seen you', () => {
    const id = 'rival-merel';
    const person = { id, name: 'Merel Drost', rating: 8.3 };
    const match = { week: 0, kind: 'league', partner: { ...person, id: 'x' }, opponents: [person, { ...person, id: 'y' }], won: true, sets: [[6, 3], [6, 4]], rating: 8.4, change: 0 } as Career['matches'][number];
    const later = (seen: number, before: number): Career => ({
      ...c, matches: [match], calendar: { year: 4, season: 'winter', week: 2, count: 100 },
      story: { ...c.story, rivals: { ...c.story.rivals, [id]: { ...c.story.rivals![id]!, seen, before } } },
    });
    expect(termsWith(later(98, 70), id)).toBe('passing');
    expect(termsWith(later(98, 14), id)).toBe('longAgo');
    expect(termsWith(later(70, 14), id)).toBe('passing');
  });

  test('get older: Bo does not stay at school', () => {
    const met = { ...c, story: { ...c.story, rivals: { ...c.story.rivals, 'rival-bo': c.story.rivals!['rival-merel']! } } };
    const after = (n: number): Career => ({ ...met, seasons: Array.from({ length: n }, () => ({}) as never) });
    expect(ageOf(after(4), 'rival-bo')).toBe(17);
    expect(rivalCard(after(4), 'rival-bo')!.about).toMatch(/^Seventeen, .*homework/);
    expect(ageOf(after(13), 'rival-bo')).toBe(19);
    expect(rivalCard(after(13), 'rival-bo')!.about).toMatch(/^Nineteen, .*[Ss]tudies/);
    expect(ageOf(met, 'rival-merel')).toBeUndefined();
  });

  test('keep a new name everywhere', () => {
    const next = renameRival(c, 'rival-merel', ' Somebody Else ');
    expect(rivalIn(next, 'rival-merel')!.player.name).toBe('Somebody Else');
    expect(next.story.rivals!['rival-merel']!.member.player.name).toBe('Somebody Else');
    expect(() => renameRival(c, 'rival-merel', '  ')).toThrow();
  });
});

describe('The Mirror', () => {

  test('is talked about from level 5, and the match follows', () => {
    expect(eventOf(followStory(start()))?.id).not.toBe('mirror.rumour');
    expect(eventOf(at5)?.id).toBe('mirror.rumour');
    const talked = followStory(answerEvent(at5, 0).career);
    expect(talked.knowledge['rival-mirror']).toBeGreaterThan(0.4);
    const week = matchDay(talked, [0]);
    expect(eventOf(week)?.id).toBe('mirror.invite');
    const later = matchDay(followStory(answerEvent(week, 1).career), [0]);
    expect(showdownOf(later)).toBeNull();
    const yes = followStory(answerEvent(week, 0).career);
    expect(showdownOf(yes)).not.toBeNull();
    expect(eventOf(yes)).toBeNull();
  });

  test('has everything you have, your racket and your signatures too', () => {
    const mine: Career = { ...at5, signatures: { owned: ['corner', 'arm'], equipped: ['corner'], toChoose: [] } };
    const on = followStory(signed({ ...mine, story: { ...mine.story, facts: { ...mine.story.facts, mirror: 2 } } }));
    expect(meIn(on).player.signatures).toHaveLength(1);
    const { setup } = showdownMatch(planShowdown(on, { partner: showdownOf(on)!.partners[0]!.player.id, side: 'left', tactic: 'balanced' }));
    const [mirror, second] = setup.pairs[1].players;
    expect(mirror.signatures).toEqual(meIn(on).player.signatures);
    expect(second.signatures).toBeUndefined();
  });

  test('is as good as you are, and it is one match that counts', () => {
    const on = followStory({ ...at5, story: { ...at5.story, facts: { ...at5.story.facts, mirror: 2 } } });
    const view = showdownOf(on)!;
    const [mirror] = view.opponents;
    expect(mirror.side).toBe('left');
    expect(mirror.rating).toBeCloseTo(meIn(on).player.rating);
    const mean = (p: typeof mirror): number => ATTRIBUTES.reduce((t, k) => t + p.attributes[k], 0) / ATTRIBUTES.length;
    // Not in every stat: somebody who is quick and a wall needs less of the rest.
    expect(rivalLevel('rival-mirror', mirror)).toBeCloseTo(trueLevel(meIn(on).player), 1);
    expect(Math.abs(mean(mirror) - mean(meIn(on).player))).toBeLessThan(10);
    expect(mirror.attributes.speed).toBeGreaterThan(mean(mirror) + 8);
    expect(mirror.attributes.composure).toBeLessThan(mean(mirror) - 10);
    expect(() => showdownMatch(on)).toThrow();
    const partner = view.partners[0]!.player.id;
    const planned = planShowdown(on, { partner, side: 'left', tactic: 'slowDown' });
    const { setup, seat } = showdownMatch(planned);
    expect(showdownMatch(planned)).toEqual(showdownMatch(planned));
    expect(setup.pairs[0].players[seat].id).toBe(ME);
    const { career, mine, line } = finishShowdown(planned, { winner: 0, sets: [[6, 2], [6, 3]] });
    expect(mine.record).toMatchObject({ kind: 'special', won: true });
    expect(meIn(career).player.rating).toBeLessThan(meIn(on).player.rating);
    expect(tallyWith(career, 'rival-mirror')).toMatchObject({ won: 1, lost: 0 });
    expect(showdownOf(career)).toBeNull();
    expect(line).not.toMatch(/[{}]/);
    expect(followStory(career).story.showdown).toBeNull();
  });
});

describe('while the special match waits', () => {
  const on = followStory({ ...at5, story: { ...at5.story, facts: { ...at5.story.facts, mirror: 2 } } });
  const stronger = (c: Career): Career => withMe(c, (m) => ({ ...m, player: shifted(m.player, 6) }));

  test('other things keep happening', () => {
    let c = on;
    let events = 0;
    for (; c.calendar.count < on.calendar.count + 28; c = quickStep(c, 0.45, followStory)) if (c.phase === 'week' && eventOf(c)) c = followStory(answerEvent(c, events++ % 2).career);
    expect(showdownOf(c)).not.toBeNull();
    expect(events).toBeGreaterThan(6);
  });

  test('he keeps up with you, but not in the middle of the match', () => {
    const mirrorOf = (c: Career): number => trueLevel(showdownOf(c)!.opponents[0]);
    const week = matchDay(stronger(on), [0]);
    expect(mirrorOf(on) - mirrorOf(week)).toBeGreaterThan(0.8);
    expect(followStory(week)).toEqual(week);
    const planned = planShowdown(on, { partner: showdownOf(on)!.partners[0]!.player.id, side: 'left', tactic: 'balanced' });
    expect(matchDay(planned, [0]).story.showdown!.plan).toEqual(planned.story.showdown!.plan);
    const busy = { ...planned, story: { ...planned.story, showdown: { ...planned.story.showdown!, live: {} as never } } };
    expect(mirrorOf(matchDay(stronger(busy), [0]))).toBe(mirrorOf(on));
  });
});

describe('a long career', () => {
  test.each([1, 2, 3])('has events all the time, without soon repeats or loose ends (%i)', (seed) => {
    let c = start(seed);
    const seen = new Map<string, number>();
    const steps = new Set(['mirror.again', 'niggleBack', 'fridayOff', 'sponsorNight']);
    let n = 0;
    while (c.calendar.year <= 5) {
      if (c.phase === 'week')
        c = liveStory(c, {
          choose: (e, now) => {
            n++;
            for (const text of [e.title, e.text, ...e.choices.flatMap((x) => [x.label, x.hint])]) expect(text).not.toMatch(/[{}]|undefined|Somebody of/);
            if (!steps.has(e.id) && seen.has(e.id)) expect(now.calendar.count - seen.get(e.id)!).toBeGreaterThanOrEqual(22);
            seen.set(e.id, now.calendar.count);
            return (n * 7) % e.choices.length;
          },
          play: () => ({ winner: 1, sets: [[4, 6], [4, 6]] }),
        });
      c = quickStep(c, 0.45, followStory);
      expect(c.story.promises?.length ?? 0).toBeLessThanOrEqual(1);
      expect((c.story.coming ?? []).length).toBeLessThan(5);
    }
    expect(n / 5).toBeGreaterThan(8);
    expect(n / 5).toBeLessThan(18);
    expect(seen.size).toBeGreaterThan(35);
    for (const id of RIVAL_IDS) expect(Math.abs(regardOf(c, id))).toBeLessThanOrEqual(1);
    expect(opponentOf(c)).not.toBeUndefined();
  });
});
