/** Plain words about somebody. All of them are made up here: what Jesse wrote is never in this repository. */
import { describe, expect, test } from 'vitest';
import { faceInfo } from '../src/data/faces.ts';
import { statsOf } from '../src/data/stats.ts';
import { described, type Said } from '../src/players/describe.ts';
import { personFrom, type Known } from '../src/players/known.ts';
import { readPeople } from '../src/players/list.ts';
import { Roster, pairsAt, seated } from '../src/players/roster.ts';

const of = (said: Said, woman?: boolean, id = 'own-x') => described(said, { id, rating: 5, woman });
const face = (looks: string, woman?: boolean) => faceInfo(of({ looks }, woman).body?.face);

describe('looks in words', () => {
  test('give a body and a face', () => {
    expect(of({ looks: 'Very tall guy' })).toMatchObject({ woman: false, body: { height: 2.18 } });
    expect(of({ looks: 'Small, fat guy' }).body).toMatchObject({ height: 1.77, belly: 1 });
    expect(of({ looks: 'Small woman' }).body!.height).toBeCloseTo(1.63);
    expect(face('Bald guy')).toMatchObject({ hair: 'bald' });
    expect(face('Bald, small beard', false)).toMatchObject({ hair: 'bald', beard: true });
    expect(face('Guy, 62, bald')).toMatchObject({ hair: 'bald', old: true });
    expect(face('Woman, blonde hair, ponytail')).toMatchObject({ hair: 'ponytail' });
    expect(face('Short curly red hair', false)).toMatchObject({ hair: 'curls' });
    expect(face('Short grey hair', false)).toMatchObject({ hair: 'crop', old: true });
    expect(of({ looks: '38 years old, short grey hair' }, false).body).toMatchObject({ hairColor: '#8d8a86' });
    expect(face('38 years old, short grey hair', false)!.old).toBeFalsy();
    expect(of({ looks: 'Tall guy' }).body).toMatchObject({ cap: undefined, headband: undefined });
    expect(['m08', 'm09', 'm10']).toContain(of({ looks: 'Man, brown skin' }).body!.face);
    for (let i = 0; i < 40; i++) expect(['m08', 'm09', 'm10']).not.toContain(of({ looks: 'Short brown hair' }, false, `own-${i}`).body!.face);
    expect(of({ looks: 'Wears a cap' }).body).toMatchObject({ cap: '#f3f6fb' });
    expect(of({ looks: 'Woman, does not wear dresses' }).body).toMatchObject({ skirt: false });
  });

  test('short hair makes nobody short', () => {
    for (const looks of ['Short brown hair', 'Short dark brown hair', 'Short curly black hair', 'Very short white hair']) expect(of({ looks }, false).body).not.toHaveProperty('height');
    expect(of({ looks: 'Short guy, short dark brown hair' }).body).toMatchObject({ height: 1.77, hairColor: '#2f1d13' });
  });

  test('say nothing about a face when nobody knows whose, and nothing at all when there are none', () => {
    expect(of({ looks: 'Short brown hair' }).body).not.toHaveProperty('face');
    expect(of({})).toEqual({});
    expect(of({ looks: 'Plays the piano', traits: 'Juggler', side: 'Somewhere', other: 'Likes cheese' }, false)).toMatchObject({ woman: false });
  });
});

test('the game in words gives traits, a side, a hand and stats', () => {
  expect(of({ traits: 'Netrusher, Glass Whisperer, Target Finder', side: 'Always left', other: 'Left-handed, makes a lot of errors' })).toEqual({ traits: ['netRusher', 'glassWhisperer', 'targetFinder'], side: 'left', insists: 2, leftHanded: true, stats: { consistency: 28 } });
  expect(of({ side: 'Strong right' })).toEqual({ side: 'right', insists: 1 });
  expect(of({ side: 'Right', other: 'Right-handed' })).toEqual({ side: 'right', insists: 0, leftHanded: false });
  expect(of({ traits: 'Good Víbora, Weak lob' }).stats).toEqual({ vibora: 64, lob: 28 });
  expect(of({ other: 'Not so nice technique' }).stats!.touch).toBeLessThan(of({ other: 'Very nice technique' }).stats!.touch!);
  // Two that can't go together: the first one counts.
  expect(of({ traits: 'Quick, Stationary' }).traits).toEqual(['quick']);
});

test('somebody on the list becomes that player, and the words come along for a next version', () => {
  const [k] = readPeople([{ id: 'own-x', first: 'Testa', last: 'Probeer', rating: 5, side: 'right', said: { looks: 'Tall guy, bald', traits: 'Good smash', side: 'Strong left' } }]) as [Known];
  expect(k).toMatchObject({ side: 'left', insists: 1, woman: false, said: { looks: 'Tall guy, bald' } });
  expect(readPeople([k])).toEqual([k]);
  expect(statsOf(personFrom(k)).smash).toBeCloseTo(64, -0.5);
});

test('of two for the same side, whoever wants it most gets it', () => {
  const p = (id: string, side: 'left' | 'right', insists?: number): Known => ({ id: `own-${id}`, group: 'own', first: id, last: '', rating: 5, side, ...(insists === undefined ? {} : { insists }) });
  const seat = (k: Known) => ({ id: k.id, side: k.side!, known: k });
  for (const [a, b, want] of [
    [p('a', 'left', 1), p('b', 'left', 2), 'own-b+own-a'], [p('a', 'left', 2), p('b', 'left', 1), 'own-a+own-b'],
    [p('a', 'right', 2), p('b', 'right', 0), 'own-b+own-a'], [p('a', 'right', 0), p('b', 'right', 1), 'own-a+own-b'],
    [p('a', 'right'), p('b', 'left'), 'own-b+own-a'], [p('a', 'left', 1), p('b', 'left', 1), 'own-a+own-b'],
  ] as const) expect(seated(seat(a), seat(b))).toBe(want);
  const pair = [{ ...p('a', 'left', 0), partner: 'own-b' }, { ...p('b', 'left', 2), partner: 'own-a' }];
  expect(pairsAt(new Roster(pair), false, 5, 1)).toContain('own-b+own-a');
});
