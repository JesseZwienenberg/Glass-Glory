/** Keeps things on the phone. Every entry carries the version it was written with. */
import { signal } from '@preact/signals';
import { newestVersion, upgrade } from './migrate.ts';

const NAME = 'glass-and-glory';
const SHELF = 'saves';

export interface Entry {
  version: number;
  /** When it was written, in milliseconds. */
  at: number;
  data: unknown;
  /** Different for every write. Older saves do not have it. */
  id?: string;
}

let db: Promise<IDBDatabase | null> | null = null;
/** What is not on the phone (yet): writes that are still going on, and all of them when storage is refused. */
const waiting = new Map<string, Entry>();
/** Writes go one after another, so an older one can never land on top of a newer one. */
let line: Promise<unknown> = Promise.resolve();
let asked = false;

/** No progress is lost when these are not kept, and they say so themselves. Another page may always replace them. */
const EXTRAS: ReadonlySet<string> = new Set(['song']);

/** True when the last write failed, for example in a private window or on a full phone. */
export const unsaved = signal(false);

function open(): Promise<IDBDatabase | null> {
  db ??= new Promise((done) => {
    try {
      const ask = indexedDB.open(NAME, 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore(SHELF);
      ask.onsuccess = () => {
        // Android may close the connection of a page that was put away for long.
        ask.result.onclose = () => {
          db = null;
        };
        done(ask.result);
      };
      ask.onerror = () => done(null);
      ask.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
  return db;
}

type Outcome<T> = { ok: true; value: T } | { ok: false };
/** Asks what it needs, and returns how to read the answer once everything is done. */
type Work<T> = (s: IDBObjectStore) => () => T;

async function once<T>(mode: IDBTransactionMode, work: Work<T>): Promise<Outcome<T>> {
  const d = await open();
  if (!d) return { ok: false };
  return new Promise((done) => {
    try {
      const tx = d.transaction(SHELF, mode);
      const answer = work(tx.objectStore(SHELF));
      tx.oncomplete = () => done({ ok: true, value: answer() });
      tx.onerror = tx.onabort = () => done({ ok: false });
    } catch {
      done({ ok: false });
    }
  });
}

async function run<T>(mode: IDBTransactionMode, work: Work<T>): Promise<Outcome<T>> {
  const first = await once(mode, work);
  if (first.ok) return first;
  // The connection may have died without saying so. A new one is worth a second try.
  (await db)?.close();
  db = null;
  return once(mode, work);
}

/**
 * - `kept`: it is on the phone.
 * - `elsewhere`: something is there that this page has not seen, so nothing was written. The game is
 *   open twice, or a newer version wrote it.
 * - `refused`: the phone does not save. It stays in memory until the page closes.
 */
export type Kept = 'kept' | 'elsewhere' | 'refused';

const markOf = (e: Entry): string => `${e.at} ${e.id ?? ''}`;
/** For every key the save this page goes on from. */
const holds = new Map<string, string>();

/** This page goes on from this entry, and may replace it. `get` does this by itself. */
export const claim = (key: string, entry: Entry): void => {
  holds.set(key, markOf(entry));
};

function write(key: string, entry: Entry, always: boolean): Promise<Kept> {
  waiting.set(key, entry);
  const job = line.then(async (): Promise<Kept> => {
    const result = await run('readwrite', (s) => {
      let kept = true;
      const ask = s.get(key) as IDBRequest<Entry | undefined>;
      // Looking and writing are one step: no other page can come in between.
      ask.onsuccess = () => {
        const there = ask.result && markOf(ask.result);
        kept = always || !there || there === holds.get(key) || there === markOf(entry);
        try {
          if (kept) s.put(entry, key);
        } catch {
          s.transaction.abort();
        }
      };
      return () => kept;
    });
    if (!EXTRAS.has(key)) unsaved.value = !result.ok;
    if (!result.ok) return 'refused';
    if (waiting.get(key) === entry) waiting.delete(key);
    if (!result.value) return 'elsewhere';
    claim(key, entry);
    return 'kept';
  });
  line = job;
  return job;
}

/** Writes an entry as it is, over whatever is there. Only after the player has said so. */
export const putEntry = (key: string, entry: Entry): Promise<Kept> => write(key, entry, true);

/** Saves, unless another page has written something in the meantime. */
export function put(key: string, data: unknown): Promise<Kept> {
  if (!asked && key !== 'settings') {
    // Without this the browser may clear everything when the phone runs full.
    asked = true;
    if (typeof navigator !== 'undefined') void navigator.storage?.persist?.().catch(() => false);
  }
  const entry: Entry = { version: newestVersion(key), at: Date.now(), id: Math.random().toString(36).slice(2), data: structuredClone(data) };
  return write(key, entry, key === 'settings' || EXTRAS.has(key));
}

/** What was stored, without bringing it up to date. Looking does not make it ours: see `claim`. */
export async function getEntry(key: string): Promise<Entry | null> {
  const held = waiting.get(key);
  if (held) return held;
  const found = await run('readonly', (s) => {
    const ask = s.get(key) as IDBRequest<Entry | undefined>;
    return () => ask.result;
  });
  return (found.ok && found.value) || null;
}

export async function get<T>(key: string): Promise<T | null> {
  const entry = await getEntry(key);
  const data = entry && (upgrade(key, entry.version, entry.data) as T | null);
  if (data) claim(key, entry);
  return data;
}

/** Another page has gone on with something this page is busy with. */
export async function wentOnElsewhere(key: string): Promise<boolean> {
  if (waiting.has(key) || !holds.has(key)) return false;
  const there = await getEntry(key);
  return there !== null && !waiting.has(key) && markOf(there) !== holds.get(key);
}

export function drop(key: string): Promise<void> {
  waiting.delete(key);
  const job = line.then(async () => {
    await run('readwrite', (s) => {
      s.delete(key);
      return () => null;
    });
    holds.delete(key);
  });
  line = job;
  return job;
}

/** Done when everything that was handed in so far has been written. */
export const settled = async (): Promise<void> => {
  await line;
};
