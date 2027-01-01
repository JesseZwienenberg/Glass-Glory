/**
 * The rivals: people with a career of their own who keep turning up in our pool. They are ordinary
 * members of ordinary clubs, so the engine plays them like everybody else.
 */
import { LEVELS } from '../sim/levels.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { attributeLevel, makePlayer } from '../sim/players.ts';
import { wasSuper } from '../sim/score.ts';
import { ATTRIBUTES, type SimPlayer } from '../sim/types.ts';
import { bestSix, clubOf, meIn, mySquad, namesIn, withSquad } from '../career/clubs.ts';
import { divisionName, divisionRating } from '../career/league.ts';
import { inventPerson, withoutDoubles } from '../career/people.ts';
import { DIVISIONS } from '../career/content/league.ts';
import { ME, type Attribute, type Career, type Club, type MatchRecord } from '../career/types.ts';
import { RIVALS } from '../content/rivals.ts';
import type { Newcomer } from '../team/recruit.ts';
import { POINTS_PER_LEVEL, clamp, newMember, pairKey, round3, shifted, trueLevel } from '../team/squad.ts';
import { SKILL_WORDS } from '../team/content/skills.ts';
import type { Member, Squad } from '../team/types.ts';
import { inWords } from './numbers.ts';
import { RIVAL_IDS, type RivalId, type RivalSpec, type RivalState, type Terms } from './types.ts';

/** At most this many in one pool, so that everybody is seen about once a year. */
const PER_POOL = 2;
/** Levels a rival can gain in one competition, however far behind. */
const FASTEST = 0.35;
/** Share of the distance to their place next to me that they try to make up in one competition. */
const CATCHING_UP = 0.4;
/** Years over which `lead` moves from the first number to the second. */
const YEARS = 4;
/** Points that move to what a rival has been working on. */
const FOCUS = 3;

const round2 = (v: number): number => Math.round(v * 100) / 100;

export const isRival = (id: string): id is RivalId => (RIVAL_IDS as readonly string[]).includes(id);

/** The rival as they are now: in a squad that is around, or as we last heard. Null before they turned up. */
export function rivalIn(c: Career, id: RivalId): Member | null {
  return clubWith(c, id)?.squad.members.find((m) => m.player.id === id) ?? c.story.rivals?.[id]?.member ?? null;
}

export const clubWith = (c: Career, id: string): Club | null =>
  Object.values(c.clubs).find((x) => x.squad.members.some((m) => m.player.id === id)) ?? null;

/** Every rival who plays for a club that is around, for the draw of a tournament. */
export const rivalsAround = (c: Career): RivalId[] => RIVAL_IDS.filter((id) => clubWith(c, id) !== null);

export const regardOf = (c: Career, id: RivalId): number => c.story.rivals?.[id]?.regard ?? 0;

/** Changes what we remember about a rival. Does nothing when they have not turned up yet. */
export function withRival(c: Career, id: RivalId, change: Partial<RivalState>): Career {
  const now = c.story.rivals?.[id];
  return now ? { ...c, story: { ...c.story, rivals: { ...c.story.rivals, [id]: { ...now, ...change } } } } : c;
}

export interface Tally {
  won: number;
  lost: number;
  /** The last match against each other, or null. */
  last: MatchRecord | null;
  /** Matches on the same side of the net. */
  together: number;
}

/** Every match between us. It is counted from the record, so it can never be wrong. */
export function tallyWith(c: Career, id: string): Tally {
  const against = c.matches.filter((m) => m.opponents.some((p) => p.id === id));
  const won = against.filter((m) => m.won).length;
  return { won, lost: against.length - won, last: against.at(-1) ?? null, together: c.matches.filter((m) => m.partner.id === id).length };
}

// ---- Turning up and growing ----------------------------------------------------------------

/** Moves points between attributes without making anybody better overall. */
function shaped(p: SimPlayer, shape: Partial<Record<Attribute, number>>): SimPlayer {
  const mean = ATTRIBUTES.reduce((s, k) => s + (shape[k] ?? 0), 0) / ATTRIBUTES.length;
  const attributes = { ...p.attributes };
  for (const k of ATTRIBUTES) attributes[k] = Math.round(clamp(attributes[k] + (shape[k] ?? 0) - mean, 1, 99) * 10) / 10;
  return { ...p, attributes };
}

/** How strong a rival really is, on the scale of the rating. */
export const rivalLevel = (id: RivalId, p: SimPlayer): number => trueLevel(p) + (RIVALS[id].talent ?? 0) / POINTS_PER_LEVEL;

/** Somebody from the list, at this strength. */
export function makeRival(id: RivalId, rating: number, mySide: 'left' | 'right'): Member {
  const spec = RIVALS[id];
  const side = spec.side === 'other' ? (mySide === 'left' ? 'right' : 'left') : spec.side;
  const base = makePlayer({ id, name: spec.name, rating: round2(clamp(rating, LEVELS.best, LEVELS.worst)), style: spec.style, traits: spec.traits, side });
  let player = base;
  if (spec.shape) {
    const flat = attributeLevel(base.rating);
    player = shaped({ ...base, attributes: Object.fromEntries(ATTRIBUTES.map((k) => [k, flat])) as SimPlayer['attributes'] }, spec.shape);
  }
  // A shape may need more or less talent for the same results; this makes the rating honest.
  player = shifted(player, (rivalLevel(id, player) - base.rating) * POINTS_PER_LEVEL);
  return newMember(player, { personality: spec.personality, expects: 1, availability: 1, growth: round2(spec.pace), oneSided: 0.6 });
}

const leadOf = (id: RivalId, years: number): number => {
  const [a, b] = RIVALS[id].lead;
  return a + (b - a) * clamp(years / YEARS, 0, 1);
};

/** Years since they turned up. */
const yearsOf = (c: Career, id: RivalId): number => Math.max(0, c.seasons.length - RIVALS[id].from) / 4;

/** How old they are by now, for whom it matters. */
export const ageOf = (c: Career, id: RivalId): number | undefined => {
  const { age } = RIVALS[id];
  return age === undefined ? undefined : age + Math.floor(yearsOf(c, id));
};

/** What there is to say about a rival at the age they are now. */
function voiceOf(c: Career, id: RivalId): Pick<RivalSpec, 'about' | 'words' | 'works'> {
  const { about, words, works, older } = RIVALS[id];
  const age = ageOf(c, id);
  const now = older && age! >= older.age ? { about: older.about, words: { ...words, ...older.words }, works: older.works } : { about, words, works };
  return age === undefined ? now : { ...now, about: capital(now.about.replace('{age}', inWords(age))) };
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * One competition further. Rivals have a pace of their own, and work harder when I leave them
 * behind. Who lost to me works on what went wrong, the others on what they like best.
 */
function grown(c: Career, id: RivalId, m: Member): { member: Member; works: Attribute } {
  const level = rivalLevel(id, m.player);
  const place = meIn(c).player.rating + leadOf(id, yearsOf(c, id));
  const step = clamp(RIVALS[id].pace / 4 + CATCHING_UP * (level - place), 0, FASTEST);
  const { last } = tallyWith(c, id);
  const lostToMe = last !== null && last.won && last.week >= c.calendar.count - 14;
  const a = m.player.attributes;
  const order = ATTRIBUTES.filter((k) => k !== 'stamina').sort((x, y) => a[x] - a[y]);
  const works = lostToMe ? order[0]! : order.filter((k) => a[k] < 92).at(-1)!;
  let player = shaped(shifted(m.player, Math.min(step, level - 0.5) * POINTS_PER_LEVEL), { [works]: FOCUS });
  // They have played elsewhere in the meantime, so the rating has moved towards what they can do.
  player = { ...player, rating: round2(clamp(m.player.rating + 0.6 * (rivalLevel(id, player) - m.player.rating), LEVELS.best, LEVELS.worst)) };
  // New club, clean slate: whoever they were cross with plays somewhere else.
  const { sore: _, ...calm } = m;
  return { member: { ...calm, player, mood: 0.1, form: 0, benchRun: 0, played: 0, satOut: 0 }, works };
}

/** The Mirror only joins the league after the special match. */
const ready = (c: Career, id: RivalId): boolean => id !== 'rival-mirror' || c.matches.some((m) => m.kind === 'special');

/** Puts `member` in the place of `out`, with the friends and habits of whoever leaves. */
function swapped(squad: Squad, out: string, member: Member): Squad {
  const id = member.player.id;
  const old = squad.members.find((m) => m.player.id === out)!;
  const chemistry = Object.fromEntries(
    Object.entries(squad.chemistry).map(([k, v]) => {
      const pair = k.split('|') as [string, string];
      return pair.includes(out) ? [pairKey(id, pair[0] === out ? pair[1] : pair[0]), v] : [k, v];
    }),
  );
  const members = squad.members.map((m) =>
    m === old ? { ...member, favourite: old.favourite } : m.favourite === out ? { ...m, favourite: id } : m,
  );
  return { ...squad, members, chemistry };
}

/** Fills the place of a rival who plays somewhere else now. */
export function vacated(c: Career, id: RivalId, people: Newcomer): Career {
  const club = clubWith(c, id);
  if (!club || club.squad.id === c.club) return c;
  const { rating, side } = club.squad.members.find((m) => m.player.id === id)!.player;
  const other = people({ id: `${club.squad.id}-v${c.calendar.count.toString(36)}`, rating, side });
  return withSquad(c, swapped(club.squad, id, newMember(other)));
}

/** Copies what we can see of the rivals who are around into the memory. */
export function noted(c: Career): Career {
  let next = c;
  for (const id of RIVAL_IDS) {
    const club = clubWith(c, id);
    if (!club || !c.story.rivals?.[id]) continue;
    next = withRival(next, id, { member: club.squad.members.find((m) => m.player.id === id)!, known: Math.max(c.story.rivals[id]!.known, c.knowledge[id] ?? 0) });
  }
  return next;
}

/**
 * The start of a competition: new rivals turn up, everybody has grown, and one or two of them play
 * in our pool. The Mirror comes through a match of his own, see `mirror.ts`.
 */
export function newPool(c: Career, source: Newcomer = inventPerson): Career {
  const people = withoutDoubles(source, namesIn(c.clubs));
  let next = noted(c);
  const mine = mySquad(c);
  const me = meIn(c).player;
  const rivals = { ...next.story.rivals };
  for (const id of RIVAL_IDS) {
    const now = rivals[id];
    if (mine.members.some((m) => m.player.id === id)) {
      // Whoever plays with you is no stranger when you meet again.
      if (now) rivals[id] = { ...now, seen: c.calendar.count };
      continue;
    }
    if (!now) {
      if (id === 'rival-mirror' || c.seasons.length < RIVALS[id].from) continue;
      if (RIVALS[id].until && c.bestLevel <= RIVALS[id].until) continue;
      rivals[id] = { member: makeRival(id, me.rating + RIVALS[id].lead[0], me.side), regard: 0, known: 0, seen: -99 };
    } else if (RIVALS[id].until && c.bestLevel <= RIVALS[id].until) {
      rivals[id] = { ...now, works: undefined, stopped: true };
    } else if (!now.stopped && ready(c, id)) {
      const { member, works } = grown(c, id, now.member);
      rivals[id] = { ...now, member, works };
    }
  }
  next = { ...next, story: { ...next.story, rivals, pool: c.calendar.count } };

  // Who fits in this pool, the ones we have not seen for longest first.
  const middle = divisionRating(c.pool.division);
  const rng = new Rng(hash(c.seed, c.calendar.count, 511));
  const wanted = RIVAL_IDS.filter((id) => rivals[id] && !rivals[id].stopped && ready(c, id) && !mine.members.some((m) => m.player.id === id))
    .filter((id) => Math.abs(rivals[id]!.member.player.rating - middle) < 1.1)
    .map((id) => ({ id, at: rivals[id]!.seen + 4 * rng.next() }))
    .sort((a, b) => a.at - b.at)
    .slice(0, PER_POOL)
    .map((x) => x.id);

  const others = c.pool.clubs.filter((id) => id !== c.club);
  const homes = new Map<RivalId, string>();
  // Whoever is still at a club in this pool stays there; one rival per club.
  for (const id of wanted) {
    const at = clubWith(next, id)?.squad.id;
    if (at && others.includes(at) && ![...homes.values()].includes(at)) homes.set(id, at);
  }
  for (const id of RIVAL_IDS) if (!homes.has(id)) next = vacated(next, id, people);
  for (const id of wanted) {
    const state = rivals[id]!;
    const { member } = state;
    const at = homes.get(id);
    if (at) {
      const { squad } = clubOf(next, at);
      next = withSquad(next, { ...squad, members: squad.members.map((m) => (m.player.id === id ? { ...member, favourite: m.favourite } : m)) });
    } else {
      // The club where they fit best by strength, where they take the place of their equal.
      const free = others.filter((x) => ![...homes.values()].includes(x));
      const club = free.map((x) => clubOf(next, x)).sort((x, y) => gap(x, member) - gap(y, member))[0]!;
      const out = [...club.squad.members].sort((x, y) => Math.abs(x.player.rating - member.player.rating) - Math.abs(y.player.rating - member.player.rating))[0]!;
      next = withSquad(next, swapped(club.squad, out.player.id, member));
      homes.set(id, club.squad.id);
    }
    next = withRival(next, id, { before: state.seen, seen: c.calendar.count });
    const known = Math.max(next.knowledge[id] ?? 0, round3(state.known * 0.75));
    if (known > 0) next = { ...next, knowledge: { ...next.knowledge, [id]: known } };
  }
  return next;
}

const gap = (x: Club, m: Member): number => Math.abs(bestSix(x.squad) - m.player.rating);

// ---- What they remember --------------------------------------------------------------------

/** Every match changes what a rival thinks of me: a good fight is worth more than a result. */
export function takeIn(c: Career): Career {
  const from = c.story.read ?? 0;
  if (from >= c.matches.length) return c;
  let next: Career = { ...c, story: { ...c.story, read: c.matches.length } };
  for (const m of c.matches.slice(from))
    for (const id of RIVAL_IDS) {
      const state = next.story.rivals?.[id];
      if (!state) continue;
      let by = 0;
      if (m.partner.id === id) by = m.won ? 0.06 : 0.02;
      else if (m.opponents.some((p) => p.id === id)) by = m.sets.length === 3 ? 0.1 : m.won ? 0.06 : 0;
      if (by) next = withRival(next, id, { regard: round3(clamp(state.regard + by, -1, 1)) });
    }
  return next;
}

/** Weeks after which somebody has to think about who you are. */
const LONG = 60;

/** How things stand between us, for what they say. */
export function termsWith(c: Career, id: RivalId): Terms {
  const { won, lost, last } = tallyWith(c, id);
  if (!last) return 'first';
  const regard = regardOf(c, id);
  if (regard <= -0.25) return 'grudge';
  if (c.calendar.count - last.week > LONG) {
    // Played long ago, but were they really out of sight?
    const { seen, before = -99 } = c.story.rivals![id]!;
    const start = c.calendar.count - c.calendar.week;
    return c.calendar.count - (seen < start ? seen : before) > LONG ? 'longAgo' : 'passing';
  }
  if (last.sets.length === 3) return wasSuper(last.sets[2]!) ? 'close' : 'third';
  if (won >= lost + 3) return 'beatenOften';
  if (lost >= won + 3) return 'winsOften';
  if (regard >= 0.5) return 'friend';
  return last.won ? 'lost' : 'won';
}

/** What a rival says before a match against me, from what happened between us. */
export function greetingOf(c: Career, id: RivalId): string {
  const { words } = voiceOf(c, id);
  const { won, lost, last } = tallyWith(c, id);
  const terms = termsWith(c, id);
  const lines = words[terms] ?? (terms === 'third' ? words.close : undefined) ?? (last ? (last.won ? words.lost : words.won) : words.first);
  const line = new Rng(hash(c.seed, c.calendar.count, hashText(id))).pick(lines);
  return line.replace(/\{(\w+)\}/g, (_, k: string) => (k === 'won' ? `${won}` : k === 'lost' ? `${lost}` : meIn(c).player.name));
}

/** Everything for a page about one rival. */
export interface RivalCard {
  id: RivalId;
  name: string;
  about: string;
  rating: number;
  /** 'here' is in our pool, 'mate' in our team, 'elsewhere' in another pool. */
  where: 'here' | 'mate' | 'elsewhere' | 'stopped';
  /** One sentence about where they play. */
  plays: string;
  tally: Tally;
  regard: string;
  /** What they have been working on, if they are around. */
  works: string | null;
}

const REGARD: readonly (readonly [number, string])[] = [
  [0.5, 'Would share a court with you, and a bill.'],
  [0.2, 'Thinks you are all right.'],
  [-0.15, 'Has no strong opinion of you yet.'],
  [-0.4, 'Does not think much of you.'],
  [-2, 'Has your picture on a dartboard, people say.'],
];

export function rivalCard(c: Career, id: RivalId): RivalCard | null {
  const state = c.story.rivals?.[id];
  const member = rivalIn(c, id);
  if (!state || !member) return null;
  const club = clubWith(c, id);
  const where = state.stopped ? 'stopped' : club?.squad.id === c.club ? 'mate' : club && c.pool.clubs.includes(club.squad.id) ? 'here' : 'elsewhere';
  const { rating } = member.player;
  const division = clamp(Math.round((8.25 - rating) / 0.5), 0, DIVISIONS - 1);
  const plays =
    where === 'mate' ? 'Plays in your team.'
    : where === 'here' ? `Plays for ${club!.squad.name}, in your pool.`
    : where === 'stopped' ? 'Has stopped playing.'
    : `Plays somewhere in ${divisionName(division)}.`;
  const spec = voiceOf(c, id);
  const works = state.works && where === 'here' ? spec.works[(hashText(`${id}${state.seen}`) >>> 0) % spec.works.length]!.replace('{what}', SKILL_WORDS[state.works]) : null;
  return { id, name: member.player.name, about: spec.about, rating, where, plays, tally: tallyWith(c, id), regard: REGARD.find(([from]) => state.regard >= from)![1], works };
}

export const rivalCards = (c: Career): RivalCard[] => RIVAL_IDS.flatMap((id) => rivalCard(c, id) ?? []);

/** Gives a rival another name, everywhere. The Mirror comes with a placeholder. */
export function renameRival(c: Career, id: RivalId, name: string): Career {
  const wanted = name.trim();
  if (!wanted) throw new Error('A name cannot be empty');
  let next = c;
  const renamed = (m: Member): Member => ({ ...m, player: { ...m.player, name: wanted } });
  const club = clubWith(c, id);
  if (club) next = withSquad(next, { ...club.squad, members: club.squad.members.map((m) => (m.player.id === id ? renamed(m) : m)) });
  const state = c.story.rivals?.[id];
  if (state) next = withRival(next, id, { member: renamed(state.member) });
  const known = (p: { id: string; name: string; rating: number }): typeof p => (p.id === id ? { ...p, name: wanted } : p);
  return { ...next, matches: next.matches.map((m) => ({ ...m, partner: known(m.partner), opponents: [known(m.opponents[0]), known(m.opponents[1])] })) };
}

/** Everybody in our squad except me who used to be a rival. */
export const rivalMates = (c: Career): RivalId[] => mySquad(c).members.map((m) => m.player.id).filter((id) => id !== ME).filter(isRival);
