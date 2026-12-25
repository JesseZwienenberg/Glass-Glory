/** Keeps things on the phone. Every entry carries the version it was written with. */
import { newestVersion, upgrade } from './migrate.ts';

const NAME = 'glass-and-glory';
const SHELF = 'saves';

interface Entry {
  version: number;
  at: number;
  data: unknown;
}

let db: Promise<IDBDatabase | null> | null = null;
/** Used when the browser refuses storage, for example in a private window. */
const memory = new Map<string, Entry>();

function open(): Promise<IDBDatabase | null> {
  db ??= new Promise((done) => {
    try {
      const ask = indexedDB.open(NAME, 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore(SHELF);
      ask.onsuccess = () => done(ask.result);
      ask.onerror = () => done(null);
      ask.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
  return db;
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const d = await open();
  if (!d) return undefined;
  return new Promise((done) => {
    try {
      const tx = d.transaction(SHELF, mode);
      const ask = work(tx.objectStore(SHELF));
      tx.oncomplete = () => done(ask.result);
      tx.onerror = tx.onabort = () => done(undefined);
    } catch {
      done(undefined);
    }
  });
}

export async function put(key: string, data: unknown): Promise<void> {
  const entry: Entry = { version: newestVersion(key), at: Date.now(), data: structuredClone(data) };
  memory.set(key, entry);
  await run('readwrite', (s) => s.put(entry, key));
}

export async function get<T>(key: string): Promise<T | null> {
  const entry = ((await run('readonly', (s) => s.get(key))) as Entry | undefined) ?? memory.get(key);
  if (!entry) return null;
  return upgrade(key, entry.version, entry.data) as T | null;
}

export async function drop(key: string): Promise<void> {
  memory.delete(key);
  await run('readwrite', (s) => s.delete(key));
}
