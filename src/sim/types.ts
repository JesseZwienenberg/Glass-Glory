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

/** A player as the engine sees them. */
export interface SimPlayer {
  id: string;
  name: string;
  rating: number;
  /** True strength on the rating scale, for somebody whose rating lags behind. Nobody else sees it. */
  level?: number;
  attributes: Attributes;
  style: Style;
  side: Side;
  leftHanded: boolean;
  /** Extra spread on the backhand: 0.05 is no problem at all, 0.5 is an open secret. */
  backhandGap: number;
}

/** Two players on court together. The first plays on the left, the second on the right. */
export interface SimPair {
  players: [SimPlayer, SimPlayer];
  /** 0 is a first meeting, 1 is years together. */
  chemistry: number;
  tactic: Tactic;
  /** For 'targetOne': which opponent, 0 (their left) or 1 (their right). */
  target?: 0 | 1;
}
