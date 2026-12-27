/** What you can choose about how you look. A career keeps the ids, so never change or reuse them. */
import type { Body } from './cast.ts';

export interface LookPart {
  key: string;
  label: string;
  options: readonly { id: string; name: string; body: Partial<Body> }[];
}

const plain = { cap: undefined, headband: undefined };

export const LOOKS: readonly LookPart[] = [
  {
    // Careers from before this choice have none, and go by their hair and what they wear: see `isWoman` in `figure.ts`.
    key: 'figure', label: 'Body',
    options: [
      { id: 'man', name: 'Man', body: { woman: false } },
      { id: 'woman', name: 'Woman', body: { woman: true } },
    ],
  },
  {
    key: 'build', label: 'Build',
    options: [
      { id: 'light', name: 'Light', body: { height: 1.88, girth: 0.84, shoulders: 0.9, belly: 0 } },
      { id: 'fit', name: 'Athletic', body: { height: 1.94, girth: 0.94, shoulders: 1.02, belly: 0 } },
      { id: 'tall', name: 'Tall', body: { height: 2.08, girth: 0.95, shoulders: 1.06, belly: 0.1 } },
      { id: 'short', name: 'Compact', body: { height: 1.76, girth: 1, shoulders: 0.96, belly: 0.15 } },
      { id: 'strong', name: 'Strong', body: { height: 1.98, girth: 1.16, shoulders: 1.18, belly: 0.2 } },
      { id: 'round', name: 'Third half', body: { height: 1.88, girth: 1.28, shoulders: 1.06, belly: 0.9 } },
    ],
  },
  {
    key: 'hair', label: 'Hair',
    options: [
      { id: 'crop', name: 'Short', body: { hair: 'crop' } },
      { id: 'ponytail', name: 'Ponytail', body: { hair: 'ponytail' } },
      { id: 'curls', name: 'Curls', body: { hair: 'curls' } },
      { id: 'bun', name: 'Bun', body: { hair: 'bun' } },
      { id: 'bald', name: 'None', body: { hair: 'bald' } },
    ],
  },
  {
    key: 'hairColor', label: 'Hair colour',
    options: [
      { id: 'brown', name: 'Brown', body: { hairColor: '#3b2417' } },
      { id: 'black', name: 'Black', body: { hairColor: '#1d1512' } },
      { id: 'chestnut', name: 'Chestnut', body: { hairColor: '#6b4a2c' } },
      { id: 'blond', name: 'Blond', body: { hairColor: '#e3bd6d' } },
      { id: 'red', name: 'Red', body: { hairColor: '#a34b22' } },
      { id: 'grey', name: 'Grey', body: { hairColor: '#9a9a9a' } },
    ],
  },
  {
    key: 'skin', label: 'Skin',
    options: ['#f0c7a8', '#e3b291', '#d99f78', '#c98d66', '#a86f49', '#8a5638', '#6b4230'].map((skin, i) => ({ id: `${i + 1}`, name: `${i + 1} of 7`, body: { skin } })),
  },
  {
    key: 'extra', label: 'And',
    options: [
      { id: 'band', name: 'Headband', body: { ...plain, headband: '#ffffff', beard: false } },
      { id: 'none', name: 'Nothing else', body: { ...plain, beard: false } },
      { id: 'beard', name: 'Beard', body: { ...plain, beard: true } },
      { id: 'bandBeard', name: 'Headband and beard', body: { ...plain, headband: '#ffffff', beard: true } },
      { id: 'cap', name: 'Cap', body: { ...plain, cap: '#f3f6fb', beard: false } },
    ],
  },
  {
    key: 'wear', label: 'Wears',
    options: [
      { id: 'shorts', name: 'Shorts', body: { skirt: false } },
      { id: 'skirt', name: 'Skirt', body: { skirt: true } },
    ],
  },
];

export type Looks = Record<string, string | number>;

/** The body that goes with a look. What was not chosen, or no longer exists, stays as it normally is. */
export const bodyFrom = (look: Looks): Partial<Body> =>
  Object.assign({}, ...LOOKS.map((p) => p.options.find((o) => o.id === look[p.key])?.body ?? {})) as Partial<Body>;
