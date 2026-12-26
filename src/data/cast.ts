/**
 * Everybody you can meet in this version. All of them are invented: never put real people here.
 */
import { Rng, hashText } from '../sim/rng.ts';
import type { Side, Style } from '../sim/types.ts';
import type { Look } from '../view/figure.ts';

/** What somebody looks like, whatever they wear. A racket of their own has its own frame. */
export type Body = Omit<Look, 'name' | 'shirt' | 'trim' | 'shorts' | 'socks' | 'racket'> & { frame?: string };

export interface Person {
  id: string;
  name: string;
  rating: number;
  side: Side;
  style: Style;
  body: Body;
}

const body = (o: Partial<Body>): Body => ({
  height: 1.92, girth: 1, shoulders: 1, belly: 0, hair: 'crop', hairColor: '#3b2417', skin: '#d99f78',
  shoes: '#ffffff', racketFace: '#f3f6fb', stoop: 0.03, stance: 1.05, ...o,
});

export const YOU: Body = body({ girth: 0.94, headband: '#ffffff', racketFace: '#ff7a4f', stoop: 0.04, stance: 1.1 });

export const PARTNER: Person = {
  id: 'milan-de-wit', name: 'Milan', rating: 7.6, side: 'right', style: 'netHunter',
  body: body({ height: 2.07, girth: 1.12, shoulders: 1.14, belly: 0.25, hairColor: '#6b4a2c', skin: '#e3b291', beard: true }),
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
      { id: 'wim-blom', name: 'Wim', rating: 8.1, side: 'left', style: 'lobber', body: body({ height: 1.84, girth: 1.32, shoulders: 1.08, belly: 1, hair: 'bald', skin: '#e0a98a', shoes: '#ff5a36', racketFace: '#2f6bff', stoop: 0.1, stance: 1.3 }) },
      { id: 'ruben-kok', name: 'Ruben', rating: 7.9, side: 'right', style: 'bomber', body: body({ height: 2.0, girth: 1.26, shoulders: 1.2, belly: 0.6, hairColor: '#4a382c', skin: '#c98d66', beard: true, racketFace: '#ff5a36', stoop: 0.05, stance: 1.2 }) },
    ],
  },
  {
    id: 'tennis', title: 'Straight from tennis', line: 'Heavy drives, new shoes, and a deep mistrust of glass.', chemistry: 0.4,
    players: [
      { id: 'sanne-vos', name: 'Sanne', rating: 7.5, side: 'left', style: 'exTennis', body: body({ height: 1.88, girth: 0.86, shoulders: 0.88, hair: 'ponytail', hairColor: '#e3bd6d', skin: '#e8bb9a', skirt: true, racketFace: '#e6f23c', stoop: 0.02, stance: 0.95 }) },
      { id: 'joost-prins', name: 'Joost', rating: 7.7, side: 'right', style: 'exTennis', body: body({ height: 2.05, girth: 0.92, shoulders: 1.05, hairColor: '#8a6a48', skin: '#eac0a2', cap: '#f3f6fb', racketFace: '#7fd4c1', stoop: 0, stance: 1 }) },
    ],
  },
  {
    id: 'thursday', title: 'Thursday night, court 3', line: 'Same court, same time, eleven years. They no longer need to talk.', chemistry: 1,
    players: [
      { id: 'anouk-bos', name: 'Anouk', rating: 7.1, side: 'left', style: 'magician', body: body({ height: 1.82, girth: 0.92, shoulders: 0.9, hair: 'curls', hairColor: '#2b1a12', skin: '#a86f49', racketFace: '#ff9ac1', stoop: 0.05, stance: 1.1 }) },
      { id: 'koen-smit', name: 'Koen', rating: 7.3, side: 'right', style: 'wall', body: body({ height: 1.93, girth: 1.08, shoulders: 1.02, belly: 0.35, hair: 'bald', skin: '#8a5638', beard: true, racketFace: '#f3f6fb', stoop: 0.09, stance: 1.25 }) },
    ],
  },
  {
    id: 'youth', title: 'The youth plan', line: 'Seventeen, tireless, and annoyingly polite.', chemistry: 0.6,
    players: [
      { id: 'lotte-kuiper', name: 'Lotte', rating: 6.9, side: 'left', style: 'counterpuncher', body: body({ height: 1.8, girth: 0.82, shoulders: 0.86, hair: 'bun', hairColor: '#7a3b1e', skin: '#f0c7a8', skirt: true, racketFace: '#59e0ff', stoop: 0.03, stance: 1.15 }) },
      { id: 'daan-visser', name: 'Daan', rating: 6.8, side: 'right', style: 'netHunter', body: body({ height: 1.96, girth: 0.86, shoulders: 0.98, hair: 'curls', hairColor: '#d7a553', skin: '#f0c7a8', headband: '#0f1c3a', racketFace: '#ff5a36', stoop: 0.02, stance: 1.05 }) },
    ],
  },
];

/** Whoever is new plays them first. */
export const TRIAL_PAIR: Rivals = {
  id: 'trial', title: 'The trial evening', line: 'Cor and Hennie: 131 years between them, one new hip and one egg cake.', chemistry: 0.8,
  players: [
    { id: 'trial-cor', name: 'Cor', rating: 9.9, side: 'left', style: 'bomber', body: body({ height: 1.98, girth: 1.3, shoulders: 1.12, belly: 1, hair: 'bald', skin: '#e8bb9a', headband: '#ff5a36', racketFace: '#e6f23c', stoop: 0.1, stance: 1.3 }) },
    { id: 'trial-hennie', name: 'Hennie', rating: 9.9, side: 'right', style: 'lobber', body: body({ height: 1.72, girth: 1.14, shoulders: 0.88, belly: 0.5, hair: 'curls', hairColor: '#d6d6d6', skin: '#f0c7a8', skirt: true, racketFace: '#ff9ac1', stoop: 0.09, stance: 0.95 }) },
  ],
};

/** The people of the story, see `src/content/rivals.ts`. */
const STORY: [string, Body][] = [
  ['rival-merel', body({ height: 1.85, girth: 0.86, shoulders: 0.88, hair: 'ponytail', hairColor: '#a34b22', skin: '#f0c7a8', racketFace: '#7fd4c1', stoop: 0.04, stance: 1.15 })],
  ['rival-guus', body({ height: 2.08, girth: 1.18, shoulders: 1.2, belly: 0.45, hairColor: '#c9975a', skin: '#d99f78', cap: '#10131b', beard: true, racketFace: '#ff5a36', stoop: 0, stance: 1.2 })],
  ['rival-truus', body({ height: 1.74, girth: 1.12, shoulders: 0.88, belly: 0.4, hair: 'bun', hairColor: '#d6d6d6', skin: '#e8bb9a', skirt: true, racketFace: '#ff9ac1', stoop: 0.1, stance: 0.95 })],
  ['rival-evertjan', body({ height: 2.04, girth: 0.94, shoulders: 1.06, hairColor: '#9a9a9a', skin: '#e3b291', headband: '#ffffff', racketFace: '#e6f23c', stoop: 0, stance: 1 })],
  ['rival-bo', body({ height: 1.8, girth: 0.8, shoulders: 0.84, hair: 'curls', hairColor: '#1d1512', skin: '#8a5638', racketFace: '#59e0ff', stoop: 0.02, stance: 1.05 })],
  // The Mirror looks like the player, until you see the racket.
  ['rival-mirror', { ...YOU, racketFace: '#59e0ff', headband: '#10131b' }],
];

const KNOWN = new Map<string, Body>([['you', YOU], ...STORY, ...[PARTNER, ...TRIAL_PAIR.players, ...RIVALS.flatMap((r) => r.players)].map((p) => [p.id, p.body] as const)]);

const SKINS = ['#f0c7a8', '#e3b291', '#d99f78', '#c98d66', '#a86f49', '#8a5638', '#6b4230'];
const HAIRS = ['#1d1512', '#3b2417', '#6b4a2c', '#8a6a48', '#c9975a', '#e3bd6d', '#a34b22', '#9a9a9a'];
const FACES = ['#f3f6fb', '#ff7a4f', '#59e0ff', '#e6f23c', '#ff9ac1', '#7fd4c1', '#2f6bff'];
const HEADS = ['crop', 'crop', 'crop', 'ponytail', 'bald', 'curls', 'bun'] as const;

/** The same id always gives the same person, also for people the career makes up. */
export function bodyOf(id: string): Body {
  const known = KNOWN.get(id);
  if (known) return known;
  const rng = new Rng(hashText(id));
  const pick = <T,>(list: readonly T[]): T => list[rng.int(list.length)]!;
  const hair = pick(HEADS);
  const long = hair === 'ponytail' || hair === 'bun';
  const heavy = rng.next() ** 2;
  return body({
    height: long ? rng.range(1.76, 1.92) : rng.range(1.84, 2.08), girth: rng.range(0.84, 1) + heavy * 0.32, shoulders: long ? rng.range(0.84, 0.98) : rng.range(0.96, 1.16),
    belly: heavy, hair, hairColor: pick(HAIRS), skin: pick(SKINS), beard: !long && rng.next() < 0.3, skirt: long && rng.next() < 0.6,
    ...(rng.next() < 0.18 ? { headband: '#ffffff' } : rng.next() < 0.12 ? { cap: '#f3f6fb' } : {}),
    shoes: pick(['#ffffff', '#ffffff', '#ff5a36', '#e6f23c']), racketFace: pick(FACES), stoop: rng.range(0, 0.1), stance: rng.range(0.95, 1.3),
  });
}

/** Kits: ours differ from theirs in brightness as well as in colour. */
const US = { shirt: '#ff5a36', trim: '#ffd9c9', shorts: '#15213f', socks: '#ffffff', racket: '#10131b' };
const THEM = { shirt: '#eef2f8', trim: '#0f1c3a', shorts: '#0f1c3a', socks: '#0f1c3a', racket: '#d7dde8' };

export const dress = (name: string, { frame, ...b }: Body, ours: boolean): Look => {
  const kit = ours ? US : THEM;
  return { ...b, ...kit, racket: frame ?? kit.racket, name };
};
