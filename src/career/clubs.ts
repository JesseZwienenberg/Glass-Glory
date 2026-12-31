/** Making and finding clubs. */
import { LEVELS } from '../sim/levels.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { ATTRIBUTES } from '../sim/types.ts';
import type { Newcomer } from '../team/recruit.ts';
import { clamp, memberOf, newSquad, round3 } from '../team/squad.ts';
import type { Member } from '../team/types.ts';
import { CLUB_NAMES, SPIRIT_SPECS } from './content/league.ts';
import { divisionRating } from './league.ts';
import { firstName, inventPerson } from './people.ts';
import { ME, SPIRITS, type Career, type Club, type HomeCourt, type Squad } from './types.ts';

const round2 = (v: number): number => Math.round(v * 100) / 100;

function homeCourt(rng: Rng): HomeCourt {
  const indoor = rng.next() < 0.45;
  return {
    indoor,
    turfSpeed: round2(clamp(0.55 * rng.gauss(), -1, 1)),
    thrift: round2(rng.next()),
    exposed: indoor ? 0 : round2(rng.next()),
  };
}

export interface ClubWish {
  id: string;
  division: number;
  seed: number;
  /** Names that are already in use. */
  taken: readonly string[];
  /** Number of players, when the spirit should not decide. */
  size?: number;
  /** Added to the average rating of the division; negative is stronger. */
  offset?: number;
}

/** A new team that belongs in its division. */
export function makeClub(o: ClubWish, people: Newcomer = inventPerson): Club {
  const rng = new Rng(hash(o.seed, hashText(o.id), 311));
  const spirit = rng.pick(SPIRITS);
  const spec = SPIRIT_SPECS[spirit];
  const free = CLUB_NAMES.filter((n) => !o.taken.includes(n));
  const name = rng.pick(free.length > 0 ? free : CLUB_NAMES);
  const size = o.size ?? spec.size[0] + rng.int(spec.size[1] - spec.size[0] + 1);
  const middle = divisionRating(o.division) + (o.offset ?? 0) + 0.12 * rng.tri();
  const off = Array.from({ length: size }, () => spec.spread * rng.tri() * 1.3);
  const mean = off.reduce((s, v) => s + v, 0) / size;
  const heard = new Set<string>();
  // Who somebody is follows from their id, so the seed is part of it: every career has its own people.
  const own = (hash(o.seed, hashText(o.id), 313) >>> 0).toString(36);
  const players = off.map((v, i) => {
    const rating = round2(clamp(middle + v - mean, LEVELS.best, LEVELS.worst));
    // Two people with the same first name in one team make every sentence a riddle, and two with the same last name a family.
    for (let t = 0; ; t++) {
      const p = people({ id: `${o.id}-${own}-${i}${t ? `-${t}` : ''}`, rating });
      const rest = p.name.slice(firstName(p.name).length);
      // Of some people we only have a letter, and that makes nobody family.
      const last = rest.endsWith('.') ? '' : rest;
      if ((heard.has(firstName(p.name)) || (last && heard.has(last))) && t < 20) continue;
      heard.add(firstName(p.name));
      if (last) heard.add(last);
      return p;
    }
  });
  const squad = newSquad(o.id, name, players);
  return {
    squad: { ...squad, members: squad.members.map((m) => shaped(m, spec, rng)) },
    division: o.division,
    spirit,
    coach: rng.pick(ATTRIBUTES),
    court: homeCourt(rng),
    met: 0,
  };
}

/** What a team is like shows in the people who play there. */
function shaped(m: Member, spec: (typeof SPIRIT_SPECS)[keyof typeof SPIRIT_SPECS], rng: Rng): Member {
  return {
    ...m,
    personality: rng.next() < 0.7 ? rng.pick(spec.personalities) : m.personality,
    growth: round2(m.growth + spec.growth),
    availability: round2(clamp(spec.availability + 0.03 * rng.tri(), 0.5, 1)),
    expects: round2(clamp(spec.expects + 0.15 * rng.tri(), 0.1, 1)),
    mood: round3(spec.mood),
  };
}

export const averageRating = (s: Squad): number => s.members.reduce((t, m) => t + m.player.rating, 0) / s.members.length;

/** The best `n` by rating, strongest first. */
export const strongest = (s: Squad, n: number): Member[] => [...s.members].sort((a, b) => a.player.rating - b.player.rating).slice(0, n);

/** Average rating of the six who usually play. */
export function bestSix(s: Squad): number {
  const six = strongest(s, 6);
  return six.reduce((t, m) => t + m.player.rating, 0) / six.length;
}

/** Full names of everybody around. */
export const namesIn = (clubs: Record<string, Club>): Set<string> =>
  new Set(Object.values(clubs).flatMap((x) => x.squad.members.map((m) => m.player.name)));

export function clubOf(c: Career, id: string = c.club): Club {
  const club = c.clubs[id];
  if (!club) throw new Error(`There is no club ${id}`);
  return club;
}

export const mySquad = (c: Career): Squad => clubOf(c).squad;
export const meIn = (c: Career): Member => memberOf(mySquad(c), ME);

/** The career with one squad replaced. */
export function withSquad(c: Career, squad: Squad): Career {
  return { ...c, clubs: { ...c.clubs, [squad.id]: { ...clubOf(c, squad.id), squad } } };
}

/** The career with the player's own character changed. */
export function withMe(c: Career, change: (me: Member) => Member): Career {
  const squad = mySquad(c);
  return withSquad(c, { ...squad, members: squad.members.map((m) => (m.player.id === ME ? change(m) : m)) });
}
