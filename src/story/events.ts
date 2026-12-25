/** The event of the week: which one it is, and what follows from a choice. */
import { Rng, hash, hashText } from '../sim/rng.ts';
import { attributeLevel } from '../sim/players.ts';
import { ATTRIBUTES, type Attribute } from '../sim/types.ts';
import { meIn, mySquad } from '../career/clubs.ts';
import { ME, type Career } from '../career/types.ts';
import { chemistryOf, clamp, memberOf } from '../team/squad.ts';
import { EVENTS } from '../content/events/index.ts';
import { carryOut, changesOf, eventSpec, outcomeAt, storySeed } from './apply.ts';
import { clubWith, regardOf, rivalIn } from './rivals.ts';
import { foesFor, holds, matesFor, rivalsFor, sceneOf, type Scene } from './scene.ts';
import { ROLES, type Cast, type Change, type EventSpec, type Gamble, type RivalId } from './types.ts';
import { nameOf, told } from './words.ts';

/** Weeks before an event may come back, when it does not say so itself. A year has 52. */
export const REST = 85;
/** Nothing happens in the first weeks: there is enough to discover. */
const QUIET = 2;
/** Chance of an event in the week after one, and what every quiet week adds. */
const CHANCE = { first: 0.3, more: 0.2, most: 0.9 } as const;
/** An event that was never seen goes before one that was. */
const FRESH = 2.5;

/** An event as the screen shows it. */
export interface WeekEvent {
  id: string;
  title: string;
  text: string;
  cast: Cast;
  /** Who is in it, by role, with the name to show. */
  people: { id: string; name: string }[];
  choices: { label: string; hint: string; /** How likely it is to work, in words. Null when nothing is left to chance. */ odds: string | null }[];
}

interface Found {
  spec: EventSpec;
  cast: Cast;
}

/** Finds people for every part, or null when somebody is missing or a condition does not hold. */
function castOf(s: Scene, spec: EventSpec, given: Cast = {}): Cast | null {
  const rng = new Rng(hash(storySeed(s.c, 521), hashText(spec.id)));
  const cast: Cast = { ...given };
  const here = (id: string): boolean => s.mates.some((m) => m.player.id === id);
  if ((cast.mate && !here(cast.mate)) || (cast.other && !here(cast.other))) return null;
  if (spec.mate && !cast.mate) {
    const free = matesFor(s, spec.mate).filter((m) => !spec.persona || spec.persona.includes(m.personality));
    // Without a buddy there is no event about two friends.
    const list = spec.other === 'buddy' ? free.filter((m) => m.favourite && here(m.favourite)) : free;
    if (list.length === 0) return null;
    cast.mate = rng.pick(list).player.id;
  }
  if (spec.other && !cast.other) {
    const list = matesFor(s, spec.other, s.mates.find((m) => m.player.id === cast.mate)).filter((m) => m.player.id !== cast.mate);
    if (list.length === 0) return null;
    cast.other = rng.pick(list).player.id;
  }
  if (spec.foe && !cast.foe) {
    const list = foesFor(s, spec.foe);
    if (list.length === 0) return null;
    cast.foe = rng.pick(list).player.id;
  }
  if (spec.rival && !cast.rival) {
    // Somebody who plays elsewhere at the moment cannot walk in, except to be introduced or to say goodbye.
    const near = (id: string): boolean => spec.first === true || clubWith(s.c, id) !== null;
    const list = rivalsFor(s, spec.rival).filter((id) => rivalIn(s.c, id) && near(id) && !here(id) && (spec.needs ?? []).every((n) => holds(s, n, id)));
    if (list.length === 0) return null;
    cast.rival = rng.pick(list);
  }
  return (spec.needs ?? []).every((n) => holds(s, n, cast.rival as RivalId | undefined)) ? cast : null;
}

const rested = (c: Career, spec: EventSpec): boolean => {
  const last = c.story.seen[spec.id];
  return last === undefined || (!spec.once && c.calendar.count - last >= (spec.rest ?? REST));
};

function find(c: Career): Found | null {
  const { story, calendar } = c;
  if (c.phase !== 'week' || story.answered === calendar.count || story.showdown) return null;
  const s = sceneOf(c);
  // What follows from an earlier choice comes first.
  for (const x of story.coming ?? []) {
    const spec = eventSpec(x.event);
    const cast = spec && x.at <= calendar.count ? castOf(s, spec, x.cast) : null;
    if (cast) return { spec: spec!, cast };
  }
  if (calendar.count < QUIET) return null;
  const open = EVENTS.filter((e) => !e.step && rested(c, e));
  for (const spec of open.filter((e) => e.first)) {
    const cast = castOf(s, spec);
    if (cast) return { spec, cast };
  }
  const rng = new Rng(storySeed(c, 523));
  const quiet = Math.max(0, calendar.count - (story.answered ?? 0) - 1);
  if (rng.next() > Math.min(CHANCE.most, CHANCE.first + CHANCE.more * quiet)) return null;
  const lastTheme = Object.entries(story.seen).sort((a, b) => b[1] - a[1])[0]?.[0];
  const theme = lastTheme ? eventSpec(lastTheme)?.theme : undefined;
  const list = open
    .filter((e) => !e.first)
    .flatMap((spec) => {
      const cast = castOf(s, spec);
      if (!cast) return [];
      const weight = (spec.weight ?? 1) * (story.seen[spec.id] === undefined ? FRESH : 1) * (spec.theme === theme ? 0.3 : 1);
      return [{ spec, cast, weight }];
    });
  let at = rng.next() * list.reduce((t, x) => t + x.weight, 0);
  for (const x of list) {
    at -= x.weight;
    if (at <= 0) return x;
  }
  return null;
}

/** How likely a gamble is to work for this player, in this situation. */
export function chanceOf(c: Career, g: Gamble, cast: Cast): number {
  const me = meIn(c);
  let by = 0;
  switch (g.lever) {
    case undefined:
      break;
    case 'mood':
      by = 0.4 * (cast.mate ? memberOf(mySquad(c), cast.mate).mood : me.mood);
      break;
    case 'chemistry':
      by = cast.mate ? 0.5 * (chemistryOf(mySquad(c), ME, cast.mate) - 0.3) : 0;
      break;
    case 'bond':
      by = 0.4 * (c.bond - 0.25);
      break;
    case 'regard':
      by = cast.rival ? 0.4 * regardOf(c, cast.rival as RivalId) : 0;
      break;
    case 'fresh':
      by = 0.5 * (0.3 - c.fatigue);
      break;
    default: {
      const own = me.player.attributes;
      const level = attributeLevel(me.player.rating);
      const mean = ATTRIBUTES.reduce((t, k) => t + own[k], 0) / ATTRIBUTES.length;
      // Good for your level, or good compared with the rest of your game: both show.
      by = 0.02 * (own[g.lever as Attribute] - (level + mean) / 2);
    }
  }
  return clamp(g.chance + clamp(by, -0.3, 0.3), 0.1, 0.92);
}

const ODDS: readonly (readonly [number, string])[] = [
  [0.75, 'Will probably work'],
  [0.58, 'More likely than not'],
  [0.42, 'Could go either way'],
  [0.25, 'Will probably not work'],
  [0, 'A long shot'],
];
export const oddsWords = (chance: number): string => ODDS.find(([from]) => chance >= from)![1];

/** This week's event, or null. The same career always gives the same event. */
export function eventOf(c: Career): WeekEvent | null {
  const found = find(c);
  if (!found) return null;
  const { spec, cast } = found;
  return {
    id: spec.id,
    title: told(c, spec.title, cast),
    text: told(c, spec.text, cast),
    cast,
    people: ROLES.flatMap((r) => (cast[r] ? [{ id: cast[r], name: nameOf(c, cast[r]) }] : [])),
    choices: spec.choices.map((x) => ({
      label: told(c, x.label, cast),
      hint: told(c, x.hint, cast),
      odds: 'good' in x.result ? oddsWords(chanceOf(c, x.result, cast)) : null,
    })),
  };
}

export interface EventAnswer {
  /** What happened, in one or two sentences. */
  line: string;
  changes: Change[];
  /** What was promised, to keep in mind on match day. */
  reminder: string | null;
}

/** Answers this week's event with one of its choices. */
export function answerEvent(c: Career, choice: number): { career: Career; answer: EventAnswer } {
  const found = find(c);
  if (!found) throw new Error('There is no event to answer now');
  const { spec, cast } = found;
  const picked = spec.choices[choice];
  if (!picked) throw new Error(`There is no choice ${choice}`);
  const { result } = picked;
  const good = !('good' in result) || new Rng(hash(storySeed(c, 527), hashText(spec.id), choice)).next() < chanceOf(c, result, cast);
  const ref = { event: spec.id, choice, good, cast };
  const outcome = outcomeAt(ref)!;
  const { count } = c.calendar;
  const coming = (c.story.coming ?? []).filter((x) => x.event !== spec.id);
  const marked: Career = { ...c, story: { ...c.story, seen: { ...c.story.seen, [spec.id]: count }, answered: count, coming } };
  const career = carryOut(marked, ref, outcome);
  return {
    career,
    answer: {
      line: told(c, outcome.line, cast),
      changes: changesOf(c, outcome.effects, cast),
      reminder: outcome.promise ? told(c, outcome.promise.reminder, cast) : null,
    },
  };
}

/** What was promised for this match day, to show while making the line-up. */
export const remindersOf = (c: Career): string[] =>
  (c.story.promises ?? []).filter((p) => p.due === c.calendar.count).flatMap((p) => {
    const promise = outcomeAt(p)?.promise;
    return promise ? [told(c, promise.reminder, p.cast)] : [];
  });

