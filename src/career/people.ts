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

/** The same source, but nobody gets a full name that is already taken. New names are added to `taken`. */
export function withoutDoubles(people: Newcomer, taken: Set<string>): Newcomer {
  return (want) => {
    for (let t = 0; ; t++) {
      const p = people(t ? { ...want, id: `${want.id}~${t}` } : want);
      if (t < 20 && taken.has(p.name)) continue;
      taken.add(p.name);
      return p;
    }
  };
}

export const firstName = (name: string): string => name.split(' ')[0]!;
