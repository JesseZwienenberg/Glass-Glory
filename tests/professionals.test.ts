import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import './on-disk.ts';
import { bodyOf, dress } from '../src/data/cast.ts';
import { FACES, LONG_HAIR, PRO_FACES, faceInfo, facesOf } from '../src/data/faces.ts';
import { complete, optionsOf, PARTS } from '../src/data/looks.ts';
import { PROFESSIONALS, PRO_LEVELS, proLevel } from '../src/data/professionals.ts';
import { calledOf, looksOf, personFrom } from '../src/players/known.ts';
import { MatchModel } from '../src/sim/markov.ts';
import { MOST_TRAITS, goTogether } from '../src/sim/traits.ts';
import type { SimPair, SimPlayer } from '../src/sim/types.ts';
import { firstIdea } from '../src/team/estimate.ts';
import { PROS, bodies, hasHead, useHead } from '../src/view/bodies.ts';
import { apart, faceOf } from '../src/view/faces.ts';
import { buildFigure } from '../src/view/figure.ts';

const FOLDER = 'src/view/bodies/pros/';
const men = PROFESSIONALS.filter((k) => !k.woman);
const women = PROFESSIONALS.filter((k) => k.woman);
const bodyIn = (k: (typeof PROFESSIONALS)[number]): ReturnType<typeof bodyOf> => bodyOf(k.id, k.first, looksOf(k));

describe('the forty professionals', () => {
  test('are the twenty best men and the twenty best women, in the order of the ranking', () => {
    for (const list of [men, women]) {
      expect(list).toHaveLength(20);
      list.forEach((k, i) => {
        // Whoever has as many points shares a place, so the place is their own or that of somebody just before them.
        expect(k.rank! <= i + 1 && k.rank! >= (list[i - 1]?.rank ?? 1), k.id).toBe(true);
      });
    }
  });

  test('show a rating of 0, and who is higher in the ranking is better behind it', () => {
    for (const k of PROFESSIONALS) expect(personFrom(k)).toMatchObject({ rating: 0, name: `${k.first} ${k.last}` });
    expect(proLevel(1000, 1000, 100)).toBe(PRO_LEVELS.first);
    expect(proLevel(100, 1000, 100)).toBe(PRO_LEVELS.last);
    expect(proLevel(500, 1000, 100)).toBeLessThan(proLevel(400, 1000, 100));
    // The gaps are the largest at the top.
    expect(proLevel(900, 1000, 100) - proLevel(1000, 1000, 100)).toBeGreaterThan(proLevel(100, 1000, 100) - proLevel(105, 1000, 100));
  });

  test('have a chance to win beforehand that goes by the ranking, and not by what had to be corrected in their level', () => {
    const pair = (a: SimPlayer, b: SimPlayer): SimPair => ({ players: [a, b], chemistry: 0.6, tactic: 'balanced' });
    const nobody = (id: string): SimPlayer => personFrom({ id, group: 'random', first: id, last: '', rating: 0, traits: [] });
    const plain = pair(nobody('a'), nobody('b'));
    for (const list of [men, women]) {
      const chances = list.filter((k) => k.partner && k.side === 'left').map((k) => {
        const share = firstIdea([plain, pair(personFrom(k), personFrom(PROFESSIONALS.find((x) => x.id === k.partner)!))]);
        return new MatchModel(share, share).start;
      });
      // Two people of level 0 win about 1 in 10 against the best pair, and somewhat less than half against the last one.
      expect(chances[0]).toBeGreaterThan(0.05);
      expect(chances[0]).toBeLessThan(0.16);
      expect(chances.at(-1)).toBeGreaterThan(0.35);
      expect(chances.at(-1)).toBeLessThan(0.5);
    }
  });

  test('play with each other, and are called by their last name on court', () => {
    for (const k of PROFESSIONALS) {
      expect(calledOf(k)).toBe(k.last);
      const mate = PROFESSIONALS.find((x) => x.id === k.partner);
      // The federation says of one pair that both play on the right: in a match the first of them goes to the left.
      if (mate) expect([mate.partner, mate.woman], k.id).toEqual([k.id, k.woman]);
    }
  });

  test('are known for something, and have stats that stand for it', () => {
    for (const k of PROFESSIONALS) {
      const traits = k.traits!;
      expect(traits.length, k.id).toBeGreaterThan(0);
      expect(traits.length, k.id).toBeLessThanOrEqual(MOST_TRAITS);
      for (const a of traits) for (const b of traits) if (a !== b) expect(goTogether(a, b), `${k.id} ${a} ${b}`).toBe(true);
      const stats = Object.values(k.stats!);
      expect(Math.max(...stats), k.id).toBeGreaterThanOrEqual(84);
      for (const v of stats) expect(v > 50 && v < 100, k.id).toBe(true);
      expect(k.line!.length, k.id).toBeLessThan(70);
    }
  });
});

/** Everybody with a head in a file of their own. */
const APART = [...PRO_FACES, ...LONG_HAIR];

describe('their faces', () => {
  beforeAll(async () => {
    for (const { id } of APART) await useHead(id, new Blob([readFileSync(`${FOLDER}${id}.bin`)]));
  });

  test('belong to one person each, a man or a woman like them', () => {
    const theirs = PROFESSIONALS.map((k) => k.body!.face!);
    expect([...theirs].sort()).toEqual(PRO_FACES.map((f) => f.id).sort());
    for (const k of PROFESSIONALS) expect(k.body!.face![0]).toBe(k.woman ? 'w' : 'm');
  });

  test('are the same ones in the list and in the files, with all that belongs to a face', () => {
    expect(Object.keys(PROS).sort()).toEqual(APART.map((f) => f.id).sort());
    for (const { id, hair } of APART) {
      expect(PROS[id]!.hair, id).toBe(hair);
      for (const end of ['.webp', '-hair.webp', '-folds.webp', '.bin']) expect(existsSync(`${FOLDER}${id}${end}`), id + end).toBe(true);
    }
    expect(readdirSync(FOLDER)).toHaveLength(4 * APART.length + 1);
    // They are fetched on a phone, one by one.
    for (const f of readdirSync(FOLDER)) expect(statSync(FOLDER + f).size, f).toBeLessThan(110_000);
  });

  // Many phones forget the colour of what is see-through: see faces.test.ts.
  test('have no see-through pictures', () => {
    for (const f of readdirSync(FOLDER).filter((x) => x.endsWith('.webp'))) {
      const b = readFileSync(FOLDER + f);
      const kind = b.toString('latin1', 12, 16);
      expect({ f, seeThrough: kind === 'VP8 ' ? false : ((kind === 'VP8X' ? b[20]! : b[24]!) & 0x10) !== 0 }).toEqual({ f, seeThrough: false });
    }
  });

  test('are never of anybody else', () => {
    const generic = new Set(FACES.map((f) => f.id));
    for (const woman of [false, true]) for (const f of facesOf(woman)) expect(generic.has(f.id) && !(f.id in PROS)).toBe(true);
    for (let i = 0; i < 300; i++) expect(generic.has(bodyOf(`x${i}`, '').face!)).toBe(true);
    const theirs = new Set(PRO_FACES.map((f) => f.id));
    for (const figure of ['man', 'woman']) for (const p of PARTS) for (const o of optionsOf(p, complete({ figure }))) expect(theirs.has(o.id)).toBe(false);
    // Somebody who looks a lot like them gets one of the others.
    const twin = { ...bodyIn(PROFESSIONALS[0]!), face: undefined };
    expect(generic.has(faceOf(twin, false))).toBe(true);
  });

  test('stay with them on court, and until the file is there somebody else like them stands in', () => {
    const four = PROFESSIONALS.slice(0, 4).map((k) => ({ ...bodyIn(k) }));
    expect(apart(four, [3, 1, 2, 0]).map((l) => l.face)).toEqual(four.map((l) => l.face));
    expect(hasHead('m-nobody')).toBe(false);
    const early = faceOf({ ...four[0]!, face: 'm-nobody' }, false);
    expect(early in bodies().faces).toBe(true);
  });

  test('have a ponytail that hangs on their back, without the strands beside their face', () => {
    const hanging = women.filter((k) => {
      const { tail } = buildFigure(dress(k.last, bodyIn(k), false)).drape.ends;
      // With a strand in front in it, it was kept 8 centimetres off the back.
      if (tail) expect(tail.back - tail.from.z, k.id).toBeLessThan(0.06);
      return tail;
    });
    // The other four have a bun.
    expect(hanging).toHaveLength(16);
  });

  test('make whole bodies, with either hand, that are light enough for a phone', () => {
    const low = new Map<string, number>();
    for (const k of PROFESSIONALS) {
      const { geometry, few, face, dims } = buildFigure(dress(k.last, bodyIn(k), false), !!k.leftHanded);
      expect(face).toBe(k.body!.face);
      expect(faceInfo(face)!.hair).toBe(PROS[face]!.hair);
      expect(geometry.index!.count / 3, k.id).toBeLessThan(17_600);
      expect(few.index!.count / 3, k.id).toBeLessThan(2_500);
      const points = geometry.getAttribute('position');
      for (const v of points.array) if (!Number.isFinite(v)) throw new Error(`${k.id} has a corner that is nowhere`);
      for (let i = 0; i < geometry.index!.count; i++) if (geometry.index!.getX(i) >= points.count) throw new Error(`${k.id} has a triangle without a corner`);
      low.set(k.id, dims.crownY);
    }
    for (const { id } of LONG_HAIR) for (const left of [false, true]) {
      const { geometry, face } = buildFigure(dress('Testa', bodyOf('x', '', { face: id, facial: 'beard', glasses: 'sport' }), true), left);
      expect(face).toBe(id);
      expect(geometry.index!.count / 3, id).toBeLessThan(16_500);
    }
    // As long as they really are, next to each other.
    expect(low.get('pro-arturo-coello')! - low.get('pro-federico-chingotto')!).toBeCloseTo(0.2, 1);
  });
});
