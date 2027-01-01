import type { Quality } from './qualities.ts';
import type { Trait } from './traits.ts';

/** The twelve attributes, 0 to 100. */
export const ATTRIBUTES = [
  'speed',
  'anticipation',
  'stamina',
  'composure',
  'net',
  'lob',
  'glass',
  'ground',
  'overhead',
  'smash',
  'serve',
  'touch',
] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export type Attributes = Record<Attribute, number>;

export const SHOTS = [
  'serve',
  'return',
  'ground',
  'chiquita',
  'lob',
  'bajada',
  'boast',
  'volley',
  'block',
  'bandeja',
  'vibora',
  'smash',
  'kick',
  'drop',
  'rulo',
  'tweener',
  'sidewall',
  'tapout',
  'touch',
  'hook',
  'front',
] as const;
export type Shot = (typeof SHOTS)[number];

export const RISKS = ['safe', 'normal', 'bold'] as const;
export type Risk = (typeof RISKS)[number];

/** The side of the court a player prefers, seen from behind their own baseline. */
export type Side = 'left' | 'right';

export const STYLES = ['wall', 'netHunter', 'lobber', 'bomber', 'exTennis', 'counterpuncher', 'magician', 'allRounder'] as const;
export type Style = (typeof STYLES)[number];

export const TACTICS = ['balanced', 'netEarly', 'lobFirst', 'targetOne', 'playMiddle', 'slowDown', 'protectPartner'] as const;
export type Tactic = (typeof TACTICS)[number];

/**
 * What a racket does compared with an ordinary club racket, on an average evening (`racketOn` in
 * `racket.ts`). Every number is a share: 0.1 is ten per cent more or less, 0 changes nothing.
 */
export interface Racket {
  /** Which one it is, for whoever draws it or lets it be heard. The engine does not look at it. */
  id: string;
  /** Extra pace: all of it in a volley, most of it in a smash, nothing in a soft shot. */
  power: number;
  /** Spread taken away from every shot. Negative is a racket that sprays. */
  control: number;
  /** Trouble taken away from late, low and hard balls: the size of the sweet spot. */
  sweet: number;
}

/** What a signature does to one shot, as factors: 1.1 is ten per cent more, 1 changes nothing. */
export interface Twist {
  spread?: number;
  pace?: number;
  /** All spin, forward, backward and sideways. */
  spin?: number;
  /** How long opponents need to read it. */
  read?: number;
  /** How long the stroke keeps the player busy. */
  recovery?: number;
  /** Misses tend to be too low: how much, in standard deviations of the usual error. */
  dip?: number;
  /** How much harder it is to control for whoever gets it: 0.3 is a 30% wider spread of what comes back. Added, and nothing for anybody else. Counts since `Rules.Planted`. */
  heavy?: number;
}

/** Kinds of balls that a signature can make easier or harder. */
export type BallMoment =
  /** Deep in the court, and taken before it gets to the glass. */
  | 'beforeGlass'
  | 'offGlass'
  /** After two walls or more. */
  | 'twoWalls'
  /** What a hard ball adds, for a volley. */
  | 'fast'
  /** What a lack of time adds. */
  | 'hurried'
  /** A volley with all the time in the world. */
  | 'easy';

/**
 * A signature: something that is typical of one player, with an upside and a price. All of it is
 * data, so the engine knows nothing about any particular one (`src/data/signatures.ts` does).
 * Factors change nothing when they are 1 or missing.
 */
export interface Signature {
  /** Which one it is, for whoever shows it. The engine does not look at it. */
  id: string;
  shots?: Partial<Record<Shot, Twist>>;
  /** The same for every shot. */
  spread?: number;
  read?: number;
  recovery?: number;
  /** Height of lobs. */
  loft?: number;
  /** Drop shots from up to this far from the net, in metres, instead of only from close by. */
  dropFrom?: number;
  /** What each kind of ball adds to the trouble. */
  ball?: Partial<Record<BallMoment, number>>;
  /** Volleys from right at the net. */
  net?: { pace?: number; spread?: number };
  /** `reach` is in metres, `tired` is how much tired legs matter, `retreat` how much slower running back is. */
  legs?: { reaction?: number; speed?: number; reach?: number; retreat?: number; tired?: number };
  /** What a ball on the other side than expected adds to the reaction time. */
  guess?: number;
  /** Spread in the first strokes of a rally, and in a long one. */
  rally?: { early?: number; late?: number };
  /** Spread when nothing is at stake, and when everything is. */
  nerves?: { quiet?: number; big?: number };
  /** Spread to the side of the last ball in this rally, and to another side. */
  groove?: { same?: number; other?: number };
  /** How strongly opponents go by where this player usually aims. */
  habits?: number;
  /** Calls the ball, 0 to 1: less doubt with the partner (none at 1), and more of the middle is theirs. */
  voice?: number;
  /** Plays with anybody as with an old friend: the pair's chemistry is at least this, 0 to 1. */
  bond?: number;
  /** For a hand that gets steadier the worse the evening is. */
  weather?: number;
  /**
   * `noise` is how much the AI misjudges, and `blur` how smeared the open floor looks to somebody who
   * chooses themselves. `scout` is how well opponents are known from the start, 0 to 1. With `path`
   * the ball's whole way is on screen, also after the glass.
   */
  eye?: { noise?: number; blur?: number; scout?: number; path?: true };
}

/** A player as the engine sees them. */
export interface SimPlayer {
  id: string;
  name: string;
  rating: number;
  /** True strength on the rating scale, for somebody whose rating lags behind. Nobody else sees it. */
  level?: number;
  /** How good they turn out to be, when `level` says something else: for guesses before a match. The engine doesn't look at it. */
  strength?: number;
  attributes: Attributes;
  style: Style;
  side: Side;
  leftHanded: boolean;
  /** Plays the backhand with both hands on the racket. Only how it looks: the ball does the same. */
  twoHanded?: boolean;
  /**
   * Where their partner stands when they serve. Without it always on their own side, so when the server has to serve from there as well they both start on one half (the Australian formation).
   * 'normal': on the other half than the server, see `Rally.setUp`.
   */
  formation?: 'normal';
  /** Extra spread on the backhand: 0.05 is no problem at all, 0.5 is an open secret. */
  backhandGap: number;
  /** What they are better and worse at than their attributes say, see `qualities.ts`. When it is missing it follows from who they are. */
  qualities?: Partial<Record<Quality, number>>;
  /** An ordinary club racket when it is missing. */
  racket?: Racket;
  signatures?: readonly Signature[];
  /** What they are known for, and how they play because of it: see `traits.ts`. Somebody without is from before there were any, and plays by their style. */
  traits?: readonly Trait[];
}

/** What says how somebody plays. */
export type Plays = Pick<SimPlayer, 'style' | 'traits'>;

/** Two players on court together. The first plays on the left, the second on the right. */
export interface SimPair {
  players: [SimPlayer, SimPlayer];
  /** 0 is a first meeting, 1 is years together. */
  chemistry: number;
  tactic: Tactic;
  /** For 'targetOne': which opponent, 0 (their left) or 1 (their right). */
  target?: 0 | 1;
}
