/** Everybody of the three groups on this phone: who takes part, what they are called, and what they look like. */
import { computed, signal } from '@preact/signals';
import { callNames } from '../career/people.ts';
import type { Career } from '../career/types.ts';
import type { Body, Person, Rivals } from '../data/cast.ts';
import { PROFESSIONALS } from '../data/professionals.ts';
import { CROWD } from '../players/crowd.ts';
import { calledOf, hasWholeName, looksOf, nameIn, type Group, type Known } from '../players/known.ts';
import { readPeople } from '../players/list.ts';
import { newcomers, peopleFor } from '../players/people.ts';
import { Roster, pairOf, pairsAt, personOf } from '../players/roster.ts';
import type { Newcomer } from '../team/recruit.ts';
import { settings } from './settings.ts';
import { drop, get, put } from './store.ts';

/** Where the list of people I know is kept. It is not a save: it never goes into a file, and it is gone after `forgetPeople`. */
const KEY = 'people';

/** The people I know, as the server gave them. Nobody, as long as there is no server: see `docs/REAL_PLAYERS.md`. */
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

/** There are full names on this phone to choose for: the server only sends them to who may see them. */
export const canShowNames = computed(() => mine.value.some(hasWholeName));
const whole = computed(() => settings.value.fullNames && canShowNames.value);

/** The name of somebody on a page. What a career or a match has stored is never more than the first name and a letter. */
export function shownName(p: { id: string; name: string }): string {
  const known = whole.value ? knownBy(p.id) : undefined;
  return known ? nameIn(known, true) : p.name;
}
/** What to call a few people who are in one place, so that they stay apart. */
export const callThem = (people: readonly { id: string; name: string }[]): Record<string, string> =>
  callNames(people.map(({ id, name }) => {
    const known = knownBy(id);
    return { id, name, called: known && calledOf(known, whole.value) };
  }));

export const looksBy = (id: string): Partial<Body> => {
  const known = knownBy(id);
  return known ? looksOf(known) : {};
};

// ---- Friendlies ----------------------------------------------------------------------------

export const matePerson = (id: string): Person | null => personOf(id, everybody.value, whole.value);
export const rivalsBy = (id: string): Rivals | null => pairOf(id, everybody.value, whole.value);
/** The names of the pairs for this level. Tomorrow there are others. */
export const pairsFor = (level: number): string[] => pairsAt(takingPart.value, settings.value.groups.random, level, Math.floor(Date.now() / 864e5));

// ---- Careers -------------------------------------------------------------------------------

/** New people for a career come out of the groups that are on. Nobody who is in it already comes twice. */
export const folk = (c: Career): Newcomer => peopleFor(c, takingPart.peek());
export const folkForNew = (): Newcomer => newcomers(takingPart.peek());

// ---- The list ------------------------------------------------------------------------------

export async function loadPeople(): Promise<void> {
  mine.value = readPeople(await get(KEY));
}
/** What the server sent, for the next time as well. */
export async function keepPeople(list: unknown): Promise<void> {
  mine.value = readPeople(list);
  await put(KEY, mine.value);
}
/** After logging out nobody I know is left on the phone, except in careers, by first name and letter. */
export async function forgetPeople(): Promise<void> {
  mine.value = [];
  await drop(KEY);
}
