/** Everybody who can be chosen for a friendly: the groups that are on, and the club. Who comes first, who is found by name, and who goes with whom. */
import { computed } from '@preact/signals';
import { PARTNER, RIVALS, type Person } from '../data/cast.ts';
import { YOU } from '../match/friendly.ts';
import { GROUPS, nameIn, type Group, type Known, type Mate } from '../players/known.ts';
import { callThem, knownBy, matePerson, shownName, takingPart } from './people.ts';

export const GROUP_NAMES: Readonly<Record<Group, string>> = { pros: 'Professionals', own: 'People you know', random: 'Random players' };

export type Tab = Group | 'club';
export const TAB_NAMES: Readonly<Record<Tab, string>> = { pros: 'Pros', own: 'My players', random: 'Random', club: 'Club' };

/** So many at a time: whoever is further down is found by name. */
const MOST = 60;
/** The same letters without their accents, so that a phone keyboard finds everybody. */
const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface Entry { k: Known; find: string }
/** What there is to find of somebody in a group. Made once for a list, because it can be long and every letter asks for it. */
const index = computed((): Readonly<Record<Group, readonly Entry[]>> => {
  const out: Record<Group, Entry[]> = { pros: [], own: [], random: [] };
  for (const k of takingPart.value.people) {
    // By their whole name, also when only its first letter is shown: whoever types it knows it already.
    out[k.group].push({ k, find: plain(`${k.first} ${k.last}`) });
  }
  return out;
});

/** The `n` that come first, in order. Sorting a list of 100,000 for 60 of them takes a phone too long. */
function firstOf<T>(list: readonly T[], n: number, worth: (x: T) => number): T[] {
  const best: { x: T; at: number }[] = [];
  for (const x of list) {
    const at = worth(x);
    if (best.length === n && at >= best[n - 1]!.at) continue;
    let i = best.length;
    while (i > 0 && best[i - 1]!.at > at) i--;
    best.splice(i, 0, { x, at });
    if (best.length > n) best.pop();
  }
  return best.map(({ x }) => x);
}

/** Me first, then who I play with, then the pairs of the club. */
const CLUB: readonly Person[] = [PARTNER, ...RIVALS.flatMap((r) => r.players)];
const CLUB_MATES: ReadonlyMap<string, string> = new Map([[YOU, PARTNER.id], [PARTNER.id, YOU], ...RIVALS.flatMap(({ players: [a, b] }) => [[a.id, b.id], [b.id, a.id]] as [string, string][])]);

/** Groups with somebody in them, and the club. */
export const tabs = computed((): readonly Tab[] => [...GROUPS.filter((g) => index.value[g].length > 0), 'club']);
/** Where somebody is found. */
export const tabOf = (id: string): Tab => takingPart.value.get(id)?.group ?? 'club';
/** How many there are to choose from in a tab. */
export const sizeOf = (tab: Tab): number => (tab === 'club' ? CLUB.length + 1 : index.value[tab].length);

/** Who somebody plays with most often, the first of them first. With a number when their matches have been counted. */
export function matesOf(id: string): readonly Mate[] {
  const regular = CLUB_MATES.get(id);
  return regular ? [{ id: regular, times: 0 }] : takingPart.value.matesOf(id);
}

export interface Wanted {
  /** What was typed. */
  query?: string;
  /** Whoever is not to be found at all. */
  not?: string | undefined;
  /** Who they are going to play with: men look for men first, and people of a level for people of that level. */
  beside?: string | undefined;
  level: number;
}

/** Ids of who there is in a tab, in the order in which they are worth looking at, and how many more there are. */
export function peopleIn(tab: Tab, { query = '', not, beside, level }: Wanted): { list: string[]; all: number } {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const fits = (find: string): boolean => words.every((w) => find.includes(w));
  /** Names that start with every word that was typed come first, and of those a first name before a last name. Then whoever has one of them somewhere in the middle. */
  const starts = (find: string): number => (words.length && !find.startsWith(words[0]!) ? 200 : 0) + 400 * words.filter((w) => !` ${find}`.includes(` ${w}`)).length;
  if (tab === 'club') {
    const list = [{ id: YOU, name: 'You' }, ...CLUB].filter((p) => p.id !== not && fits(plain(p.name)));
    return { list: list.map((p) => p.id), all: list.length };
  }
  const mate = beside === undefined ? undefined : knownBy(beside);
  const near = mate?.rating ?? level;
  const other = (k: Known): number => (mate && !!k.woman !== !!mate.woman ? 50 : 0);
  const all = index.value[tab].filter(({ k, find }) => k.id !== not && fits(find));
  const list = firstOf(all, MOST, ({ k, find }) => starts(find) + (tab === 'pros' ? other(k) + (k.rank ?? 49) : Math.abs(k.rating - near)));
  return { list: list.map(({ k }) => k.id), all: all.length };
}

/** What to call somebody in big letters: as on court. */
export const calledIn = (id: string): string => (id === YOU ? 'You' : callThem([{ id, name: matePerson(id)?.name ?? '' }])[id]!);
/** And on a page, where there is room for more. */
export function wholeNameOf(id: string): string {
  const k = knownBy(id);
  return id === YOU ? 'You' : k ? shownName({ id, name: nameIn(k) }) : (matePerson(id)?.name ?? '');
}
