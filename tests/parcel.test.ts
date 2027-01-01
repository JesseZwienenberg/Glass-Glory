/** The list of people I know, on its way from the Padel app. Everybody in here is made up. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { unpackFile, unpackPeople } from '../src/players/parcel.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
const { PADEL, askPadel, post, readFrom } = await import('../src/app/fetchPeople.ts');
const { forgetPeople, mine } = await import('../src/app/people.ts');

const people = [
  { id: 'own-a1', first: 'Testa', last: 'van der Probeer', rating: 5.1234, woman: true, partner: 'own-b2' },
  { id: 'own-b2', first: 'Testo', last: 'Voorbeeld', rating: 4.9, partner: 'own-a1' },
];
const parcel = { padelApp: 'people', people };

describe('a parcel', () => {
  test('brings who plays with whom', () => {
    expect(unpackPeople(parcel)).toMatchObject([{ id: 'own-a1', group: 'own', partner: 'own-b2' }, { id: 'own-b2' }]);
    expect(unpackFile(JSON.stringify(parcel))).toHaveLength(2);
  });

  test('is nothing when it is something else', () => {
    for (const v of [null, 3, 'people', people, { people }, { padelApp: 'matches', people }, { padelApp: 'people' }, { padelApp: 'people', people: [] }, { padelApp: 'people', people: [{ id: 'tapia' }] }]) expect(unpackPeople(v)).toBeNull();
    expect(unpackFile('<html>')).toBeNull();
  });
});

describe('the tab of the Padel app', () => {
  const tab = { postMessage: vi.fn() };
  const hearing = new Set<(e: unknown) => unknown>();
  const say = (e: object) => Promise.all([...hearing].map((f) => f({ origin: PADEL, source: tab, data: parcel, ...e })));

  beforeEach(async () => {
    vi.stubGlobal('window', { open: vi.fn(() => tab), addEventListener: (_: string, f: (e: unknown) => unknown) => hearing.add(f) });
    tab.postMessage.mockClear();
    await forgetPeople();
    askPadel();
  });

  test('is listened to, and hears how many arrived', async () => {
    expect(post.value).toBe('waiting');
    await say({});
    expect(mine.value).toHaveLength(2);
    expect(post.value).toBe('got');
    expect(tab.postMessage).toHaveBeenCalledExactlyOnceWith({ glassGlory: 'got', count: 2 }, PADEL);
  });

  test('is the only one that is listened to', async () => {
    await say({ origin: 'https://example.com' });
    await say({ source: {} });
    await say({ data: { type: 'something else' } });
    expect(mine.value).toHaveLength(0);
    expect(post.value).toBe('waiting');
    expect(tab.postMessage).not.toHaveBeenCalled();
  });

  test('can send nobody, and then the list that was there stays', async () => {
    await say({});
    await say({ data: { padelApp: 'people', people: [] } });
    expect(mine.value).toHaveLength(2);
    expect(post.value).toBe('nothing');
  });

  test('may not open, and then a file still works', async () => {
    vi.stubGlobal('window', { open: () => null, addEventListener: () => {} });
    askPadel();
    expect(post.value).toBe('blocked');
    await readFrom(new Blob([JSON.stringify(parcel)]));
    expect(post.value).toBe('got');
    expect(mine.value).toHaveLength(2);
  });
});
