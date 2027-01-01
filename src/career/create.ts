/** The start of a career. */
import { twoHanded } from '../data/looks.ts';
import { LEVELS, levelOf } from '../sim/levels.ts';
import { attributesFor, makePlayer } from '../sim/players.ts';
import { hash } from '../sim/rng.ts';
import { PLAINLY, styleFrom } from '../sim/traits.ts';
import { ATTRIBUTES, type SimPlayer } from '../sim/types.ts';
import type { Newcomer } from '../team/recruit.ts';
import { clamp, newMember, pairKey } from '../team/squad.ts';
import { POOL_SIZE } from './content/league.ts';
import { makeClub } from './clubs.ts';
import { makePool } from './league.ts';
import { inventPerson, withoutDoubles } from './people.ts';
import { CAREER_VERSION, ME, type Career, type Club, type NewPlayer } from './types.ts';

/** Attribute points to spend on top of what the traits give. */
export const START_POINTS = 12;
/** At most this many on one attribute. */
export const START_POINTS_EACH = 6;

/** The player's own character on day one. Pure, so the creation screen can show the result. */
export function firstPlayer(seed: number, who: NewPlayer): SimPlayer {
  const points = who.points ?? {};
  const spent = ATTRIBUTES.map((k) => points[k] ?? 0);
  if (spent.some((v) => v < 0 || v > START_POINTS_EACH) || spent.reduce((s, v) => s + v, 0) > START_POINTS)
    throw new Error(`Spend at most ${START_POINTS} points, and ${START_POINTS_EACH} on one attribute`);
  const traits = who.traits ?? PLAINLY[who.style ?? 'allRounder'];
  const base = makePlayer({ id: ME, name: who.name, rating: LEVELS.start, style: who.style ?? styleFrom(traits), traits, side: who.side });
  const attributes = attributesFor(LEVELS.start, base, hash(seed, 321));
  for (const k of ATTRIBUTES) attributes[k] = clamp(attributes[k] + (points[k] ?? 0), 1, 99);
  return restyled({ ...base, attributes, leftHanded: who.leftHanded ?? false, backhandGap: 0.3 }, who.look ?? {});
}

/** The same player with another look: what of it shows in the strokes belongs to the player. */
export const restyled = ({ twoHanded: _, ...p }: SimPlayer, look: Career['look']): SimPlayer => (twoHanded(look) ? { ...p, twoHanded: true } : p);

export function newCareer(seed: number, who: NewPlayer, source: Newcomer = inventPerson): Career {
  const people = withoutDoubles(source, new Set([who.name]));
  const clubs: Record<string, Club> = {};
  const taken: string[] = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const id = `c0-${i}`;
    // The first club is ours: six people who could use a seventh.
    clubs[id] = makeClub({ id, division: 0, seed: hash(seed, i, 323), taken, ...(i === 0 ? { size: 6 } : {}) }, people);
    taken.push(clubs[id].squad.name);
  }
  const club = 'c0-0';
  const ours = clubs[club]!;
  const me = newMember(firstPlayer(seed, who), { personality: 'calm', oneSided: 0.5, mood: 0, expects: 1, availability: 1, growth: 0 });
  const chemistry = { ...ours.squad.chemistry };
  for (const m of ours.squad.members) chemistry[pairKey(ME, m.player.id)] = 0.05;
  clubs[club] = { ...ours, squad: { ...ours.squad, members: [...ours.squad.members, me], chemistry } };
  return {
    version: CAREER_VERSION,
    seed,
    calendar: { year: 1, season: 'winter', week: 0, count: 0 },
    phase: 'week',
    look: who.look ?? {},
    clubs,
    club,
    pool: makePool(0, Object.keys(clubs), hash(seed, 0, 325)),
    day: null,
    break: null,
    fatigue: 0,
    bond: 0,
    knowledge: {},
    bestLevel: levelOf(LEVELS.start),
    signatures: { owned: [], equipped: [], toChoose: [] },
    story: { seen: {}, facts: {} },
    matches: [],
    seasons: [],
  };
}
