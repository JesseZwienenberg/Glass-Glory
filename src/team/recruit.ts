/** Between two competitions: who gets better, who leaves, who would like to join. */
import { makePlayer } from '../sim/players.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { DEALS, NEWS_LINES, type Deal } from './content/candidates.ts';
import { PERSONALITY_SPECS } from './content/personalities.ts';
import { traitSum } from './content/traits.ts';
import { POINTS_PER_LEVEL, SQUAD_MAX, SQUAD_MIN, clamp, memberOf, newMember, pairKey, round3, shifted, trueLevel } from './squad.ts';
import type { Attribute } from '../sim/types.ts';
import type { Candidate, Member, Side, SimPlayer, Squad, SquadNews } from './types.ts';

/**
 * Supplies a new person. The default invents one without a real name; the career passes a
 * function that asks its source of players.
 */
export type Newcomer = (want: { id: string; rating: number; side?: Side; style?: SimPlayer['style'] }) => SimPlayer;

export { trueLevel };

/** At most two people can join, so the squad may never shrink below this. */
const FEWEST_LEFT = SQUAD_MIN - 1;

const fill = (text: string, words: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (_, k: string) => words[k] ?? '');

export interface Interval {
  squad: Squad;
  news: SquadNews[];
}

/**
 * The weeks between two competitions, `me` excepted: people improve or slip, the unhappy leave,
 * and the good ones get offers. Offers wait for `answerOffer`.
 */
export function betweenCompetitions(squad: Squad, me: string, seed: number): Interval {
  const average = squad.members.reduce((s, m) => s + m.player.rating, 0) / squad.members.length;
  const people = squad.members
    .filter((m) => m.player.id !== me)
    .map((m) => ({ m, rng: new Rng(hash(seed, hashText(m.player.id), 111)) }));

  // First who wants to go, and only then who may: the order in the squad says nothing about anybody.
  const wishes = people.map(({ m, rng }) => {
    const spec = PERSONALITY_SPECS[m.personality];
    const share = m.satOut / Math.max(1, m.played + m.satOut);
    // Nobody packs their bags over one bad evening: it takes a bad mood and a cold seat.
    const unhappy = -m.mood - 0.25 + traitSum(m, 'patience') + 0.4 * Math.max(0, share - (1 - m.expects));
    const wanted = (0.1 + 0.35 * (average - trueLevel(m.player))) * spec.leaves + traitSum(m, 'offers');
    return {
      id: m.player.id,
      leaves: clamp(unhappy * spec.leaves, 0, 0.85) - rng.next(),
      offer: clamp(wanted, 0, 0.9) - rng.next(),
    };
  });
  const room = squad.members.length - FEWEST_LEFT;
  const leavers = new Set(wishes.filter((w) => w.leaves > 0).sort((a, b) => b.leaves - a.leaves).slice(0, Math.max(0, room)).map((w) => w.id));
  const called = room > leavers.size ? wishes.filter((w) => w.offer > 0 && !leavers.has(w.id)).sort((a, b) => b.offer - a.offer)[0]?.id : undefined;

  const news: SquadNews[] = [];
  const members: Member[] = [];
  for (const m of squad.members) {
    const id = m.player.id;
    const rng = people.find((p) => p.m === m)?.rng;
    if (!rng) {
      members.push({ ...m, played: 0, satOut: 0, benchRun: 0 });
      continue;
    }
    const tell = (kind: SquadNews['kind']): void => {
      news.push({ id, kind, line: fill(rng.pick(NEWS_LINES[kind]), { name: m.player.name }) });
    };
    if (leavers.has(id)) {
      tell('leaves');
      continue;
    }
    const step = m.growth / 4 + 0.05 * rng.gauss();
    if (Math.abs(step) > 0.13) tell(step > 0 ? 'improved' : 'slipped');
    const { sore: _, ...calm } = m;
    members.push({
      ...calm,
      player: shifted(m.player, step * POINTS_PER_LEVEL),
      mood: round3(m.mood * 0.5),
      form: 0,
      // Nobody keeps improving, or fading, at the same pace for ever.
      growth: round3(m.growth * 0.93),
      played: 0,
      satOut: 0,
      benchRun: 0,
    });
    if (id === called) tell('offer');
  }
  return { squad: withMembers(squad, members), news };
}

/** A squad with these members. Chemistry and favourites that involve others are forgotten. */
function withMembers(squad: Squad, members: Member[]): Squad {
  const here = new Set(members.map((m) => m.player.id));
  return {
    ...squad,
    members: members.map((m) => (m.favourite && !here.has(m.favourite) ? { ...m, favourite: null } : m)),
    chemistry: Object.fromEntries(Object.entries(squad.chemistry).filter(([k]) => k.split('|').every((id) => here.has(id)))),
  };
}

export const release = (squad: Squad, id: string): Squad =>
  withMembers(squad, squad.members.filter((m) => m.player.id !== id));

/** Asks somebody to turn down an offer. It works better on happy and loyal people. */
export function answerOffer(squad: Squad, id: string, ask: boolean, seed: number): { squad: Squad; stayed: boolean; line: string } {
  const m = memberOf(squad, id);
  const rng = new Rng(hash(seed, hashText(id), 121));
  const stays = ask && rng.next() < clamp(0.65 + 0.7 * m.mood - 0.25 * (PERSONALITY_SPECS[m.personality].leaves - 1) - traitSum(m, 'deaf'), 0.1, 0.95);
  const line = fill(rng.pick(NEWS_LINES[stays ? 'stayed' : 'left']), { name: m.player.name });
  if (!stays) return { squad: release(squad, id), stayed: false, line };
  // Somebody who stays for you expects to see it in the line-up.
  const members = squad.members.map((x) => (x === m ? { ...m, mood: round3(clamp(m.mood + 0.1, -1, 1)), expects: Math.min(1, round3(m.expects + 0.15)) } : x));
  return { squad: { ...squad, members }, stayed: true, line };
}

/** How many candidates have to and may be chosen now. */
export const picksFor = (squad: Squad): { min: number; max: number } => ({
  min: clamp(SQUAD_MIN - squad.members.length, 0, 2),
  max: clamp(SQUAD_MAX - squad.members.length, 0, 2),
});

/** Two or three people who want to join. Each one is good news and bad news. */
export function candidatesFor(squad: Squad, me: string, seed: number, invent: Newcomer = makePlayer): Candidate[] {
  const rng = new Rng(hash(seed, hashText(squad.id), 131));
  const average = squad.members.reduce((s, m) => s + m.player.rating, 0) / squad.members.length;
  const friends = squad.members.filter((m) => m.player.id !== me);
  const deals = [...DEALS];
  const n = rng.next() < 0.6 ? 3 : 2;
  return Array.from({ length: n }, (_, i): Candidate => {
    const [deal] = deals.splice(rng.int(deals.length), 1) as [Deal];
    const rating = clamp(average + rng.range(...deal.rating), 1, 8.9);
    const made = invent({
      id: `${squad.id}-new-${(seed >>> 0).toString(36)}-${i}`,
      rating: Math.round(rating * 100) / 100,
      ...(deal.styles ? { style: rng.pick(deal.styles) } : {}),
    });
    const player = deal.hidden ? shifted(made, deal.hidden * POINTS_PER_LEVEL) : { ...made };
    if (deal.attributes) {
      player.attributes = { ...player.attributes };
      for (const [k, by] of Object.entries(deal.attributes)) player.attributes[k as Attribute] = clamp(player.attributes[k as Attribute] + by, 1, 99);
    }
    const friend = deal.friend ? rng.pick(friends) : null;
    const member = newMember(player, { personality: rng.pick(deal.personalities), ...deal.member, ...(deal.traits ? { traits: [...deal.traits] } : {}), ...(friend ? { favourite: friend.player.id } : {}) });
    const words = { side: player.side, friend: friend?.player.name ?? '' };
    return {
      member,
      deal: deal.id,
      pitch: fill(rng.pick(deal.pitch), words),
      catch: fill(rng.pick(deal.catch), words),
      knows: friend ? { [friend.player.id]: deal.friend! } : {},
    };
  });
}

/** Adds the chosen candidates to the squad. */
export function welcome(squad: Squad, chosen: readonly Candidate[]): Squad {
  const { min, max } = picksFor(squad);
  if (chosen.length < min || chosen.length > max) throw new Error(`Choose ${min === max ? min : `${min} to ${max}`} new players`);
  const chemistry = { ...squad.chemistry };
  for (const c of chosen)
    for (const [id, k] of Object.entries(c.knows)) {
      const self = c.member.player.id;
      chemistry[pairKey(self, id)] = k;
    }
  return { ...squad, members: [...squad.members, ...chosen.map((c) => c.member)], chemistry };
}
