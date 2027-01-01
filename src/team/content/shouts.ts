/** Why each instruction could make sense right now. Always a fact from this match, never advice. */
import type { Names } from './stories.ts';

export const SHOUT_REASONS = {
  lobFirst: (n: number, m: number): string => `They hit ${n} winners from the net, we hit ${m}.`,
  lobFirstWorks: (n: number, m: number): string => `Lobs over the net players: ${n} points for us, ${m} for them.`,
  targetOne: (n: number, m: number, names: Names, seat: number): string => `${names[seat]!} has made ${n} mistakes, ${names[seat ^ 1]!} ${m}.`,
  playMiddle: (n: number): string => (n === 1 ? 'They left a ball to each other once already.' : `They left ${n} balls to each other.`),
  slowDown: (n: number, m: number): string => `Our pair has made ${n} mistakes, theirs ${m}.`,
  netEarly: (n: number, m: number): string => `${n} of our winners came from the net, ${m} from the back.`,
  protectPartner: (n: number, m: number, names: Names, seat: number): string => `${n} of our lost points ended with ${names[seat]!}, ${m} with ${names[seat ^ 1]!}.`,
  balanced: (n: number, m: number): string => `${n} points for us, ${m} for them so far. Maybe it is the plan.`,
} as const;

export const KEEP_GOING = { shout: 'Keep going!', reason: 'No change. They know what they are doing.' } as const;

export const MOMENT_LINES = {
  slipping: 'It is slipping away. They look over at you.',
  set: 'Between the sets. You have ten seconds.',
  closing: 'Super tiebreak. One thing you can still say.',
  third: 'One set all. The third set decides it, and they look at you.',
} as const;
