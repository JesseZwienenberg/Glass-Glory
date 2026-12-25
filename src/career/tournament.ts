/**
 * The knock-out weekend after the fifth match day: eight pairs, a partner of your choice, and legs
 * that carry over from one match to the next. Everybody in the draw is somebody from a club in the
 * career, and every match is played by the engine.
 */
import { Match, autoMatch, type MatchState } from '../sim/match.ts';
import type { Conditions } from '../sim/physics.ts';
import { ratingChange, type Pair } from '../sim/rating.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { STYLE_TACTICS } from '../team/content/tactics.ts';
import { absentees, prepareMatch } from '../team/day.ts';
import { sidesFor } from '../team/lineup.ts';
import type { Newcomer } from '../team/recruit.ts';
import { learned } from '../team/scouting.ts';
import { chemistryOf, grownChemistry, pairKey, round3 } from '../team/squad.ts';
import type { LineUp, MatchDay, Member, PairPlan, Side, Squad } from '../team/types.ts';
import { clubOf, meIn, mySquad, strongest, withSquad } from './clubs.ts';
import { conditionsOn } from './conditions.ts';
import {
  AFTER_LINES, BREATHER_SPECS, HOPES_LINES, OPPONENT_LINES, PARTNER_CATCH, PARTNER_PITCH, ROUND_NAMES, TOURNAMENT_NAMES, WITHDRAWN_LINES,
} from './content/tournaments.ts';
import { bookOwnMatch, startFatigue, type OwnResult } from './day.ts';
import { applyEffects } from './effects.ts';
import { startBreak } from './market.ts';
import { firstName } from './people.ts';
import { BEST_RATING } from './rating.ts';
import { ME, type Breather, type Career, type Club, type CupMatch, type CupPair, type CupResult, type Effect, type Tournament } from './types.ts';

const PAIRS = 8;
const LAST_ROUND = ROUND_NAMES.length - 1;

export const WEEKEND = {
  /** Share of the tiredness at the end of a match that is still there at the start of the next one. */
  carry: 0.4,
  /** What lying down leaves of that. */
  rested: 0.8,
  /** What you learn from watching the next opponents, as in `learned`. */
  watched: 0.6,
  /** What a good talk is worth in matches together, for this weekend only. */
  talk: 5,
  /** People outside your team who are at most this much better than you say yes. */
  reach: 1,
  outsiders: 3,
  /** Chance that somebody stronger than all your team-mates is looking for a partner, and how much stronger. */
  star: { chance: 0.7, from: 0.1, to: 0.4 },
} as const;

const weekendSeed = (c: Career, tag: number): number => hash(c.seed, c.calendar.count, tag);
/** Takes turns, so that a line comes back only when all others have been used. `n` counts the times. */
const turn = <T>(c: Career, lines: readonly T[], n: number): T => lines[((hash(c.seed, lines.length, 439) >>> 0) + n) % lines.length]!;
const fill = (line: string, words: Record<string, string | number>): string => line.replace(/\{(\w+)\}/g, (_, k: string) => String(words[k] ?? ''));

/** The club somebody plays for, anywhere in the career. */
function homeOf(c: Career, id: string): Club {
  const club = Object.values(c.clubs).find((x) => x.squad.members.some((m) => m.player.id === id));
  if (!club) throw new Error(`${id} is not around`);
  return club;
}
const isMate = (c: Career, id: string): boolean => mySquad(c).members.some((m) => m.player.id === id);
const personIn = (c: Career, id: string): Member => homeOf(c, id).squad.members.find((m) => m.player.id === id)!;

export interface Announcement {
  name: string;
  /** Whose courts it is played on. */
  host: Club;
  conditions: Conditions;
}

/** The tournament of this competition. Known from the start of the week before it. */
export function tournamentOf(c: Career): Announcement | null {
  if (c.phase !== 'tournament' && !(c.phase === 'week' && c.calendar.week === 5)) return null;
  const rng = new Rng(weekendSeed(c, 411));
  const { season } = c.calendar;
  const host = clubOf(c, rng.pick(c.pool.clubs));
  return { name: rng.pick(TOURNAMENT_NAMES[season]), host, conditions: conditionsOn(host.court, season, weekendSeed(c, 413)) };
}

/** Matches together, as far as the career remembers. */
const together = (c: Career, id: string): { n: number; w: number } => {
  const all = c.matches.filter((m) => m.partner.id === id);
  return { n: all.length, w: all.filter((m) => m.won).length };
};

/**
 * How well you play with somebody from any club. The team keeps count of its own pairs; with
 * others it follows from the matches you have played together.
 */
export function chemistryWith(c: Career, id: string): number {
  const squad = mySquad(c);
  return squad.members.some((m) => m.player.id === id) ? chemistryOf(squad, ME, id) : grown(c, id, 0, together(c, id).n);
}

/** Chemistry that starts at `from` after this many more matches together. */
const grown = (c: Career, id: string, from: number, matches: number): number =>
  matches === 0 ? from : grownChemistry({ id: '', name: '', members: [meIn(c), personIn(c, id)], chemistry: { [pairKey(ME, id)]: from } }, ME, id, matches);

/** Somebody who would play the tournament with you. */
export interface Partner {
  member: Member;
  club: Club;
  /** Not from your own team. */
  outside: boolean;
  chemistry: number;
  pitch: string;
  catch: string;
  /** A team-mate who counts on it says so. Choosing somebody else costs some of their good mood. */
  hopes: string | null;
}

/** Team-mates who count on being asked: whoever likes you best, and the one you play with most. */
function hopeful(c: Career, mates: readonly Member[]): string[] {
  const know = (m: Member): number => chemistryOf(mySquad(c), ME, m.player.id);
  const usual = [...mates].sort((a, b) => know(b) - know(a))[0];
  return mates.filter((m) => m.favourite === ME || (m === usual && know(m) >= 0.35)).map((m) => m.player.id);
}

/** Your own people who are free this weekend. */
function matesOf(c: Career): Member[] {
  const squad = mySquad(c);
  const away = absentees(squad, weekendSeed(c, 415), ME);
  return squad.members.filter((m) => m.player.id !== ME && !away.includes(m.player.id));
}

/** What an outsider has that your own team has not, compared with the team-mates who are free. */
function edgeOver(mates: readonly Member[], mine: Side, p: Member['player']): 'star' | 'missing' | null {
  const best = (of: readonly Member[]): number => Math.min(...of.map((m) => m.player.rating));
  if (p.rating < best(mates) - 0.05) return 'star';
  return p.side !== mine && p.rating < best(mates.filter((m) => m.player.side === p.side)) - 0.05 ? 'missing' : null;
}

/** People from other clubs who say yes: often a star, somebody for the side your team lacks, and old acquaintances. */
function outsidersFor(c: Career, mates: readonly Member[], wanted: readonly string[]): Member[] {
  const me = meIn(c).player;
  const best = Math.min(...mates.map((m) => m.player.rating));
  const all = Object.values(c.clubs)
    .filter((x) => x.squad.id !== c.club)
    .flatMap((x) => x.squad.members.filter((m) => wanted.includes(m.player.id) || strongest(x.squad, 4).includes(m)))
    .filter((m) => me.rating - m.player.rating <= WEEKEND.reach)
    .map((m) => {
      const { id, rating, side } = m.player;
      const met = c.matches.some((x) => x.opponents.some((o) => o.id === id));
      const appeal =
        0.12 * Math.min(8, together(c, id).n) + (met ? 0.35 : 0) + (wanted.includes(id) ? 0.5 : 0) + (side === me.side ? 0 : 0.3) -
        // Nobody asks somebody who is a lot weaker than their own team-mates.
        Math.abs(best - rating) + 0.35 * new Rng(hash(weekendSeed(c, 417), hashText(id))).next();
      return { m, appeal };
    })
    .sort((a, b) => b.appeal - a.appeal)
    .map(({ m }) => m);
  const { chance, from, to } = WEEKEND.star;
  const better = (m: Member): number => best - m.player.rating;
  const stars = new Rng(weekendSeed(c, 441)).next() < chance ? all.filter((m) => better(m) >= from && better(m) <= to) : [];
  const picked = [stars[0], all.find((m) => m !== stars[0] && edgeOver(mates, me.side, m.player) === 'missing')].filter((m) => m !== undefined);
  // The other places are for people who are not stronger than everybody you have.
  const others = all.filter((m) => !picked.includes(m)).sort((a, b) => Number(better(a) >= from) - Number(better(b) >= from));
  return [...picked, ...others].slice(0, WEEKEND.outsiders);
}

/**
 * Everybody who would like to play with you: your own team, and a few people from other clubs.
 * `wanted` are ids that belong in the story, such as rivals.
 */
export function partnersFor(c: Career, wanted: readonly string[] = []): Partner[] {
  if (!tournamentOf(c)) return [];
  const me = meIn(c).player;
  const mates = matesOf(c);
  const hoping = hopeful(c, mates);
  const said = new Set<string>();
  return [...mates, ...outsidersFor(c, mates, wanted)].map((member): Partner => {
    const { player: p } = member;
    // The whole list is on one screen, and next season there is another one.
    const say = (lines: readonly string[]): string => {
      const at = Array.from(lines, (_, i) => turn(c, lines, 3 * c.seasons.length + i));
      const line = at.find((l) => !said.has(l)) ?? at[said.size % at.length]!;
      said.add(line);
      return fill(line, { name: firstName(p.name), side: p.side, ...together(c, p.id) });
    };
    const chemistry = chemistryWith(c, p.id);
    const met = c.matches.findLast((m) => m.week > c.calendar.count - 52 && m.opponents.some((o) => o.id === p.id));
    const outside = !mates.includes(member);
    const better = me.rating - p.rating;
    const pitch =
      (outside && edgeOver(mates, me.side, p)) || (better > 0.3 ? 'stronger' : together(c, p.id).n >= 3 ? 'together' : chemistry >= 0.5 ? 'settled' : outside && met ? (met.won ? 'lost' : 'won') : p.side !== me.side ? 'side' : 'keen');
    const flaw =
      member.sore === ME ? 'sore' : p.side === me.side ? 'sameSide' : chemistry < 0.12 ? 'stranger' : member.form < -0.4 ? 'form' : better < -0.3 ? 'weaker' : better > 0.3 ? 'rating' : 'none';
    return {
      member, club: homeOf(c, p.id), outside, chemistry,
      pitch: say(PARTNER_PITCH[pitch]),
      catch: say(PARTNER_CATCH[flaw]),
      hopes: hoping.includes(p.id) ? say(HOPES_LINES) : null,
    };
  });
}

/** The draw of this weekend, or null before you have entered. */
export const drawOf = (c: Career): Tournament | null => (c.phase === 'tournament' && c.tournament?.week === c.calendar.count ? c.tournament : null);

function entered(c: Career): Tournament {
  const t = drawOf(c);
  if (!t) throw new Error('You have not entered a tournament');
  return t;
}

/** A pair from one club: two of their best four who fit, with `wanted` people first. */
function pairFrom(club: Club, taken: ReadonlySet<string>, wanted: readonly string[], seed: number): CupPair | null {
  const rng = new Rng(hash(seed, hashText(club.squad.id), 421));
  const away = absentees(club.squad, hash(seed, 423));
  const free = club.squad.members.filter((m) => !taken.has(m.player.id) && (wanted.includes(m.player.id) || !away.includes(m.player.id)));
  const best = strongest({ ...club.squad, members: free }, 4);
  const star = free.find((m) => wanted.includes(m.player.id));
  if (star && !best.includes(star)) best.push(star);
  let found: [Member, Member] | null = null;
  let top = -Infinity;
  best.forEach((a, i) => {
    for (const b of best.slice(i + 1)) {
      const [x, y] = [a.player, b.player];
      const score =
        0.6 * chemistryOf(club.squad, x.id, y.id) - (x.side === y.side ? 0.35 : 0) - 0.25 * (x.rating + y.rating) + (a === star || b === star ? 9 : 0) + 0.3 * rng.tri();
      if (score > top) [top, found] = [score, [a, b]];
    }
  });
  if (!found) return null;
  const [left, right] = sidesFor(...(found as [Member, Member]));
  return { players: [left.player.id, right.player.id], tactic: rng.pick(STYLE_TACTICS[rng.pick([left, right]).player.style]) };
}

/** One pair per team in the pool, your own included, and one from further up when you know a team there. */
function opponentsFor(c: Career, partner: string, wanted: readonly string[], seed: number): CupPair[] {
  const taken = new Set([ME, partner]);
  const out: CupPair[] = [];
  const add = (club: Club): void => {
    if (out.length >= PAIRS - 1) return;
    const pair = pairFrom(club, taken, wanted.filter((id) => !taken.has(id)), hash(seed, out.length));
    if (!pair) return;
    pair.players.forEach((id) => taken.add(id));
    out.push(pair);
  };
  const rng = new Rng(hash(seed, 425));
  const pool = shuffled(c.pool.clubs.filter((id) => id !== c.club), rng).map((id) => clubOf(c, id));
  const near = Object.values(c.clubs)
    .filter((x) => !c.pool.clubs.includes(x.squad.id) && Math.abs(x.division - c.pool.division) <= 1)
    .sort((x, y) => Number(hasAny(y, wanted)) - Number(hasAny(x, wanted)) || y.division - x.division || y.met - x.met);
  pool.forEach(add);
  add(clubOf(c));
  near.slice(0, 1).forEach(add);
  // The first competition has no old acquaintances yet, so some teams send a second pair.
  for (const club of [...pool, ...near]) add(club);
  if (out.length < PAIRS - 1) throw new Error('There are not enough pairs for a tournament');
  return out;
}
const hasAny = (club: Club, ids: readonly string[]): boolean => club.squad.members.some((m) => ids.includes(m.player.id));

function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Average rating of a pair. */
const strengthOf = (c: Career, p: CupPair): number => (personIn(c, p.players[0]).player.rating + personIn(c, p.players[1]).player.rating) / 2;

/** The best two can only meet in the final, the best four not before the semi-finals. The rest is luck. */
function drawn(c: Career, pairs: readonly CupPair[], seed: number): CupPair[] {
  const rng = new Rng(hash(seed, 427));
  const order = [...pairs].sort((a, b) => strengthOf(c, a) - strengthOf(c, b));
  const clubs = (p: CupPair): string[] => p.players.map((id) => homeOf(c, id).squad.id);
  let places: CupPair[] = [];
  for (let t = 0; t < 30; t++) {
    const [third, fourth] = shuffled([order[2]!, order[3]!], rng);
    const [a, b, d, e] = shuffled(order.slice(4), rng);
    places = [order[0]!, a!, b!, third!, fourth!, d!, e!, order[1]!];
    // Nobody drives an hour to play against their own club in the first round.
    if ([0, 2, 4, 6].every((i) => !clubs(places[i]!).some((x) => clubs(places[i + 1]!).includes(x)))) break;
  }
  return places;
}

/** Enters the tournament with this partner and makes the draw. */
export function enterTournament(c: Career, partner: string, wanted: readonly string[] = []): Career {
  if (c.phase !== 'tournament') throw new Error('There is no tournament now');
  if (drawOf(c)) throw new Error('You have already entered');
  const options = partnersFor(c, wanted);
  const chosen = options.find((p) => p.member.player.id === partner);
  if (!chosen) throw new Error(`${partner} is not free this weekend`);
  const seed = weekendSeed(c, 429);
  const [left, right] = sidesFor(meIn(c), chosen.member);
  const mine: CupPair = { players: [left.player.id, right.player.id], tactic: 'balanced' };
  const pairs = drawn(c, [mine, ...opponentsFor(c, partner, wanted, seed)], seed);
  const tournament: Tournament = {
    week: c.calendar.count,
    pairs,
    mine: pairs.indexOf(mine),
    partner,
    rounds: [[0, 2, 4, 6].map((i): CupMatch => ({ pairs: [i, i + 1], result: null }))],
    legs: { [ME]: startFatigue(c.fatigue) },
    breathers: [],
    live: null,
  };
  return applyEffects({ ...c, tournament }, [
    ...(chosen.outside ? [] : [{ kind: 'mood', who: partner, by: 0.1 } satisfies Effect]),
    ...options.filter((p) => p.hopes && p !== chosen).map((p): Effect => ({ kind: 'mood', who: p.member.player.id, by: chosen.outside ? -0.15 : -0.1 })),
  ]);
}

const winnerOf = (m: CupMatch): number => m.pairs[m.result!.winner];

/** The match you have to play now, or null when you are out or have won. */
function myPlace(t: Tournament): { round: number; index: number; seat: 0 | 1 } | null {
  const round = t.rounds.length - 1;
  const index = t.rounds[round]!.findIndex((m) => m.pairs.includes(t.mine) && !m.result);
  return index < 0 ? null : { round, index, seat: t.rounds[round]![index]!.pairs[0] === t.mine ? 0 : 1 };
}

/** How far you have come: null as long as you are still in the draw. */
export function reachedIn(t: Tournament): CupResult | null {
  if (myPlace(t)) return null;
  const last = t.rounds.findLastIndex((r) => r.some((m) => m.pairs.includes(t.mine)));
  const match = t.rounds[last]!.find((m) => m.pairs.includes(t.mine))!;
  if (last < LAST_ROUND) return last === 0 ? 'quarter' : 'semi';
  return winnerOf(match) === t.mine ? 'won' : 'final';
}

/** Everything to know before your next match. */
export interface Fixture {
  /** 0 is the quarter-final, 2 the final. */
  round: number;
  title: string;
  partner: Member;
  opponents: [Member, Member];
  /** Their clubs. Two people from your own team can be across the net. */
  club: Club;
  chemistry: number;
  /** Tired legs at the start, 0 to 1. */
  legs: { me: number; partner: number; opponents: [number, number] };
  /** How they got here. */
  line: string;
  /** Whether you still have time for a rest, a look or a talk. */
  breather: boolean;
}

export function fixtureOf(c: Career): Fixture | null {
  const t = entered(c);
  const place = myPlace(t);
  if (!place) return null;
  const { round, index, seat } = place;
  const other = t.rounds[round]![index]!.pairs[1 - seat]!;
  const { players } = t.pairs[other]!;
  const club = homeOf(c, players[0]);
  const legs = (id: string): number => t.legs[id] ?? 0;
  const before = round > 0 ? t.rounds[round - 1]!.find((m) => m.pairs.includes(other))! : null;
  const games = before?.result!.sets.reduce((s, [a, b]) => s + a + b, 0) ?? 0;
  const mood = club.squad.id === c.club ? 'mates' : !before ? 'first' : before.result!.sets.length === 3 ? 'hard' : games <= 16 ? 'easy' : 'normal';
  return {
    round,
    title: ROUND_NAMES[round]!,
    partner: personIn(c, t.partner),
    opponents: [personIn(c, players[0]), personIn(c, players[1])],
    club,
    chemistry: chemistryNow(c, t),
    legs: { me: legs(ME), partner: legs(t.partner), opponents: [legs(players[0]), legs(players[1])] },
    line: turn(c, OPPONENT_LINES[mood], c.seasons.length + round),
    breather: round > t.breathers.length && !t.live,
  };
}

const talksIn = (t: Tournament): number => t.breathers.filter((b) => b === 'talk').length;
const chemistryNow = (c: Career, t: Tournament): number => grown(c, t.partner, chemistryWith(c, t.partner), WEEKEND.talk * talksIn(t));

/** Uses the time before the next round. Once per round, and not before the first one. */
export function breathe(c: Career, what: Breather): { career: Career; line: string } {
  const t = entered(c);
  const next = fixtureOf(c);
  if (!next?.breather) throw new Error('There is no time for that now');
  // A round in which you did nothing stays empty, so that nobody saves up their breaks.
  const breathers = [...t.breathers, ...Array.from({ length: next.round - 1 - t.breathers.length }, () => null), what];
  const line = turn(c, BREATHER_SPECS[what].done, 2 * c.seasons.length + next.round);
  let career: Career = { ...c, tournament: { ...t, breathers } };
  if (what === 'rest') {
    const legs = { ...t.legs };
    for (const id of [ME, t.partner]) legs[id] = round3((legs[id] ?? 0) * WEEKEND.rested);
    career = { ...career, tournament: { ...career.tournament!, legs } };
  } else if (what === 'watch') {
    let { knowledge } = c;
    for (const m of next.opponents) knowledge = learned(knowledge, m.player.id, WEEKEND.watched);
    career = { ...career, knowledge };
  }
  return { career, line };
}

/** Team-mates take what they learned about each other back to the team. */
function closer(c: Career, partner: string, matches: number): Career {
  const squad = mySquad(c);
  if (!isMate(c, partner)) return c;
  return withSquad(c, { ...squad, chemistry: { ...squad.chemistry, [pairKey(ME, partner)]: grownChemistry(squad, ME, partner, matches) } });
}

/** One match as a match day with a single match, so that everything in `src/team` works on it. */
export interface CupDay {
  day: MatchDay;
  lineUp: LineUp;
  /** Always 0. Pass it on to `prepareMatch`, `Estimator` and the others. */
  match: 0;
}

/** You know your own team-mates, also when they are across the net. */
const OWN_TEAM = 0.9;

function cupDay(c: Career, t: Tournament, seed: number, us: Squad, ours: PairPlan, them: Squad, theirs: PairPlan): CupDay {
  const knowledge = { ...c.knowledge };
  for (const m of mySquad(c).members) knowledge[m.player.id] = Math.max(OWN_TEAM, knowledge[m.player.id] ?? 0);
  // A line-up has three matches. Here all three are the same one, and only the first is played.
  const three = (p: PairPlan): LineUp => [p, p, p];
  return {
    day: { seed, me: ours.left, us, them, theirLineUp: three(theirs), conditions: tournamentOf(c)!.conditions, knowledge, absent: [], requests: [], fatigue: t.legs },
    lineUp: three(ours),
    match: 0,
  };
}

const matchSeed = (c: Career, round: number, index: number): number => hash(weekendSeed(c, 435), round, index);
const planOf = ({ players: [left, right], tactic }: CupPair): PairPlan => ({ left, right, tactic });

/** Your plan for one match: your side, the tactic, and for `targetOne` whom. */
export interface CupPlan extends Pick<PairPlan, 'tactic' | 'target'> {
  side: Side;
}

/** The side that suits both of you best, to start from. */
export const usualSide = (t: Tournament): Side => (t.pairs[t.mine]!.players[0] === ME ? 'left' : 'right');

/**
 * Your next match. `prepareMatch(day, lineUp, match)` makes it ready for the engine, with you in
 * `seat`, and `new Estimator(day, lineUp, match)` says how it looks.
 */
export function cupMatchOf(c: Career, plan: CupPlan): CupDay & { seat: 0 | 1 } {
  const t = entered(c);
  const place = myPlace(t);
  if (!place) throw new Error('You have no more matches in this tournament');
  if (plan.tactic === 'targetOne' && plan.target === undefined) throw new Error('Choose whom to target');
  const them = t.pairs[t.rounds[place.round]![place.index]!.pairs[1 - place.seat]!]!;
  const seat = plan.side === 'left' ? 0 : 1;
  const ours: PairPlan = {
    left: seat === 0 ? ME : t.partner,
    right: seat === 0 ? t.partner : ME,
    tactic: plan.tactic,
    ...(plan.target === undefined ? {} : { target: plan.target }),
  };
  const us: Squad = { id: c.club, name: mySquad(c).name, members: [meIn(c), personIn(c, t.partner)], chemistry: { [pairKey(ME, t.partner)]: chemistryNow(c, t) } };
  const made = cupDay(c, t, matchSeed(c, place.round, place.index), us, ours, homeOf(c, them.players[0]).squad, planOf(them));
  return { ...made, day: { ...made.day, me: ME }, seat };
}

/** A match between two other pairs, or your own, as it was played. */
export interface CupScore {
  round: number;
  index: number;
  winner: 0 | 1;
  sets: [number, number][];
  /** Tired legs at the end: both of the first pair, then both of the second. */
  fatigue: number[];
}

function simulate(c: Career, t: Tournament, round: number, index: number): CupScore {
  const [a, b] = t.rounds[round]![index]!.pairs.map((i) => t.pairs[i]!) as [CupPair, CupPair];
  const { day, lineUp, match } = cupDay(c, t, matchSeed(c, round, index), homeOf(c, a.players[0]).squad, planOf(a), homeOf(c, b.players[0]).squad, planOf(b));
  const { score, fatigue } = autoMatch(prepareMatch(day, lineUp, match).setup).save();
  return { round, index, winner: score.winner!, sets: score.sets.map(([x, y]) => [x, y]), fatigue };
}

/** The other matches of this round. At most three simulated matches: run it in a worker. */
export function playOthers(c: Career): CupScore[] {
  const t = entered(c);
  const round = t.rounds.length - 1;
  return t.rounds[round]!.flatMap((m, index) => (m.result || m.pairs.includes(t.mine) ? [] : [simulate(c, t, round, index)]));
}

/** Ratings of a match without you. */
function rated(c: Career, winners: CupPair, losers: CupPair, sets: readonly [number, number][]): Career {
  const ratings = (p: CupPair): Pair => p.players.map((id) => personIn(c, id).player.rating) as [number, number];
  const change = ratingChange(ratings(winners), ratings(losers), sets);
  let next = c;
  for (const [pair, by] of [[winners, change.winners], [losers, change.losers]] as const) {
    const { squad } = homeOf(next, pair.players[0]);
    const members = squad.members.map((m) => (pair.players.includes(m.player.id) ? { ...m, player: { ...m.player, rating: Math.max(BEST_RATING, m.player.rating + by) } } : m));
    next = withSquad(next, { ...squad, members });
  }
  return next;
}

/** Writes one result into the draw. When the round is complete, the next one is made. */
function written(t: Tournament, s: CupScore): Tournament {
  const m = t.rounds[s.round]![s.index]!;
  const legs = { ...t.legs };
  m.pairs.flatMap((i) => t.pairs[i]!.players).forEach((id, i) => (legs[id] = round3(WEEKEND.carry * s.fatigue[i]!)));
  const round = t.rounds[s.round]!.map((x, i): CupMatch => (i === s.index ? { ...x, result: { winner: s.winner, sets: s.sets } } : x));
  const rounds = t.rounds.map((r, i) => (i === s.round ? round : r));
  if (s.round < LAST_ROUND && round.every((x) => x.result)) {
    const through = round.map(winnerOf);
    rounds.push(Array.from({ length: through.length / 2 }, (_, i): CupMatch => ({ pairs: [through[2 * i]!, through[2 * i + 1]!], result: null })));
  }
  return { ...t, rounds, legs };
}

function bookOthers(c: Career, scores: readonly CupScore[]): Career {
  let next = c;
  for (const s of scores) {
    const t = entered(next);
    const pairs = t.rounds[s.round]![s.index]!.pairs.map((i) => t.pairs[i]!) as [CupPair, CupPair];
    const sets = s.winner === 0 ? s.sets : s.sets.map(([a, b]): [number, number] => [b, a]);
    next = rated({ ...next, tournament: written(t, s) }, pairs[s.winner]!, pairs[1 - s.winner]!, sets);
  }
  return next;
}

export interface RoundReport {
  round: number;
  won: boolean;
  /** Null when there is another match to play. */
  reached: CupResult | null;
  mine: OwnResult;
  /** How well you know your partner, before and after. */
  chemistry: { from: number; to: number };
  line: string;
}

/**
 * Books your own match and the others of the round. `end` is the state of your finished match, with
 * you as team 0 and in `seat`: `match.save()`, or `state` of its `SessionSave`.
 */
export function bookRound(c: Career, end: MatchState, seat: 0 | 1, others: readonly CupScore[] = playOthers(c)): { career: Career; report: RoundReport } {
  const t = entered(c);
  const place = myPlace(t);
  if (!place) throw new Error('You have no more matches in this tournament');
  if (end.score.winner === null) throw new Error('This match is still being played');
  const { round, index } = place;
  const won = end.score.winner === 0;
  const sets = end.score.sets.map(([a, b]): [number, number] => [a, b]);
  const them = t.pairs[t.rounds[round]![index]!.pairs[1 - place.seat]!]!;
  const [a, b] = them.players.map((id) => personIn(c, id).player);
  const from = chemistryNow(c, t);
  const own = bookOwnMatch(c, { kind: 'tournament', partner: personIn(c, t.partner).player, opponents: [a!, b!], won, sets });

  // The draw keeps everything in the order of its own pairs, also when you were on the other side.
  const legs = [end.fatigue[seat]!, end.fatigue[1 - seat]!];
  const ours = t.pairs[t.mine]!.players[0] === ME ? legs : legs.toReversed();
  const theirs = end.fatigue.slice(2);
  const first = place.seat === 0;
  const score: CupScore = {
    round,
    index,
    winner: won === first ? 0 : 1,
    sets: first ? sets : sets.map(([x, y]) => [y, x]),
    fatigue: first ? [...ours, ...theirs] : [...theirs, ...ours],
  };
  let career = closer({ ...own.career, tournament: written({ ...t, live: null }, score) }, t.partner, 1);
  career = applyEffects(career, won && isMate(c, t.partner) ? [{ kind: 'mood', who: t.partner, by: 0.06 }] : []);
  career = bookOthers(career, others);
  const after = entered(career);
  const reached = won && round < LAST_ROUND ? null : reachedIn(after);
  return {
    career,
    report: {
      round, won, reached,
      mine: own.mine,
      chemistry: { from, to: chemistryNow(career, after) },
      line: turn(c, AFTER_LINES[reached ?? 'through'], (reached ? 1 : 2) * c.seasons.length + round),
    },
  };
}

/**
 * Stops before your next match: the other pair goes through without playing, and your rating stays
 * as it is. A match that has started has to be finished; `playForMe` can do that.
 */
export function withdraw(c: Career): { career: Career; line: string } {
  const t = entered(c);
  const place = myPlace(t);
  if (!place) throw new Error('You have no more matches in this tournament');
  if (t.live) throw new Error('Finish this match first');
  const { round, index, seat } = place;
  const tournament = written(t, { round, index, winner: seat === 0 ? 1 : 0, sets: [], fatigue: [0, 0, 0, 0] });
  const line = turn(c, WITHDRAWN_LINES, c.seasons.length);
  return { career: applyEffects({ ...c, tournament }, isMate(c, t.partner) ? [{ kind: 'mood', who: t.partner, by: -0.15 }] : []), line };
}

/** Lets the AI play your next match, or finish the one that is `live`. The result goes to `bookRound`. */
export function playForMe(c: Career, plan: CupPlan = { side: usualSide(entered(c)), tactic: 'balanced' }): { end: MatchState; seat: 0 | 1 } {
  const { live } = entered(c);
  const { day, lineUp, match, seat } = cupMatchOf(c, plan);
  const { setup, state } = live ?? prepareMatch(day, lineUp, match);
  const m = new Match(setup, structuredClone(state));
  while (!m.over) m.autoPoint();
  return { end: m.save(), seat: live ? (live.me as 0 | 1) : seat };
}

/** Plays the rest of the draw after you are out, so there is a winner. At most three matches: use a worker. */
export function playOut(c: Career): Career {
  let next = c;
  for (let open = playOthers(next); open.length > 0; open = playOthers(next)) next = bookOthers(next, open);
  if (!reachedIn(entered(next))) throw new Error('You are still in the draw');
  return next;
}

/** The pair that won, or null when the final has not been played. */
export function championsOf(t: Tournament): CupPair | null {
  const final = t.rounds[LAST_ROUND]?.[0];
  return final?.result ? t.pairs[winnerOf(final)]! : null;
}

/** What a good weekend does besides the rating. */
function spoils(t: Tournament, reached: CupResult, mate: boolean): Effect[] {
  // Nobody celebrates a final that was not played: a walkover has no sets.
  if ((reached !== 'won' && reached !== 'final') || t.rounds[LAST_ROUND]![0]!.result!.sets.length === 0) return [];
  const won = reached === 'won';
  return [
    { kind: 'form', who: ME, by: won ? 0.4 : 0.2 },
    // A cup for the club is everybody's cup. One won with a stranger is a story at the bar.
    ...(mate ? ([{ kind: 'mood', who: 'everybody', by: won ? 0.12 : 0.05 }, { kind: 'bond', by: won ? 0.05 : 0.02 }, { kind: 'mood', who: t.partner, by: 0.1 }] satisfies Effect[]) : []),
  ];
}

/** Ends the weekend and opens the break. Also works for somebody who did not enter. */
export function closeTournament(c: Career, source?: Newcomer): Career {
  if (!drawOf(c)) return { ...startBreak(c, source), tournament: null };
  const done = playOut(c);
  const t = entered(done);
  const reached = reachedIn(t)!;
  const { id, name, rating } = personIn(done, t.partner).player;
  const cup = { name: tournamentOf(done)!.name, partner: { id, name, rating }, reached };
  const next = startBreak(applyEffects(done, spoils(t, reached, isMate(done, t.partner))), source);
  return { ...next, tournament: null, seasons: next.seasons.map((s, i) => (i === next.seasons.length - 1 ? { ...s, cup } : s)) };
}
