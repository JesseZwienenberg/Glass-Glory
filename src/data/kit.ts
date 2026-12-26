/** What a player takes on court besides themselves: a racket and signatures. */
import type { Conditions } from '../sim/physics.ts';
import type { Racket, Signature, SimPlayer } from '../sim/types.ts';
import { levelsOf } from './rackets.ts';
import { signaturesWorth } from './signatures.ts';

export interface Kit {
  racket?: Racket | undefined;
  signatures?: readonly Signature[] | undefined;
}

export const kitOf = ({ racket, signatures }: SimPlayer): Kit => ({ racket, signatures });

/** The same player with other things, or with nothing. */
export function withKit(p: SimPlayer, { racket, signatures }: Kit = {}): SimPlayer {
  const { racket: _, signatures: __, ...plain } = p;
  return { ...plain, ...(racket ? { racket } : {}), ...(signatures ? { signatures } : {}) };
}

/** What it is worth in levels on this evening. */
export const kitLevels = (p: SimPlayer, conditions?: Conditions): number => levelsOf(p, conditions) + signaturesWorth(p, conditions);
