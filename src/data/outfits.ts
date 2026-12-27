/** What my own player can wear, and the kits of teams. Only looks. */
import type { CourtId } from './courts.ts';

export type OutfitId = 'club' | 'padelcasa' | 'navy' | 'orange' | 'green' | 'white';

/**
 * Something printed on a shirt: a path or a text of one line. Measures are in a square of 100 by 100 on the
 * chest or the back, seen by whoever stands in front of it: 50, 0 is just under the collar.
 */
export type Mark =
  | { path: string; fill: string }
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

export const OUTFITS: readonly Outfit[] = [
  { id: 'club', name: 'Club', line: 'Bright orange, like your partner', shirt: '#ff5a36', trim: '#ffd9c9', shorts: '#15213f', socks: '#ffffff' },
  {
    id: 'padelcasa', name: 'Padelcasa', line: 'Black, the kit of the Padelcasa team', shirt: '#17191d', trim: '#2b2e35', shorts: '#17191d', socks: '#ffffff',
    print: {
      front: [{ text: 'PADELCASA', fill: '#f3f6fb', x: 50, y: 31, size: 21, width: 70 }],
      back: [{ text: 'P', fill: '#f3f6fb', x: 50, y: 62, size: 70, width: 60 }],
    },
  },
  { id: 'navy', name: 'Navy', line: 'Dark blue with a bronze collar', shirt: '#414c72', trim: '#505c86', shorts: '#1f2745', socks: '#ffffff', collar: '#a07a3e', print: crest('#414c72') },
  { id: 'orange', name: 'Orange', line: 'Warm orange over black', shirt: '#ee7855', trim: '#f58d6d', shorts: '#1b1d22', socks: '#ffffff', print: crest('#ee7855') },
  { id: 'green', name: 'Green', line: 'Sea green over dark green', shirt: '#427070', trim: '#528282', shorts: '#1c3436', socks: '#ffffff', print: crest('#427070') },
  {
    id: 'white', name: 'White', line: 'With your own name on the back', shirt: '#f4f5f8', trim: '#dfe2e8', shorts: '#17191d', socks: '#ffffff', light: true,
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
