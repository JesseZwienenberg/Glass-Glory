/**
 * Saves as a file: what goes in, and a careful look at what comes back. Pure, no browser needed.
 * A file holds the same entries as the phone, so an old file is brought up to date like an old save.
 */
import { isNewer, kindOf, newestVersion, upgrade } from '../app/migrate.ts';
import type { Entry } from '../app/store.ts';
import { meIn } from '../career/clubs.ts';
import { tableOf } from '../career/league.ts';
import type { Career } from '../career/types.ts';
import type { Book } from '../puzzles/types.ts';
import { Session, type SessionSave } from '../match/session.ts';

const GAME = 'glass-and-glory';
/** The file itself, not what is in it. */
const FORMAT = 1;

export type Saves = Record<string, Entry>;

/** What a file may hold: the match on the front page, the puzzles and the three careers. All of them, or just one. */
const KNOWN = /^(match|puzzles|career-[1-3])$/;

export type Broken = 'newer' | 'damaged';
export type Problem = Broken | 'notOurs';
export type Opened = { ok: true; saves: Saves } | { ok: false; problem: Problem };

export const pack = (saves: Saves): string => JSON.stringify({ game: GAME, format: FORMAT, saves });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The best proof that a match works is to open it. */
function runs(m: SessionSave): boolean {
  try {
    new Session(structuredClone(m));
    return true;
  } catch {
    return false;
  }
}

/** A running match that can go on: as it is, else with the point that was being played started again, else null. */
function mended(m: SessionSave): SessionSave | null {
  if (runs(m)) return m;
  const again = { ...m, open: null };
  return isObject(m) && m.open && runs(again) ? again : null;
}

type Place = (c: Career) => { live?: SessionSave | null } | null | undefined;
/** Every place in a career that holds a running match. A new place has to be added here. */
const RUNNING: readonly Place[] = [(c) => c.day, (c) => c.tournament, (c) => c.story?.showdown, (c) => c.trial];
/** The same, and the last match, which is only kept to look at. */
const LIVES: readonly Place[] = [...RUNNING, (c) => c.desk?.mine];

/** How many matches of a career are being played now. */
export const running = (c: Career): number => RUNNING.filter((at) => at(c)?.live).length;

/** The save with what is wrong in a running match taken out, or null when it cannot be used. Changes `data`. */
function checked(key: string, data: unknown): unknown {
  if (kindOf(key) === 'match') {
    const f = data as { title: unknown; save: SessionSave; judgements: unknown };
    const save = mended(f.save);
    return save && typeof f.title === 'string' && Array.isArray(f.judgements) ? { ...f, save } : null;
  }
  if (kindOf(key) === 'puzzles') {
    const b = data as Book;
    return Number.isFinite(b.rating) && isObject(b.days) && isObject(b.done) && Array.isArray(b.mistakes) ? b : null;
  }
  const c = data as Career;
  tableOf(c.pool);
  if (typeof meIn(c).player.name !== 'string' || !isObject(c.calendar) || !Array.isArray(c.matches) || !Array.isArray(c.seasons)) return null;
  for (const at of LIVES) {
    const place = at(c);
    // One match that is lost must not take years with it: it can be played again.
    if (place?.live) place.live = mended(place.live);
  }
  return c;
}

/** An entry as this version of the game writes it, or what is wrong with it. */
export function renew(key: string, entry: Entry): Entry | Broken {
  if (isNewer(key, entry.version)) return 'newer';
  try {
    const old = upgrade(key, entry.version, structuredClone(entry.data));
    const data = old && checked(key, old);
    return data ? { version: newestVersion(key), at: entry.at, data } : 'damaged';
  } catch {
    return 'damaged';
  }
}

/**
 * Reads a file. One bad save makes the whole file bad: half a backup is worse than a clear no. Only a
 * running match inside a career is not worth that.
 */
export function unpack(text: string): Opened {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    // A download that broke off halfway is still recognisably ours.
    return { ok: false, problem: text.startsWith(`{"game":"${GAME}"`) ? 'damaged' : 'notOurs' };
  }
  if (!isObject(raw) || raw.game !== GAME) return { ok: false, problem: 'notOurs' };
  if (typeof raw.format === 'number' && raw.format > FORMAT) return { ok: false, problem: 'newer' };
  if (!isObject(raw.saves)) return { ok: false, problem: 'damaged' };
  const saves: Saves = {};
  for (const [key, e] of Object.entries(raw.saves)) {
    // A kind of save that did not exist yet when this version was made.
    if (!KNOWN.test(key)) return { ok: false, problem: 'newer' };
    if (!isObject(e) || !Number.isInteger(e.version) || (e.version as number) < 1 || !Number.isFinite(e.at)) return { ok: false, problem: 'damaged' };
    const now = renew(key, e as unknown as Entry);
    if (typeof now === 'string') return { ok: false, problem: now };
    saves[key] = now;
  }
  return Object.keys(saves).length ? { ok: true, saves } : { ok: false, problem: 'damaged' };
}
