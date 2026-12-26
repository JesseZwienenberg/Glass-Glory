/** Between two competitions: up or down, who leaves, who calls, and who joins. */
import { LEVELS } from '../sim/levels.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { answerOffer, betweenCompetitions, candidatesFor, release, welcome, type Newcomer } from '../team/recruit.ts';
import { SQUAD_MAX, SQUAD_MIN, clamp, newMember, round3 } from '../team/squad.ts';
import type { Candidate, Member, Side, Squad } from '../team/types.ts';
import { DIVISIONS, POOL_SIZE, SPIRIT_SPECS } from './content/league.ts';
import { OFFER_LINES, ROLE_LINES } from './content/offers.ts';
import { bestSix, clubOf, makeClub, meIn, mySquad, namesIn, withSquad } from './clubs.ts';
import { applyEffects } from './effects.ts';
import { divisionRating, makePool, outcomeOf, placeOf, tableOf } from './league.ts';
import { firstName, inventPerson, withoutDoubles } from './people.ts';
import { reunited } from './together.ts';
import { ME, SEASONS, type Career, type Club, type Effect, type Outcome, type SeasonRecord, type TeamOffer } from './types.ts';

/** Clubs outside the pool that are remembered. */
const REMEMBERED = 14;
/** From one tournament to the first week of the next competition, so that a year has 52 weeks. */
const WEEKS_OFF = 8;
/** How far a computer team may drift from its division before the transfer market does something. */
const DRIFT = 0.25;
const BOND = { season: 0.12, promotion: 0.12 } as const;

const breakSeed = (c: Career, tag: number): number => hash(c.seed, c.calendar.count, tag);
const sidesOf = (s: Squad, side: Side): number => s.members.filter((m) => m.player.side === side).length;

/** Somebody new whose first name nobody in the squad has yet. */
function newPerson(s: Squad, id: string, rating: number, people: Newcomer, side?: Side): Member {
  const names = s.members.map((m) => firstName(m.player.name));
  for (let t = 0; ; t++) {
    const p = people({ id: t ? `${id}-${t}` : id, rating: Math.round(clamp(rating, LEVELS.best, LEVELS.worst) * 100) / 100, ...(side ? { side } : {}) });
    if (t > 20 || !names.includes(firstName(p.name))) return newMember(p);
  }
}

/** The break of a team without a player in charge. Its strength stays near that of its division. */
export function computerBreak(club: Club, seed: number, people: Newcomer = inventPerson): Club {
  const s = hash(seed, hashText(club.squad.id), 361);
  let { squad, news } = betweenCompetitions(club.squad, '', s);
  for (const n of news) if (n.kind === 'offer') squad = answerOffer(squad, n.id, true, s).squad;
  const target = divisionRating(club.division);
  const rng = new Rng(hash(s, 1));
  const size = SPIRIT_SPECS[club.spirit].size[0];
  for (let i = 0; i < 4; i++) {
    const off = bestSix(squad) - target;
    const strong = off < -DRIFT;
    const weak = off > DRIFT;
    if (!strong && !weak && squad.members.length >= size) break;
    // A team that is short of people first finds somebody new.
    if ((strong && squad.members.length >= size) || (weak && squad.members.length >= SQUAD_MAX)) {
      // The best one is picked up by a bigger club, or the weakest one stops.
      const order = [...squad.members].sort((a, b) => a.player.rating - b.player.rating);
      squad = release(squad, (strong ? order[0]! : order.at(-1)!).player.id);
    }
    if (weak || squad.members.length < size) {
      const need: Side = sidesOf(squad, 'left') <= sidesOf(squad, 'right') ? 'left' : 'right';
      const member = newPerson(squad, `${squad.id}-t${(s >>> 0).toString(36)}-${i}`, target - (weak ? 0.3 : 0) + 0.3 * rng.tri(), people, need);
      squad = { ...squad, members: [...squad.members, { ...member, growth: member.growth + SPIRIT_SPECS[club.spirit].growth }] };
    }
  }
  return { ...club, squad: topUp(squad, s, people) };
}

/** A squad that can still play after somebody left. */
function topUp(squad: Squad, seed: number, people: Newcomer): Squad {
  let next = squad;
  for (let i = 0; next.members.length < SQUAD_MIN; i++)
    next = { ...next, members: [...next.members, newPerson(next, `${squad.id}-u${(seed >>> 0).toString(36)}-${i}`, bestSix(next), people)] };
  return next;
}

/** Winning attracts better people than losing does. */
const attraction = (outcome: Outcome): number => (outcome === 'promoted' ? -0.3 : outcome === 'relegated' ? 0.1 : -0.05);

function openCandidates(c: Career, outcome: Outcome, people: Newcomer): Candidate[] {
  const squad = mySquad(c);
  const shift = attraction(outcome);
  const names = squad.members.map((m) => firstName(m.player.name));
  return candidatesFor(squad, ME, breakSeed(c, 363), (want) => {
    for (let t = 0; ; t++) {
      const p = people({ ...want, id: t ? `${want.id}-${t}` : want.id, rating: Math.round(clamp(want.rating + shift, LEVELS.best, LEVELS.worst) * 100) / 100 });
      if (t < 20 && names.includes(firstName(p.name))) continue;
      names.push(firstName(p.name));
      return p;
    }
  });
}

/** Share of the player's recent matches that were won, 0.5 without matches. */
function streak(c: Career): number {
  const recent = c.matches.slice(-8);
  return recent.length === 0 ? 0.5 : recent.filter((m) => m.won).length / recent.length;
}

/** How much a team in this division would like to have the player: 0 or less is not at all. */
export function interest(c: Career, division: number, lacks: boolean): number {
  const rating = meIn(c).player.rating;
  // They see a rating and some results. What the player can really do is their risk.
  return 0.6 + 1.3 * (divisionRating(division) - rating) + (lacks ? 0.3 : 0) + 0.5 * (streak(c) - 0.5);
}

const fill = (line: string, words: Record<string, string>): string => line.replace(/\{(\w+)\}/g, (_, k: string) => words[k]!);

export function offerFrom(c: Career, club: Club, seed: number): TeamOffer {
  const rng = new Rng(hash(seed, hashText(club.squad.id), 365));
  const me = meIn(c).player;
  const { squad } = club;
  const rank = squad.members.filter((m) => m.player.rating < me.rating).length + 1;
  const role = rank <= 2 ? 'leader' : rank <= Math.ceil(squad.members.length * 0.7) ? 'regular' : 'newcomer';
  const lacks = lacksSide(squad, me.side) ? me.side : null;
  const spec = SPIRIT_SPECS[club.spirit];
  return {
    club,
    rank,
    role,
    lacks,
    pitch: `${fill(rng.pick(OFFER_LINES[lacks ? 'lacks' : role]), { team: squad.name, side: me.side })} ${spec.pitch}`,
    catch: `${ROLE_LINES[role]} ${spec.catch}`,
  };
}

const lacksSide = (s: Squad, side: Side): boolean => sidesOf(s, side) < 3;

/** The better teams that want the player now, the strongest last. At most three. */
function openOffers(c: Career, people: Newcomer): TeamOffer[] {
  const seed = breakSeed(c, 367);
  const rng = new Rng(seed);
  const current = clubOf(c).division;
  const rating = meIn(c).player.rating;
  const out: TeamOffer[] = [];
  for (let d = current + 1; d < DIVISIONS; d++) {
    // Teams far below the player do not even dare to ask. There is always somebody at the right level.
    if (divisionRating(d) - rating > 0.9 && d < DIVISIONS - 1) continue;
    if (interest(c, d, true) <= 0) break;
    const known = Object.values(c.clubs).filter((x) => x.division === d && x.squad.id !== c.club);
    const club =
      known.length > 0 && rng.next() < 0.5
        ? rng.pick(known)
        : makeClub({ id: `o${c.calendar.count}-${d}`, division: d, seed, taken: Object.values(c.clubs).map((x) => x.squad.name).concat(out.map((o) => o.club.squad.name)) }, people);
    if (rng.next() < clamp(interest(c, d, lacksSide(club.squad, meIn(c).player.side)), 0, 0.9)) out.push(offerFrom(c, club, seed));
  }
  return out.slice(-3);
}

/** Closes the competition and opens the break. Called when the tournament is over. */
export function startBreak(c: Career, source: Newcomer = inventPerson): Career {
  const people = withoutDoubles(source, namesIn(c.clubs));
  if (c.phase !== 'tournament') throw new Error('The competition is not over yet');
  const seed = breakSeed(c, 369);
  const table = tableOf(c.pool);
  const place = placeOf(c.pool, c.club);
  const outcome = outcomeOf(c.pool, place);
  const me = meIn(c).player;
  const mine = clubOf(c);
  const first = c.calendar.count - 5;
  const league = c.matches.filter((m) => m.kind === 'league' && m.week >= first);
  const record: SeasonRecord = {
    year: c.calendar.year,
    season: c.calendar.season,
    club: c.club,
    clubName: mine.squad.name,
    division: c.pool.division,
    place,
    outcome,
    won: league.filter((m) => m.won).length,
    lost: league.filter((m) => !m.won).length,
    rating: me.rating,
    attributes: { ...me.attributes },
  };

  // Everybody moves to the division they earned, and then has a break of their own.
  const clubs: Record<string, Club> = {};
  for (const [id, club] of Object.entries(c.clubs)) {
    const at = table.findIndex((r) => r.club === id) + 1;
    const moved = at === 0 ? { ...club, division: elsewhere(club, seed) } : { ...club, division: club.division + STEP[outcomeOf(c.pool, at)], met: c.calendar.count };
    clubs[id] = id === c.club ? moved : computerBreak(moved, seed, people);
  }
  let next: Career = { ...c, clubs, phase: 'break', day: null, seasons: [...c.seasons, record], fatigue: round3(c.fatigue * 0.1) };
  next = applyEffects(next, [
    { kind: 'bond', by: BOND.season + (outcome === 'promoted' ? BOND.promotion : 0) },
    // Going up together is remembered, and people who like you do not leave so quickly.
    { kind: 'mood', who: 'everybody', by: 0.15 * c.bond + (outcome === 'promoted' ? 0.3 : outcome === 'relegated' ? -0.1 : 0) },
  ]);
  const { squad, news } = betweenCompetitions(mySquad(next), ME, breakSeed(c, 371));
  const members = squad.members.map((m) => (m.player.id === ME ? { ...m, mood: round3(m.mood * 0.5), form: round3(m.form * 0.3) } : m));
  next = withSquad(next, { ...squad, members });
  const asking = news.filter((n) => n.kind === 'offer').map((n) => n.id);
  next = { ...next, break: { outcome, place, news, asking, offers: [], candidates: null } };
  next.break!.offers = openOffers(next, people);
  if (asking.length === 0) next.break!.candidates = openCandidates(next, outcome, people);
  return next;
}

const STEP = { promoted: 1, stayed: 0, relegated: -1 } as const;

/** Clubs we do not play against have good and bad competitions too. */
function elsewhere(club: Club, seed: number): number {
  const v = new Rng(hash(seed, hashText(club.squad.id), 373)).next();
  return clamp(club.division + (v < 1 / 6 ? 1 : v > 5 / 6 ? -1 : 0), 0, DIVISIONS - 1);
}

const inBreak = (c: Career): NonNullable<Career['break']> => {
  if (c.phase !== 'break' || !c.break) throw new Error('This can only be done between two competitions');
  return c.break;
};

/** Talks to a team-mate who has an offer: ask them to stay, or let them go. */
export function answerMate(c: Career, id: string, ask: boolean, source: Newcomer = inventPerson): { career: Career; stayed: boolean; line: string } {
  const people = withoutDoubles(source, namesIn(c.clubs));
  const b = inBreak(c);
  if (!b.asking.includes(id)) throw new Error('This player is not waiting for an answer');
  const { squad, stayed, line } = answerOffer(mySquad(c), id, ask, breakSeed(c, 375));
  const asking = b.asking.filter((x) => x !== id);
  const next = { ...withSquad(c, squad), break: { ...b, asking } };
  if (asking.length === 0) next.break.candidates = openCandidates(next, b.outcome, people);
  return { career: next, stayed, line };
}

/** Chooses who joins. `ids` are player ids of candidates; see `picksFor` for how many. */
export function chooseCandidates(c: Career, ids: readonly string[]): Career {
  const b = inBreak(c);
  if (!b.candidates) throw new Error('There is nobody to choose from now');
  const squad = mySquad(c);
  const here = (id: string): boolean => squad.members.some((m) => m.player.id === id);
  const chosen = ids.map((id): Candidate => {
    const found = b.candidates!.find((x) => x.member.player.id === id);
    if (!found) throw new Error(`${id} is not a candidate`);
    // The friend they came for may have been sent away in the meantime.
    const { member, knows } = found;
    return {
      ...found,
      member: member.favourite && !here(member.favourite) ? { ...member, favourite: null } : member,
      knows: Object.fromEntries(Object.entries(knows).filter(([k]) => here(k))),
    };
  });
  return { ...withSquad(c, reunited(c, welcome(squad, chosen))), break: { ...b, candidates: null } };
}

/** Whether somebody can be sent away now, with enough people left to play. */
export function canLetGo(c: Career): boolean {
  const b = c.break;
  // As long as there are candidates, one of them can take the empty place.
  return !!b && b.asking.length === 0 && mySquad(c).members.length > (b.candidates ? SQUAD_MIN - 1 : SQUAD_MIN);
}

/** Tells a team-mate that there is no place any more. The others will remember it for a while. */
export function letGo(c: Career, id: string): Career {
  inBreak(c);
  const squad = mySquad(c);
  if (id === ME || !squad.members.some((m) => m.player.id === id)) throw new Error(`${id} is not a team-mate`);
  if (!canLetGo(c)) throw new Error('There would be too few people left');
  const friends = squad.members.filter((m) => m.favourite === id).map((m) => m.player.id);
  return applyEffects(withSquad(c, release(squad, id)), [
    { kind: 'mood', who: 'everybody', by: -0.08 },
    ...friends.map((who): Effect => ({ kind: 'mood', who, by: -0.25 })),
  ]);
}

/** Leaves for another team. The old pairs, the bond and the chemistry stay behind, except with somebody there you have played with. */
export function acceptOffer(c: Career, clubId: string, source: Newcomer = inventPerson): Career {
  const people = withoutDoubles(source, namesIn(c.clubs));
  const b = inBreak(c);
  const offer = b.offers.find((o) => o.club.squad.id === clubId);
  if (!offer) throw new Error('There is no such offer');
  const me = meIn(c);
  const old = clubOf(c);
  const left = topUp(release(old.squad, ME), breakSeed(c, 377), people);
  let squad = offer.club.squad;
  if (squad.members.length >= SQUAD_MAX) {
    const last = squad.members.reduce((a, m) => (m.player.rating > a.player.rating ? m : a));
    squad = release(squad, last.player.id);
  }
  // You know your old team-mates better than any scout does.
  const knowledge = { ...c.knowledge };
  for (const m of old.squad.members) if (m.player.id !== ME) knowledge[m.player.id] = 0.9;
  squad = { ...squad, members: [...squad.members, { ...me, mood: 0.1, favourite: null, played: 0, satOut: 0, benchRun: 0 }] };
  squad = reunited(c, squad);
  const next: Career = {
    ...c,
    clubs: { ...c.clubs, [c.club]: { ...old, squad: left }, [clubId]: { ...offer.club, squad } },
    club: clubId,
    knowledge,
    bond: 0,
    break: { ...b, news: [], asking: [], offers: [], candidates: null },
  };
  // The new team is looking for people as well, and from now on that is your decision.
  next.break!.candidates = openCandidates(next, 'stayed', people);
  return next;
}

/** Starts the next competition with a new pool. */
export function startCompetition(c: Career, source: Newcomer = inventPerson): Career {
  const people = withoutDoubles(source, namesIn(c.clubs));
  const b = inBreak(c);
  if (b.asking.length > 0) throw new Error('Somebody is still waiting for an answer');
  if (mySquad(c).members.length < SQUAD_MIN) throw new Error('Choose new players first');
  const mine = clubOf(c);
  const { division } = mine;
  const seed = breakSeed(c, 379);
  const rng = new Rng(seed);
  const count = c.calendar.count + WEEKS_OFF;
  // Teams from our last pool that are still at this level come first, then others we have met.
  const known = Object.values(c.clubs)
    .filter((x) => x.division === division && x.squad.id !== c.club)
    .sort((x, y) => y.met - x.met || (x.squad.id < y.squad.id ? -1 : 1))
    .slice(0, POOL_SIZE - 1);
  const clubs = { ...c.clubs };
  const pool = [mine, ...known];
  for (let i = 0; pool.length < POOL_SIZE; i++) {
    const club = makeClub({ id: `c${count}-${i}`, division, seed, taken: Object.values(clubs).map((x) => x.squad.name), offset: 0.12 * rng.tri() }, people);
    clubs[club.squad.id] = club;
    pool.push(club);
  }
  const playing = pool.map((x) => x.squad.id);
  const mates = new Set(c.seasons.map((s) => s.club));
  // Old teams are remembered longest, then the ones we met last.
  const rest = Object.values(clubs)
    .filter((x) => !playing.includes(x.squad.id))
    .sort((x, y) => Number(mates.has(y.squad.id)) - Number(mates.has(x.squad.id)) || y.met - x.met)
    .slice(0, REMEMBERED);
  const kept = Object.fromEntries([...pool, ...rest].map((x) => [x.squad.id, x]));
  const here = new Set(Object.values(kept).flatMap((x) => x.squad.members.map((m) => m.player.id)));
  const s = SEASONS.indexOf(c.calendar.season);
  return {
    ...c,
    clubs: kept,
    pool: makePool(division, playing, seed),
    phase: 'week',
    break: null,
    calendar: { year: c.calendar.year + (s === 3 ? 1 : 0), season: SEASONS[(s + 1) % 4]!, week: 0, count },
    // People change over a break, so part of what we knew is out of date.
    knowledge: Object.fromEntries(Object.entries(c.knowledge).filter(([id]) => here.has(id)).map(([id, k]) => [id, round3(k * 0.75)])),
  };
}
