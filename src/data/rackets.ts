/** Kinds of racket. For now only the sound follows from them. */
import type { Style } from '../sim/types.ts';

export const RACKET_KINDS = ['power', 'allround', 'control'] as const;
export type RacketKind = (typeof RACKET_KINDS)[number];

/** What somebody plays with as long as rackets cannot be chosen. */
export const RACKET_OF: Record<Style, RacketKind> = {
  bomber: 'power', netHunter: 'power', exTennis: 'power',
  allRounder: 'allround', counterpuncher: 'allround',
  wall: 'control', lobber: 'control', magician: 'control',
};
