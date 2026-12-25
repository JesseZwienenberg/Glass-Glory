/**
 * Keeps the story in step with the career: promises that are due, deals that run on, rivals who
 * turn up. Call it after every step of the career. Calling it twice changes nothing.
 */
import { clubOf, makeClub, mySquad, namesIn } from '../career/clubs.ts';
import { DIVISIONS } from '../career/content/league.ts';
import { offerFrom } from '../career/market.ts';
import { inventPerson, withoutDoubles } from '../career/people.ts';
import { ME, type Career } from '../career/types.ts';
import { RIVALS } from '../content/rivals.ts';
import type { Newcomer } from '../team/recruit.ts';
import { clamp, round3 } from '../team/squad.ts';
import { JOINING, OFFER, applyStory, changesOf, outcomeAt, storySeed } from './apply.ts';
import { keepUp, meetMirror, openShowdown } from './mirror.ts';
import { newPool, noted, regardOf, rivalIn, rivalMates, takeIn, vacated } from './rivals.ts';
import { RIVAL_IDS, type Cast, type Check, type Ending, type OpenPromise, type RivalId } from './types.ts';
import { told } from './words.ts';

/** Facts that connect events with what happens here. */
export const FACTS = {
  /** 1 when people talk about the Mirror, 2 when I said yes, 3 when the match is on. */
  mirror: 'mirror',
  joining: JOINING,
  /** 1 as soon as a rival has been in the team. */
  joined: 'joined',
} as const;

/** News that nobody has read yet does not pile up for ever. */
const MOST_NEWS = 6;

function news(c: Career, ending: Ending, cast: Cast): Career {
  const item = { week: c.calendar.count, line: told(c, ending.line, cast), changes: changesOf(c, ending.effects, cast) };
  return { ...c, story: { ...c.story, news: [...(c.story.news ?? []), item].slice(-MOST_NEWS) } };
}

const conclude = (c: Career, ending: Ending, cast: Cast): Career => applyStory(news(c, ending, cast), ending.effects, cast);

/** With nobody left on the bench, even somebody who was promised a day off has to play. */
const FORCED: Ending = { line: 'There was nobody else, so {mate} had to play after all. {mate} understands. Mostly.', effects: [{ kind: 'mood', who: 'mate', by: -0.08 }] };

const forced = (c: Career, check: Check, ok: boolean | null): boolean =>
  check === 'rests' && ok === false && !mySquad(c).members.some((m) => m.benchRun > 0);

/** You cannot beat somebody who is not in their line-up. */
const NOT_THERE: Ending = { line: '{rival} was not in their line-up this week. So nobody won, and nobody can say anything about it.', effects: [] };

const notThere = (c: Career, p: OpenPromise, check: Check, ok: boolean | null): boolean =>
  check === 'beat' && ok === null && (rivalIn(c, p.cast.rival as RivalId)?.played ?? 0) <= p.played;

/** Whether a promise was kept. Null when it could not be. */
function kept(c: Career, p: OpenPromise, check: Check): boolean | null {
  const mate = mySquad(c).members.find((m) => m.player.id === p.cast.mate);
  const mine = c.matches.find((m) => m.week === p.due && m.kind === 'league');
  switch (check) {
    case 'starts':
    case 'rests': {
      if (!mate) return null;
      const played = mate.played > p.played;
      // Neither played nor on the bench: they were not there.
      if (!played && mate.satOut <= p.satOut) return null;
      return played === (check === 'starts');
    }
    case 'withMe':
      if (!mate || (mate.played <= p.played && mate.satOut <= p.satOut)) return null;
      return mine?.partner.id === p.cast.mate;
    case 'win':
      return mine ? mine.won : null;
    case 'day': {
      const tie = c.pool.rounds[p.round]?.find((t) => t.home === c.club || t.away === c.club);
      if (!tie?.result) return null;
      const [us, them] = tie.home === c.club ? tie.result.matches : [tie.result.matches[1], tie.result.matches[0]];
      return us > them;
    }
    case 'beat':
      return mine && mine.opponents.some((o) => o.id === p.cast.rival) ? mine.won : null;
  }
}

function settlePromises(c: Career): Career {
  const open = c.story.promises ?? [];
  const due = open.filter((p) => p.due < c.calendar.count);
  if (due.length === 0) return c;
  let next: Career = { ...c, story: { ...c.story, promises: open.filter((p) => p.due >= c.calendar.count) } };
  for (const p of due) {
    const promise = outcomeAt(p)?.promise;
    if (!promise) continue;
    const ok = kept(next, p, promise.check);
    const ending = forced(next, promise.check, ok) ? FORCED : notThere(next, p, promise.check, ok) ? NOT_THERE : ok === null ? promise.void : ok ? promise.kept : promise.broken;
    if (ending) next = conclude(next, ending, p.cast);
  }
  return next;
}

/** Deals that come back every week. A break counts as one week. */
function runOn(c: Career): Career {
  const running = c.story.running ?? [];
  const { count } = c.calendar;
  if (c.phase !== 'week' || running.length === 0 || (c.story.page ?? -1) >= count) return c;
  let next: Career = { ...c, story: { ...c.story, page: count, running: running.filter((r) => r.until > count) } };
  for (const r of running) {
    const lasting = outcomeAt(r)?.lasting;
    if (!lasting) continue;
    if (r.until < count) next = conclude(next, { line: lasting.end, effects: [] }, r.cast);
    else {
      next = applyStory(next, lasting.effects, r.cast);
      if (r.until === count) next = conclude(next, { line: lasting.end, effects: [] }, r.cast);
    }
  }
  return next;
}

/** Follow-ups that never found the right moment are forgotten. */
const forget = (c: Career): Career =>
  c.story.coming?.some((x) => x.at < c.calendar.count - 30)
    ? { ...c, story: { ...c.story, coming: c.story.coming.filter((x) => x.at >= c.calendar.count - 30) } }
    : c;

/** A club that wanted to talk really calls. */
function call(c: Career, source: Newcomer): Career {
  const up = c.story.facts[OFFER] ?? 0;
  if (up === 0 || !c.break) return c;
  const done = applyStory(c, [{ kind: 'fact', name: OFFER, value: 0 }], {});
  const division = Math.min(DIVISIONS - 1, clubOf(c).division + up);
  // Somebody else from that division has called already, or there is nowhere further up.
  if (division <= clubOf(c).division || c.break.offers.some((o) => o.club.division === division)) return done;
  const taken = [...Object.values(c.clubs), ...c.break.offers.map((o) => o.club)].map((x) => x.squad.name);
  const seed = storySeed(c, 543);
  const club = makeClub({ id: `s${c.calendar.count}-${division}`, division, seed, taken }, withoutDoubles(source, namesIn(c.clubs)));
  const offers = [...c.break.offers, offerFrom(c, club, seed)].sort((a, b) => a.club.division - b.club.division).slice(-3);
  return { ...done, break: { ...c.break, offers } };
}

const joiningNow = (c: Career): RivalId | null => RIVAL_IDS[(c.story.facts[FACTS.joining] ?? 0) - 1] ?? null;

/** A rival who said yes stands among the candidates, wherever I play by then. */
function applyFor(c: Career, source: Newcomer): Career {
  const id = joiningNow(c);
  const list = c.break?.candidates;
  if (!id || !list || list.some((x) => x.member.player.id === id)) return c;
  const member = rivalIn(c, id);
  const joins = RIVALS[id].joins;
  if (!member || !joins || mySquad(c).members.some((m) => m.player.id === id)) return c;
  const next = vacated(noted(c), id, withoutDoubles(source, namesIn(c.clubs)));
  const candidate = {
    member: { ...member, ...joins.member, mood: round3(clamp(0.2 + 0.3 * regardOf(c, id), 0, 0.5)), form: 0, favourite: null, played: 0, satOut: 0, benchRun: 0 },
    deal: 'rival',
    pitch: joins.pitch,
    catch: joins.catch,
    // You have been watching each other for years.
    knows: { [ME]: 0.35 },
  };
  return { ...next, break: { ...c.break!, candidates: [candidate, ...list] } };
}

/** What came of it, once the new competition has started. */
function joined(c: Career): Career {
  const id = joiningNow(c);
  if (!id) return c;
  const here = rivalMates(c).includes(id);
  const effects = [{ kind: 'fact', name: FACTS.joining, value: 0 } as const, ...(here ? [{ kind: 'fact', name: FACTS.joined, value: 1 } as const] : [])];
  const next = applyStory(c, effects, {});
  return here
    ? conclude(next, { line: '{rival} has the locker next to yours. It takes some getting used to, for both of you.', effects: [{ kind: 'bond', by: 0.03 }] }, { rival: id })
    : conclude(next, { line: '{rival} was ready to join you, and you chose somebody else. {they} will remember that.', effects: [{ kind: 'regard', by: -0.6 }] }, { rival: id });
}

export function followStory(c: Career, source: Newcomer = inventPerson): Career {
  let next = forget(settlePromises(takeIn(c)));
  if (next.phase === 'week') {
    if (next.calendar.week === 0 && next.story.pool !== next.calendar.count) next = joined(newPool(next, source));
    next = runOn(noted(next));
    const talk = next.story.facts[FACTS.mirror] ?? 0;
    if (talk === 0 && next.bestLevel <= 5) next = applyStory(meetMirror(next), [{ kind: 'fact', name: FACTS.mirror, value: 1 }], {});
    if (talk === 2) next = applyStory(openShowdown(next), [{ kind: 'fact', name: FACTS.mirror, value: 3 }], {});
    next = keepUp(next);
  }
  if (next.phase === 'break') next = applyFor(call(next, source), source);
  return next;
}

/** Everything that happened since the last time, and the career without it. */
export function readNews(c: Career): { career: Career; news: NonNullable<Career['story']['news']> } {
  const list = c.story.news ?? [];
  return list.length === 0 ? { career: c, news: [] } : { career: { ...c, story: { ...c.story, news: [] } }, news: list };
}

