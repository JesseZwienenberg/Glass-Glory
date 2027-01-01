/** Who plays in a friendly, and how good they are. */
import { PARTNER, type Person, type Rivals } from '../data/cast.ts';
import type { MatchSetup } from '../sim/match.ts';
import type { Format } from '../sim/score.ts';
import { attributesFor, makePlayer, plainPlayer, raised } from '../sim/players.ts';
import { hashText } from '../sim/rng.ts';
import { personFrom } from '../players/known.ts';
import { playerOf } from '../players/roster.ts';
import { styleFrom, type Trait } from '../sim/traits.ts';
import type { SimPair, SimPlayer, Tactic } from '../sim/types.ts';

/** The level of a friendly when nothing was chosen. */
export const USUAL = 7.6;

/** What can be chosen, and what is new to see there. The numbers come from `docs/ENGINE.md`, "What a level does" and "A smash that nobody gets to". */
export const FRIENDLY_LEVELS: readonly { level: number; line: string }[] = [
  { level: 9, line: 'Everybody has just started. Getting the ball back is a point.' },
  { level: 8, line: 'Slow balls, big circles, and a glass that wins points.' },
  { level: USUAL, line: 'The usual friendly.' },
  { level: 7, line: 'A little more control. No smash leaves the court yet.' },
  { level: 6, line: 'Once in a while a kick smash leaves over the side.' },
  { level: 5, line: 'Close to the net a kick smash can leave over the side.' },
  { level: 4, line: 'Spin starts to work: kicks over the side, rulos that the fence turns.' },
  { level: 3, line: 'Smashes near 100 km/h, and few misses off the glass.' },
  { level: 2, line: 'Rulos that jump off the fence, and defenders who get there.' },
  { level: 1, line: 'The top of the ladder. Small circles for everybody.' },
  { level: 0, line: 'As good as it gets: smashes up to 140 km/h, tiny circles.' },
];

/** What people are known for in this friendly, by id, for whoever is not left as they are. */
export type Changes = Readonly<Record<string, readonly Trait[]>>;
/** What I am known for when nothing was chosen. */
export const MY_USUAL: readonly Trait[] = ['counterpuncher'];

/** The levels of `Person.form`. */
const FORM_AT = [0, 2, 5, 8] as const;
function formAt(form: NonNullable<Person['form']>, level: number): number {
  const found = FORM_AT.findIndex((l) => l >= level);
  // Below the last one it goes on in the same way.
  const up = found < 0 ? FORM_AT.length - 1 : Math.max(1, found);
  const [low, high] = [FORM_AT[up - 1]!, FORM_AT[up]!];
  return form[up - 1]! + ((form[up]! - form[up - 1]!) * (level - low)) / (high - low);
}

/** The regulars play at the level that was chosen, so whichever of them is on the other side: it is an even match. Somebody from a group is as good as they are. */
export function simOf(p: Person, level: number, changed: Changes = {}): SimPlayer {
  const traits = changed[p.id];
  if (p.known) return traits ? personFrom({ ...p.known, traits, stats: {} }) : playerOf(p.known);
  if (traits) return makePlayer({ id: p.id, name: p.name, rating: level, side: p.side, style: styleFrom(traits), traits });
  const made = makePlayer({ id: p.id, name: p.name, rating: level, side: p.side, style: p.style, traits: p.traits });
  return p.form ? { ...made, attributes: raised(made.attributes, formAt(p.form, level)) } : made;
}

/** Me: right-handed, on the left, and exactly what my traits say, without the luck of the draw. */
export function mySelf(traits: readonly Trait[], level: number): SimPlayer {
  const base = plainPlayer('you', level);
  const plays = { style: styleFrom(traits), traits };
  return { ...base, name: 'You', ...plays, attributes: attributesFor(level, plays, hashText('you')), backhandGap: 0.2 };
}

export const ourPair = (mine: readonly Trait[], tactic: Tactic, level = USUAL, changed: Changes = {}, mate: Person = PARTNER): SimPair =>
  ({ players: [mySelf(mine, level), simOf(mate, level, changed)], chemistry: 0.45, tactic });

export function friendly(rivals: Rivals, mine: readonly Trait[], tactic: Tactic, seed: number, level = USUAL, changed: Changes = {}, mate: Person = PARTNER, format?: Format): MatchSetup {
  const ours: SimPair = { ...ourPair(mine, tactic, level, changed, mate), target: 0 };
  const theirs: SimPair = { players: [simOf(rivals.players[0], level, changed), simOf(rivals.players[1], level, changed)], chemistry: rivals.chemistry, tactic: 'balanced' };
  // A coin toss decides who serves first.
  return { seed, pairs: [ours, theirs], serveOrder: seed % 2 ? [2, 0, 3, 1] : [0, 2, 1, 3], ...(format && { format }) };
}
