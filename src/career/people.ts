/** Where new people come from. */
import { makePlayer } from '../sim/players.ts';
import { hash, hashText } from '../sim/rng.ts';
import type { Newcomer } from '../team/recruit.ts';
import { FIRST_NAMES, LAST_NAMES } from './content/names.ts';

/** A name that goes with an id. The same id always gets the same name. */
export function nameFor(id: string): string {
  const h = hash(hashText(id), 301) >>> 0;
  const first = FIRST_NAMES[h % FIRST_NAMES.length]!;
  const last = LAST_NAMES[Math.floor(h / FIRST_NAMES.length) % LAST_NAMES.length]!;
  return `${first} ${last}`;
}

/**
 * Invents somebody. Every function here that needs new people takes a `Newcomer`, so another
 * source of players can take its place.
 */
export const inventPerson: Newcomer = (want) => makePlayer({ ...want, name: nameFor(want.id) });

/** So often we look for a first name that nobody around has. */
const FIRST_NAME_TRIES = 10;

/**
 * The same source, but nobody gets a full name that is already taken, and as long as it is easy to
 * find not a first name either: screens and stories mostly use first names. New names are added to `taken`.
 */
export function withoutDoubles(people: Newcomer, taken: Set<string>): Newcomer {
  const firsts = new Set([...taken].map(firstName));
  return (want) => {
    for (let t = 0; ; t++) {
      const p = people(t ? { ...want, id: `${want.id}~${t}` } : want);
      if (t < 20 && (taken.has(p.name) || (t < FIRST_NAME_TRIES && firsts.has(firstName(p.name))))) continue;
      taken.add(p.name);
      firsts.add(firstName(p.name));
      return p;
    }
  };
}

export const firstName = (name: string): string => name.split(' ')[0]!;

/** What to call everybody in a group: the first name, and a letter or the whole name where that is not enough. Whoever has a name of their own for this (`called`) keeps it. */
export function callNames(people: readonly { id: string; name: string; called?: string | undefined }[]): Record<string, string> {
  const lettered = (name: string): string => (name.includes(' ') ? `${firstName(name)} ${name.split(' ').at(-1)![0]}.` : name);
  const others = (id: string): typeof people => people.filter((o) => o.id !== id);
  return Object.fromEntries(people.map(({ id, name, called }) => [id,
    called && !others(id).some((o) => (o.called ?? firstName(o.name)) === called) ? called :
    !others(id).some((o) => firstName(o.name) === firstName(name)) ? firstName(name) : !others(id).some((o) => lettered(o.name) === lettered(name)) ? lettered(name) : name,
  ]));
}
