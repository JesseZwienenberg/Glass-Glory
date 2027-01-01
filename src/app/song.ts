/** Music of my own under the clip before a match at an arena of the tour. It is a file that I pick, it stays in this browser, and nothing here sends it anywhere. */
import { signal } from '@preact/signals';
import { drop, get, put } from './store.ts';

interface Song { name: string; type: string; bytes: ArrayBuffer }

const KEY = 'song';
/** In megabytes: enough for a long song, and a phone has to keep it. */
export const MOST = 30;

/** What is there now: its name, and where the page can play it. */
export const song = signal<{ name: string; url: string } | null>(null);

function show(s: Song | null): void {
  if (song.value) URL.revokeObjectURL(song.value.url);
  song.value = s && { name: s.name, url: URL.createObjectURL(new Blob([s.bytes], { type: s.type })) };
}

export async function loadSong(): Promise<void> {
  const s = await get<Song>(KEY);
  if (s) show(s);
}

/** Whether this browser can play it. */
const plays = (url: string): Promise<boolean> => new Promise((done) => {
  const a = new Audio();
  a.preload = 'metadata';
  a.onloadedmetadata = () => done(a.duration > 0);
  a.onerror = () => done(false);
  a.src = url;
});

/**
 * - `large`: more than `MOST`.
 * - `strange`: not music that this browser knows.
 * - `refused`: it plays until the page closes, because the phone doesn't keep it.
 */
export type Answer = 'kept' | 'large' | 'strange' | 'refused';

export async function keepSong(f: File): Promise<Answer> {
  if (f.size > MOST * 1e6) return 'large';
  const url = URL.createObjectURL(f);
  const good = await plays(url);
  URL.revokeObjectURL(url);
  if (!good) return 'strange';
  const s: Song = { name: f.name.replace(/\.\w{2,4}$/, ''), type: f.type, bytes: await f.arrayBuffer() };
  // The last one that I picked counts, also when another window picked one too.
  await drop(KEY);
  show(s);
  return (await put(KEY, s)) === 'kept' ? 'kept' : 'refused';
}

export async function forgetSong(): Promise<void> {
  show(null);
  await drop(KEY);
}
