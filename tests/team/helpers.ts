import { NORMAL_CONDITIONS } from '../../src/sim/physics.ts';
import { makePlayer } from '../../src/sim/players.ts';
import { createMatchDay } from '../../src/team/day.ts';
import { newSquad } from '../../src/team/squad.ts';
import type { Knowledge, MatchDay, Squad } from '../../src/team/types.ts';

/** An invented squad with ratings around `level`. Ids are the squad's id plus a number. */
export const squad = (id: string, size = 8, level = 6): Squad =>
  newSquad(id, id, Array.from({ length: size }, (_, i) => makePlayer({ id: `${id}${i}`, name: `${id}-${i}`, rating: level - 0.6 + 0.2 * i })));

/** A match day of squad a against squad b, with a2 as my own player. */
export const dayOf = (seed = 1, size = 8, knowledge: Knowledge = {}): MatchDay =>
  createMatchDay({ seed, me: 'a2', us: squad('a', size), them: squad('b'), conditions: NORMAL_CONDITIONS, knowledge });
