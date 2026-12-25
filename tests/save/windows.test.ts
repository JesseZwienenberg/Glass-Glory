import 'fake-indexeddb/auto';
import { beforeEach, expect, test, vi } from 'vitest';
import { newestVersion } from '../../src/app/migrate.ts';
import { start } from '../career/helpers.ts';

/** The game in a window of its own: the same storage, but its own memory. */
async function openWindow() {
  vi.resetModules();
  const store = await import('../../src/app/store.ts');
  const careers = await import('../../src/save/careers.ts');
  return { ...store, ...careers };
}

beforeEach(async () => {
  const w = await openWindow();
  for (const key of ['match', 'settings', 'career-1', 'career-2']) await w.drop(key);
});

test('an old window never writes over what a newer one has saved', async () => {
  const a = await openWindow();
  expect(await a.put('match', { points: 1 })).toBe('kept');
  const b = await openWindow();
  await b.get('match');
  expect(await b.put('match', { points: 2 })).toBe('kept');
  expect(await a.wentOnElsewhere('match')).toBe(true);
  expect(await a.put('match', { points: 1.5 })).toBe('elsewhere');
  expect(a.unsaved.value).toBe(false);
  // After looking again it may go on, and then the other one is behind.
  expect(await a.get('match')).toEqual({ points: 2 });
  expect(await a.put('match', { points: 3 })).toBe('kept');
  expect(await b.put('match', { points: 2.5 })).toBe('elsewhere');
  expect(await b.get('match')).toEqual({ points: 3 });
});

test('writes at the same moment cannot both win', async () => {
  const a = await openWindow();
  await a.put('match', { points: 1 });
  const b = await openWindow();
  await b.get('match');
  expect((await Promise.all([a.put('match', { by: 'a' }), b.put('match', { by: 'b' })])).sort()).toEqual(['elsewhere', 'kept']);
});

test('one window writes as often as it wants', async () => {
  const a = await openWindow();
  const all = await Promise.all(Array.from({ length: 20 }, (_, i) => a.put('match', { i })));
  expect(new Set(all)).toEqual(new Set(['kept']));
  expect(await a.wentOnElsewhere('match')).toBe(false);
  expect(await a.get('match')).toEqual({ i: 19 });
});

test('nothing that was never opened is written over', async () => {
  const a = await openWindow();
  await a.putEntry('match', { version: newestVersion('match') + 1, at: 1, data: { from: 'the future' } });
  const b = await openWindow();
  expect(await b.get('match')).toBeNull();
  expect(await b.put('match', {})).toBe('elsewhere');
  b.claim('match', (await b.getEntry('match'))!);
  expect(await b.put('match', {})).toBe('kept');
});

test('settings are simply the last ones chosen', async () => {
  const [a, b] = [await openWindow(), await openWindow()];
  await a.put('settings', { sound: true });
  expect(await b.put('settings', { sound: false })).toBe('kept');
});

test('a career is as safe as a match', async () => {
  const a = await openWindow();
  expect(await a.keepCareer(1, start(1))).toBe('kept');
  const b = await openWindow();
  // Looking at the slots is not opening one.
  await b.viewSlots();
  expect(await b.keepCareer(1, start(2))).toBe('elsewhere');
  const c = (await b.openCareer(1))!;
  expect(await b.keepCareer(1, { ...c, fatigue: 0.4 })).toBe('kept');
  expect(await a.keepCareer(1, start(1))).toBe('elsewhere');
  expect((await a.openCareer(1))!.fatigue).toBe(0.4);
  await a.removeCareer(1);
  expect(await a.keepCareer(1, start(3))).toBe('kept');
});
