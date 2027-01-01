/** A song of my own under the clip before a match: it is kept, I can take it away again, and it goes nowhere else. */
import 'fake-indexeddb/auto';
import { beforeEach, expect, test, vi } from 'vitest';
import { MOST, forgetSong, keepSong, loadSong, song } from '../src/app/song.ts';
import { getEntry, put, unsaved } from '../src/app/store.ts';
import { backup } from '../src/save/backup.ts';

let good = true;
vi.stubGlobal('Audio', class {
  duration = 60;
  onloadedmetadata = (): void => {};
  onerror = (): void => {};
  set src(_: string) { setTimeout(() => (good ? this.onloadedmetadata() : this.onerror())); }
});
const fileOf = (name: string, size = 64): File => new File([new Uint8Array(size).fill(7)], name, { type: 'audio/mpeg' });

beforeEach(async () => {
  good = true;
  await forgetSong();
});

test('it is still there the next time, with the same sound', async () => {
  expect(await keepSong(fileOf('My song.mp3'))).toBe('kept');
  expect(song.value!.name).toBe('My song');
  song.value = null;
  await loadSong();
  expect(song.value!.name).toBe('My song');
  const blob = await (await fetch(song.value!.url)).arrayBuffer();
  expect(new Uint8Array(blob)).toEqual(new Uint8Array(64).fill(7));
});

test('another one takes its place, and it can be taken away', async () => {
  await keepSong(fileOf('One.mp3'));
  await keepSong(fileOf('Two.mp3'));
  expect(song.value!.name).toBe('Two');
  await forgetSong();
  expect(song.value).toBeNull();
  expect(await getEntry('song')).toBeNull();
});

test('what is too large or is no music leaves the old one alone', async () => {
  await keepSong(fileOf('One.mp3'));
  expect(await keepSong(fileOf('Long.mp3', MOST * 1e6 + 1))).toBe('large');
  good = false;
  expect(await keepSong(fileOf('Letter.pdf'))).toBe('strange');
  expect(song.value!.name).toBe('One');
});

test('it is not in the file with my saves, which I may give to somebody else', async () => {
  await keepSong(fileOf('One.mp3'));
  expect(await backup()).toBeNull();
  await put('puzzles', { rating: 1200 });
  const file = await backup();
  expect(file).toContain('puzzles');
  expect(file).not.toContain('song');
});

test('the last one that I picked counts, also when an earlier one takes longer', async () => {
  const slow = fileOf('Slow.mp3');
  const bytes = slow.arrayBuffer.bind(slow);
  slow.arrayBuffer = () => new Promise((done) => setTimeout(() => done(bytes()), 60));
  const first = keepSong(slow);
  await new Promise((done) => setTimeout(done, 20));
  expect(await keepSong(fileOf('Quick.mp3'))).toBe('kept');
  expect(await first).toBe('passed');
  expect(song.value!.name).toBe('Quick');
});

test('a phone without room for it says nothing about my career, and has the old song the next time', async () => {
  await keepSong(fileOf('One.mp3'));
  const puts = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
  expect(await keepSong(fileOf('Two.mp3'))).toBe('refused');
  expect(unsaved.value).toBe(false);
  expect(song.value!.name).toBe('Two');
  puts.mockRestore();
  vi.resetModules();
  const again = await import('../src/app/song.ts');
  await again.loadSong();
  expect(again.song.value!.name).toBe('One');
});

test('a film without sound is no music', async () => {
  let sounds = false;
  vi.stubGlobal('OfflineAudioContext', class {
    decodeAudioData = (): Promise<void> => (sounds ? Promise.resolve() : Promise.reject(new Error('no sound')));
  });
  const film = new File([new Uint8Array(8)], 'Film.mp4', { type: 'video/mp4' });
  expect(await keepSong(film)).toBe('strange');
  sounds = true;
  expect(await keepSong(film)).toBe('kept');
});
