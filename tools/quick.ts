/**
 * Careers without the engine: points are won along the curve of the spec, with real scoring. A
 * whole career takes a second, which is enough to see what the story does over many years.
 */
import { conditionsOn } from '../src/career/conditions.ts';
import { botLearns, botLineUp, botPacks, botShops, botWeek, GOOD_BOT, type CareerBot } from '../src/career/bot.ts';
import { clubOf, meIn, mySquad, strongest } from '../src/career/clubs.ts';
import { bookOwnMatch, bookResult, conditionsOf, confirmLineUp, finishMatchDay, matchDayOf, type OtherTie } from '../src/career/day.ts';
import { tieResult } from '../src/career/league.ts';
import { acceptOffer, answerMate, chooseCandidates, letGo, startBreak, startCompetition } from '../src/career/market.ts';
import { spendWeek } from '../src/career/training.ts';
import { ME, type Career, type LineUp, type Squad } from '../src/career/types.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { kitLevels } from '../src/data/kit.ts';
import type { Conditions } from '../src/sim/physics.ts';
import type { SimPair, SimPlayer } from '../src/sim/types.ts';
import { createMatchDay, mySeat, prepareMatch, settleDay } from '../src/team/day.ts';
import { captainsLineUp } from '../src/team/lineup.ts';
import { picksFor } from '../src/team/recruit.ts';
import { chemistryOf, trueLevel } from '../src/team/squad.ts';

type Sets = [number, number][];

/** A match in which we win this share of the points. */
export function setsFor(p: number, rng: Rng): Sets {
  const race = (to: number): [number, number] => {
    const s: [number, number] = [0, 0];
    while (Math.max(...s) < to || Math.abs(s[0] - s[1]) < 2) s[rng.next() < p ? 0 : 1]++;
    return s;
  };
  const game = (): 0 | 1 => {
    const s: [number, number] = [0, 0];
    while (Math.max(...s) < 4) s[rng.next() < p ? 0 : 1]++;
    return s[0] === 4 ? 0 : 1;
  };
  const set = (): [number, number] => {
    const s: [number, number] = [0, 0];
    for (;;) {
      if (s[0] === 6 && s[1] === 6) return race(7)[0] >= 7 && rng.next() < p ? [7, 6] : [6, 7];
      if (Math.max(...s) >= 6 && Math.abs(s[0] - s[1]) >= 2) return s;
      s[game()]++;
    }
  };
  const sets = [set(), set()];
  if (sets[0]![0] > sets[0]![1] !== sets[1]![0] > sets[1]![1]) sets.push(race(10));
  return sets;
}
export const wonBy = (sets: Sets): boolean => 2 * sets.filter(([a, b]) => a > b).length > sets.length;

const one = (p: SimPlayer, evening?: Conditions): number => trueLevel(p) - kitLevels(p, evening);
const strength = (p: SimPair, evening?: Conditions): number => (one(p.players[0], evening) + one(p.players[1], evening)) / 2 - 0.3 * (p.chemistry - 0.4);
/** `edge` is what good choices on court are worth, in levels. */
export const shareOf = (us: SimPair, them: SimPair, edge = 0, evening?: Conditions): number =>
  Math.max(0.2, Math.min(0.8, 0.5 + 0.05 * (strength(them, evening) - strength(us, evening) + edge)));

function tie(home: Squad, away: Squad, seed: number, court: Parameters<typeof conditionsOn>[0], season: Parameters<typeof conditionsOn>[1]): ReturnType<typeof settleDay> {
  const open = createMatchDay({ seed, me: '', us: home, them: away, conditions: conditionsOn(court, season, seed) });
  const lineUp = captainsLineUp(open.us, hash(seed, 1), open.absent).map((p) => (p.tactic === 'targetOne' ? { ...p, target: 0 as const } : p)) as LineUp;
  const day = { ...open, me: lineUp[0].left, requests: [] };
  return settleDay(day, lineUp, [0, 1, 2].map((i) => played(day, lineUp, i, 0)));
}

function played(day: ReturnType<typeof createMatchDay>, lineUp: LineUp, match: number, edge: number): { match: number; ours: [string, string]; theirs: [string, string]; won: boolean; sets: Sets } {
  const [us, them] = prepareMatch(day, lineUp, match).setup.pairs;
  const sets = setsFor(shareOf(us, them, edge, day.conditions), new Rng(hash(day.seed, match, 77)));
  const theirs = day.theirLineUp[match]!;
  return { match, ours: [lineUp[match]!.left, lineUp[match]!.right], theirs: [theirs.left, theirs.right], won: wonBy(sets), sets };
}

export function quickDay(c: Career, edge: number, lineUp: LineUp = botLineUp(matchDayOf(c))): Career {
  const day = matchDayOf(c);
  let next = confirmLineUp(c, lineUp);
  const mine = mySeat(day, lineUp).match;
  for (const i of [0, 1, 2]) next = bookResult(next, played(day, lineUp, i, i === mine ? edge : 0));
  const others = c.pool.rounds[c.calendar.week]!.flatMap((t, index): OtherTie[] => {
    if (t.home === c.club || t.away === c.club) return [];
    const home = clubOf(c, t.home);
    const r = tie(home.squad, clubOf(c, t.away).squad, hash(day.seed, index, 333), home.court, c.calendar.season);
    return [{ index, home: r.us, away: r.them, result: tieResult(r.result) }];
  });
  return finishMatchDay(next, others).career;
}

function quickWeekend(c: Career, edge: number): Career {
  let next = c;
  const rng = new Rng(hash(c.seed, c.calendar.count, 403));
  for (let round = 0; round < 3; round++) {
    const squad = mySquad(next);
    const partner = strongest({ ...squad, members: squad.members.filter((m) => m.player.id !== ME) }, 2)[1]!;
    const four = strongest(clubOf(next, rng.pick(c.pool.clubs.filter((id) => id !== c.club))).squad, 4);
    const [a, b] = [four[rng.int(2)]!.player, four[2 + rng.int(2)]!.player];
    const us: SimPair = { players: [meIn(next).player, partner.player], chemistry: chemistryOf(squad, ME, partner.player.id), tactic: 'balanced' };
    const sets = setsFor(shareOf(us, { players: [a, b], chemistry: 0.4, tactic: 'balanced' }, edge), rng);
    next = bookOwnMatch(next, { kind: 'tournament', partner: partner.player, opponents: [a, b], won: wonBy(sets), sets }).career;
    if (!wonBy(sets)) break;
  }
  return next;
}

/** One step of a career. `after` is called on every state in between, for the story. */
export function quickStep(c: Career, edge = 0.45, after: (c: Career) => Career = (x) => x, bot: CareerBot = GOOD_BOT): Career {
  switch (c.phase) {
    case 'week':
      return after(spendWeek(botShops(botLearns(c)), botWeek(c, bot)).career);
    case 'matchDay':
      return after(quickDay(botPacks(c, conditionsOf(c)!), edge));
    case 'tournament':
      return after(startBreak(quickWeekend(c, edge)));
    case 'break': {
      const offer = c.break!.offers.filter((o) => o.role !== 'newcomer').at(-1) ?? c.break!.offers[0];
      let next = offer ? after(acceptOffer(c, offer.club.squad.id)) : c;
      for (const id of next.break!.asking) next = after(answerMate(next, id, true).career);
      if (next.break!.candidates) {
        const last = strongest(mySquad(next), 9).filter((m) => m.player.id !== ME).at(-1)!;
        if (mySquad(next).members.length === 9 && next.break!.candidates.some((x) => x.member.player.rating < last.player.rating - 0.4)) next = letGo(next, last.player.id);
        const { min, max } = picksFor(mySquad(next));
        const wanted = Math.max(min, Math.min(max, 8 - mySquad(next).members.length));
        const best = [...next.break!.candidates!].sort((a, b) => a.member.player.rating - b.member.player.rating).slice(0, wanted);
        next = chooseCandidates(next, best.map((x) => x.member.player.id));
      }
      return after(startCompetition(next));
    }
  }
}
