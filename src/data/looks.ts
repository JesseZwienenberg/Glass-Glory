/** What you can choose about how you look. A career keeps the ids, so never change or reuse them. */
import type { Body } from './cast.ts';
import { choiceOf } from './faces.ts';

/** What is `past` can't be chosen any more, but careers from before still have it. For an option it says what came in its place. */
export interface LookOption { id: string; name: string; body: Partial<Body>; past?: string }
export interface LookPart {
  key: string;
  label: string;
  options: readonly LookOption[];
  past?: boolean;
  /** Only for men. */
  men?: boolean;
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
    // The hair and the beard belong to the face.
    key: 'face', label: 'Face',
    options: [false, true].flatMap((woman) => choiceOf(woman).map((f, i, all) => ({ id: f.id, name: `${i + 1} of ${all.length}`, body: { face: f.id, hair: f.hair } }))),
  },
  {
    key: 'hair', label: 'Hair', past: true,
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
      { id: 'own', name: 'Natural', body: { hairColor: undefined } },
      { id: 'brown', name: 'Brown', body: { hairColor: '#3b2417' } },
      { id: 'black', name: 'Black', body: { hairColor: '#1d1512' } },
      { id: 'chestnut', name: 'Chestnut', body: { hairColor: '#6b4a2c' } },
      { id: 'blond', name: 'Blond', body: { hairColor: '#c4a06a' } },
      { id: 'red', name: 'Red', body: { hairColor: '#8a4526' } },
      { id: 'grey', name: 'Grey', body: { hairColor: '#8f8d8a' } },
      { id: 'white', name: 'White', body: { hairColor: '#cfccc6' } },
    ],
  },
  {
    key: 'skin', label: 'Skin',
    options: [
      { id: 'own', name: 'Natural', body: { skin: undefined } },
      ...['#f0c7a8', '#e3b291', '#d99f78', '#c98d66', '#a86f49', '#8a5638', '#6b4230'].map((skin, i) => ({ id: `${i + 1}`, name: `${i + 1} of 7`, body: { skin } })),
    ],
  },
  {
    // On top of the face. Some faces have a full beard of their own.
    key: 'facial', label: 'Facial hair', men: true,
    options: [
      { id: 'none', name: 'Natural', body: { facial: undefined } },
      { id: 'moustache', name: 'Moustache', body: { facial: 'moustache' } },
      { id: 'goatee', name: 'Goatee', body: { facial: 'goatee' } },
      { id: 'beard', name: 'Short beard', body: { facial: 'beard' } },
    ],
  },
  {
    key: 'glasses', label: 'Glasses',
    options: [
      { id: 'none', name: 'None', body: { glasses: undefined } },
      { id: 'clear', name: 'Glasses', body: { glasses: 'clear' } },
      { id: 'sport', name: 'Sports glasses', body: { glasses: 'sport' } },
    ],
  },
  {
    key: 'tattoo', label: 'Tattoo',
    options: [
      { id: 'none', name: 'None', body: { tattoo: undefined } },
      { id: 'neck', name: 'In the neck', body: { tattoo: 'neck' } },
      { id: 'whole', name: 'Whole neck', body: { tattoo: 'whole neck' } },
    ],
  },
  {
    // On the arm with the racket.
    key: 'sleeve', label: 'Arm sleeve',
    options: [
      { id: 'none', name: 'None', body: { sleeve: undefined } },
      { id: 'black', name: 'Black', body: { sleeve: '#15171c' } },
      { id: 'white', name: 'White', body: { sleeve: '#eef0f3' } },
    ],
  },
  {
    key: 'extra', label: 'And',
    options: [
      { id: 'band', name: 'Headband', body: { ...plain, headband: '#ffffff', beard: false } },
      { id: 'none', name: 'Nothing else', body: { ...plain, beard: false } },
      { id: 'beard', name: 'Beard', body: { ...plain, beard: true }, past: 'none' },
      { id: 'bandBeard', name: 'Headband and beard', body: { ...plain, headband: '#ffffff', beard: true }, past: 'band' },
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
  {
    // Nothing of it shows until they play: see `twoHanded`.
    key: 'backhand', label: 'Backhand',
    options: [
      { id: 'one', name: 'One hand', body: {} },
      { id: 'two', name: 'Two hands', body: {} },
    ],
  },
];

export type Looks = Record<string, string | number>;

/** What can be chosen of a part, for a man or for a woman. */
export const optionsOf = (p: LookPart, look: Looks): readonly LookOption[] =>
  p.men && look.figure === 'woman' ? p.options.slice(0, 1) : p.options.filter((o) => !o.past && (p.key !== 'face' || (o.id[0] === 'w') === (look.figure === 'woman')));

/** The choices that are on the screen. */
export const PARTS: readonly LookPart[] = LOOKS.filter((p) => !p.past);

/** The parts that there is something to choose of. */
export const partsFor = (look: Looks): readonly LookPart[] => PARTS.filter((p) => optionsOf(p, look).length > 1);

/** Whether they play their backhand with two hands: that is only how it looks. */
export const twoHanded = (look: Looks): boolean => look.backhand === 'two';

/** Another choice for one part. With another body comes another face, as far down the list as the one before. */
export function choose(look: Looks, key: string, id: string): Looks {
  const next = { ...look, [key]: id };
  if (key !== 'figure') return next;
  const face = PARTS.find((p) => p.key === 'face')!;
  const [from, to] = [optionsOf(face, look), optionsOf(face, next)];
  const at = Math.max(0, from.findIndex((o) => o.id === look.face));
  return complete({ ...next, face: to[at % to.length]!.id });
}

/** Completes a look, also one from before: what is missing gets the first choice. */
export function complete({ hair: _, ...look }: Looks): Looks {
  let out: Looks = look;
  for (const p of PARTS) {
    const can = optionsOf(p, out);
    if (can.some((o) => o.id === out[p.key])) continue;
    out = { ...out, [p.key]: p.options.find((o) => o.id === out[p.key])?.past ?? can[p.key === 'build' ? 1 : 0]!.id };
  }
  return out;
}

/** The body that goes with a look. What was not chosen, or no longer exists, stays as it normally is. */
export const bodyFrom = (look: Looks): Partial<Body> =>
  Object.assign({}, ...LOOKS.map((p) => p.options.find((o) => o.id === look[p.key])?.body ?? {})) as Partial<Body>;
