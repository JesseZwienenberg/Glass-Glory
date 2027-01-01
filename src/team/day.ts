/** A match day from the invitation to the league table: set it up, play it, settle it. */
import { Match, autoMatch, type MatchSetup, type MatchState } from '../sim/match.ts';
import type { Conditions } from '../sim/physics.ts';
import { ratingChange } from '../sim/rating.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import type { Format, Score } from '../sim/score.ts';
import type { SimPair } from '../sim/types.ts';
import { fieldedPair } from './comfort.ts';
import { PERSONALITY_SPECS } from './content/personalities.ts';
import { traitSum } from './content/traits.ts';
import { makePlayer } from '../sim/players.ts';
import { captainsLineUp, matchOf, pairRating, problemsWith } from './lineup.ts';
import { opinionsOn } from './opinions.ts';
import { granted, makeRequests } from './requests.ts';
import type { Newcomer } from './recruit.ts';
import { SQUAD_MIN, chemistryOf, clamp, grownChemistry, memberOf, newMember, pairKey, round3 } from './squad.ts';
import type { DayResult, Knowledge, LineUp, MatchDay, MatchResult, Member, MoodChange, PairPlan, Squad } from './types.ts';

export interface DayInput {
  seed: number;
  me: string;
  us: Squad;
  them: Squad;
  conditions: Conditions;
  knowledge?: Knowledge;
  fatigue?: Record<string, number>;
  /** Where somebody comes from who fills in for a day. */
  invent?: Newcomer;
  format?: Format;
}

/** One person can be replaced for a day, so at least this many of our own have to turn up. */
const OWN_LEAST = SQUAD_MIN - 1;

/**
 * Who cannot come today. At least five people do, and you are one of them. When too many are away
 * at once, the ones who are away most often stay away: their excuses are better.
 */
export function absentees(squad: Squad, seed: number, me?: string): string[] {
  return squad.members
    .filter((m) => m.player.id !== me)
    .map((m) => ({ m, roll: new Rng(hash(seed, hashText(m.player.id), 61)).next() }))
    .filter(({ m, roll }) => roll > m.availability)
    .sort((a, b) => a.m.availability - b.m.availability || b.roll - a.roll)
    .slice(0, Math.max(0, squad.members.length - OWN_LEAST))
    .map(({ m }) => m.player.id);
}

/** How much weaker than our weakest player somebody from the club's second team is. */
const GUEST_GAP = 0.3;

/** The squad for today. With five people left, somebody from the second team fills in. */
function withGuest(squad: Squad, absent: readonly string[], seed: number, invent: Newcomer): Squad {
  if (squad.members.length - absent.length >= SQUAD_MIN) return squad;
  const weakest = Math.max(...squad.members.map((m) => m.player.rating));
  const player = invent({ id: `${squad.id}-guest-${(seed >>> 0).toString(36)}`, rating: Math.min(8.95, weakest + GUEST_GAP) });
  return { ...squad, members: [...squad.members, newMember(player, { guest: true, expects: 0 })] };
}

export function createMatchDay(o: DayInput): MatchDay {
  const { seed, me, conditions, knowledge = {}, invent = makePlayer } = o;
  const absent = absentees(o.us, seed, me);
  const theirAbsent = absentees(o.them, seed);
  const us = withGuest(o.us, absent, seed, invent);
  const them = withGuest(o.them, theirAbsent, seed, invent);
  return {
    seed,
    me,
    us,
    them,
    theirLineUp: captainsLineUp(them, seed, theirAbsent),
    conditions,
    knowledge,
    absent,
    theirAbsent,
    requests: makeRequests(us, me, absent, seed),
    ...(o.fatigue ? { fatigue: o.fatigue } : {}),
    ...(o.format ? { format: o.format } : {}),
  };
}

/** When a captain says "target one of them", it is the one with the higher rating, so the weaker one. */
function aimed(plan: PairPlan, against: PairPlan, theirs: Squad): PairPlan {
  if (plan.tactic !== 'targetOne' || plan.target !== undefined) return plan;
  const left = memberOf(theirs, against.left).player.rating;
  const right = memberOf(theirs, against.right).player.rating;
  return { ...plan, target: left > right ? 0 : 1 };
}

/** Opponents have heard a little about you too. */
const THEY_KNOW = 0.15;

export interface PreparedMatch {
  setup: MatchSetup;
  /** Start with `new Match(setup, state)`: it carries what scouting has found out. */
  state: MatchState;
}

function prepare(setup: MatchSetup, weKnow: [number, number], theyKnow: [number, number]): PreparedMatch {
  const state = new Match(setup).save();
  state.known = [weKnow, theyKnow];
  return { setup, state };
}

const SERVE_ORDERS = [
  [0, 2, 1, 3],
  [2, 0, 3, 1],
] as const;

/** One of the three matches of the day, ready for the engine. We are team 0. */
export function prepareMatch(day: MatchDay, lineUp: LineUp, match: number): PreparedMatch {
  const theirs = day.theirLineUp[match]!;
  const seed = hash(day.seed, match, 71);
  const pairs: [SimPair, SimPair] = [
    fieldedPair(day.us, lineUp[match]!),
    fieldedPair(day.them, aimed(theirs, lineUp[match]!, day.us)),
  ];
  const know = (id: string): number => day.knowledge[id] ?? 0;
  const setup: MatchSetup = { seed, pairs, conditions: day.conditions, serveOrder: [...SERVE_ORDERS[seed & 1]!], ...(day.format && { format: day.format }) };
  if (day.fatigue) setup.fatigue = [lineUp[match]!.left, lineUp[match]!.right, theirs.left, theirs.right].map((id) => day.fatigue![id] ?? 0) as [number, number, number, number];
  return prepare(
    setup,
    [know(theirs.left), know(theirs.right)],
    [THEY_KNOW, THEY_KNOW],
  );
}

/** Where you play: the match, and seat 0 (left) or 1 (right). */
export function mySeat(day: Pick<MatchDay, 'me'>, lineUp: LineUp): { match: number; seat: 0 | 1 } {
  const match = matchOf(lineUp, day.me);
  if (match < 0) throw new Error('You are not in this line-up');
  return { match, seat: lineUp[match]!.left === day.me ? 0 : 1 };
}

export function resultOf(day: MatchDay, lineUp: LineUp, match: number, score: Score): MatchResult {
  if (score.winner === null) throw new Error('This match is still being played');
  const ours = lineUp[match]!;
  const theirs = day.theirLineUp[match]!;
  return {
    match,
    ours: [ours.left, ours.right],
    theirs: [theirs.left, theirs.right],
    won: score.winner === 0,
    sets: score.sets.map(([a, b]) => [a, b]),
  };
}

export interface Settled {
  us: Squad;
  them: Squad;
  result: DayResult;
}

/** Books a finished match day: league points, ratings, chemistry and feelings. */
export function settleDay(
  day: MatchDay,
  lineUp: LineUp,
  results: readonly MatchResult[],
  /** Number of instructions shouted during each match. */
  shouts: readonly number[] = [],
): Settled {
  const problems = problemsWith(day, lineUp);
  if (problems.length > 0) throw new Error(problems[0]!.line);
  const matches = [0, 1, 2].map((i) => {
    const r = results.find((x) => x.match === i);
    if (!r) throw new Error(`Match ${i + 1} has no result`);
    return r;
  }) as DayResult['matches'];
  const matchesWon = matches.filter((r) => r.won).length;
  const dayWon = matchesWon >= 2;

  const ratings: Record<string, number> = {};
  for (const r of matches) {
    const ours = r.ours.map((id) => memberOf(day.us, id).player.rating) as [number, number];
    const theirs = r.theirs.map((id) => memberOf(day.them, id).player.rating) as [number, number];
    const sets = r.won ? r.sets : r.sets.map(([a, b]) => [b, a] as const);
    const change = r.won ? ratingChange(ours, theirs, sets) : ratingChange(theirs, ours, sets);
    for (const id of r.ours) ratings[id] = r.won ? change.winners : change.losers;
    for (const id of r.theirs) ratings[id] = r.won ? change.losers : change.winners;
  }

  const moods = moodChanges(day, lineUp, matches, shouts);
  const us = remembering(day, lineUp, blaming(day.me, lineUp, matches, booked(day.us, lineUp, day.absent, ratings, moods)));
  const them = booked(day.them, day.theirLineUp, day.theirAbsent ?? [], ratings, []);
  const guests = new Set(day.us.members.filter((m) => m.guest).map((m) => m.player.id));
  const chemistry = lineUp.filter((p) => !guests.has(p.left) && !guests.has(p.right)).map((p) => ({
    pair: pairKey(p.left, p.right),
    from: chemistryOf(day.us, p.left, p.right),
    to: chemistryOf(us, p.left, p.right),
  }));
  return {
    us,
    them,
    result: {
      matches,
      matchesWon,
      dayWon,
      points: { us: matchesWon + (dayWon ? 1 : 0), them: 3 - matchesWon + (dayWon ? 0 : 1) },
      ratings,
      moods,
      chemistry,
    },
  };
}

/** How many of their own lines people remember. */
const MEMORY = 14;

/** Everybody remembers what they said today, so they say something else next time. */
function remembering(day: MatchDay, lineUp: LineUp, squad: Squad): Squad {
  const spoken = [...day.requests, ...opinionsOn(day, lineUp)];
  const members = squad.members.map((m) => {
    const keys = spoken.flatMap((s) => (s.from === m.player.id && s.key ? [s.key] : []));
    return keys.length > 0 ? { ...m, said: [...(m.said ?? []), ...keys].slice(-MEMORY) } : m;
  });
  return { ...squad, members };
}

/** Whoever got the blame from a loud partner does not want that partner again, until the two win together. */
function blaming(me: string, lineUp: LineUp, matches: DayResult['matches'], squad: Squad): Squad {
  const members = squad.members.map((m) => {
    const id = m.player.id;
    const match = matchOf(lineUp, id);
    if (id === me || match < 0) return m;
    const plan = lineUp[match]!;
    const mateId = plan.left === id ? plan.right : plan.left;
    const mate = squad.members.find((x) => x.player.id === mateId);
    if (!matches[match]!.won) return mate && traitSum(mate, 'blame') < 0 ? { ...m, sore: mateId } : m;
    if (m.sore !== mateId) return m;
    const { sore: _, ...healed } = m;
    return healed;
  });
  return { ...squad, members };
}

/** The squad after a match day. */
function booked(
  squad: Squad,
  lineUp: LineUp,
  absent: readonly string[],
  ratings: Record<string, number>,
  moods: readonly MoodChange[],
): Squad {
  const chemistry = { ...squad.chemistry };
  for (const p of lineUp)
    if (!memberOf(squad, p.left).guest && !memberOf(squad, p.right).guest) chemistry[pairKey(p.left, p.right)] = grownChemistry(squad, p.left, p.right);
  const members = squad.members.filter((m) => !m.guest).map((m): Member => {
    const id = m.player.id;
    const played = matchOf(lineUp, id) >= 0;
    // Staying at home is your own choice, so it does not count as sitting out.
    const benched = !played && !absent.includes(id);
    const mood = moods.reduce((s, c) => (c.id === id ? s + c.delta : s), m.mood);
    return {
      ...m,
      player: { ...m.player, rating: m.player.rating + (ratings[id] ?? 0) },
      mood: round3(clamp(mood, -1, 1)),
      played: m.played + (played ? 1 : 0),
      satOut: m.satOut + (benched ? 1 : 0),
      benchRun: benched ? m.benchRun + 1 : 0,
    };
  });
  return { ...squad, members, chemistry };
}

const NTH = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth'];

/** How everybody except you feels about the day, with a reason for each change. */
function moodChanges(day: MatchDay, lineUp: LineUp, matches: DayResult['matches'], shouts: readonly number[]): MoodChange[] {
  const out: MoodChange[] = [];
  const dayWon = matches.filter((r) => r.won).length >= 2;
  const ratings = lineUp.map((p) => pairRating(day.us, p));
  const sacrificed = ratings[0]! > ratings[1]! && ratings[0]! > ratings[2]!;
  for (const m of day.us.members) {
    const id = m.player.id;
    if (id === day.me || m.guest || day.absent.includes(id)) continue;
    const spec = PERSONALITY_SPECS[m.personality];
    const add = (delta: number, why: string): void => {
      const d = round3(delta);
      if (d !== 0) out.push({ id, delta: d, why });
    };
    const request = day.requests.find((r) => r.from === id);
    if (request) {
      if (granted(request, day.us, lineUp)) add(0.12 * spec.asks, 'Got what they asked for');
      else add(-0.12 * spec.asks, 'Asked for something and did not get it');
    }
    const match = matchOf(lineUp, id);
    if (match !== 0) add(traitSum(m, 'notTop'), 'Match 1 went to somebody else');
    if (match < 0) {
      const run = m.benchRun + 1;
      if (request?.kind !== 'rest')
        add(-0.09 * spec.bench * (0.3 + m.expects) * (1 + 0.5 * m.benchRun), run === 1 ? 'Sat out today' : `${NTH[run] ?? 'Another'} match day in a row on the bench`);
      if (dayWon) add(0.03, 'The team won');
      continue;
    }
    const plan = lineUp[match]!;
    const result = matches[match]!;
    add((result.won ? 0.08 : -0.06) * spec.result, result.won ? 'Won their match' : 'Lost their match');
    if (dayWon) add(0.04, 'The team won');
    const side = plan.left === id ? 'left' : 'right';
    if (side !== m.player.side) add(-0.07 * m.oneSided, `Had to play on the ${side}`);
    const mate = memberOf(day.us, side === 'left' ? plan.right : plan.left);
    if (m.favourite === mate.player.id) add(0.05, 'Played with their favourite partner');
    if (!result.won) add(traitSum(mate, 'blame'), `Got the blame from ${mate.player.name}`);
    if (match === 0) {
      if (!sacrificed) add(spec.top, spec.top > 0 ? 'Trusted with match 1' : 'Match 1 was a bit much');
      else if (spec.top > 0) add(-spec.top, 'Felt like cannon fodder in match 1');
    }
    if ((shouts[match] ?? 0) > 0) add(spec.shout * shouts[match]!, spec.shout < 0 ? 'Does not like shouting from the bench' : 'Liked the help from the bench');
  }
  return out;
}

/** A tie between two computer teams. `a` is the home team and comes back as `us`. */
export function playFixture(a: Squad, b: Squad, seed: number, conditions: Conditions, invent?: Newcomer, format?: Format): Settled {
  const open = createMatchDay({ seed, me: '', us: a, them: b, conditions, ...(invent ? { invent } : {}), ...(format && { format }) });
  const lineUp = captainsLineUp(open.us, hash(seed, 1), open.absent).map((p, i) => aimed(p, open.theirLineUp[i]!, open.them)) as LineUp;
  const day: MatchDay = { ...open, me: lineUp[0].left, requests: [] };
  const results = [0, 1, 2].map((i) => {
    const { setup } = prepareMatch(day, lineUp, i);
    return resultOf(day, lineUp, i, autoMatch(setup).score);
  });
  return settleDay(day, lineUp, results);
}
