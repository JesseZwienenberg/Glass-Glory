/**
 * Saves as a file: what goes in, and a careful look at what comes back. Pure, no browser needed.
 * A file holds the same entries as the phone, so an old file is brought up to date like an old save.
 */
import { isNewer, kindOf, newestVersion, upgrade } from '../app/migrate.ts';
import type { Entry } from '../app/store.ts';
import { meIn } from '../career/clubs.ts';
import { tableOf } from '../career/league.ts';
import type { Career } from '../career/types.ts';
import { Session, type SessionSave } from '../match/session.ts';

const GAME = 'glass-and-glory';
/** The file itself, not what is in it. */
const FORMAT = 1;

export type Saves = Record<string, Entry>;

/** What a file may hold: the match on the front page and the three careers. All of them, or just one. */
const KNOWN = /^(match|career-[1-3])$/;

export type Broken = 'newer' | 'damaged';
export type Problem = Broken | 'notOurs';
export type Opened = { ok: true; saves: Saves } | { ok: false; problem: Problem };

export const pack = (saves: Saves): string => JSON.stringify({ game: GAME, format: FORMAT, saves });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The best proof that a save works is to open it. */
function opens(key: string, data: unknown): boolean {
  try {
    if (kindOf(key) === 'match') {
      const f = data as { title: unknown; save: SessionSave; judgements: unknown };
      new Session(structuredClone(f.save));
      return typeof f.title === 'string' && Array.isArray(f.judgements);
    }
    const c = data as Career;
    tableOf(c.pool);
    for (const live of [c.day?.live, c.tournament?.live]) if (live) new Session(structuredClone(live));
    return typeof meIn(c).player.name === 'string' && isObject(c.calendar) && Array.isArray(c.matches) && Array.isArray(c.seasons);
  } catch {
    return false;
  }
}

/** An entry as this version of the game writes it, or what is wrong with it. */
export function renew(key: string, entry: Entry): Entry | Broken {
  if (isNewer(key, entry.version)) return 'newer';
  try {
    const data = upgrade(key, entry.version, structuredClone(entry.data));
    return data !== null && opens(key, data) ? { version: newestVersion(key), at: entry.at, data } : 'damaged';
  } catch {
    return 'damaged';
  }
}

/** Reads a file. One bad save makes the whole file bad: half a backup is worse than a clear no. */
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
