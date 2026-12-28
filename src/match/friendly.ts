/** Who plays in a friendly, and how good they are. */
import { PARTNER, type Person, type Rivals } from '../data/cast.ts';
import { LEVELS } from '../sim/levels.ts';
import type { MatchSetup } from '../sim/match.ts';
import { attributesFor, makePlayer, plainPlayer, raised } from '../sim/players.ts';
import { hashText } from '../sim/rng.ts';
import type { SimPair, SimPlayer, Style, Tactic } from '../sim/types.ts';

/** What I am in a friendly when nothing was chosen. The ratings in `cast.ts` go with this one. */
export const USUAL = 7.6;

/** What can be chosen, and what is new to see there. The numbers come from `docs/ENGINE.md`, "What a level does" and "A smash that nobody gets to". */
export const FRIENDLY_LEVELS: readonly { level: number; line: string }[] = [
  { level: 8, line: 'Slow balls, big circles, and a glass that wins points.' },
  { level: USUAL, line: 'The usual friendly.' },
  { level: 7, line: 'A little more control. No smash leaves the court yet.' },
  { level: 6, line: 'Once in a while a kick smash leaves over the side.' },
  { level: 5, line: 'Close to the net a kick smash can leave over the side.' },
  { level: 4, line: 'Spin starts to work: kicks over the side, a rulo that drops.' },
  { level: 3, line: 'Smashes near 100 km/h, and few misses off the glass.' },
  { level: 2, line: 'Rulos that drop from the fence, and defenders who get there.' },
  { level: 1, line: 'The top of the ladder. Small circles for everybody.' },
  { level: 0, line: 'As good as it gets: smashes up to 140 km/h, tiny circles.' },
];

/** Everybody goes up or down together, so easy rivals stay easy and hard ones stay hard. Nobody is better than the best there is. */
const at = (rating: number, level: number): number =>
  Math.max(LEVELS.best, Math.min(LEVELS.worst, Math.round((rating + level - USUAL) * 10) / 10));

function simOf(p: Person, level: number): SimPlayer {
  const made = makePlayer({ id: p.id, name: p.name, rating: at(p.rating, level), side: p.side, style: p.style });
  return { ...made, attributes: raised(made.attributes, p.form ?? 0) };
}

/** Me: right-handed, on the left, and exactly what my style says, without the luck of the draw. */
function mySelf(style: Style, level: number): SimPlayer {
  const base = plainPlayer('you', level);
  return { ...base, name: 'You', style, attributes: attributesFor(level, style, hashText('you')), backhandGap: 0.2 };
}

export const ourPair = (style: Style, tactic: Tactic, level = USUAL): SimPair =>
  ({ players: [mySelf(style, level), simOf(PARTNER, level)], chemistry: 0.45, tactic });

export function friendly(rivals: Rivals, style: Style, tactic: Tactic, seed: number, level = USUAL): MatchSetup {
  const ours: SimPair = { ...ourPair(style, tactic, level), target: 0 };
  const theirs: SimPair = { players: [simOf(rivals.players[0], level), simOf(rivals.players[1], level)], chemistry: rivals.chemistry, tactic: 'balanced' };
  // A coin toss decides who serves first.
  return { seed, pairs: [ours, theirs], serveOrder: seed % 2 ? [2, 0, 3, 1] : [0, 2, 1, 3] };
}
