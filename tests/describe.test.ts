/** Plain words about somebody. All of them are made up here: what Jesse wrote is never in this repository. */
import { describe, expect, test } from 'vitest';
import './on-disk.ts';
import { bodyOf, dress } from '../src/data/cast.ts';
import { NOT_WHITE, faceInfo } from '../src/data/faces.ts';
import { statsOf } from '../src/data/stats.ts';
import { described, type Said } from '../src/players/describe.ts';
import { looksOf, personFrom, type Known } from '../src/players/known.ts';
import { readPeople } from '../src/players/list.ts';
import { PLAIN_FACES } from '../src/players/plain.ts';
import { Roster, pairsAt, seated } from '../src/players/roster.ts';
import { apart } from '../src/view/faces.ts';

const of = (said: Said, woman?: boolean, id = 'own-x') => described(said, { id, rating: 5, woman });
const face = (looks: string, woman?: boolean) => faceInfo(of({ looks }, woman).body?.face);

describe('looks in words', () => {
  test('give a body and a face', () => {
    expect(of({ looks: 'Very tall guy' })).toMatchObject({ woman: false, body: { height: 2.18 } });
    expect(of({ looks: 'Small, fat guy' }).body).toMatchObject({ height: 1.77, belly: 1 });
    expect(of({ looks: 'Small woman' }).body!.height).toBeCloseTo(1.63);
    expect(face('Bald guy')).toMatchObject({ hair: 'bald' });
    expect(face('Bald, beard', false)).toMatchObject({ hair: 'bald', beard: true });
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

  test('say what grows on a face, and in which colour', () => {
    const grows = (looks: string) => { const { facial, facialColor, hairColor } = of({ looks }, false).body!; return [facial, facialColor, hairColor]; };
    expect(grows('Short brown hair, moustache')).toEqual(['moustache', undefined, '#5a3a22']);
    expect(grows('Short black hair, mustache with goatee')).toEqual(['goatee', undefined, '#1d1512']);
    expect(grows('Short light brown hair and a small red beard')).toEqual(['beard', '#9a4a24', '#8a6a48']);
    expect(grows('Short hair, grey goatee')).toEqual(['goatee', '#8d8a86', undefined]);
    // That of a goatee has a moustache in it.
    expect(grows('Bald, goatee and a mustache')[0]).toBe('goatee');
    expect(grows('Grey hair, mustache')[0]).toBe('moustache');
    for (const looks of ['Small beard', 'Short blond beard, glasses', 'Bald with a small moustache']) expect(of({ looks }, false).body).not.toHaveProperty('height');
    expect(of({ looks: 'Small guy, small beard' }).body).toMatchObject({ height: 1.77, facial: 'beard' });
    // A full beard is that of a face, and then nothing grows on top of it.
    expect(grows('Short hair, light brown beard')[0]).toBeUndefined();
    expect(face('Short hair, beard', false)!.beard).toBe(true);
    for (const looks of ['Bald, small beard', 'Short hair, goatee']) expect(face(looks, false)!.beard).toBeFalsy();
  });

  test('give a man long hair or a ponytail', () => {
    expect(['m17', 'm18']).toContain(of({ looks: 'Blonde hair, ponytail' }, false).body!.face);
    expect(of({ looks: 'Long brown hair, beard' }, false).body).toMatchObject({ face: 'm19', facial: 'beard', hairColor: '#5a3a22' });
    for (let i = 0; i < 40; i++) for (const looks of ['Curly hair', 'Short hair', 'Bald']) expect(faceInfo(of({ looks }, false, `own-${i}`).body!.face)).not.toMatchObject({ id: expect.stringMatching(/m1[789]/) });
  });

  test('give a tattoo all around the neck', () => {
    for (const looks of ['Guy, full neck tattoo', 'Tattoos all around the neck', 'Whole neck covered with tattoos, short beard', 'Guy, entire neck full of tattoos']) expect(of({ looks }).body, looks).toMatchObject({ tattoo: 'whole neck' });
    expect(of({ looks: 'Full beard and a neck tattoo' }).body).toMatchObject({ tattoo: 'neck' });
  });

  test('give a compression sleeve, also among the other things', () => {
    for (const looks of ['Guy, compression sleeve', 'Woman with a sleeve on the playing arm', 'Tall, black arm sleeve, white hair']) expect(of({ looks }).body, looks).toMatchObject({ sleeve: '#15171c' });
    expect(of({ looks: 'Black hair, white sleeve' }).body).toMatchObject({ sleeve: '#eef0f3' });
    expect(of({ other: 'Wears a dark blue compression sleeve' }).body).toMatchObject({ sleeve: '#1a2440' });
    for (const looks of ['Guy, tattoo sleeve', 'Guy, full sleeve tattoo', 'Long sleeve shirt', 'Plays without a sleeve', 'Woman, sleeveless shirt']) expect(of({ looks }).body ?? {}, looks).not.toHaveProperty('sleeve');
  });

  test('give glasses, and a tattoo in the neck', () => {
    expect(of({ looks: 'Woman, glasses' }).body).toMatchObject({ glasses: 'clear' });
    expect(of({ looks: 'Tall guy, wears sports glasses, neck tattoo' }).body).toMatchObject({ glasses: 'sport', tattoo: 'neck' });
    expect(of({ looks: 'Guy, tattoo in the neck, no glasses' }).body).toMatchObject({ tattoo: 'neck' });
    for (const looks of ['Guy, no glasses', 'Woman, tattoo on the arm']) for (const k of ['glasses', 'tattoo']) expect(of({ looks }).body).not.toHaveProperty(k);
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

/** As on court: what was said, and the rest plain. */
const look = (said: Said | undefined, more: { woman?: boolean } = {}, i = 0) => {
  const [k] = readPeople([{ id: `own-${i}`, first: 'Testa', last: 'Probeer', rating: 5, ...more, ...(said ? { said } : {}) }]);
  return { k: k!, body: bodyOf(k!.id, k!.first, looksOf(k!)) };
};

describe('whoever nothing was said about', () => {
  test('is a white man of about 30 with short blonde or dark hair, and right-handed', () => {
    const faces = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const { k, body } = look(undefined, {}, i);
      expect(k).toMatchObject({ woman: false, leftHanded: false });
      expect(personFrom(k).leftHanded).toBe(false);
      expect(body).toMatchObject({ woman: false, hair: 'crop' });
      expect(PLAIN_FACES.man).toContain(body.face);
      for (const x of ['skin', 'cap', 'headband', 'beard', 'facial'] as const) expect(body[x]).toBeUndefined();
      expect(body.belly).toBeLessThanOrEqual(0.2);
      faces.add(`${body.face}${body.hairColor}`);
    }
    expect(faces.size).toBeGreaterThan(12);
  });

  test('is a woman when the database says so', () => {
    for (let i = 0; i < 100; i++) expect(PLAIN_FACES.woman).toContain(look(undefined, { woman: true }, i).body.face);
  });

  test('is plain in everything that was not said, and looks as described in the rest', () => {
    for (let i = 0; i < 60; i++) {
      for (const said of [{ looks: 'Tall' }, { looks: 'Wears a cap' }, { traits: 'Quick' }, { looks: 'Man, 31' }]) expect(PLAIN_FACES.man).toContain(look(said, {}, i).body.face);
      for (const looks of ['Bald, beard', 'Black curly hair, beard', 'Black hair, 52', 'Short black hair', 'Ponytail']) for (const woman of [true, false]) expect(NOT_WHITE).not.toContain(look({ looks }, { woman }, i).body.face);
    }
    expect(look({ looks: 'Wears a cap' }).body.cap).toBe('#f3f6fb');
    expect(look({ other: 'Left-handed' }).k.leftHanded).toBe(true);
    expect(look({ looks: 'Woman, 28' }).body.woman).toBe(true);
    expect(look({ looks: 'Man, brown skin' }).body.skin).toBe('#8f6242');
    expect(look({ looks: 'Woman, Chinese' }).body.skin).toBe('#dcae88');
  });

  test('stays white when somebody else on court has the same face', () => {
    for (let i = 0; i < 60; i++) for (const woman of [true, false]) {
      const one = look(undefined, { woman }, i).body;
      const four = apart([one, one, one, one].map((b) => dress('X', b, true)), [0, 1, 2, 3]);
      expect(new Set(four.map((l) => l.face)).size).toBe(4);
      for (const l of four) expect(NOT_WHITE).not.toContain(l.face);
    }
  });

  test('and nothing of that is kept, so that what is said later counts', () => {
    expect(look(undefined).k).not.toHaveProperty('body');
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

test('a backhand with two hands, a formation and a shirt, wherever they were written', () => {
  for (const other of ['Double-handed backhand', 'Always plays a two handed backhand', 'Backhand with both hands']) expect(of({ other })).toEqual({ twoHanded: true });
  for (const other of ['Likes the non-Australian formation when serving', 'Never plays Australian', 'Prefers the normal formation']) expect(of({ other })).toEqual({ formation: 'normal' });
  for (const other of ['Likes the Australian formation', 'Likes to lob', 'Plays at Padelcasa']) expect(of({ other })).toEqual({});
  for (const looks of ['Always wears Padelcasa clothes', 'Padel Casa clothing']) expect(of({ looks })).toMatchObject({ outfit: 'padelcasa' });
  const [k] = readPeople([{ id: 'own-x', first: 'Testa', last: 'Probeer', rating: 5, said: { other: 'Double-handed backhand, never Australian formation', looks: 'Guy, goatee, glasses' } }]) as [Known];
  expect(readPeople([k])).toEqual([k]);
  expect(personFrom(k)).toMatchObject({ twoHanded: true, formation: 'normal' });
  expect(personFrom({ ...k, twoHanded: false })).not.toHaveProperty('twoHanded');
  // By hand, without the words, and only what the game knows.
  expect(readPeople([{ id: 'own-y', first: 'Testa', rating: 5, woman: false, leftHanded: false, twoHanded: true, formation: 'strange', outfit: 'pyjamas', body: { glasses: 'sport', tattoo: 'arm', facial: 'goatee', facialColor: '#112233' } }])[0])
    .toEqual({ id: 'own-y', group: 'own', first: 'Testa', last: '', rating: 5, woman: false, leftHanded: false, twoHanded: true, body: { glasses: 'sport', facial: 'goatee', facialColor: '#112233' } });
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
