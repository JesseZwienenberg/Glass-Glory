/** Everybody of the groups that are on, and who of them suits a place. Pure. */
import { PARTNER, RIVALS, type Person, type Rivals } from '../data/cast.ts';
import { hash, hashText } from '../sim/rng.ts';
import type { SimPlayer } from '../sim/types.ts';
import { calledOf, strengthIn, nameIn, personFrom, type Known, type Mate } from './known.ts';
import type { Listing, PlayerSource, Vacancy } from './source.ts';

const made = new WeakMap<Known, SimPlayer>();
/** Somebody as a player, made once. Never change it. */
export function playerOf(k: Known): SimPlayer {
  let p = made.get(k);
  if (!p) made.set(k, (p = personFrom(k)));
  return p;
}

/** Somebody gets a place in a career when they are this near to the level it asks for: the strength of the league is built from it. */
const NEAR = 0.3;
/** And who of them gets it is chance more than anything else, so that every career has other people. */
const CHANCE = 0.4;
/** This far from the level of a friendly somebody still belongs there. */
export const AROUND = 0.5;

export class Roster implements PlayerSource {
  /** The strongest first. */
  readonly people: readonly Known[];
  private readonly byId: ReadonlyMap<string, Known>;

  constructor(people: readonly Known[]) {
    this.people = [...people].sort((a, b) => strengthIn(a) - strengthIn(b));
    this.byId = new Map(this.people.map((k) => [k.id, k]));
  }

  get(id: string): Known | undefined {
    return this.byId.get(id);
  }

  find(place: Vacancy, taken: ReadonlySet<string>): Listing | null {
    const { people } = this;
    // The list can be long, and a career asks often.
    let from = 0;
    for (let to = people.length; from < to;) {
      const mid = (from + to) >> 1;
      if (strengthIn(people[mid]!) < place.rating - NEAR) from = mid + 1;
      else to = mid;
    }
    let best: Known | null = null;
    let least = Infinity;
    for (let i = from; i < people.length && strengthIn(people[i]!) <= place.rating + NEAR; i++) {
      const k = people[i]!;
      if (taken.has(k.id) || (place.side && k.side && k.side !== place.side)) continue;
      const off = Math.abs(strengthIn(k) - place.rating) + (CHANCE * (hash(hashText(place.id), hashText(k.id), 61) >>> 0)) / 2 ** 32;
      if (off < least) [best, least] = [k, off];
    }
    return best && { id: best.id, name: nameIn(best), rating: best.rating, known: best, ...(best.side ? { side: best.side } : {}), ...(best.club ? { club: best.club } : {}) };
  }

  /** Who somebody plays with, the most matches first. What one of the two has said counts for both, and somebody who is said to be a partner comes after whoever has been counted. */
  matesOf(id: string): readonly Mate[] {
    this.mates ??= this.pairUp();
    return this.mates.get(id) ?? [];
  }
  private mates: ReadonlyMap<string, readonly Mate[]> | undefined;

  private pairUp(): ReadonlyMap<string, readonly Mate[]> {
    const all = new Map<string, Map<string, number>>();
    const add = (a: string, b: string, times: number): void => {
      if (a === b || !this.byId.has(a) || !this.byId.has(b)) return;
      for (const [x, y] of [[a, b], [b, a]] as const) {
        const of = all.get(x) ?? new Map<string, number>();
        all.set(x, of.set(y, Math.max(times, of.get(y) ?? 0)));
      }
    };
    for (const k of this.people) {
      if (k.partner) add(k.id, k.partner, 0);
      for (const m of k.mates ?? []) add(k.id, m.id, m.times);
    }
    // Of two who have played as often, the one they call their partner comes first.
    return new Map([...all].map(([id, of]) => {
      const partner = this.byId.get(id)?.partner;
      return [id, [...of].map(([mate, times]) => ({ id: mate, times })).sort((a, b) => b.times - a.times || Number(b.id === partner) - Number(a.id === partner))];
    }));
  }

  /** Who you would meet at this level, the best fit first. What counts is the level that everybody sees. */
  around(level: number, within = AROUND): Known[] {
    return this.people.filter((k) => Math.abs(k.rating - level) <= within + 1e-9).sort((a, b) => Math.abs(a.rating - level) - Math.abs(b.rating - level));
  }
}

/** The people of a friendly from before there were groups. They play at any level. */
const REGULARS: ReadonlyMap<string, Person> = new Map([PARTNER, ...RIVALS.flatMap((r) => r.players)].map((p) => [p.id, p]));
export const isRegular = (id: string): boolean => REGULARS.has(id);

/** Somebody of a group, or one of the regulars, as a friendly wants them. `whole`: with their full name. */
export function personOf(id: string, all: Roster, whole = false): Person | null {
  const regular = REGULARS.get(id);
  if (regular) return regular;
  const known = all.get(id);
  if (!known) return null;
  const { side, style, traits = [] } = playerOf(known);
  return { id, name: calledOf(known, whole) ?? known.first, side, style, traits, known };
}

/** People who play together for years, and people who have only just met. */
const TOGETHER = 0.9;
const STRANGERS = 0.5;

/** How well two people know each other's game. Somebody from a group and one of the regulars have only just met. */
export const tieOf = (a: Person, b: Person): number => {
  const regulars = RIVALS.find((r) => r.players.some((p) => p.id === a.id) && r.players.some((p) => p.id === b.id));
  if (regulars) return regulars.chemistry;
  const [x, y] = [a.known, b.known];
  return x?.partner === b.id || y?.partner === a.id || x?.mates?.[0]?.id === b.id || y?.mates?.[0]?.id === a.id ? TOGETHER : STRANGERS;
};

const rankWords = (a: number, b: number): string => (a === b ? `Number ${a} of the world.` : `Numbers ${Math.min(a, b)} and ${Math.max(a, b)} of the world.`);

/** "a 5.2", and "an 8.9". */
const aRating = (rating: number): string => `${rating >= 7.95 && rating < 8.95 ? 'an' : 'a'} ${rating.toFixed(1)}`;

function lineOf(a: Person, b: Person): string {
  const [x, y] = [a.known, b.known];
  const own = [x?.line, y?.line].filter(Boolean);
  if (own.length) return own.join(' ');
  if (x?.rank && y?.rank) return rankWords(x.rank, y.rank);
  const said = [a, b].flatMap((p) => (p.known ? [[p.name, aRating(p.known.rating)] as const] : []));
  return said.length ? `${said.map(([name, is], i) => `${name} ${i ? '' : 'is '}${is}`).join(', ')}.` : '';
}

/** The name of a pair, on the match sheet and in what it remembers. */
export const pairId = (a: string, b: string): string => RIVALS.find((r) => r.players[0].id === a && r.players[1].id === b)?.id ?? `${a}+${b}`;

/** Two people as opponents, the left one first, or null when one of them isn't there any more. */
export function pairOf(id: string, all: Roster, whole = false): Rivals | null {
  const regulars = RIVALS.find((r) => r.id === id);
  if (regulars) return regulars;
  const [a, b] = id.split('+').map((x) => personOf(x, all, whole));
  if (!a || !b || a.id === b.id) return null;
  return { id, title: `${a.name} & ${b.name}`, line: lineOf(a, b), chemistry: tieOf(a, b), players: [a, b] };
}

type Seat = Pick<SimPlayer, 'id' | 'side'> & { known?: Known | undefined };
/** How much somebody wants their side: what was said about it counts for more than what was drawn. */
const wants = ({ known }: Seat): number => (known?.side ? 1 + (known.insists ?? 0) : 0);
/** If `a` stands on the left. Of two for the same side whoever wants it most gets it, and otherwise they keep the order they have. */
export const standsLeft = (a: Seat, b: Seat): boolean => (a.side !== b.side ? a.side === 'left' : wants(a) === wants(b) || (wants(a) > wants(b)) === (a.side === 'left'));
/** The pair with the one on the left first. */
export const seated = (a: Seat, b: Seat): string => (standsLeft(a, b) ? pairId(a.id, b.id) : pairId(b.id, a.id));
const seatOf = (k: Known): Seat => ({ id: k.id, side: playerOf(k).side, known: k });

/** So many pairs of a group there are to choose from at a time. Professionals all have a partner of their own. */
const PAIRS = 6;
/** With fewer pairs than this, the regulars of the club play as well. */
const FEWEST = 3;

function pairsIn(people: readonly Known[], seed: number): string[] {
  const out: string[] = [];
  const free = new Map(people.map((k) => [k.id, k]));
  const real = (k: Known): Known | undefined => (k.partner ? free.get(k.partner) : undefined);
  for (const k of people) {
    const mate = free.has(k.id) ? real(k) : undefined;
    if (!mate) continue;
    out.push(seated(seatOf(k), seatOf(mate)));
    free.delete(k.id);
    free.delete(mate.id);
  }
  const most = Math.max(PAIRS, out.length);
  // The others play with whoever suits their side, and on another day with somebody else.
  const rest = [...free.values()].map((k) => ({ k, at: hash(seed, hashText(k.id), 67) >>> 0 })).sort((a, b) => a.at - b.at).map(({ k }) => k);
  while (out.length < most && rest.length > 1) {
    const a = rest.shift()!;
    const other = rest.findIndex((k) => playerOf(k).side !== playerOf(a).side);
    out.push(seated(seatOf(a), seatOf(rest.splice(Math.max(0, other), 1)[0]!)));
  }
  return out;
}

/**
 * The pairs you can play a friendly against at this level: pairs from every group that is on, and the regulars of the club when the random players are on.
 * `on` holds everybody who is on, and `random` says if the random ones are. A level that has too few gets the regulars anyway: they play at any level.
 */
export function pairsAt(on: Roster, random: boolean, level: number, seed: number): string[] {
  const near = on.around(level);
  const of = (group: Known['group']): string[] => {
    const list = near.filter((k) => k.group === group);
    return pairsIn(group === 'pros' ? list.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)) : list, seed);
  };
  const others = [...of('pros'), ...of('own')];
  if (!random && others.length >= FEWEST) return others;
  return [...RIVALS.map((r) => r.id), ...others, ...(random ? of('random') : [])];
}
