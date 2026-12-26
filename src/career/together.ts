/** What the matches you played with somebody have made of the two of you, wherever they play. */
import { chemistryOf, grownChemistry, pairKey } from '../team/squad.ts';
import type { Member, Squad } from '../team/types.ts';
import { ME, type Career } from './types.ts';

/** Matches together, as far as the career remembers. */
export const together = (c: Career, id: string): { n: number; w: number } => {
  const all = c.matches.filter((m) => m.partner.id === id);
  return { n: all.length, w: all.filter((m) => m.won).length };
};

/** Chemistry of two people that starts at `from` after this many more matches together. */
export const grown = (me: Member, mate: Member, from: number, matches: number): number => {
  const key = pairKey(ME, mate.player.id);
  return matches === 0 ? from : grownChemistry({ id: '', name: '', members: [me, mate], chemistry: { [key]: from } }, ME, mate.player.id, matches);
};

/** The squad after somebody joined, you or they: nobody is a stranger to a partner they had before. */
export function reunited(c: Career, squad: Squad): Squad {
  const me = squad.members.find((m) => m.player.id === ME)!;
  const chemistry = { ...squad.chemistry };
  for (const m of squad.members) {
    const { id } = m.player;
    const { n } = together(c, id);
    if (id !== ME && n > 0) chemistry[pairKey(ME, id)] = Math.max(chemistryOf(squad, ME, id), grown(me, m, 0, n));
  }
  return { ...squad, chemistry };
}
