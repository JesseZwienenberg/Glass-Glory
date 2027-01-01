/** Who plays in a friendly, and how good they are. */
import { PARTNER, type Person, type Rivals } from '../data/cast.ts';
import type { MatchSetup } from '../sim/match.ts';
import type { Format } from '../sim/score.ts';
import { attributesFor, makePlayer, plainPlayer, raised } from '../sim/players.ts';
import { hashText } from '../sim/rng.ts';
import { personFrom } from '../players/known.ts';
import { playerOf, standsLeft, tieOf } from '../players/roster.ts';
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

/** The id of my own player. */
export const YOU = 'you';
/** Me: right-handed, on the left, and exactly what my traits say, without the luck of the draw. */
export function mySelf(traits: readonly Trait[], level: number): SimPlayer {
  const base = plainPlayer(YOU, level);
  const plays = { style: styleFrom(traits), traits };
  return { ...base, name: 'You', ...plays, attributes: attributesFor(level, plays, hashText(YOU)), backhandGap: 0.2 };
}

/** I have not played with anybody that often yet. */
const MINE = 0.45;
export const ourPair = (mine: readonly Trait[], tactic: Tactic, level = USUAL, changed: Changes = {}, mate: Person = PARTNER): SimPair =>
  ({ players: [mySelf(mine, level), simOf(mate, level, changed)], chemistry: MINE, tactic });

export function friendly(rivals: Rivals, mine: readonly Trait[], tactic: Tactic, seed: number, level = USUAL, changed: Changes = {}, mate: Person = PARTNER, format?: Format): MatchSetup {
  const ours: SimPair = { ...ourPair(mine, tactic, level, changed, mate), target: 0 };
  const theirs: SimPair = { players: [simOf(rivals.players[0], level, changed), simOf(rivals.players[1], level, changed)], chemistry: rivals.chemistry, tactic: 'balanced' };
  // A coin toss decides who serves first.
  return { seed, pairs: [ours, theirs], serveOrder: seed % 2 ? [2, 0, 3, 1] : [0, 2, 1, 3], ...(format && { format }) };
}

/** Four ids, `YOU` for my own player: first the pair in front, and of both pairs in the order in which they were chosen. */
export type Four = readonly [string, string, string, string];
/** Somebody for a place, or null for me. */
type Somebody = Person | null;

export interface Plan {
  mine: readonly Trait[];
  /** Of the pair in front, or of mine when I play. */
  tactic: Tactic;
  seed: number;
  level: number;
  changed?: Changes;
  format?: Format;
  /** The place in the four that I play from, or -1 when I only watch. */
  from: number;
}

/**
 * Any four against each other. Everybody stands on the side where they play, and of two for the same side whoever wants it most has it, or else the one who was chosen first is on the left. The pair that I play in comes
 * first in the match, and otherwise the one in front. `me` is the seat that I play from, and when I only watch the one of my own player: -1 when that one isn't there.
 */
export function friendlyOf(four: readonly [Somebody, Somebody, Somebody, Somebody], { mine, tactic, seed, level, changed = {}, format, from }: Plan): { setup: MatchSetup; me: number } {
  const all = four.map((who, place) => ({ who, place, player: who ? simOf(who, level, changed) : mySelf(mine, level) }));
  const pair = (at: number): { sim: SimPair; places: number[] } => {
    const [a, b] = [all[at]!, all[at + 1]!];
    // Of two for the same side my own player is always on the left.
    const mineToo = a.player.side === b.player.side && !(a.who && b.who);
    const swap = mineToo ? b.who === null : !standsLeft({ ...a.player, known: a.who?.known }, { ...b.player, known: b.who?.known });
    const [l, r] = swap ? [b, a] : [a, b];
    return { sim: { players: [l.player, r.player], chemistry: l.who && r.who ? tieOf(l.who, r.who) : MINE, tactic: 'balanced' }, places: [l.place, r.place] };
  };
  const own = from >= 0 ? from : four.indexOf(null);
  const pairs = own > 1 ? [pair(2), pair(0)] as const : [pair(0), pair(2)] as const;
  return {
    setup: { seed, pairs: [{ ...pairs[0].sim, tactic, target: 0 }, pairs[1].sim], serveOrder: seed % 2 ? [2, 0, 3, 1] : [0, 2, 1, 3], ...(format && { format }) },
    me: [...pairs[0].places, ...pairs[1].places].indexOf(own),
  };
}
