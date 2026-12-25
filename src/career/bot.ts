/**
 * Plays whole careers without a screen, to find dead ends and to measure how long the climb takes.
 * The bots only use what a player can see and do.
 */
import { Match, autoMatch } from '../sim/match.ts';
import { botChoice } from '../sim/bots.ts';
import { decide } from '../sim/policy.ts';
import { newChoice } from '../sim/rally.ts';
import { Rng, hash } from '../sim/rng.ts';
import type { Score } from '../sim/score.ts';
import type { SimPair, SimPlayer } from '../sim/types.ts';
import { fieldedPlayer } from '../team/comfort.ts';
import { mySeat, prepareMatch, resultOf, type PreparedMatch } from '../team/day.ts';
import { captainsLineUp, sidesFor } from '../team/lineup.ts';
import { picksFor } from '../team/recruit.ts';
import { chemistryOf, memberOf } from '../team/squad.ts';
import type { LineUp, MatchDay } from '../team/types.ts';
import { clubOf, meIn, mySquad, strongest } from './clubs.ts';
import { conditionsOn } from './conditions.ts';
import { SESSION_SPECS } from './content/training.ts';
import { bookOwnMatch, bookResult, confirmLineUp, finishMatchDay, matchDayOf, playOtherTies, startFatigue } from './day.ts';
import { acceptOffer, answerMate, chooseCandidates, letGo, startBreak, startCompetition } from './market.ts';
import { gainsOf, specialOf, spendWeek } from './training.ts';
import { ME, SESSIONS, type Career, type Session, type WeekPlan } from './types.ts';

export interface CareerBot {
  /** Key points: the standard AI, or the best option by rollouts. The second one is slow. */
  points: 'average' | 'strong';
  /** `balanced` trains what teaches most, a list sticks to favourites, `random` does anything. */
  training: 'balanced' | 'random' | readonly Session[];
  /** Whether to move to better teams. */
  moves: boolean;
}

export const GOOD_BOT: CareerBot = { points: 'average', training: 'balanced', moves: true };

/** Plays one own match to the end. */
function play({ setup, state }: PreparedMatch, seat: number, bot: CareerBot): Score {
  const m = new Match(setup, structuredClone(state));
  while (!m.over) {
    const plan = m.plan();
    if (!plan.key || bot.points === 'average') {
      m.autoPoint(plan);
      continue;
    }
    const r = m.startPoint(plan);
    while (r.winner === -1) r.play(r.hitter === seat ? botChoice('strong', r) : decide(r, newChoice()));
    m.finishPoint();
  }
  return m.score;
}

export function botWeek(c: Career, bot: CareerBot): WeekPlan {
  const rng = new Rng(hash(c.seed, c.calendar.count, 401));
  if (bot.training === 'random') {
    const mates = mySquad(c).members.filter((m) => m.player.id !== ME);
    const plans: WeekPlan[] = [{ kind: 'rest' }, { kind: 'scout' }, { kind: 'practise', with: rng.pick(mates).player.id }];
    if (specialOf(c)) plans.push({ kind: 'special' });
    return rng.next() < 0.6 ? { kind: 'train', session: rng.pick(SESSIONS) } : rng.pick(plans);
  }
  if (c.fatigue > 0.55) return { kind: 'rest' };
  if (c.calendar.week === 0) {
    // The start of a competition is the time to find a partner.
    const squad = mySquad(c);
    const partner = squad.members
      .filter((m) => m.player.id !== ME && m.player.side !== meIn(c).player.side)
      .sort((a, b) => a.player.rating - chemistryOf(squad, ME, a.player.id) - (b.player.rating - chemistryOf(squad, ME, b.player.id)))[0];
    if (partner && chemistryOf(squad, ME, partner.player.id) < 0.4) return { kind: 'practise', with: partner.player.id };
  }
  const options = bot.training === 'balanced' ? SESSIONS : bot.training;
  const worth = (s: Session): number => gainsOf(c, SESSION_SPECS[s].trains).reduce((t, [, v]) => t + v, 0) * (1 + 0.15 * rng.next());
  return { kind: 'train', session: options.map((s) => ({ s, v: worth(s) })).sort((a, b) => b.v - a.v)[0]!.s };
}

/** A sensible line-up: pairs that fit, strongest first, and always with the player in it. */
export function botLineUp(day: MatchDay): LineUp {
  // A captain gives everybody a turn after long enough, so this puts the player in.
  const members = day.us.members.map((m) => (m.player.id === day.me ? { ...m, benchRun: 99 } : m));
  const plans = captainsLineUp({ ...day.us, members }, day.seed, day.absent);
  return plans.map((p, i) => (p.tactic === 'targetOne' ? { ...p, target: worse(day, i) } : p)) as LineUp;
}

const worse = (day: MatchDay, match: number): 0 | 1 => {
  const p = day.theirLineUp[match]!;
  return memberOf(day.them, p.left).player.rating > memberOf(day.them, p.right).player.rating ? 0 : 1;
};

function playDay(c: Career, bot: CareerBot): Career {
  const day = matchDayOf(c);
  const lineUp = botLineUp(day);
  let next = confirmLineUp(c, lineUp);
  const { match, seat } = mySeat(day, lineUp);
  for (const i of [0, 1, 2]) {
    const prepared = prepareMatch(day, lineUp, i);
    const score = i === match ? play(prepared, seat, bot) : autoMatch(prepared.setup).score;
    next = bookResult(next, resultOf(day, lineUp, i, score));
  }
  return finishMatchDay(next, playOtherTies(next)).career;
}

/** A plain knock-out of three rounds with a team-mate, enough to measure a year with. */
function playWeekend(c: Career, bot: CareerBot): Career {
  let next = c;
  const rng = new Rng(hash(c.seed, c.calendar.count, 403));
  const others = c.pool.clubs.filter((id) => id !== c.club);
  const conditions = conditionsOn(clubOf(c, rng.pick(c.pool.clubs)).court, c.calendar.season, rng.int(1e9));
  for (let round = 0; round < 3; round++) {
    const squad = mySquad(next);
    const me = meIn(next);
    const partner = squad.members.filter((m) => m !== me).sort((a, b) => a.player.rating - b.player.rating)[Math.min(1, squad.members.length - 2)]!;
    const [left, right] = sidesFor(me, partner);
    const plan = [left, right].map((m, i) => fieldedPlayer(m, i ? 'right' : 'left', (i ? left : right).player.id)) as [SimPlayer, SimPlayer];
    const them = clubOf(next, rng.pick(others)).squad;
    const four = [...them.members].sort((a, b) => a.player.rating - b.player.rating).slice(0, 4);
    const [a, b] = sidesFor(four[rng.int(2)]!, four[2 + rng.int(2)]!);
    const pairs: [SimPair, SimPair] = [
      { players: plan, chemistry: chemistryOf(squad, ME, partner.player.id), tactic: 'balanced' },
      { players: [a.player, b.player], chemistry: chemistryOf(them, a.player.id, b.player.id), tactic: 'balanced' },
    ];
    const seat = left === me ? 0 : 1;
    const fatigue: [number, number, number, number] = [0, 0, 0, 0];
    fatigue[seat] = startFatigue(next.fatigue);
    const setup = { seed: rng.int(1e9), pairs, conditions, fatigue };
    const score = play({ setup, state: new Match(setup).save() }, seat, bot);
    const won = score.winner === 0;
    next = bookOwnMatch(next, {
      kind: 'tournament',
      partner: partner.player,
      opponents: [a.player, b.player],
      won,
      sets: score.sets.map(([x, y]) => [x, y]),
    }).career;
    if (!won) break;
  }
  return next;
}

function playBreak(c: Career, bot: CareerBot): Career {
  const offer = c.break!.offers.filter((o) => o.role !== 'newcomer').at(-1) ?? c.break!.offers[0];
  let next = bot.moves && offer ? acceptOffer(c, offer.club.squad.id) : c;
  for (const id of next.break!.asking) next = answerMate(next, id, true).career;
  if (next.break!.candidates) {
    // A full squad makes room when somebody clearly better is at the door.
    const last = strongest(mySquad(next), 9).filter((m) => m.player.id !== ME).at(-1)!;
    const better = next.break!.candidates.some((x) => x.member.player.rating < last.player.rating - 0.4);
    if (mySquad(next).members.length === 9 && better) next = letGo(next, last.player.id);
    const { min, max } = picksFor(mySquad(next));
    const wanted = Math.max(min, Math.min(max, 8 - mySquad(next).members.length));
    const best = [...next.break!.candidates].sort((a, b) => a.member.player.rating - b.member.player.rating).slice(0, wanted);
    next = chooseCandidates(next, best.map((x) => x.member.player.id));
  }
  return startCompetition(next);
}

/** Does the next thing the career is waiting for. */
export function botStep(c: Career, bot: CareerBot = GOOD_BOT): Career {
  switch (c.phase) {
    case 'week':
      return spendWeek(c, botWeek(c, bot)).career;
    case 'matchDay':
      return playDay(c, bot);
    case 'tournament':
      return startBreak(playWeekend(c, bot));
    case 'break':
      return playBreak(c, bot);
  }
}
