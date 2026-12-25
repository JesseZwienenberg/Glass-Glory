/** Why each instruction could make sense right now. Always a fact from this match, never advice. */
import type { Names } from './stories.ts';

export const SHOUT_REASONS = {
  lobFirst: (n: number): string => `They hit ${n} winners from the net.`,
  lobFirstWorks: (n: number): string => `Lobs over their heads won us ${n} points.`,
  targetOne: (n: number, names: Names, seat: number): string => `${names[seat]!} has made ${n} mistakes so far.`,
  playMiddle: (n: number): string => (n === 1 ? 'They left a ball to each other once already.' : `They left ${n} balls to each other.`),
  slowDown: (n: number): string => `Our pair has made ${n} mistakes so far.`,
  netEarly: (n: number): string => `We won ${n} points with a shot from the net.`,
  protectPartner: (n: number, names: Names, seat: number): string => `${n} of our lost points ended with ${names[seat]!}.`,
  balanced: (): string => 'Drop the plan and just play.',
} as const;

export const KEEP_GOING = { shout: 'Keep going!', reason: 'No change. They know what they are doing.' } as const;

export const MOMENT_LINES = {
  slipping: 'It is slipping away. They look over at you.',
  set: 'Between the sets. You have ten seconds.',
  closing: 'Super tiebreak. One thing you can still say.',
} as const;
