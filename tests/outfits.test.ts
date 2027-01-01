import { ShaderChunk } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { teamKit } from '../src/app/career.ts';
import { change } from '../src/app/settings.ts';
import { castFor, castMe, recast, setDirector } from '../src/app/state.ts';
import { botLineUp } from '../src/career/bot.ts';
import { matchDayOf } from '../src/career/day.ts';
import { bodyOf, dress } from '../src/data/cast.ts';
import { THEIRS, THEIRS_DARK, outfitOf } from '../src/data/outfits.ts';
import { mySeat, prepareMatch } from '../src/team/day.ts';
import type { Director } from '../src/view/director.ts';
import { bodies } from '../src/view/bodies.ts';
import { B, buildFigure, isWoman, type Look } from '../src/view/figure.ts';
import { SOFT } from '../src/view/skin.ts';
import { start } from './career/helpers.ts';
import './on-disk.ts';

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
  const { geometry, dims } = buildFigure(dress('A', bodyOf('someone'), true, outfitOf('padelcasa')));
  const pos = geometry.getAttribute('position');
  const print = geometry.getAttribute('print');
  const seen = [0, 0];
  for (let i = 0; i < pos.count; i++) {
    const [u, v] = [print.getX(i), print.getY(i)];
    // Whatever is not the front or the back of the shirt has no place on the print.
    if (v < 0 || v > 1 || u < 0 || u > 2) continue;
    expect(pos.getY(i)).toBeGreaterThan(dims.hipY);
    expect(pos.getY(i)).toBeLessThan(dims.neckY + 0.02);
    const across = (u % 1) - 0.5;
    if (Math.abs(across) < 0.25) expect(u < 1).toBe(pos.getZ(i) > dims.rest.shoulderL!.z);
    // Not in a mirror: who stands in front of somebody sees their left on the right.
    if (Math.abs(across) > 0.02) expect(Math.sign(across)).toBe(Math.sign(pos.getX(i)) * (u < 1 ? 1 : -1));
    seen[u < 1 ? 0 : 1]!++;
  }
  expect(Math.min(...seen)).toBeGreaterThan(40);
});

test('everybody has a body that fits: the look decides which one, and how tall and wide it is', () => {
  const size = (o: Partial<Look>) => {
    const { geometry, few, dims, bones } = buildFigure({ ...dress('A', bodyOf('someone'), true), ...o });
    geometry.computeBoundingBox();
    expect(bones.length).toBe(Object.keys(B).length);
    expect(geometry.index!.count / 3).toBeLessThan(13000);
    expect(few.index!.count).toBeLessThan(geometry.index!.count / 3);
    return { ...dims, wide: geometry.boundingBox!.max.x, low: geometry.boundingBox!.min.y };
  };
  const plain = { hair: 'crop', beard: false, skirt: false, shoulders: 1, girth: 1, belly: 0, height: 1.8 } as const;
  const [small, tall] = [size({ ...plain, height: 1.7 }), size({ ...plain, height: 2 })];
  expect(tall.crownY / small.crownY).toBeCloseTo(2 / 1.7, 2);
  expect(size({ ...plain, shoulders: 1.15 }).shoulderX).toBeGreaterThan(size({ ...plain, shoulders: 0.95 }).shoulderX);
  expect(isWoman({ ...plain, skirt: true })).toBe(true);
  expect(isWoman({ ...plain, hair: 'ponytail', beard: true })).toBe(false);
  expect(isWoman({ ...plain, skirt: true, woman: false })).toBe(false);
  for (const hair of ['crop', 'ponytail', 'bald', 'curls', 'bun'] as const) for (const extra of [{}, { cap: '#ffffff' }, { headband: '#ffffff' }, { skirt: true }]) size({ ...plain, hair, ...extra });
});

test('a cap is worn with the peak to the back', () => {
  const ends = (cap: string | undefined): [number, number] => {
    const { geometry, dims } = buildFigure({ ...dress('A', bodyOf('someone'), true), hair: 'bald', beard: false, height: 1.8, headband: undefined, cap });
    const pos = geometry.getAttribute('position');
    const z: number[] = [];
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > dims.crownY - 0.15) z.push(pos.getZ(i));
    return [Math.min(...z), Math.max(...z)];
  };
  const [without, cap] = [ends(undefined), ends('#ffffff')];
  expect(without[0] - cap[0]).toBeGreaterThan(0.05);
  expect(cap[1] - without[1]).toBeLessThan(0.02);
});

test('the bones in the file are the ones that the game moves', () => {
  expect(bodies().bones).toEqual(Object.keys(B));
});

test('the soft light on skin still finds its place in the shader of three.js', () => {
  expect(SOFT).not.toBe(ShaderChunk.lights_physical_pars_fragment);
  expect(SOFT).toContain('round_');
});
