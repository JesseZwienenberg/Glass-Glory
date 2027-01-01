/**
 * How the list of people I know travels from the Padel app to this phone: as a message between two tabs, or as a file. Both hold the same parcel. Pure.
 * The other half is `padel/game.py` in the repository of that app.
 */
import type { Known } from './known.ts';
import { readPeople } from './list.ts';

export interface Parcel { padelApp: 'people'; people: unknown[] }

/** What the game answers, so that the other tab can say that it worked. */
export interface Receipt { glassGlory: 'got'; count: number }

export const isParcel = (v: unknown): v is Parcel =>
  typeof v === 'object' && v !== null && (v as Partial<Parcel>).padelApp === 'people' && Array.isArray((v as Partial<Parcel>).people);

/** The people in it, or null when it is something else or holds nobody: the list that is there then stays. */
export function unpackPeople(v: unknown): Known[] | null {
  const people = isParcel(v) ? readPeople(v.people) : [];
  return people.length ? people : null;
}

export function unpackFile(text: string): Known[] | null {
  try {
    return unpackPeople(JSON.parse(text));
  } catch {
    return null;
  }
}
