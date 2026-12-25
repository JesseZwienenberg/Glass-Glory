import { Rng, hash, hashText } from '../sim/rng.ts';
import { STYLE_SPECS, attributeLevel } from '../sim/players.ts';
import { ATTRIBUTES, type Attributes, type SimPlayer } from '../sim/types.ts';
import { PERSONALITY_SPECS } from './content/personalities.ts';
import { traitSum } from './content/traits.ts';
import { PERSONALITIES, type Member, type PairKey, type Squad } from './types.ts';

export const SQUAD_MIN = 6;
export const SQUAD_MAX = 9;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export const pairKey = (a: string, b: string): PairKey => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function memberOf(squad: Squad, id: string): Member {
  const m = squad.members.find((x) => x.player.id === id);
  if (!m) throw new Error(`${id} is not in ${squad.name}`);
  return m;
}

/**
 * Turns a player into a team-mate. Character follows from the id, so the same person is always
 * the same person. Pass `extra` for what is already known about them.
 */
export function newMember(player: SimPlayer, extra: Partial<Omit<Member, 'player'>> = {}): Member {
  const rng = new Rng(hash(hashText(player.id), 23));
  return {
    player,
    personality: rng.pick(PERSONALITIES),
    oneSided: Math.round(rng.next() * 100) / 100,
    favourite: null,
    mood: 0.1,
    form: 0,
    expects: 0.7,
    availability: 0.97,
    growth: Math.round((rng.next() * 0.35 - 0.05) * 100) / 100,
    played: 0,
    satOut: 0,
    benchRun: 0,
    ...extra,
  };
}

/** A team that has been together for a while: people have favourites and pairs know each other. */
export function newSquad(id: string, name: string, players: readonly SimPlayer[]): Squad {
  const rng = new Rng(hash(hashText(id), 31));
  const members = players.map((p) => newMember(p));
  const chemistry: Record<PairKey, number> = {};
  for (let i = 0; i < members.length; i++)
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i]!.player;
      const b = members[j]!.player;
      // Left and right players of about the same level have shared a court more often.
      const near = Math.max(0, 1 - Math.abs(a.rating - b.rating)) * (a.side === b.side ? 0.5 : 1);
      chemistry[pairKey(a.id, b.id)] = round3(clamp(0.05 + 0.6 * near * rng.next(), 0, 0.7));
    }
  for (const m of members) {
    if (rng.next() < 0.45) continue;
    const others = members.filter((o) => o !== m);
    const know = (o: Member): number => chemistry[pairKey(m.player.id, o.player.id)]!;
    m.favourite = others.reduce((x, y) => (know(y) > know(x) ? y : x)).player.id;
  }
  return { id, name, members, chemistry };
}

/** How well two people know each other on court. Strangers start at 0. */
export const chemistryOf = (squad: Squad, a: string, b: string): number => squad.chemistry[pairKey(a, b)] ?? 0;

/** Share of what is still missing that one match together adds. */
const GROWTH_PER_MATCH = 0.1;

/**
 * Chemistry after some time on court together. `matches` is 1 for a match and less for a training.
 * About six matches make strangers a pair and a season makes them an old couple.
 */
export function grownChemistry(squad: Squad, a: string, b: string, matches = 1): number {
  const ease = (m: Member): number => PERSONALITY_SPECS[m.personality].bond * (1 - traitSum(m, 'distance'));
  const bond = Math.sqrt(ease(memberOf(squad, a)) * ease(memberOf(squad, b)));
  const now = chemistryOf(squad, a, b);
  return round3(now + (1 - now) * (1 - (1 - GROWTH_PER_MATCH) ** (matches * bond)));
}

/** A week of practice with one team-mate is worth about half a match. */
export function practise(squad: Squad, a: string, b: string): Squad {
  return { ...squad, chemistry: { ...squad.chemistry, [pairKey(a, b)]: grownChemistry(squad, a, b, 0.5) } };
}

/** One week further: moods cool down and form comes and goes. */
export function passWeek(squad: Squad, seed: number): Squad {
  const members = squad.members.map((m) => {
    const rng = new Rng(hash(seed, hashText(m.player.id), 41));
    return {
      ...m,
      mood: round3(m.mood * 0.9),
      form: round3(clamp(m.form * 0.8 + 0.28 * rng.gauss(), -1, 1)),
    };
  });
  return { ...squad, members };
}

export const POINTS_PER_LEVEL = attributeLevel(0) - attributeLevel(1);

/**
 * How strong somebody really is, on the scale of the rating. The rating follows from results and
 * may lag behind. Some styles need a little more talent for the same results, which is taken out.
 */
export const trueLevel = (p: SimPlayer): number =>
  (attributeLevel(0) + STYLE_SPECS[p.style].talent - ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length) / POINTS_PER_LEVEL;

/** The same player with every attribute moved by `points`. */
export function shifted(p: SimPlayer, points: number, only: (k: keyof Attributes) => boolean = () => true): SimPlayer {
  const attributes = { ...p.attributes };
  for (const k of ATTRIBUTES) if (only(k)) attributes[k] = Math.round(clamp(attributes[k] + points, 1, 99) * 10) / 10;
  return { ...p, attributes };
}
