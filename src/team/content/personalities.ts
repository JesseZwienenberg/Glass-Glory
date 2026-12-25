import type { Personality } from '../types.ts';

/** How a character reacts. Everything is relative to 1, the average club player. */
export interface PersonalitySpec {
  label: string;
  /** One line for the squad screen. */
  about: string;
  /** How much a match day on the bench hurts. */
  bench: number;
  /** How much winning and losing colours the mood. */
  result: number;
  /** How hard a refused or granted request lands. */
  asks: number;
  /** How quickly chemistry grows with this person. */
  bond: number;
  /** Mood change when somebody shouts from the bench. */
  shout: number;
  /** Mood change for playing match 1. */
  top: number;
  /** How easily another club gets them to leave. */
  leaves: number;
}

export const PERSONALITY_SPECS: Record<Personality, PersonalitySpec> = {
  calm: { label: 'Calm', about: 'Has never raised a voice or a heart rate.', bench: 0.7, result: 0.6, asks: 0.7, bond: 1.05, shout: 0, top: 0, leaves: 0.8 },
  fiery: { label: 'Fiery', about: 'Celebrates a good warm-up. Mourns a bad one.', bench: 1.4, result: 1.6, asks: 1.3, bond: 0.9, shout: -0.06, top: 0.03, leaves: 1.2 },
  joker: { label: 'Joker', about: 'Keeps the score in the bar, not on court.', bench: 0.7, result: 0.7, asks: 0.8, bond: 1.25, shout: 0.02, top: 0, leaves: 0.8 },
  proud: { label: 'Proud', about: 'Would like it noted that they once beat a level 3.', bench: 1.6, result: 1, asks: 1.4, bond: 0.8, shout: -0.08, top: 0.08, leaves: 1.3 },
  grafter: { label: 'Grafter', about: 'First to arrive, last to stop sweeping the court.', bench: 0.9, result: 1, asks: 0.8, bond: 1.1, shout: 0.03, top: 0, leaves: 0.7 },
  loyal: { label: 'Loyal', about: 'Still has the team shirt from 2009. Still wears it.', bench: 0.8, result: 0.9, asks: 1.1, bond: 1.2, shout: 0.02, top: 0, leaves: 0.3 },
  worrier: { label: 'Worrier', about: 'Checks the weather for indoor matches.', bench: 0.6, result: 1.2, asks: 1, bond: 1, shout: -0.02, top: -0.07, leaves: 0.8 },
  ambitious: { label: 'Ambitious', about: 'Knows everybody’s rating to two decimals.', bench: 1.4, result: 1.2, asks: 1.2, bond: 0.95, shout: 0, top: 0.06, leaves: 1.7 },
};
