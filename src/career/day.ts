/** Match days: the tie, the line-up, the results and the table. */
import { reachesLevel } from '../sim/levels.ts';
import { ratingChange, type Pair, type RatingChange } from '../sim/rating.ts';
import { hash } from '../sim/rng.ts';
import type { Conditions } from '../sim/physics.ts';
import type { Format } from '../sim/score.ts';
import type { SimPlayer } from '../sim/types.ts';
import { createMatchDay, mySeat, playFixture, settleDay } from '../team/day.ts';
import { problemsWith } from '../team/lineup.ts';
import { learned } from '../team/scouting.ts';
import type { DayResult, LineUp, MatchDay, MatchResult } from '../team/types.ts';
import { clubOf, meIn, mySquad, withMe, withSquad } from './clubs.ts';
import { conditionsOn } from './conditions.ts';
import { applyEffects } from './effects.ts';
import { inventPerson } from './people.ts';
import { placeOf, tieResult, turned } from './league.ts';
import { BEST_RATING, ratingStory, type RatingStory } from './rating.ts';
import { learnFromMatch } from './training.ts';
import { ME, type Career, type Club, type MatchRecord, type Person, type Squad, type Tie } from './types.ts';

/** Fatigue a match leaves behind for the next week. */
const MATCH_LOAD = 0.1;
/** What you learn about somebody by playing against them. */
const MET = 0.35;

const daySeed = (c: Career): number => hash(c.seed, c.calendar.count, 331);

/** The player's tie of this week, or null when there is no match day this week. */
export const nextTie = (c: Career): Tie | null =>
  c.phase === 'week' || c.phase === 'matchDay'
    ? (c.pool.rounds[c.calendar.week]?.find((t) => t.home === c.club || t.away === c.club) ?? null)
    : null;

/** The team we meet this week. */
export function opponentOf(c: Career): Club | null {
  const tie = nextTie(c);
  return tie && clubOf(c, tie.home === c.club ? tie.away : tie.home);
}

/** The conditions of this week's match day. Known when the week starts, so training can depend on them. */
export function conditionsOf(c: Career): Conditions | null {
  const tie = nextTie(c);
  return tie && conditionsOn(clubOf(c, tie.home).court, c.calendar.season, daySeed(c));
}

/** A heavy week makes for heavy legs, but nobody starts a match on their knees. */
export const startFatigue = (fatigue: number): number => Math.round(Math.max(0, fatigue - 0.2) * 0.25 * 1000) / 1000;

/** How the matches of this week are scored: once the line-up is confirmed nothing changes any more. */
const formatNow = (c: Career): Format | undefined => (c.day?.lineUp ? c.day.format : c.format);

/** The match day for `src/team`: requests, their line-up, who is absent. Always the same for the same career. */
export function matchDayOf(c: Career): MatchDay {
  const them = opponentOf(c);
  if (c.phase !== 'matchDay' || !them) throw new Error('There is no match day now');
  const format = formatNow(c);
  return createMatchDay({
    seed: daySeed(c),
    ...(format && { format }),
    me: ME,
    us: mySquad(c),
    them: them.squad,
    conditions: conditionsOf(c)!,
    knowledge: c.knowledge,
    fatigue: { [ME]: startFatigue(c.fatigue) },
    invent: inventPerson,
  });
}

/** Confirms the line-up. From here on the day can only be played. */
export function confirmLineUp(c: Career, lineUp: LineUp): Career {
  const problems = problemsWith(matchDayOf(c), lineUp);
  if (problems.length > 0) throw new Error(problems[0]!.line);
  if (c.day!.lineUp) throw new Error('The line-up is already confirmed');
  return { ...c, day: { ...c.day!, lineUp, ...(c.format && { format: c.format }) } };
}

/** Keeps the result of one of our three matches. */
export function bookResult(c: Career, result: MatchResult): Career {
  if (!c.day?.lineUp) throw new Error('There is no line-up yet');
  const results = [...c.day.results] as typeof c.day.results;
  results[result.match] = result;
  const mine = mySeat({ me: ME }, c.day.lineUp).match === result.match;
  return { ...c, day: { ...c.day, results, live: mine ? null : c.day.live } };
}

/** The other two ties of this round, by index in the round. Six simulated matches: run it in a worker. */
export interface OtherTie {
  index: number;
  home: Club['squad'];
  away: Club['squad'];
  result: NonNullable<Tie['result']>;
}

export function playOtherTies(c: Career): OtherTie[] {
  const seed = daySeed(c);
  return c.pool.rounds[c.calendar.week]!.flatMap((tie, index): OtherTie[] => {
    if (tie.home === c.club || tie.away === c.club) return [];
    const home = clubOf(c, tie.home);
    const s = hash(seed, index, 333);
    const { us, them, result } = playFixture(home.squad, clubOf(c, tie.away).squad, s, conditionsOn(home.court, c.calendar.season, s), inventPerson, formatNow(c));
    return [{ index, home: us, away: them, result: tieResult(result) }];
  });
}

/** What the player's own rating did, and what came with it. */
export interface OwnResult {
  record: MatchRecord;
  story: RatingStory;
  /** Levels reached for the first time with this match. Each one is worth a signature. */
  levels: number[];
}

export interface DayReport {
  result: DayResult;
  mine: OwnResult;
  place: { from: number; to: number };
}

const personOf = (p: SimPlayer): Person => ({ id: p.id, name: p.name, rating: p.rating });

/** Rating change of a match for our side, from ratings before it. */
function changeOf(us: Pair, them: Pair, won: boolean, sets: readonly [number, number][]): RatingChange {
  return won ? ratingChange(us, them, sets) : ratingChange(them, us, sets.map(([a, b]) => [b, a] as const));
}

/** Everything that follows from one own match except the rating itself, which must be booked already. */
function afterOwnMatch(c: Career, o: Omit<MatchRecord, 'week' | 'rating' | 'change'>, before: number): { career: Career; mine: OwnResult } {
  const change = changeOf([before, o.partner.rating], [o.opponents[0].rating, o.opponents[1].rating], o.won, o.sets);
  const story = ratingStory(before, change, o.won);
  const record: MatchRecord = { week: c.calendar.count, ...o, rating: before, change: story.change };
  let knowledge = c.knowledge;
  for (const p of o.opponents) knowledge = learned(knowledge, p.id, MET);
  const levels: number[] = [];
  for (let l = c.bestLevel - 1; l >= 1 && reachesLevel(story.after, l); l--) levels.push(l);
  const next = learnFromMatch({
    ...c,
    knowledge,
    bestLevel: c.bestLevel - levels.length,
    signatures: { ...c.signatures, toChoose: [...c.signatures.toChoose, ...levels] },
    matches: [...c.matches, record],
  });
  return { career: applyEffects(next, [{ kind: 'fatigue', by: MATCH_LOAD }]), mine: { record, story, levels } };
}

/** Nobody goes past the end of the scale. */
const onScale = (squad: Squad): Squad =>
  squad.members.every((m) => m.player.rating >= BEST_RATING)
    ? squad
    : { ...squad, members: squad.members.map((m) => ({ ...m, player: { ...m.player, rating: Math.max(BEST_RATING, m.player.rating) } })) };

/** Closes the match day: table, ratings, moods, chemistry. All three results must be booked. */
export function finishMatchDay(c: Career, others: readonly OtherTie[] = playOtherTies(c)): { career: Career; report: DayReport } {
  const day = matchDayOf(c);
  const { lineUp, results, calls } = c.day!;
  if (!lineUp || results.some((r) => r === null)) throw new Error('The match day is not finished');
  const { us, them, result } = settleDay(day, lineUp, results as MatchResult[], calls.map((x) => x.filter((v) => v !== null).length));
  const tie = nextTie(c)!;
  const from = placeOf(c.pool, c.club);
  const round = c.pool.rounds[c.calendar.week]!.map((t, i): Tie => {
    const r = t === tie ? tieResult(result) : others.find((o) => o.index === i)!.result;
    return { ...t, result: t === tie && t.away === c.club ? turned(r) : r };
  });
  let next: Career = {
    ...c,
    phase: 'week',
    day: null,
    calendar: { ...c.calendar, week: c.calendar.week + 1, count: c.calendar.count + 1 },
    pool: { ...c.pool, rounds: c.pool.rounds.map((r, i) => (i === c.calendar.week ? round : r)) },
  };
  for (const squad of [us, them, ...others.flatMap((o) => [o.home, o.away])]) next = withSquad(next, onScale(squad));

  const { match, seat } = mySeat(day, lineUp);
  const played = result.matches[match]!;
  const find = (id: string): Person => personOf([...day.us.members, ...day.them.members].find((m) => m.player.id === id)!.player);
  // The match belongs to the week it was played in, not to the next one.
  const own = afterOwnMatch(
    { ...next, calendar: c.calendar },
    {
      kind: 'league',
      partner: find(played.ours[1 - seat]!),
      opponents: [find(played.theirs[0]), find(played.theirs[1])],
      won: played.won,
      sets: played.sets,
    },
    meIn(c).player.rating,
  );
  next = { ...own.career, calendar: next.calendar };
  return { career: next, report: { result, mine: own.mine, place: { from, to: placeOf(next.pool, c.club) } } };
}

export interface OwnMatch {
  kind: 'tournament' | 'special';
  partner: SimPlayer;
  opponents: [SimPlayer, SimPlayer];
  won: boolean;
  /** Sets as [mine, theirs]. */
  sets: [number, number][];
}

/** Books a match of the player's own outside the league: rating, knowledge, fatigue and the record. */
export function bookOwnMatch(c: Career, o: OwnMatch): { career: Career; mine: OwnResult } {
  const before = meIn(c).player.rating;
  const change = changeOf([before, o.partner.rating], [o.opponents[0].rating, o.opponents[1].rating], o.won, o.sets);
  const mine = o.won ? change.winners : change.losers;
  let next = withMe(c, (m) => ({ ...m, player: { ...m.player, rating: Math.max(BEST_RATING, before + mine) } }));
  // The other three may be people we know from the league. Their rating moves as well.
  for (const [p, delta] of [[o.partner, mine], [o.opponents[0], -mine], [o.opponents[1], -mine]] as const) {
    const club = Object.values(next.clubs).find((x) => x.squad.members.some((m) => m.player.id === p.id));
    if (!club) continue;
    const members = club.squad.members.map((m) => (m.player.id === p.id ? { ...m, player: { ...m.player, rating: Math.max(BEST_RATING, m.player.rating + delta) } } : m));
    next = withSquad(next, { ...club.squad, members });
  }
  const record = { kind: o.kind, partner: personOf(o.partner), opponents: o.opponents.map(personOf) as [Person, Person], won: o.won, sets: o.sets };
  const own = afterOwnMatch(next, record, before);
  return { career: own.career, mine: own.mine };
}
