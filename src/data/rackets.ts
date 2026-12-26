/** Every racket in the game: what it does, how it looks, and what the shop says about it. All invented. */
import type { Conditions } from '../sim/physics.ts';
import { tonight } from '../sim/racket.ts';
import type { SimPlayer, Style } from '../sim/types.ts';

/** They sound different and have their own shape: a diamond, a teardrop and a round one. */
export const RACKET_KINDS = ['power', 'allround', 'control'] as const;
export type RacketKind = (typeof RACKET_KINDS)[number];

export const TRAITS = ['power', 'control', 'sweet'] as const;
export type Trait = (typeof TRAITS)[number];
/** What a racket has more or less of than an ordinary club racket, on an average evening. */
export type Steps = Readonly<Record<Trait, number>>;

/**
 * What one step is for the engine, as a share (see `Racket` in `src/sim/types.ts`). Chosen so that a
 * step of each wins about as many points: one in six hundred, on an average evening for an average
 * player.
 */
export const STEP: Steps = { power: 0.018, control: 0.009, sweet: 0.028 };

/** What a step of power is worth to somebody, next to a step of control. Measured by `npm run calibrate:rackets`. */
export const POWER_FOR: Record<Style, number> = {
  bomber: 1.55, exTennis: 1.05, allRounder: 1, magician: 0.95, netHunter: 0.9, lobber: 0.75, wall: 0.7, counterpuncher: 0.7,
};

const AVERAGE: Steps = { power: 1, control: 1, sweet: 1 };
/** What one step is worth in levels, for an average player on an average evening. */
const STEP_LEVELS = 0.07;
/** What a racket is worth in levels to somebody with this style, on an evening on which the steps count this much. */
export const levelsIn = (steps: Steps, style: Style, evening = AVERAGE): number =>
  STEP_LEVELS * (steps.power * evening.power * POWER_FOR[style] + steps.control * evening.control + steps.sweet * evening.sweet);
/** The same for somebody on court. */
export const levelsOf = ({ racket: r, style }: SimPlayer, conditions?: Conditions): number =>
  r ? levelsIn({ power: r.power / STEP.power, control: r.control / STEP.control, sweet: r.sweet / STEP.sweet }, style, conditions && tonight(conditions)) : 0;

/** From the box behind the bar to the top shelf. */
export type Shelf = 0 | 1 | 2 | 3;

export interface Model {
  /** A career keeps this, so never change or reuse it. */
  id: string;
  name: string;
  kind: RacketKind;
  shelf: Shelf;
  steps: Steps;
  frame: string;
  face: string;
  about: string;
  /** Cannot be bought: you get it for winning a tournament, once you are good enough for its shelf. */
  prize?: true;
}

export const LOANER = 'loaner';

export const MODELS: readonly Model[] = [
  {
    id: LOANER, name: 'Loaner', kind: 'allround', shelf: 0, steps: { power: 0, control: 0, sweet: 0 }, frame: '#10131b', face: '#ff7a4f',
    about: 'From the box behind the bar. Somebody wrote "Court 2" on it.',
  },
  {
    id: 'brick', name: 'Brick', kind: 'power', shelf: 1, steps: { power: 5, control: -1, sweet: -1 }, frame: '#23262e', face: '#c8452b',
    about: 'Heavy, honest, and not interested in your drop shot.',
  },
  {
    id: 'bread', name: 'Daily Bread', kind: 'allround', shelf: 1, steps: { power: 0, control: 0, sweet: 3 }, frame: '#5b4a36', face: '#e9c98d',
    about: 'Does nothing special, week after week.',
  },
  {
    id: 'faithful', name: 'Old Faithful', kind: 'control', shelf: 1, steps: { power: -1, control: 3, sweet: 1 }, frame: '#f3f6fb', face: '#3f7f63',
    about: 'Everybody\'s first good racket. Some never bought another one.',
  },
  {
    id: 'sledge', name: 'Sledge', kind: 'power', shelf: 2, steps: { power: 8, control: -2, sweet: -1 }, frame: '#10131b', face: '#e6f23c',
    about: 'The people on the next court always know when you have it with you.',
  },
  {
    id: 'compass', name: 'Compass', kind: 'allround', shelf: 2, steps: { power: 1, control: -1, sweet: 5 }, frame: '#0f1c3a', face: '#59e0ff',
    about: 'Hit it a little off centre and the ball still finds its way.',
  },
  {
    id: 'slow', name: 'Slow Hand', kind: 'control', shelf: 2, steps: { power: -2, control: 6, sweet: 1 }, frame: '#f3f6fb', face: '#ff9ac1',
    about: 'Nobody has ever hit anything hard with it. Nobody has had to.',
  },
  {
    id: 'spine', name: 'Ironspine', kind: 'power', shelf: 3, steps: { power: 12, control: -3, sweet: -2 }, frame: '#aeb8c7', face: '#1a1d26',
    about: 'Metal all the way up. The ball leaves as if it is late for something.',
  },
  {
    id: 'tour', name: 'Grand Tour', kind: 'allround', shelf: 3, steps: { power: 2, control: -1, sweet: 6 }, frame: '#b48a3c', face: '#f3f6fb',
    about: 'Good at everything, and quietly pleased about it.',
  },
  {
    id: 'print', name: 'Fine Print', kind: 'control', shelf: 3, steps: { power: -3, control: 9, sweet: 1 }, frame: '#10131b', face: '#7fd4c1',
    about: 'The ball lands where you said it would. Smashing is not included.',
  },
  {
    id: 'prize', name: 'Showpiece', kind: 'power', shelf: 2, steps: { power: 7, control: 3, sweet: -5 }, frame: '#e2b63f', face: '#fff3c9', prize: true,
    about: 'Too beautiful to play with, and you do it anyway. Hit it in the middle. The middle is small.',
  },
];

const BY_ID = new Map(MODELS.map((m) => [m.id, m]));
/** The loaner, for a racket that no longer exists. */
export const modelOf = (id: string): Model => BY_ID.get(id) ?? BY_ID.get(LOANER)!;

export const TRAIT_WORDS: Record<Trait, { name: string; about: string }> = {
  power: { name: 'Power', about: 'Volleys, smashes and drives go faster. Soft shots stay as they are.' },
  control: { name: 'Control', about: 'Every ball lands closer to where you aim.' },
  sweet: { name: 'Sweet spot', about: 'Late, low and stretched balls go less wrong.' },
};

/** What the workshop can do. Every job is one step. */
export const JOBS: Record<Trait, string> = { power: 'Harder foam', control: 'Rougher face', sweet: 'Softer edge' };

/** Where the small weights sit in the frame. Free, and different every match if you like. */
export const WEIGHTS = ['even', 'head', 'sides', 'grip'] as const;
export type Weight = (typeof WEIGHTS)[number];
export const WEIGHT_SPECS: Record<Weight, { name: string; steps: Steps }> = {
  even: { name: 'Even', steps: { power: 0, control: 0, sweet: 0 } },
  head: { name: 'Head', steps: { power: 2, control: -1, sweet: -1 } },
  sides: { name: 'Sides', steps: { power: -1, control: -1, sweet: 2 } },
  grip: { name: 'Grip', steps: { power: -1, control: 2, sweet: -1 } },
};

/** Colours the face can be painted in. */
export const PAINTS = ['#ff7a4f', '#e6f23c', '#59e0ff', '#ff9ac1', '#7fd4c1', '#2f6bff', '#f3f6fb', '#1a1d26'] as const;

/** Whoever has no racket of their own plays with something that fits. It is already in what they can do. */
const USUAL: Record<Style, RacketKind> = {
  bomber: 'power', netHunter: 'power', exTennis: 'power',
  allRounder: 'allround', counterpuncher: 'allround',
  wall: 'control', lobber: 'control', magician: 'control',
};

export const usualKind = (style: Style): RacketKind => USUAL[style];
export const kindOf = (p: SimPlayer): RacketKind => (p.racket ? modelOf(p.racket.id).kind : USUAL[p.style]);
