/** Everybody of the three groups on this phone: who takes part, what they are called, and what they look like. */
import { computed, signal } from '@preact/signals';
import { callNames } from '../career/people.ts';
import type { Career } from '../career/types.ts';
import type { Body, Person, Rivals } from '../data/cast.ts';
import type { OutfitId } from '../data/outfits.ts';
import { PROFESSIONALS } from '../data/professionals.ts';
import { CROWD } from '../players/crowd.ts';
import { calledOf, hasWholeName, looksOf, nameIn, type Group, type Known } from '../players/known.ts';
import { readPeople } from '../players/list.ts';
import { newcomers, peopleFor } from '../players/people.ts';
import { Roster, isRegular, pairOf, pairsAt, personOf } from '../players/roster.ts';
import type { Newcomer } from '../team/recruit.ts';
import { settings } from './settings.ts';
import { drop, get, put } from './store.ts';

/** Where the list of people I know is kept. It is not a save: it never goes into a file, and it is gone after `forgetPeople`. */
const KEY = 'people';

/** The people I know, as the Padel app sent them (`fetchPeople.ts`). Nobody, as long as that has not happened: see `docs/REAL_PLAYERS.md`. */
export const mine = signal<readonly Known[]>([]);

export const GROUP_PEOPLE = computed((): Readonly<Record<Group, readonly Known[]>> => ({ pros: PROFESSIONALS, own: mine.value, random: CROWD }));
/** Whoever there is, also from a group that is off: somebody in a saved match or a career stays who they are. */
const everybody = computed(() => new Roster(Object.values(GROUP_PEOPLE.value).flat()));
/** Only the groups that are on. */
export const takingPart = computed(() => {
  const { groups } = settings.value;
  return new Roster((Object.keys(groups) as Group[]).flatMap((g) => (groups[g] ? GROUP_PEOPLE.value[g] : [])));
});

export const knownBy = (id: string): Known | undefined => everybody.value.get(id);

// ---- Names ---------------------------------------------------------------------------------

/** There are full names on this phone to choose for: only the list of the Padel app has them. */
export const canShowNames = computed(() => mine.value.some(hasWholeName));
const whole = computed(() => settings.value.fullNames && canShowNames.value);

/** The name of somebody on a page. What a career or a match has stored is never more than the first name and a letter. */
export function shownName(p: { id: string; name: string }): string {
  const known = whole.value ? knownBy(p.id) : undefined;
  return known ? nameIn(known, true) : p.name;
}
/** The same in a line that was kept, such as the title of a match between these people. */
export const shownIn = (line: string, people: readonly { id: string; name: string }[]): string => people.reduce((s, p) => s.replace(p.name, () => shownName(p)), line);

/** What to call a few people who are in one place, so that they stay apart: two with the same first name and letter have their rating behind it. */
export function callThem(people: readonly { id: string; name: string }[]): Record<string, string> {
  const names = callNames(people.map(({ id, name }) => {
    const known = knownBy(id);
    return { id, name, called: known && calledOf(known, whole.value) };
  }));
  const all = Object.values(names);
  return Object.fromEntries(Object.entries(names).map(([id, name]) => {
    const known = knownBy(id);
    return [id, known && all.filter((n) => n === name).length > 1 ? `${name} ${known.rating.toFixed(1)}` : name];
  }));
}

export const looksBy = (id: string): Partial<Body> => {
  const known = knownBy(id);
  return known ? looksOf(known) : {};
};

/** What somebody always wears, if that was said. */
export const outfitBy = (id: string): OutfitId | undefined => knownBy(id)?.outfit;

// ---- Friendlies ----------------------------------------------------------------------------

export const matePerson = (id: string): Person | null => personOf(id, everybody.value, whole.value);
export const rivalsBy = (id: string): Rivals | null => pairOf(id, everybody.value, whole.value);
/** What a pair is called in something that is kept: never with a full name of people I know. */
export const titleToKeep = (id: string): string | undefined => pairOf(id, everybody.value)?.title;
/** The names of the pairs for this level. Tomorrow there are others. */
export const pairsFor = (level: number): string[] => pairsAt(takingPart.value, settings.value.groups.random, level, Math.floor(Date.now() / 864e5));

/** Somebody of the club, or of a group that is on. */
export const joins = (id: string): boolean => isRegular(id) || takingPart.value.get(id) !== undefined;

// ---- Careers -------------------------------------------------------------------------------

/** New people for a career come out of the groups that are on. Nobody who is in it already comes twice. */
export const folk = (c: Career): Newcomer => peopleFor(c, takingPart.peek());
export const folkForNew = (): Newcomer => newcomers(takingPart.peek());

// ---- The list ------------------------------------------------------------------------------

export async function loadPeople(): Promise<void> {
  mine.value = readPeople(await get(KEY));
}
/** What the Padel app sent, for the next time as well. */
export async function keepPeople(list: unknown): Promise<void> {
  mine.value = readPeople(list);
  await put(KEY, mine.value);
}
/** Afterwards nobody I know is left on the phone, except in careers, by first name and letter. */
export async function forgetPeople(): Promise<void> {
  mine.value = [];
  await drop(KEY);
}
