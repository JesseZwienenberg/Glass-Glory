import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import './on-disk.ts';
import { HER_NAMES } from '../src/career/content/names.ts';
import { PARTNER, RIVALS, TRIAL_PAIR, YOU, bodyOf, dress, meAs } from '../src/data/cast.ts';
import { FACES, facesOf } from '../src/data/faces.ts';
import { PARTS, bodyFrom, choose, complete, optionsOf } from '../src/data/looks.ts';
import { bodies } from '../src/view/bodies.ts';
import { apart, faceOf } from '../src/view/faces.ts';
import { buildFigure, isWoman } from '../src/view/figure.ts';

const hers = [...HER_NAMES];

describe('faces', () => {
  test('are the same ones in the list to choose from and in the file with the bodies', () => {
    const { faces } = bodies();
    expect(FACES.map((f) => f.id)).toEqual(Object.keys(faces).sort());
    for (const { id, hair, beard, old } of FACES) expect({ id, hair: faces[id]!.hair, beard: !!faces[id]!.beard, old: !!faces[id]!.old }).toEqual({ id, hair, beard: !!beard, old: !!old });
  });

  // Many phones forget the colour of what is see-through, whatever they are asked. Everybody had a black face there.
  test('and bodies have no see-through pictures, and every face has its three', () => {
    const folder = 'src/view/bodies/';
    const all = [...readdirSync(folder), ...readdirSync(`${folder}faces`).map((f) => `faces/${f}`)].filter((f) => f.endsWith('.webp'));
    for (const f of all) {
      const b = readFileSync(folder + f);
      const kind = b.toString('latin1', 12, 16);
      // The three ways to write such a picture: one never is see-through, and the others have a bit that says so.
      expect({ f, seeThrough: kind === 'VP8 ' ? false : kind === 'VP8X' ? (b[20]! & 0x10) !== 0 : (b[24]! & 0x10) !== 0 }).toEqual({ f, seeThrough: false });
    }
    for (const { id } of FACES) expect(all).toEqual(expect.arrayContaining([`faces/${id}.webp`, `faces/${id}-hair.webp`, `faces/${id}-folds.webp`]));
  });

  test('are never the same for two people on court, and whoever comes first keeps their own', () => {
    const pairs = [...RIVALS, TRIAL_PAIR].map((r) => r.players.map((p) => p.body!));
    for (const pair of pairs) {
      const four = [YOU, PARTNER.body!, ...pair];
      const [a, b] = [apart(four, [0, 1, 2, 3]), apart([YOU, YOU, YOU, YOU], [2, 0, 1, 3])];
      expect(new Set(a.map((l) => l.face)).size).toBe(4);
      expect(new Set(b.map((l) => l.face)).size).toBe(4);
      expect([a[0]!.face, b[2]!.face]).toEqual([YOU.face, YOU.face]);
    }
  });

  test('go with a first name, and are the same every time', () => {
    for (let i = 0; i < 40; i++) for (const name of [hers[i % hers.length]!, 'Bram']) {
      const b = bodyOf(`p${i}`, name);
      expect(isWoman(b)).toBe(name !== 'Bram');
      expect(faceOf(b, isWoman(b))).toBe(b.face);
      expect(bodyOf(`p${i}`, name)).toEqual(b);
    }
    // Nearly everybody comes by.
    expect(new Set(Array.from({ length: 400 }, (_, i) => bodyOf(`p${i}`, i % 2 ? 'Bram' : hers[0]).face)).size).toBeGreaterThan(26);
  });
});

describe('how I look', () => {
  test('starts whole, and another body brings a face that goes with it', () => {
    const look = complete({});
    expect(Object.keys(look).sort()).toEqual(PARTS.map((p) => p.key).sort());
    for (const id of facesOf(false).map((f) => f.id)) {
      const her = choose({ ...look, face: id }, 'figure', 'woman');
      expect(String(her.face)[0]).toBe('w');
      expect(isWoman(meAs(bodyFrom(her)))).toBe(true);
    }
    for (const p of PARTS) for (const o of optionsOf(p, look)) expect(complete(choose(look, p.key, o.id))[p.key]).toBe(o.id);
  });

  test('keeps the hair, and the man or woman, of a career from before there were faces', () => {
    for (const [hair, woman] of [['short', false], ['bald', false], ['curls', false], ['ponytail', true], ['bun', true]] as const) {
      const me = meAs(bodyFrom({ build: 'fit', hair, extra: 'none', wear: 'shorts' }));
      expect(isWoman(me)).toBe(woman);
      const face = faceOf(me, woman);
      if (hair !== 'short') expect(bodies().faces[face]!.hair).toBe(hair);
      expect(complete({ hair, figure: woman ? 'woman' : 'man', face })).toMatchObject({ face, figure: woman ? 'woman' : 'man' });
    }
    expect(complete({ extra: 'bandBeard', build: 'tall' })).toMatchObject({ extra: 'band', build: 'tall' });
  });

  test('is light enough for a phone with every face', () => {
    for (const { id } of FACES) {
      const { geometry, few } = buildFigure(dress('A', { ...YOU, face: id, woman: id[0] === 'w' }, true), false);
      expect(geometry.index!.count / 3).toBeLessThan(16_000);
      expect(few.index!.count / 3).toBeLessThan(2_500);
      for (const v of geometry.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error(`${id} has a corner that is nowhere`);
    }
  });
});
