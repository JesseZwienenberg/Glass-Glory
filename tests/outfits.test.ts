import { afterEach, expect, test, vi } from 'vitest';
import { teamKit } from '../src/app/career.ts';
import { change } from '../src/app/settings.ts';
import { castFor, castMe, recast, setDirector } from '../src/app/state.ts';
import { botLineUp } from '../src/career/bot.ts';
import { matchDayOf } from '../src/career/day.ts';
import { bodyOf, dress } from '../src/data/cast.ts';
import { OUTFITS, THEIRS, THEIRS_DARK, outfitOf } from '../src/data/outfits.ts';
import { mySeat, prepareMatch } from '../src/team/day.ts';
import type { Director } from '../src/view/director.ts';
import { buildFigure, type Look } from '../src/view/figure.ts';
import { start } from './career/helpers.ts';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
});
vi.mock('../src/audio/sound.ts', () => ({ setRackets: () => {} }));

let seen: readonly Look[] = [];
setDirector({ on: {}, evening: () => {}, cast: (looks: readonly Look[]) => { seen = looks; } } as unknown as Director);
const shirts = (): string[] => seen.map((l) => l.shirt);
const shirt = (id: string): string => outfitOf(id).shirt;

const c = { ...start(), phase: 'matchDay' as const };
const day = matchDayOf(c);
const lineUp = botLineUp(day);
const { match, seat } = mySeat(day, lineUp);
const { setup } = prepareMatch(day, lineUp, match);
const mate = seat ^ 1;

afterEach(() => change({ outfit: 'club', court: 'padelcasa' }));

test('I wear what I chose, my partner the club shirt, and nobody else changes', () => {
  change({ outfit: 'green' });
  castFor(setup, seat);
  expect(shirts()[seat]).toBe(shirt('green'));
  expect(shirts()[mate]).toBe(shirt('club'));
  expect(shirts().slice(2)).toEqual([THEIRS.shirt, THEIRS.shirt]);
});

test('the others leave white to me', () => {
  change({ outfit: 'white' });
  castFor(setup, seat);
  expect(shirts().slice(2)).toEqual([THEIRS_DARK.shirt, THEIRS_DARK.shirt]);
  // On the bench it doesn't matter what I wear.
  castFor(setup, -1);
  expect(shirts().slice(2)).toEqual([THEIRS.shirt, THEIRS.shirt]);
});

test('a team in its kit wears it together, whatever I chose', () => {
  change({ outfit: 'white' });
  castFor(setup, seat, {}, 'padelcasa');
  expect(shirts()).toEqual([shirt('padelcasa'), shirt('padelcasa'), THEIRS.shirt, THEIRS.shirt]);
});

test('only the team that is at home in the grey hall has the Padelcasa kit', () => {
  const at = (indoor: boolean) => {
    const club = c.clubs[c.club]!;
    return teamKit({ ...c, clubs: { ...c.clubs, [c.club]: { ...club, court: { ...club.court, indoor } } } });
  };
  expect(at(true)).toBe('padelcasa');
  // In the open air home is TCH.
  expect(at(false)).toBeUndefined();
  change({ court: 'plaza' });
  expect(at(true)).toBeUndefined();
});

test('another outfit is on at once, for whoever is on court', () => {
  castFor(setup, seat);
  change({ outfit: 'navy' });
  recast();
  expect(shirts()[seat]).toBe(shirt('navy'));
  expect(shirts()[mate]).toBe(shirt('club'));
  castMe('Robin Berg', {}, false);
  change({ outfit: 'white' });
  recast();
  expect(new Set(shirts())).toEqual(new Set([shirt('white')]));
  expect(seen[0]!.wearer).toBe('Robin');
});

test('a print lies on the shirt, the front and the back each on their own half', () => {
  const PROPORTIONS = { leg: 1, torso: 1, head: 1, limb: 1, shoulder: 1, hand: 1, foot: 1, racket: 1, sides: 8, faceted: true };
  for (const o of OUTFITS) {
    const { printed, geometry } = buildFigure(dress('A', bodyOf('someone'), true, o), PROPORTIONS);
    expect(printed !== null).toBe(o.print !== undefined);
    if (!printed) continue;
    const pos = printed.getAttribute('position');
    const uv = printed.getAttribute('uv');
    const all = geometry.getAttribute('position');
    const corners = new Set(Array.from({ length: all.count }, (_, i) => [all.getX(i), all.getY(i), all.getZ(i)].map((v) => v.toFixed(4)).join()));
    for (let i = 0; i < pos.count; i++) {
      expect(corners.has([pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(4)).join())).toBe(true);
      expect(uv.getX(i) < 0.5).toBe(Math.sign(pos.getZ(i - (i % 3)) + pos.getZ(i - (i % 3) + 1) + pos.getZ(i - (i % 3) + 2)) > 0);
      expect(uv.getY(i)).toBeGreaterThan(0);
    }
  }
});
