/** What there is to see before a match: what comes in it, that it is another one every time, what is written over it, and that I can leave it. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { COURTS } from '../src/data/courts.ts';
import { RIVALS } from '../src/data/cast.ts';
import { friendly } from '../src/match/friendly.ts';
import { WAYS, introFor, lastsFor, nameOf, type Take } from '../src/match/intro.ts';
import type { Director } from '../src/view/director.ts';
import type { Cues, Showing } from '../src/view/opening/opening.ts';
import './on-disk.ts';

const stopped = vi.hoisted((): number[] => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
  return [];
});
vi.mock('../src/audio/sound.ts', () => ({ setRackets: () => {}, crowd: () => {} }));
vi.mock('../src/audio/intro.ts', () => ({ boom: () => {}, whoosh: () => {}, shutter: () => {}, chink: () => {}, tune: () => ({ cut: () => true, stop: (time: number) => void stopped.push(time), done: () => {} }) }));
const { endIntro, intro, introduce } = await import('../src/app/intro.ts');
const { change } = await import('../src/app/settings.ts');

const sights = (takes: readonly Take[]): string[] => takes.map((t) => t.sight);
const many = (tour: boolean): Take[][] => Array.from({ length: 400 }, (_, seed) => introFor({ tour, seed }));

describe('what comes in it', () => {
  test('on the tour: the sign, the place, both pairs on the board and out of the tunnel, and the people', () => {
    for (const takes of many(true)) {
      const all = sights(takes);
      expect(all.slice(0, 2)).toEqual(['sign', 'place']);
      expect(all.filter((s) => s === 'board')).toHaveLength(1);
      expect(all).toContain('fans');
      expect(takes.filter((t) => t.sight === 'walk').map((t) => t.pair).sort()).toEqual([0, 1]);
      expect(lastsFor(takes)).toBeLessThan(28);
    }
  });

  test('at a club: shorter, and nothing of a tournament', () => {
    for (const takes of many(false)) {
      const all = sights(takes);
      expect(all[0]).toBe('place');
      expect(all).toContain('board');
      for (const s of ['sign', 'fans', 'toss']) expect(all).not.toContain(s);
      expect(lastsFor(takes)).toBeLessThan(17);
    }
  });

  test('the four of them together at the net: sometimes, not always', () => {
    for (const tour of [true, false]) {
      const share = many(tour).filter((t) => sights(t).includes('photo')).length / 400;
      expect(share).toBeGreaterThan(0.3);
      expect(share).toBeLessThan(0.7);
    }
  });

  test('every take can be filmed', () => {
    for (const t of [...many(true), ...many(false)].flat()) {
      expect(t.way).toBeGreaterThanOrEqual(0);
      expect(t.way).toBeLessThan(WAYS[t.sight]);
      expect(t.long).toBeGreaterThan(1);
      if (t.sight === 'walk') expect(t.pair).toBeDefined();
      if (t.sight === 'face' || t.sight === 'warms') expect([0, 1, 2, 3]).toContain(t.seat);
    }
  });

  test('another one every time, and never the same order twice in a row', () => {
    for (const tour of [true, false]) {
      let last = '';
      const seen = new Set<string>();
      for (let seed = 0; seed < 200; seed++) {
        const takes = introFor({ tour, seed, last });
        const order = (s: string): string => s.replace(/\d+x?(?= |$)/g, '');
        expect(order(nameOf(takes))).not.toBe(order(last));
        last = nameOf(takes);
        seen.add(last);
      }
      expect(seen.size).toBeGreaterThan(190);
    }
  });
});

describe('before a match', () => {
  const setup = friendly(RIVALS[0]!, ['counterpuncher'], 'balanced', 3, 5);
  let asked: { showing: Showing; on: Cues } | null = null;
  const director = { open: (showing: Showing, on: Cues) => { asked = { showing, on }; }, skip: (then: () => void) => then() } as unknown as Director;
  const then = vi.fn();
  beforeEach(() => { asked = null; then.mockClear(); });
  afterEach(() => {
    endIntro();
    change({ court: 'padelcasa' });
  });

  test('every arena of the tour says its own name', () => {
    const tour = COURTS.filter((c) => c.tour);
    expect(tour.length).toBeGreaterThan(20);
    for (const c of tour) {
      change({ court: c.id });
      introduce(setup, [], director, then);
      expect(intro.value).toMatchObject({ tour: true, place: c.name });
      expect(asked!.showing.event).toBe(c.name.toUpperCase());
    }
    expect(tour.map((c) => c.name)).toContain('Milano P1');
  });

  test('anywhere else it is a friendly match', () => {
    for (const c of COURTS.filter((c) => !c.tour)) {
      change({ court: c.id });
      introduce(setup, [], director, then);
      expect(intro.value).toMatchObject({ tour: false, place: c.name, badge: 'Friendly match' });
      expect(sights(asked!.showing.takes)).not.toContain('sign');
    }
  });

  test('says who plays, and nobody in the stands waves for "You"', () => {
    change({ court: 'milano' });
    for (let n = 0; n < 40; n++) {
      introduce(setup, [], director, then);
      expect(intro.value!.names).toEqual(['You', setup.pairs[0].players[1].name, 'Wim', 'Ruben']);
      expect(asked!.showing.cheers).not.toBe('YOU');
    }
  });

  test('a pair that walks in is named as it walks, from left to right', () => {
    introduce(setup, [], director, then);
    asked!.on.take(0, [3, 2]);
    expect(intro.value!.walkers.value).toEqual([3, 2]);
  });

  test('the match starts once: when it is over, or when I skip it', () => {
    introduce(setup, [], director, then);
    const { skip } = intro.value!;
    skip();
    skip();
    asked!.on.end();
    expect(then).toHaveBeenCalledOnce();
    expect(intro.value).toBeNull();
    introduce(setup, [], director, then);
    asked!.on.end();
    expect(then).toHaveBeenCalledTimes(2);
  });

  test('the music fades when I skip it, and its last chord rings on when I watch it all', () => {
    stopped.length = 0;
    introduce(setup, [], director, then);
    asked!.on.end();
    expect(stopped).toEqual([]);
    introduce(setup, [], director, then);
    intro.value!.skip();
    expect(stopped).toHaveLength(1);
    expect(stopped[0]).toBeLessThan(0.5);
  });

  test('whoever leaves the match during it does not get the match', () => {
    introduce(setup, [], director, then);
    const { skip } = intro.value!;
    endIntro();
    expect(intro.value).toBeNull();
    skip();
    asked!.on.end();
    expect(then).not.toHaveBeenCalled();
  });
});
