import { describe, expect, test } from 'vitest';
import { conditionsOf } from '../../src/career/day.ts';
import { clubOf, meIn, mySquad, strongest, withMe, withSquad } from '../../src/career/clubs.ts';
import { spendWeek } from '../../src/career/training.ts';
import {
  bookRound, breathe, championsOf, chemistryWith, closeTournament, cupMatchOf, drawOf, enterTournament, fixtureOf, partnersFor, playOthers,
  playForMe, playOut, reachedIn, tournamentOf, usualSide, WEEKEND, withdraw, type CupPlan, type CupScore,
} from '../../src/career/tournament.ts';
import { ME, type Career, type Tournament } from '../../src/career/types.ts';
import { newSave } from '../../src/match/session.ts';
import { renew } from '../../src/save/file.ts';
import { Match, type MatchState } from '../../src/sim/match.ts';
import { prepareMatch } from '../../src/team/day.ts';
import { Estimator } from '../../src/team/estimate.ts';
import { chemistryOf, pairKey } from '../../src/team/squad.ts';
import { start } from './helpers.ts';

const lastWeek = (seed = 5): Career => ({ ...start(seed), calendar: { ...start(seed).calendar, week: 5, count: 5 } });
const weekend = (seed = 5): Career => spendWeek(lastWeek(seed), { kind: 'rest' }).career;
const enter = (c: Career, outside = false, wanted: string[] = []): Career =>
  enterTournament(c, partnersFor(c, wanted).find((p) => p.outside === outside)!.member.player.id, wanted);

const plan = (c: Career): CupPlan => ({ side: usualSide(drawOf(c)!), tactic: 'balanced' });

/** The end of my next match with a made-up score. */
function ended(c: Career, won: boolean, fatigue = [0.3, 0.2, 0.4, 0.1]): { end: MatchState; seat: 0 | 1 } {
  const { day, lineUp, match, seat } = cupMatchOf(c, plan(c));
  const { state } = prepareMatch(day, lineUp, match);
  const sets: [number, number][] = won ? [[6, 3], [6, 4]] : [[3, 6], [4, 6]];
  return { end: { ...state, score: { ...state.score, sets, winner: won ? 0 : 1 }, fatigue }, seat };
}

/** The other matches without simulating them: the first pair wins. */
const quick = (c: Career): CupScore[] => {
  const t = drawOf(c)!;
  const round = t.rounds.length - 1;
  return t.rounds[round]!.flatMap((m, index) => (m.result || m.pairs.includes(t.mine) ? [] : [{ round, index, winner: 0, sets: [[6, 2], [6, 2]], fatigue: [0.1, 0.1, 0.1, 0.1] }]));
};
const round = (c: Career, won: boolean) => {
  const { end, seat } = ended(c, won);
  return bookRound(c, end, seat, quick(c));
};
const everybody = (t: Tournament): string[] => t.pairs.flatMap((p) => p.players);

describe('the announcement', () => {
  test('comes at the start of the last week and does not change', () => {
    expect(tournamentOf(start())).toBeNull();
    const a = tournamentOf(lastWeek())!;
    expect(conditionsOf(lastWeek())).toBeNull();
    expect(tournamentOf(weekend())).toEqual({ ...a, host: tournamentOf(weekend())!.host });
    expect(a.name.length).toBeGreaterThan(3);
    expect(cupMatchOf(enter(weekend()), plan(enter(weekend()))).day.conditions).toEqual(a.conditions);
  });
});

describe('a partner', () => {
  test('can be a team-mate or somebody from another team, with something for and against', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const c = weekend(seed);
      const options = partnersFor(c);
      expect(options).toEqual(partnersFor(c));
      expect(options.filter((p) => !p.outside).length).toBeGreaterThanOrEqual(4);
      expect(options.filter((p) => p.outside)).toHaveLength(WEEKEND.outsiders);
      expect(new Set(options.map((p) => p.member.player.id)).size).toBe(options.length);
      for (const p of options) {
        expect(p.member.player.id).not.toBe(ME);
        expect(`${p.pitch} ${p.catch} ${p.hopes ?? ''}`).not.toMatch(/[{}]|undefined/);
        if (p.outside) expect(meIn(c).player.rating - p.member.player.rating).toBeLessThanOrEqual(WEEKEND.reach);
      }
    }
  });

  test('from another team is often better than your own people, or better on the side you need', () => {
    let useful = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const c = weekend(seed);
      const { side } = meIn(c).player;
      const all = partnersFor(c);
      const best = (of: typeof all): number => Math.min(...of.map((p) => p.member.player.rating));
      const mates = all.filter((p) => !p.outside);
      const others = all.filter((p) => p.outside);
      const across = (of: typeof all): typeof all => of.filter((p) => p.member.player.side !== side);
      if (best(others) < best(mates) || best(across(others)) < best(across(mates))) useful++;
    }
    expect(useful).toBeGreaterThan(30);
    expect(useful).toBeLessThan(60);
  });

  test('is described with other words than the one above them, and than last season', () => {
    const c = weekend();
    const lines = partnersFor(c).map((p) => p.catch);
    expect(new Set(lines).size).toBeGreaterThanOrEqual(lines.length - 2);
    const first = fixtureOf(enter(c))!.line;
    const season = { ...c, seasons: [closeTournament(c).seasons[0]!] };
    expect(fixtureOf(enter(season))!.line).not.toBe(first);
  });

  test('who counted on you minds when you choose somebody else', () => {
    const base = weekend();
    const [a, b] = mySquad(base).members.filter((m) => partnersFor(base).some((p) => p.member === m));
    const c = withSquad(base, { ...mySquad(base), members: mySquad(base).members.map((m) => (m === a ? { ...m, favourite: ME } : { ...m, favourite: null })) });
    const mood = (x: Career, id: string): number => mySquad(x).members.find((m) => m.player.id === id)!.mood;
    const id = a!.player.id;
    expect(partnersFor(c).find((p) => p.member.player.id === id)!.hopes).toContain(a!.player.name.split(' ')[0]);
    expect(mood(enterTournament(c, id), id)).toBeGreaterThan(mood(c, id));
    expect(mood(enterTournament(c, b!.player.id), id)).toBeLessThan(mood(c, id));
    expect(mood(enter(c, true), id)).toBeLessThan(mood(enterTournament(c, b!.player.id), id));
  });

  test('from another team is known from the matches you played together', () => {
    const c = weekend();
    const who = partnersFor(c).find((p) => p.outside)!.member.player;
    expect(chemistryWith(c, who.id)).toBe(0);
    const old = { week: 1, kind: 'league' as const, partner: who, opponents: [who, who] as [typeof who, typeof who], won: true, sets: [], rating: 8, change: 0 };
    const later = { ...c, matches: Array.from({ length: 6 }, () => old) };
    expect(chemistryWith(later, who.id)).toBeGreaterThan(0.3);
  });

  test('who is not on the list cannot be chosen, and you enter once', () => {
    const c = weekend();
    expect(() => enterTournament(c, 'nobody')).toThrow('not free');
    expect(() => enterTournament(c, ME)).toThrow('not free');
    expect(() => enter(enter(c))).toThrow('already');
    expect(() => enter({ ...c, phase: 'week' })).toThrow();
    expect(() => fixtureOf(c)).toThrow('not entered');
  });
});

describe('the draw', () => {
  test('has eight pairs, everybody once, mostly people you could have scouted', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const c = enter(weekend(seed), seed % 2 === 0);
      const t = drawOf(c)!;
      expect(t.pairs).toHaveLength(8);
      expect(new Set(everybody(t)).size).toBe(16);
      expect(t.pairs[t.mine]!.players).toContain(ME);
      expect(t.pairs[t.mine]!.players).toContain(t.partner);
      const scouted = new Set(c.pool.clubs.flatMap((id) => strongest(clubOf(c, id).squad, 5)).map((m) => m.player.id));
      expect(everybody(t).filter((id) => scouted.has(id)).length).toBeGreaterThanOrEqual(11);
      for (const id of c.pool.clubs) {
        const own = new Set(clubOf(c, id).squad.members.map((m) => m.player.id));
        for (const [a, b] of t.rounds[0]!.map((m) => m.pairs)) {
          const both = [a, b].filter((i) => i !== t.mine && t.pairs[i]!.players.every((x) => own.has(x)));
          expect(both.length).toBeLessThan(2);
        }
      }
    }
  });

  test('keeps the best two apart until the final', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const c = enter(weekend(seed));
      const t = drawOf(c)!;
      const all = new Map(Object.values(c.clubs).flatMap((x) => x.squad.members.map((m) => [m.player.id, m.player.rating] as const)));
      const order = t.pairs.map((p, i) => ({ i, r: all.get(p.players[0])! + all.get(p.players[1])! })).sort((a, b) => a.r - b.r);
      expect([order[0]!.i, order[1]!.i].map((i) => Math.floor(i / 4)).sort()).toEqual([0, 1]);
    }
  });

  test('finds a place for people from the story', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const c = weekend(seed);
      // The weakest one of a team would never get in otherwise.
      const wanted = c.pool.clubs.filter((id) => id !== c.club).slice(0, 2).map((id) => strongest(clubOf(c, id).squad, 9).at(-1)!.player.id);
      const ids = everybody(drawOf(enter(c, false, wanted))!);
      for (const id of wanted) expect(ids).toContain(id);
    }
  });
});

describe('a match', () => {
  test('is ready for the engine and for an estimate', () => {
    const c = enter({ ...weekend(), fatigue: 0.9 });
    for (const side of ['left', 'right'] as const) {
      const { day, lineUp, match, seat } = cupMatchOf(c, { side, tactic: 'lobFirst' });
      const { setup } = prepareMatch(day, lineUp, match);
      expect(seat).toBe(side === 'left' ? 0 : 1);
      expect(setup.pairs[0].players[seat]!.id).toBe(ME);
      expect(setup.pairs[0].players[1 - seat]!.id).toBe(drawOf(c)!.partner);
      expect(setup.pairs[0].tactic).toBe('lobFirst');
      expect(setup.pairs[1].players.map((p) => p.id)).toEqual(fixtureOf(c)!.opponents.map((m) => m.player.id));
      expect(setup.fatigue![seat]).toBeGreaterThan(0.1);
      expect(new Estimator(day, lineUp, match).step(1).estimate.high).toBeGreaterThan(0);
    }
    expect(() => cupMatchOf(c, { side: 'left', tactic: 'targetOne' })).toThrow('target');
  });

  test('that is won leads to the next round, with the legs of the last one', () => {
    const c = enter({ ...weekend(), fatigue: 0 });
    const before = structuredClone(c);
    const { end, seat } = ended(c, true, [0.5, 0.5, 0.1, 0.1]);
    end.fatigue[seat] = 0.3;
    const { career, report } = bookRound(c, end, seat, quick(c));
    expect(c).toEqual(before);
    expect(report).toMatchObject({ round: 0, won: true, reached: null });
    expect(career.matches.at(-1)).toMatchObject({ kind: 'tournament', won: true, sets: [[6, 3], [6, 4]] });
    expect(meIn(career).player.rating).toBeLessThan(meIn(c).player.rating);
    const next = fixtureOf(career)!;
    expect(next).toMatchObject({ round: 1, breather: true });
    expect(next.legs.me).toBeCloseTo(0.3 * WEEKEND.carry, 3);
    expect(next.legs.partner).toBeCloseTo(0.5 * WEEKEND.carry, 3);
    expect(next.legs.opponents[0]).toBeCloseTo(0.1 * WEEKEND.carry, 3);
    expect(JSON.parse(JSON.stringify(career))).toEqual(career);
    const t = drawOf(c)!;
    if (partnersFor(c).some((p) => !p.outside && p.member.player.id === t.partner))
      expect(chemistryOf(mySquad(career), ME, t.partner)).toBeGreaterThan(chemistryOf(mySquad(c), ME, t.partner));
  });

  test('on the unusual side is written down for the right people', () => {
    const c = enter({ ...weekend(), fatigue: 0 });
    const side = usualSide(drawOf(c)!) === 'left' ? 'right' : 'left';
    const { day, lineUp, match, seat } = cupMatchOf(c, { side, tactic: 'balanced' });
    const { state } = prepareMatch(day, lineUp, match);
    const fatigue = [0.1, 0.1, 0.2, 0.2];
    fatigue[seat] = 0.5;
    const { career } = bookRound(c, { ...state, fatigue, score: { ...state.score, sets: [[6, 0], [6, 0]], winner: 0 } }, seat, quick(c));
    const { legs } = fixtureOf(career)!;
    expect(legs.me).toBeCloseTo(0.5 * WEEKEND.carry, 3);
    expect(legs.partner).toBeCloseTo(0.1 * WEEKEND.carry, 3);
  });

  test('that is not finished, or not there, is refused', () => {
    const c = enter(weekend());
    const { end, seat } = ended(c, true);
    expect(() => bookRound(c, { ...end, score: { ...end.score, winner: null } }, seat, [])).toThrow('still being played');
    const out = round(c, false).career;
    expect(() => bookRound(out, end, seat, [])).toThrow('no more matches');
    expect(() => cupMatchOf(out, plan(out))).toThrow('no more matches');
    expect(fixtureOf(out)).toBeNull();
  });
});

describe('between two rounds', () => {
  const c = round(enter(weekend()), true).career;
  const f = fixtureOf(c)!;

  test('a rest helps the legs, a look the knowledge, a talk the pair', () => {
    const rested = fixtureOf(breathe(c, 'rest').career)!;
    expect(rested.legs.me).toBeLessThan(f.legs.me);
    expect(rested.legs.partner).toBeLessThan(f.legs.partner);
    expect(rested.legs.opponents).toEqual(f.legs.opponents);
    const watched = breathe(c, 'watch').career;
    for (const m of f.opponents) expect(watched.knowledge[m.player.id]).toBeGreaterThan(c.knowledge[m.player.id] ?? 0);
    const talked = breathe(c, 'talk');
    expect(fixtureOf(talked.career)!.chemistry).toBeGreaterThan(f.chemistry);
    expect(talked.line.length).toBeGreaterThan(5);
    // A plan for the weekend is not the same as a season together.
    expect(mySquad(talked.career).chemistry).toEqual(mySquad(c).chemistry);
  });

  test('a talk also helps with somebody from another team', () => {
    const with2 = round(enter(weekend(), true), true).career;
    const before = fixtureOf(with2)!.chemistry;
    const after = breathe(with2, 'talk').career;
    expect(before).toBeGreaterThan(0);
    expect(fixtureOf(after)!.chemistry).toBeGreaterThan(before);
    const { day } = cupMatchOf(after, plan(after));
    expect(day.us.chemistry[pairKey(ME, drawOf(after)!.partner)]).toBe(fixtureOf(after)!.chemistry);
  });

  test('there is time for one thing, not before the first match, and it cannot be saved up', () => {
    expect(() => breathe(enter(weekend()), 'rest')).toThrow('no time');
    expect(() => breathe(breathe(c, 'rest').career, 'watch')).toThrow('no time');
    const final = round(c, true).career;
    const once = breathe(final, 'watch').career;
    expect(drawOf(once)!.breathers).toEqual([null, 'watch']);
    expect(() => breathe(once, 'rest')).toThrow('no time');
  });
});

describe('the end', () => {
  test('winning three times wins the cup', () => {
    let c = enter(weekend());
    for (const reached of [null, null, 'won']) {
      const r = round(c, true);
      expect(r.report.reached).toBe(reached);
      c = r.career;
    }
    const t = drawOf(c)!;
    expect(championsOf(t)).toEqual(t.pairs[t.mine]);
    const done = closeTournament(c);
    expect(done).toMatchObject({ phase: 'break', tournament: null });
    expect(done.seasons.at(-1)!.cup).toMatchObject({ name: tournamentOf(c)!.name, reached: 'won', partner: { id: t.partner } });
    expect(done.bond).toBeGreaterThan(closeTournament(weekend()).bond);
  });

  test('each round has its own name for losing', () => {
    let c = enter(weekend());
    for (const reached of ['quarter', 'semi', 'final'] as const) {
      const lost = round(c, false);
      expect(lost.report.reached).toBe(reached);
      expect(reachedIn(drawOf(lost.career)!)).toBe(reached);
      c = round(c, true).career;
    }
  });

  test('the draw is played to the end without you, always in the same way', () => {
    const c = enter(weekend());
    const { end, seat } = ended(c, false);
    const lost = bookRound(c, end, seat, playOthers(c)).career;
    const done = playOut(lost);
    expect(done).toEqual(playOut(lost));
    const t = drawOf(done)!;
    expect(t.rounds.map((r) => r.length)).toEqual([4, 2, 1]);
    expect(t.rounds.flat().every((m) => m.result)).toBe(true);
    expect(championsOf(t)!.players).not.toContain(ME);
    expect(playOut(done)).toEqual(done);
    expect(closeTournament(lost)).toEqual(closeTournament(done));
    expect(() => playOut(c)).toThrow();
  });

  test('you can stop between two matches, and keep your rating', () => {
    const c = round(enter(weekend()), true).career;
    const { career, line } = withdraw(c);
    expect(line.length).toBeGreaterThan(5);
    expect(reachedIn(drawOf(career)!)).toBe('semi');
    expect(fixtureOf(career)).toBeNull();
    expect(meIn(career).player.rating).toBe(meIn(c).player.rating);
    expect(career.matches).toEqual(c.matches);
    const partner = (x: Career): number => mySquad(x).members.find((m) => m.player.id === drawOf(c)!.partner)!.mood;
    expect(partner(career)).toBeLessThan(partner(c));
    expect(closeTournament(career).seasons.at(-1)!.cup).toMatchObject({ reached: 'semi' });
    expect(() => withdraw(career)).toThrow('no more matches');
  });

  test('a final you did not play is no reason for a party', () => {
    const c = round(round(enter(weekend()), true).career, true).career;
    const played = closeTournament(round(c, false).career);
    const stopped = closeTournament(withdraw(c).career);
    expect(stopped.seasons.at(-1)!.cup).toMatchObject({ reached: 'final' });
    expect(stopped.bond).toBeLessThan(played.bond);
    expect(meIn(stopped).form).toBeLessThan(meIn(played).form);
  });

  test('the AI can play for you, also the rest of a match you have started', () => {
    const c = enter(weekend());
    const fresh = playForMe(c);
    expect(fresh.end.score.winner).not.toBeNull();
    expect(playForMe(c)).toEqual(fresh);
    const { day, lineUp, match, seat } = cupMatchOf(c, plan(c));
    const live = newSave(prepareMatch(day, lineUp, match).setup, seat);
    live.state.score.sets = [[6, 0]];
    live.state.score.games = [5, 0];
    const playing = { ...c, tournament: { ...c.tournament!, live } };
    expect(() => withdraw(playing)).toThrow('Finish this match');
    const { end } = playForMe(playing);
    expect(end.score.sets[0]).toEqual([6, 0]);
    expect(live.state.score.games).toEqual([5, 0]);
    expect(drawOf(bookRound(playing, end, seat, quick(playing)).career)!.live).toBeNull();
  });

  test('you may stay at home', () => {
    const done = closeTournament(weekend());
    expect(done.phase).toBe('break');
    expect(done.seasons.at(-1)!.cup).toBeUndefined();
  });
});

describe('saves', () => {
  const opened = (c: Career): unknown => renew('career-1', { version: 1, at: 1, data: JSON.parse(JSON.stringify(c)) });

  test('from before tournaments existed can still be played', () => {
    const old = weekend();
    expect('tournament' in old).toBe(false);
    expect(opened(old)).toMatchObject({ data: old });
    expect(fixtureOf(enter(old))!.round).toBe(0);
  });

  test('keep a match in the middle, and start a broken one again', () => {
    const c = enter(weekend());
    const { day, lineUp, match, seat } = cupMatchOf(c, plan(c));
    const live = newSave(prepareMatch(day, lineUp, match).setup, seat);
    const playing = { ...c, tournament: { ...c.tournament!, live } };
    expect(opened(playing)).toMatchObject({ data: { tournament: { live: { me: seat } } } });
    expect(opened({ ...c, tournament: { ...c.tournament!, live: {} as typeof live } })).toMatchObject({ data: { tournament: { live: null, partner: c.tournament!.partner } } });
    const m = new Match(live.setup, live.state);
    while (!m.over) m.autoPoint();
    const after = bookRound(playing, m.save(), seat, quick(playing)).career;
    expect(drawOf(after)!.live).toBeNull();
  });

  test('the draw of an old weekend does not come back', () => {
    const c = enter(weekend());
    expect(drawOf({ ...c, calendar: { ...c.calendar, count: 18 } })).toBeNull();
  });
});

test('there is always somebody to play with, however weak or strong you are', () => {
  for (const rating of [8.9, 5, 0.5]) {
    const c = withMe(weekend(), (m) => ({ ...m, player: { ...m.player, rating } }));
    expect(partnersFor(c).length).toBeGreaterThanOrEqual(4);
    expect(fixtureOf(enter(c))).not.toBeNull();
  }
});
