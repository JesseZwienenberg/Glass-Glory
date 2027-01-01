/**
 * Everybody you can meet in this version. All of them are invented: never put real people here.
 */
import { Rng, hashText } from '../sim/rng.ts';
import type { Trait } from '../sim/traits.ts';
import type { Side, Style } from '../sim/types.ts';
import type { Known } from '../players/known.ts';
import type { Look } from '../view/figure.ts';
import { FIRST_NAMES, HER_NAMES } from '../career/content/names.ts';
import { WHITE, faceInfo, facesOf, whiteFacesOf } from './faces.ts';
import { OUTFITS, THEIRS, type Clothes } from './outfits.ts';

/** What somebody looks like, whatever they wear. A racket of their own has its own frame. */
export type Body = Omit<Look, 'name' | keyof Clothes | 'racket'> & { frame?: string };

export interface Person {
  id: string;
  name: string;
  side: Side;
  /** The kind of player, for the few things that only ask for that, see `styleFrom` in `src/sim/traits.ts`. How they play is in the traits. */
  style: Style;
  traits: readonly Trait[];
  /** How a regular looks. For somebody from a group that is in `known`. */
  body?: Body;
  /** Somebody from one of the groups (`src/players`), who plays at their own level instead of the one that was chosen. */
  known?: Known;
  /**
   * Attribute points on top of what the level gives, at levels 0, 2, 5 and 8, because two players of one level are never exactly as good together as two others: with these every pair is an even match
   * for me and my partner, at every level. Measured with `form.sh` from the traits checks, over ten kinds of player that I can be.
   */
  form?: readonly [number, number, number, number];
}

/** Without a colour, hair and skin are what they are on the picture of the face. Which faces there are: `faces.ts`. */
const body = (o: Partial<Body>): Body => ({
  height: 1.92, girth: 1, shoulders: 1, belly: 0, hair: 'crop',
  shoes: '#ffffff', racketFace: '#f3f6fb', stoop: 0.03, stance: 1.05,
  ...(o.face ? { hair: faceInfo(o.face)!.hair, woman: o.face[0] === 'w' } : {}), ...o,
});

export const YOU: Body = body({ face: 'm01', manner: 'easy', girth: 0.94, headband: '#ffffff', racketFace: '#ff7a4f', stoop: 0.04, stance: 1.1 });

/** Me in what I chose. Careers from before there were faces chose their hair: the face that fits the rest best goes with it, see `src/view/faces.ts`. */
export const meAs = (body: Partial<Body>): Body => ({ ...YOU, ...(body.hair && !body.face ? { face: undefined, woman: undefined } : {}), ...body });

export const PARTNER: Person = {
  id: 'milan-de-wit', name: 'Milan', side: 'right', style: 'netHunter', traits: ['tapOutMerchant', 'smasher'], form: [-1.9, 0.8, 1.35, 3.1],
  body: body({ face: 'm13', manner: 'swagger', height: 2.07, girth: 1.12, shoulders: 1.14, belly: 0.25 }),
};

export interface Rivals {
  id: string;
  /** What the club calls them. */
  title: string;
  line: string;
  players: [Person, Person];
  chemistry: number;
}

/** Left player first. */
export const RIVALS: Rivals[] = [
  {
    id: 'bar', title: 'The bar committee', line: 'Here for the third half. Do not underestimate the lob.', chemistry: 0.9,
    players: [
      { id: 'wim-blom', name: 'Wim', side: 'left', style: 'lobber', traits: ['lobber', 'stationary'], form: [0, -1.35, -1.6, 0.6], body: body({ face: 'm07', manner: 'heavy', height: 1.84, girth: 1.32, shoulders: 1.08, belly: 1, shoes: '#ff5a36', racketFace: '#2f6bff', stoop: 0.1, stance: 1.3 }) },
      { id: 'ruben-kok', name: 'Ruben', side: 'right', style: 'bomber', traits: ['smasher', 'hardHitter'], form: [0, -1.35, -1.6, 0.6], body: body({ face: 'm15', manner: 'proud', height: 2.0, girth: 1.26, shoulders: 1.2, belly: 0.6, racketFace: '#ff5a36', stoop: 0.05, stance: 1.2 }) },
    ],
  },
  {
    id: 'tennis', title: 'Straight from tennis', line: 'Heavy drives, new shoes, and a deep mistrust of glass.', chemistry: 0.4,
    players: [
      { id: 'sanne-vos', name: 'Sanne', side: 'left', style: 'exTennis', traits: ['tennisPlayer', 'serviceMaster'], form: [0.25, 1.1, 0.1, 1.3], body: body({ face: 'w01', manner: 'proud', height: 1.88, girth: 0.86, shoulders: 0.88, skirt: true, racketFace: '#e6f23c', stoop: 0.02, stance: 0.95 }) },
      { id: 'joost-prins', name: 'Joost', side: 'right', style: 'exTennis', traits: ['tennisPlayer', 'flatOverhead', 'glassShy'], form: [0.25, 1.1, 0.1, 1.3], body: body({ face: 'm16', manner: 'cool', height: 2.05, girth: 0.92, shoulders: 1.05, cap: '#f3f6fb', racketFace: '#7fd4c1', stoop: 0, stance: 1 }) },
    ],
  },
  {
    id: 'thursday', title: 'Thursday night, court 3', line: 'Same court, same time, eleven years. They no longer need to talk.', chemistry: 1,
    players: [
      { id: 'anouk-bos', name: 'Anouk', side: 'left', style: 'magician', traits: ['flair', 'dropshotKing'], form: [0.5, -0.75, 0.6, -0.7], body: body({ face: 'w05', manner: 'cool', height: 1.82, girth: 0.92, shoulders: 0.9, racketFace: '#ff9ac1', stoop: 0.05, stance: 1.1 }) },
      { id: 'koen-smit', name: 'Koen', side: 'right', style: 'wall', traits: ['wall', 'tame'], form: [0.5, -0.75, 0.6, -0.7], body: body({ face: 'm08', manner: 'heavy', height: 1.93, girth: 1.08, shoulders: 1.02, belly: 0.35, racketFace: '#f3f6fb', stoop: 0.09, stance: 1.25 }) },
    ],
  },
  {
    id: 'youth', title: 'The youth plan', line: 'Seventeen, tireless, and annoyingly polite.', chemistry: 0.6,
    players: [
      { id: 'lotte-kuiper', name: 'Lotte', side: 'left', style: 'counterpuncher', traits: ['quick', 'counterpuncher'], form: [1.8, 1.1, 0.7, 1.8], body: body({ face: 'w02', manner: 'lively', height: 1.8, girth: 0.82, shoulders: 0.86, skirt: true, racketFace: '#59e0ff', stoop: 0.03, stance: 1.15 }) },
      { id: 'daan-visser', name: 'Daan', side: 'right', style: 'netHunter', traits: ['netRusher', 'aggressive'], form: [1.8, 1.1, 0.7, 1.8], body: body({ face: 'm11', manner: 'proud', height: 1.96, girth: 0.86, shoulders: 0.98, headband: '#0f1c3a', racketFace: '#ff5a36', stoop: 0.02, stance: 1.05 }) },
    ],
  },
];

/** Whoever is new plays them first. */
export const TRIAL_PAIR: Rivals = {
  id: 'trial', title: 'The trial evening', line: 'Cor and Hennie: 131 years between them, one new hip and one egg cake.', chemistry: 0.8,
  players: [
    { id: 'trial-cor', name: 'Cor', side: 'left', style: 'bomber', traits: ['smasher', 'stationary'], body: body({ face: 'm04', manner: 'heavy', height: 1.98, girth: 1.3, shoulders: 1.12, belly: 1, headband: '#ff5a36', racketFace: '#e6f23c', stoop: 0.1, stance: 1.3 }) },
    { id: 'trial-hennie', name: 'Hennie', side: 'right', style: 'lobber', traits: ['lobber'], body: body({ face: 'w13', manner: 'stiff', hairColor: '#c9c6c1', height: 1.72, girth: 1.14, shoulders: 0.88, belly: 0.5, skirt: true, racketFace: '#ff9ac1', stoop: 0.09, stance: 0.95 }) },
  ],
};

/** The people of the story, see `src/content/rivals.ts`. */
const STORY: [string, Body][] = [
  ['rival-merel', body({ face: 'w10', manner: 'lively', hairColor: '#8a3d1c', height: 1.85, girth: 0.86, shoulders: 0.88, racketFace: '#7fd4c1', stoop: 0.04, stance: 1.15 })],
  ['rival-guus', body({ face: 'm03', manner: 'proud', height: 2.08, girth: 1.18, shoulders: 1.2, belly: 0.45, cap: '#10131b', racketFace: '#ff5a36', stoop: 0, stance: 1.2 })],
  ['rival-truus', body({ face: 'w07', manner: 'stiff', hairColor: '#b9b5ae', height: 1.74, girth: 1.12, shoulders: 0.88, belly: 0.4, skirt: true, racketFace: '#ff9ac1', stoop: 0.1, stance: 0.95 })],
  ['rival-evertjan', body({ face: 'm05', manner: 'proud', hairColor: '#8d8a86', height: 2.04, girth: 0.94, shoulders: 1.06, headband: '#ffffff', racketFace: '#e6f23c', stoop: 0, stance: 1 })],
  ['rival-bo', body({ face: 'w08', manner: 'cool', height: 1.8, girth: 0.8, shoulders: 0.84, racketFace: '#59e0ff', stoop: 0.02, stance: 1.05 })],
  // The Mirror looks like the player, until you see the racket.
  ['rival-mirror', { ...YOU, racketFace: '#59e0ff', headband: '#10131b' }],
];

const KNOWN = new Map<string, Body>([['you', YOU], ...STORY, ...[PARTNER, ...TRIAL_PAIR.players, ...RIVALS.flatMap((r) => r.players)].map((p) => [p.id, p.body!] as const)]);

const HAIRS = ['#1d1512', '#3b2417', '#6b4a2c', '#8a6a48', '#b08a5a', '#8a4526'];
const PAINTS = ['#f3f6fb', '#ff7a4f', '#59e0ff', '#e6f23c', '#ff9ac1', '#7fd4c1', '#2f6bff'];

/** The same id always gives the same person, also for people the career makes up. The name says if it is a man or a woman, unless that is in `given`: what was said about how they look. */
export function bodyOf(id: string, name = '', given: Partial<Body> = {}): Body {
  const known = KNOWN.get(id);
  if (known) return known;
  const rng = new Rng(hashText(id));
  const pick = <T,>(list: readonly T[]): T => list[rng.int(list.length)]!;
  const first = name.split(' ')[0]!;
  const drawn = (FIRST_NAMES as readonly string[]).includes(first) ? HER_NAMES.has(first) : rng.next() < 0.4;
  // The order of the draws stays the same, so nobody from before looks different now.
  const woman = given.woman ?? (given.face ? given.face[0] === 'w' : drawn);
  const { id: face, hair, old } = pick(given.skin === WHITE ? whiteFacesOf(woman) : facesOf(woman));
  const heavy = rng.next() ** 2;
  const made = body({
    face, hair, woman, belly: heavy, girth: rng.range(0.84, 1) + heavy * 0.32,
    height: woman ? rng.range(1.74, 1.92) : rng.range(1.84, 2.08), shoulders: woman ? rng.range(0.84, 0.98) : rng.range(0.96, 1.16),
    // Some have hair of another colour than on the picture.
    ...(hair !== 'bald' && !old && rng.next() < 0.3 ? { hairColor: pick(HAIRS) } : {}),
    skirt: woman && rng.next() < 0.4,
    ...(rng.next() < 0.18 ? { headband: '#ffffff' } : rng.next() < 0.12 ? { cap: '#f3f6fb' } : {}),
    shoes: pick(['#ffffff', '#ffffff', '#ff5a36', '#e6f23c']), racketFace: pick(PAINTS), stoop: rng.range(0, 0.1), stance: rng.range(0.95, 1.3),
  });
  // Another face comes with its own hair.
  return { ...made, ...(given.face && !given.hairColor ? { hairColor: undefined } : {}), ...(given.face ? { hair: faceInfo(given.face)?.hair ?? hair } : {}), ...given };
}

/** Kits: ours differ from theirs in brightness as well as in colour. */
export const dress = (name: string, { frame, ...b }: Body, ours: boolean, { shirt, trim, shorts, socks, collar, print }: Clothes = ours ? OUTFITS[0]! : THEIRS): Look => ({
  ...b, shirt, trim, shorts, socks, ...(collar ? { collar } : {}), ...(print ? { print } : {}), racket: frame ?? (ours ? '#10131b' : '#d7dde8'), name,
});
