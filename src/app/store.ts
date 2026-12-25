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
}

let db: Promise<IDBDatabase | null> | null = null;
/** What is not on the phone (yet): writes that are still going on, and all of them when storage is refused. */
const waiting = new Map<string, Entry>();
/** Writes go one after another, so an older one can never land on top of a newer one. */
let line: Promise<unknown> = Promise.resolve();
let asked = false;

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

async function once<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<Outcome<T>> {
  const d = await open();
  if (!d) return { ok: false };
  return new Promise((done) => {
    try {
      const tx = d.transaction(SHELF, mode);
      const ask = work(tx.objectStore(SHELF));
      tx.oncomplete = () => done({ ok: true, value: ask.result });
      tx.onerror = tx.onabort = () => done({ ok: false });
    } catch {
      done({ ok: false });
    }
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<Outcome<T>> {
  const first = await once(mode, work);
  if (first.ok) return first;
  // The connection may have died without saying so. A new one is worth a second try.
  (await db)?.close();
  db = null;
  return once(mode, work);
}

/** Writes an entry as it is. `put` is what you normally want. */
export function putEntry(key: string, entry: Entry): Promise<void> {
  waiting.set(key, entry);
  const job = line.then(async () => {
    const { ok } = await run('readwrite', (s) => s.put(entry, key));
    unsaved.value = !ok;
    if (ok && waiting.get(key) === entry) waiting.delete(key);
  });
  line = job;
  return job;
}

export function put(key: string, data: unknown): Promise<void> {
  if (!asked && key !== 'settings') {
    // Without this the browser may clear everything when the phone runs full.
    asked = true;
    if (typeof navigator !== 'undefined') void navigator.storage?.persist?.().catch(() => false);
  }
  return putEntry(key, { version: newestVersion(key), at: Date.now(), data: structuredClone(data) });
}

/** What was stored, without bringing it up to date. */
export async function getEntry(key: string): Promise<Entry | null> {
  const held = waiting.get(key);
  if (held) return held;
  const found = await run('readonly', (s) => s.get(key) as IDBRequest<Entry | undefined>);
  return (found.ok && found.value) || null;
}

export async function get<T>(key: string): Promise<T | null> {
  const entry = await getEntry(key);
  return entry && (upgrade(key, entry.version, entry.data) as T | null);
}

export function drop(key: string): Promise<void> {
  waiting.delete(key);
  const job = line.then(async () => {
    await run('readwrite', (s) => s.delete(key));
  });
  line = job;
  return job;
}

/** Done when everything that was handed in so far has been written. */
export const settled = async (): Promise<void> => {
  await line;
};
