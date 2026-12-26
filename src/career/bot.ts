/**
 * Plays whole careers without a screen, to find dead ends and to measure how long the climb takes.
 * The bots only use what a player can see and do.
 */
import { LOANER, WEIGHTS, levelsIn, modelOf, type Steps } from '../data/rackets.ts';
import { signLevels } from '../data/signatures.ts';
import { Match, autoMatch } from '../sim/match.ts';
import type { Conditions } from '../sim/physics.ts';
import { tonight } from '../sim/racket.ts';
import { botChoice } from '../sim/bots.ts';
import { decide } from '../sim/policy.ts';
import { newChoice } from '../sim/rally.ts';
import { Rng, hash } from '../sim/rng.ts';
import { rivalsAround } from '../story/rivals.ts';
import { mySeat, prepareMatch, resultOf, type PreparedMatch } from '../team/day.ts';
import { captainsLineUp } from '../team/lineup.ts';
import { picksFor } from '../team/recruit.ts';
import { chemistryOf, memberOf } from '../team/squad.ts';
import type { LineUp, MatchDay } from '../team/types.ts';
import { meIn, mySquad, strongest } from './clubs.ts';
import { SESSION_SPECS } from './content/training.ts';
import { bookResult, conditionsOf, confirmLineUp, finishMatchDay, matchDayOf, playOtherTies } from './day.ts';
import { acceptOffer, answerMate, chooseCandidates, letGo, startCompetition } from './market.ts';
import { bookRound, breathe, closeTournament, cupMatchOf, drawOf, enterTournament, fixtureOf, partnersFor, tournamentOf, usualSide, type Partner } from './tournament.ts';
import { buy, improve, racketsOf, shopOf, stepsOf, take, weigh, workshopFor } from './rackets.ts';
import { learn, offerOf, wearBest } from './signatures.ts';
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
function play({ setup, state }: PreparedMatch, seat: number, bot: CareerBot): Match {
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
  return m;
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

/** Saves for the racket of the best shelf that fits, then has it improved, then buys something for other evenings. */
export function botShops(c: Career): Career {
  const { style } = meIn(c).player;
  const better = <T>(steps: (x: T) => Steps) => (a: T, b: T): T => (levelsIn(steps(b), style) > levelsIn(steps(a), style) ? b : a);
  let next = c;
  for (;;) {
    const open = shopOf(next).filter((o) => !o.locked);
    const mine = racketsOf(next);
    const best = Math.max(...mine.map((r) => modelOf(r.model).shelf));
    const above = open.filter((o) => o.price > 0 && o.model.shelf > best);
    const top = above.filter((o) => o.model.shelf === Math.max(...above.map((x) => x.model.shelf)));
    const wish = open.find((o) => o.price === 0) ?? (top.length ? top.reduce(better((o) => o.model.steps)) : undefined);
    if (wish) {
      if (!wish.affordable) return next;
      next = buy(next, wish.model.id);
      continue;
    }
    const favourite = mine.reduce(better((r) => stepsOf(r, 'even')));
    const shop = workshopFor(next, favourite);
    if (shop.price !== null) {
      if (!shop.affordable) return next;
      const { steps } = modelOf(favourite.model);
      next = improve(next, favourite.model, shop.open.reduce((a, b) => (steps[b] > steps[a] ? b : a)));
      continue;
    }
    const other = open.filter((o) => o.affordable && o.model.shelf === best).at(-1);
    if (!other) return next;
    next = buy(next, other.model.id);
  }
}

/** The racket for tonight, with the weights where they help most. */
export function botPicks(c: Career, evening: Conditions): Career {
  const { style } = meIn(c).player;
  const counts = tonight(evening);
  const { r, w } = racketsOf(c)
    .flatMap((r) => WEIGHTS.map((w) => ({ r, w, levels: levelsIn(stepsOf(r, w), style, counts) })))
    .reduce((a, b) => (b.levels > a.levels ? b : a));
  return r.model === LOANER ? take(c, LOANER) : weigh(take(c, r.model), r.model, w);
}

/** A signature for every new level: the one that suits them best. */
export function botLearns(c: Career): Career {
  const { style } = meIn(c).player;
  let next = c;
  for (let o = offerOf(next); o; o = offerOf(next)) next = learn(next, o.signs.reduce((a, b) => (signLevels(b.id, style) > signLevels(a.id, style) ? b : a)).id);
  return next;
}

/** Everything somebody can choose for this evening: the racket and the signatures. */
export const botPacks = (c: Career, conditions: Conditions): Career => wearBest(botPicks(c, conditions), conditions);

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

function playDay(from: Career, bot: CareerBot): Career {
  const c = botPacks(from, conditionsOf(from)!);
  const day = matchDayOf(c);
  const lineUp = botLineUp(day);
  let next = confirmLineUp(c, lineUp);
  const { match, seat } = mySeat(day, lineUp);
  for (const i of [0, 1, 2]) {
    const prepared = prepareMatch(day, lineUp, i);
    const score = i === match ? play(prepared, seat, bot).score : autoMatch(prepared.setup).score;
    next = bookResult(next, resultOf(day, lineUp, i, score));
  }
  return finishMatchDay(next, playOtherTies(next)).career;
}

/** The whole weekend: somebody good you know well, and a rest when the legs ask for it. */
function playWeekend(c: Career, bot: CareerBot): Career {
  const rng = new Rng(hash(c.seed, c.calendar.count, 403));
  const { side } = meIn(c).player;
  const worth = (p: Partner): number => -p.member.player.rating + 0.5 * p.chemistry + (p.member.player.side === side ? 0 : 0.2) - (p.hopes ? 0 : 0.1);
  const rivals = rivalsAround(c);
  const options = partnersFor(c, rivals);
  const partner = bot.training === 'random' ? rng.pick(options) : options.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  let next = enterTournament(botPacks(c, tournamentOf(c)!.conditions), partner.member.player.id, rivals);
  for (let f = fixtureOf(next); f; f = fixtureOf(next)) {
    if (f.breather) next = breathe(next, f.legs.me + f.legs.partner > 0.2 ? 'rest' : 'watch').career;
    const { day, lineUp, match, seat } = cupMatchOf(next, { side: usualSide(drawOf(next)!), tactic: 'balanced' });
    next = bookRound(next, play(prepareMatch(day, lineUp, match), seat, bot).save(), seat).career;
  }
  return closeTournament(next);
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
      return spendWeek(botShops(botLearns(c)), botWeek(c, bot)).career;
    case 'matchDay':
      return playDay(c, bot);
    case 'tournament':
      return playWeekend(c, bot);
    case 'break':
      return playBreak(c, bot);
  }
}
