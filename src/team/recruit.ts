/** Between two competitions: who gets better, who leaves, who would like to join. */
import { ATTRIBUTES } from '../sim/types.ts';
import { attributeLevel, makePlayer } from '../sim/players.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { DEALS, NEWS_LINES, type Deal } from './content/candidates.ts';
import { PERSONALITY_SPECS } from './content/personalities.ts';
import { SQUAD_MAX, SQUAD_MIN, clamp, memberOf, newMember, pairKey, round3, shifted } from './squad.ts';
import type { Candidate, Member, Side, SimPlayer, Squad, SquadNews } from './types.ts';

/**
 * Supplies a new person. The default invents one without a real name; the career passes a
 * function that asks its source of players.
 */
export type Newcomer = (want: { id: string; rating: number; side?: Side; style?: SimPlayer['style'] }) => SimPlayer;

const POINTS_PER_LEVEL = attributeLevel(0) - attributeLevel(1);
/** At most two people can join, so the squad may never shrink below this. */
const FEWEST_LEFT = SQUAD_MIN - 1;

const fill = (text: string, words: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (_, k: string) => words[k] ?? '');

/** Level that goes with somebody's attributes. The rating follows from results and may lag behind. */
export const trueLevel = (p: SimPlayer): number =>
  (attributeLevel(0) - ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length) / POINTS_PER_LEVEL;

export interface Interval {
  squad: Squad;
  news: SquadNews[];
}

/**
 * The weeks between two competitions, `me` excepted: people improve or slip, the unhappy leave,
 * and the good ones get offers. Offers wait for `answerOffer`.
 */
export function betweenCompetitions(squad: Squad, me: string, seed: number): Interval {
  const news: SquadNews[] = [];
  const average = squad.members.reduce((s, m) => s + m.player.rating, 0) / squad.members.length;
  let left = squad.members.length;
  let offers = 0;
  const members: Member[] = [];
  for (const m of squad.members) {
    const id = m.player.id;
    if (id === me) {
      members.push({ ...m, played: 0, satOut: 0, benchRun: 0 });
      continue;
    }
    const rng = new Rng(hash(seed, hashText(id), 111));
    const tell = (kind: SquadNews['kind']): void => {
      news.push({ id, kind, line: fill(rng.pick(NEWS_LINES[kind]), { name: m.player.name }) });
    };
    const spec = PERSONALITY_SPECS[m.personality];
    const share = m.satOut / Math.max(1, m.played + m.satOut);
    // Nobody packs their bags over one bad evening: it takes a bad mood and a cold seat.
    const unhappy = -m.mood - 0.25 + 0.4 * Math.max(0, share - (1 - m.expects));
    if (left > FEWEST_LEFT && rng.next() < clamp(unhappy * spec.leaves, 0, 0.85)) {
      tell('leaves');
      left--;
      continue;
    }
    const step = m.growth / 4 + 0.05 * rng.gauss();
    if (Math.abs(step) > 0.13) tell(step > 0 ? 'improved' : 'slipped');
    members.push({
      ...m,
      player: shifted(m.player, step * POINTS_PER_LEVEL),
      mood: round3(m.mood * 0.5),
      form: 0,
      // Nobody keeps improving, or fading, at the same pace for ever.
      growth: round3(m.growth * 0.93),
      played: 0,
      satOut: 0,
      benchRun: 0,
    });
    const better = average - trueLevel(m.player);
    if (offers === 0 && left > FEWEST_LEFT && rng.next() < clamp((0.1 + 0.35 * better) * spec.leaves, 0, 0.5)) {
      offers++;
      tell('offer');
    }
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
  const stays = ask && rng.next() < clamp(0.65 + 0.7 * m.mood - 0.25 * (PERSONALITY_SPECS[m.personality].leaves - 1), 0.1, 0.95);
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
    const player = deal.hidden ? shifted(made, deal.hidden) : made;
    const friend = deal.friend ? rng.pick(friends) : null;
    const member = newMember(player, { personality: rng.pick(deal.personalities), ...deal.member, ...(friend ? { favourite: friend.player.id } : {}) });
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
