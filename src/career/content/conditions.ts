import type { Season } from '../types.ts';

/** The weather per season, outdoors in the evening. */
export const WEATHER: Record<Season, { temperature: readonly [mean: number, spread: number]; damp: number; wind: number }> = {
  winter: { temperature: [5, 3.5], damp: 0.45, wind: 1.1 },
  spring: { temperature: [13, 4], damp: 0.2, wind: 1.2 },
  summer: { temperature: [25, 4.5], damp: 0.05, wind: 0.7 },
  autumn: { temperature: [11, 4], damp: 0.45, wind: 1.3 },
};

/** Halls are heated by people who pay the bill. */
export const HALL: Record<Season, number> = { winter: 13, spring: 17, summer: 25, autumn: 16 };

/** What a condition does, said the way it is on court. Each one follows from the engine's physics. */
export const CONDITION_NOTES = {
  wind: 'Lobs drift. The higher, the further.',
  cold: 'Cold balls stay low, and hardly any smash leaves the court.',
  hot: 'The ball flies and jumps. Smashes come up high, and legs get heavy.',
  damp: 'Wet glass and turf: the ball skids and stays low.',
  fastTurf: 'Fast turf: the ball shoots through after the bounce.',
  slowTurf: 'Slow, sandy turf: the ball sits up and gives you time.',
  oldBalls: 'Old balls, little bounce. Hard to finish a point.',
  newBalls: 'A new can. Lively balls that reward a good smash.',
  normal: 'Nothing special. No excuses either.',
} as const;
export type ConditionNote = keyof typeof CONDITION_NOTES;
