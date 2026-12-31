/**
 * Where the people in the game come from. A source only knows who somebody is; how they play is
 * up to the game (`people.ts`). See `docs/REAL_PLAYERS.md` for the source that comes later.
 */
import { nameFor } from '../career/people.ts';
import type { Side } from '../sim/types.ts';
import type { Known } from './known.ts';

/** Somebody, as a source knows them. */
export interface Listing {
  /** Never changes, and is never used for somebody else. How they play follows from it. Not `me` or `everybody`, and without a `|`. */
  id: string;
  name: string;
  /** Lower is stronger. */
  rating: number;
  side?: Side;
  club?: string;
  /** What else there is to say about somebody from a group. */
  known?: Known;
}

/** The place in the game that has to be filled. */
export interface Vacancy {
  /** Of the place, not of a person. */
  id: string;
  rating: number;
  side?: Side;
}

export interface PlayerSource {
  /**
   * Somebody for this place whose id is not in `taken`, or null when there is nobody near enough.
   * The same question always gets the same answer, at once: a source that lives on a server fetches
   * its list beforehand, so a career also goes on without a connection.
   */
  find(place: Vacancy, taken: ReadonlySet<string>): Listing | null;
}

/** Makes somebody up for every place, exactly as strong as asked. */
export class InventedPlayerSource implements PlayerSource {
  find(place: Vacancy): Listing {
    return { id: place.id, name: nameFor(place.id), rating: place.rating, ...(place.side ? { side: place.side } : {}) };
  }
}
