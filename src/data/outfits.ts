/** What my own player can wear, and the kits of teams. Only looks. */
import type { CourtId } from './courts.ts';

export type OutfitId = 'club' | 'padelcasa' | 'navy' | 'orange' | 'green' | 'white';

/**
 * Something printed on a shirt: a path or a text of one line. Measures are in a square of 100 by 100 on the
 * chest or the back, seen by whoever stands in front of it: 50, 0 is just under the collar.
 */
export type Mark =
  /** `at` moves the path to x, y and then makes it this many times as large. */
  | { path: string; fill: string; at?: readonly [x: number, y: number, times: number] }
  /** `x` is the middle and `y` the foot of the letters. `width` is the most they may take. */
  | { text: string; fill: string; x: number; y: number; size: number; width: number };

/** `NAME` in a text becomes the name of who wears it. */
export const NAME = '{name}';

export interface Print {
  front: readonly Mark[];
  back: readonly Mark[];
}

export interface Clothes {
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  collar?: string;
  print?: Print;
}

export interface Outfit extends Clothes {
  id: OutfitId;
  name: string;
  line: string;
  /** So light that the others can't wear white next to it. */
  light?: boolean;
}

/** A disc with two seams: a ball, 14 across, with its middle at x, y. */
const ball = (x: number, y: number, fill: string, seam: string): Mark[] => [
  { path: `M${x - 7} ${y}a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z`, fill },
  { path: `M${x - 4.9} ${y - 5}q4.6 5 0 10l1.2 1q5.6 -6 0 -12ZM${x + 4.9} ${y - 5}q-4.6 5 0 10l-1.2 1q-5.6 -6 0 -12Z`, fill: seam },
];
/** On the right of the chest, which is the left for who looks at it. */
const crest = (shirt: string): Print => ({ front: ball(27, 21, '#f3f6fb', shirt), back: [] });

/** The sign of Padelcasa: a P of tiles, three wide. */
const TILES = 'M1 0H2.15Q3.05 0 3.05 0.9V1.7Q3.05 2.56 2.05 2.56H1V1.78H2V0.74H1ZM0 0.74H1V1.78H0ZM0 2.56H1V3.36H0Z';
/** Its tall letters, each with its width. They are 35 high. */
const LETTERS: Record<string, readonly [width: number, path: string]> = {
  P: [10, 'M0 0H8Q10 0 10 2V18.5Q10 20.5 8 20.5H4.2V35H0ZM4.2 3.6V17H5.8V3.6Z'],
  A: [10, 'M0 0H10V35H5.8V23H4.2V35H0ZM4.2 3.6V19H5.8V3.6Z'],
  D: [10, 'M0 0H8Q10 0 10 2V33Q10 35 8 35H0ZM4.2 3.6V31.4H5.8V3.6Z'],
  E: [9, 'M0 0H9V4H4.4V14.5H8V18.5H4.4V31H9V35H0Z'],
  L: [8.6, 'M0 0H4.2V31H8.6V35H0Z'],
  C: [10, 'M2 0H8Q10 0 10 2V13.5H5.8V3.6H4.2V31.4H5.8V21.5H10V33Q10 35 8 35H2Q0 35 0 33V2Q0 0 2 0Z'],
  S: [10, 'M2 0H8Q10 0 10 2V11.5H5.8V3.6H4.2V10.5L9 17Q10 18.4 10 20.5V33Q10 35 8 35H2Q0 35 0 33V22.5H4.2V31.4H5.8V22L1 15.5Q0 14 0 12V2Q0 0 2 0Z'],
};
/** A word in those letters, from its top left corner. */
function word(text: string, x: number, y: number, times: number, fill: string): Mark[] {
  let at = x;
  return [...text].map((c) => {
    const [width, path] = LETTERS[c]!;
    const m: Mark = { path, fill, at: [at, y, times] };
    at += (width + 1.1) * times;
    return m;
  });
}

export const OUTFITS: readonly Outfit[] = [
  { id: 'club', name: 'Club', line: 'Bright orange, like your partner', shirt: '#ff5a36', trim: '#ffd9c9', shorts: '#17191d', socks: '#ffffff' },
  {
    id: 'padelcasa', name: 'Padelcasa', line: 'Black, the kit of the Padelcasa team', shirt: '#17191d', trim: '#2b2e35', shorts: '#17191d', socks: '#ffffff',
    print: {
      front: [{ path: TILES, fill: '#f3f6fb', at: [18, 17, 5.6] }, ...word('PADELCASA', 38, 18.2, 0.46, '#f3f6fb')],
      back: [{ path: TILES, fill: '#f3f6fb', at: [28, 10, 14] }],
    },
  },
  { id: 'navy', name: 'Navy', line: 'Dark blue with a bronze collar', shirt: '#414c72', trim: '#505c86', shorts: '#17191d', socks: '#ffffff', collar: '#a07a3e', print: crest('#414c72') },
  { id: 'orange', name: 'Orange', line: 'Warm orange over black', shirt: '#ee7855', trim: '#f58d6d', shorts: '#17191d', socks: '#ffffff', print: crest('#ee7855') },
  { id: 'green', name: 'Green', line: 'Sea green over black', shirt: '#427070', trim: '#528282', shorts: '#17191d', socks: '#ffffff', print: crest('#427070') },
  {
    id: 'white', name: 'White', line: 'With your own name on the back', shirt: '#f4f5f8', trim: '#dfe2e8', shorts: '#f4f5f8', socks: '#ffffff', light: true,
    print: {
      front: [{ path: 'M41 22q0 -3 3 -3h12q3 0 3 3v12q0 3 -3 3h-12q-3 0 -3 -3Z', fill: '#1f4fc4' }, ...ball(50, 28, '#f4f5f8', '#1f4fc4')],
      back: [{ text: NAME, fill: '#17191d', x: 50, y: 30, size: 22, width: 66 }],
    },
  },
];

/** Also for a name that this version doesn't know. */
export const outfitOf = (id: string): Outfit => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0]!;

/** What a team wears in the league when this is its hall. The others play in the club shirt. */
export const kitAt = (court: CourtId): OutfitId | null => (court === 'padelcasa' ? 'padelcasa' : null);

/** The other pair, and what they put on when we play in white. */
export const THEIRS: Clothes = { shirt: '#eef2f8', trim: '#0f1c3a', shorts: '#0f1c3a', socks: '#0f1c3a' };
export const THEIRS_DARK: Clothes = { shirt: '#22315c', trim: '#eef2f8', shorts: '#0f1c3a', socks: '#0f1c3a' };
