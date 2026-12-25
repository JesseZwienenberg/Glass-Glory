/**
 * Three careers side by side. Call `keepCareer` after every step of a career: it costs a few
 * milliseconds, and the phone may be put away at any moment.
 */
import { newestVersion } from '../app/migrate.ts';
import { claim, drop, getEntry, put, putEntry, type Entry, type Kept } from '../app/store.ts';
import { clubOf, meIn } from '../career/clubs.ts';
import { divisionName } from '../career/league.ts';
import type { Career, Season } from '../career/types.ts';
import { pack, renew, running, type Broken, type Saves } from './file.ts';

export const SLOTS = [1, 2, 3] as const;
export type Slot = (typeof SLOTS)[number];

export const slotKey = (slot: Slot): string => `career-${slot}`;
/** The career as it was before the game last changed its format. Nothing reads it; it is there to be rescued. */
const spareKey = (slot: Slot): string => `spare-${slot}`;

/** What a slot shows before it is opened. */
export interface Card {
  name: string;
  rating: number;
  club: string;
  division: string;
  year: number;
  season: Season;
  /** When it was last played, in milliseconds. */
  at: number;
}

export type SlotView =
  | { slot: Slot; state: 'empty' }
  /** `restarted`: the match that was being played cannot be opened any more, and starts again. */
  | { slot: Slot; state: 'ready'; card: Card; restarted: boolean }
  /** Something is here that this version cannot open. Never write over it without asking. */
  | { slot: Slot; state: Broken };

export function cardOf(c: Career, at: number): Card {
  const { player } = meIn(c);
  const club = clubOf(c);
  return { name: player.name, rating: player.rating, club: club.squad.name, division: divisionName(club.division), year: c.calendar.year, season: c.calendar.season, at };
}

async function look(slot: Slot): Promise<{ view: SlotView; career: Career | null; entry?: Entry }> {
  const entry = await getEntry(slotKey(slot));
  if (!entry) return { view: { slot, state: 'empty' }, career: null };
  const now = renew(slotKey(slot), entry);
  if (typeof now === 'string') return { view: { slot, state: now }, career: null };
  const career = now.data as Career;
  return { view: { slot, state: 'ready', card: cardOf(career, entry.at), restarted: running(entry.data as Career) > running(career) }, career, entry };
}

export const viewSlots = (): Promise<SlotView[]> => Promise.all(SLOTS.map(async (s) => (await look(s)).view));

/** The career in a slot, up to date, or null when there is none that can be opened. */
export async function openCareer(slot: Slot): Promise<Career | null> {
  const { career, entry } = await look(slot);
  if (!career || !entry) return null;
  claim(slotKey(slot), entry);
  if (entry.version < newestVersion(slotKey(slot))) await putEntry(spareKey(slot), entry);
  return career;
}

/**
 * Saves a career in the slot it was opened from, or in an empty one. On `elsewhere` nothing was
 * written, because the career went on in another window: open it again and tell the player. To use a
 * slot for another career, ask the player and call `removeCareer` first.
 */
export const keepCareer = (slot: Slot, c: Career): Promise<Kept> => put(slotKey(slot), c);

export async function removeCareer(slot: Slot): Promise<void> {
  await drop(slotKey(slot));
  await drop(spareKey(slot));
}

/** One career as the text of a file, or null for an empty slot. Also works for a career this version cannot open. */
export async function careerToFile(slot: Slot): Promise<string | null> {
  const entry = await getEntry(slotKey(slot));
  return entry && pack({ [slotKey(slot)]: entry });
}

/** The careers in a file that `unpack` has opened. Put the chosen one in any slot with `keepCareer`. */
export const careersIn = (saves: Saves): { career: Career; card: Card }[] =>
  SLOTS.flatMap((s) => {
    const e = saves[slotKey(s)];
    return e ? [{ career: e.data as Career, card: cardOf(e.data as Career, e.at) }] : [];
  });
