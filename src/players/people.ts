/** Turns the listings of a source into players, and fills up with invented ones. Pure. */
import { withSquad } from '../career/clubs.ts';
import type { Career } from '../career/types.ts';
import { attributesFor, makePlayer } from '../sim/players.ts';
import { hashText } from '../sim/rng.ts';
import { styleFrom, type Trait } from '../sim/traits.ts';
import type { Attributes, Side, SimPlayer, Style } from '../sim/types.ts';
import type { Newcomer } from '../team/recruit.ts';
import { withStats, type StatsByHand } from './byHand.ts';
import { personFrom } from './known.ts';
import { InventedPlayerSource, type Listing, type PlayerSource } from './source.ts';

/** What I have decided about somebody by hand. The rest follows from their id and rating. */
export interface ByHand {
  name?: string;
  side?: Side;
  style?: Style;
  leftHanded?: boolean;
  /** What they are known for. Without it that is drawn like everything else. */
  traits?: readonly Trait[];
  /** Any of the stats, from 0 to 100, as on the screens. The rest is drawn, and moves a little so that the rating stays honest. */
  stats?: StatsByHand;
  /** The numbers behind them, for whoever wants exactly those. */
  attributes?: Partial<Attributes>;
}

/** By player id. */
export type Handbook = Readonly<Record<string, ByHand>>;

const invented = new InventedPlayerSource();
/** So many people of a source may not fit a place before somebody is invented for it. */
const TRIES = 40;

/** The player with some things changed by hand. */
export function retouched(p: SimPlayer, hand: ByHand): SimPlayer {
  const { attributes, stats, traits, ...rest } = hand;
  // Other traits come with other stats, at the same level.
  const base = traits ? { ...p, traits, attributes: attributesFor(p.rating, { style: hand.style ?? styleFrom(traits), traits }, hashText(p.id)), style: hand.style ?? styleFrom(traits) } : p;
  const next: SimPlayer = withStats({ ...base, ...rest, attributes: { ...base.attributes } }, stats ?? {});
  for (const [k, v] of Object.entries(attributes ?? {})) next.attributes[k as keyof Attributes] = Math.max(1, Math.min(99, v));
  return next;
}

/** The same listing always becomes the same player. A style chosen by hand also shapes the attributes. */
export function playerFrom(who: Listing, hand: ByHand = {}, style?: Style): SimPlayer {
  if (who.known) return retouched(personFrom(who.known), hand);
  const wanted = hand.style ?? style;
  const side = hand.side ?? who.side;
  return retouched(makePlayer({ id: who.id, name: who.name, rating: who.rating, ...(side ? { side } : {}), ...(wanted ? { style: wanted } : {}) }), hand);
}

/**
 * A source as the career wants it. Nobody comes twice, and `taken` holds the ids of those who are
 * already around. Make a new one for every step of the career: it remembers whom it sent.
 */
export function newcomers(source: PlayerSource, taken: Iterable<string> = [], hands: Handbook = {}): Newcomer {
  const gone = new Set(taken);
  return ({ style, ...place }) => {
    // People who do not suit this place stay available for the next one.
    const seen = new Set(gone);
    for (let i = 0; i < TRIES; i++) {
      const who = source.find(place, seen);
      if (!who) break;
      const own = who.id === place.id;
      // Somebody made up for this place can have any style. Others play the way they play.
      const p = playerFrom(who, hands[who.id], own ? style : undefined);
      if (own || ((!style || p.style === style) && (!place.side || p.side === place.side))) {
        gone.add(p.id);
        return p;
      }
      seen.add(who.id);
    }
    return playerFrom(invented.find(place), hands[place.id], style);
  };
}

/** Ids of everybody in a career, those who are only thinking about joining included. */
export function idsIn(c: Career): Set<string> {
  const clubs = [...Object.values(c.clubs), ...(c.break?.offers ?? []).map((o) => o.club)];
  const members = [...clubs.flatMap((x) => x.squad.members), ...(c.break?.candidates ?? []).map((x) => x.member)];
  return new Set(members.map((m) => m.player.id));
}

/** Pass this as the last argument of the functions in `src/career` that need new people. */
export const peopleFor = (c: Career, source: PlayerSource = invented, hands: Handbook = {}): Newcomer => newcomers(source, idsIn(c), hands);

/** Changes somebody who already plays somewhere in the career, wherever that is. */
export function retouch(c: Career, id: string, hand: ByHand): Career {
  let next = c;
  for (const { squad } of Object.values(c.clubs)) {
    if (!squad.members.some((m) => m.player.id === id)) continue;
    next = withSquad(next, { ...squad, members: squad.members.map((m) => (m.player.id === id ? { ...m, player: retouched(m.player, hand) } : m)) });
  }
  return next;
}
