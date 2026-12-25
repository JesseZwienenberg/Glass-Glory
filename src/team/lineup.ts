import { Rng, hash, hashText } from '../sim/rng.ts';
import { STYLE_TACTICS } from './content/tactics.ts';
import { chemistryOf, memberOf } from './squad.ts';
import type { LineUp, MatchDay, Member, PairPlan, Squad } from './types.ts';

export interface Problem {
  code: 'meMissing' | 'twice' | 'absent' | 'unknown' | 'empty' | 'noTarget';
  /** The person it is about, if any. */
  id: string | null;
  match: number | null;
  line: string;
}

export const idsOf = (l: readonly PairPlan[]): string[] => l.flatMap((p) => [p.left, p.right]);

/** The match somebody plays in this line-up, or -1. */
export const matchOf = (l: readonly PairPlan[], id: string): number => l.findIndex((p) => p.left === id || p.right === id);

/** Average rating of a pair. Lower is stronger. */
export const pairRating = (squad: Squad, p: Pick<PairPlan, 'left' | 'right'>): number =>
  (memberOf(squad, p.left).player.rating + memberOf(squad, p.right).player.rating) / 2;

/** Everything that keeps this line-up from being played. An empty list means it is fine. */
export function problemsWith(day: Pick<MatchDay, 'me' | 'us' | 'absent'>, l: LineUp): Problem[] {
  const out: Problem[] = [];
  const seen = new Set<string>();
  const name = (id: string): string => day.us.members.find((m) => m.player.id === id)?.player.name ?? id;
  l.forEach((p, match) => {
    for (const id of [p.left, p.right]) {
      if (!id) out.push({ code: 'empty', id: null, match, line: `Match ${match + 1} is missing a player` });
      else if (!day.us.members.some((m) => m.player.id === id))
        out.push({ code: 'unknown', id, match, line: `${id} is not in the squad` });
      else {
        if (seen.has(id)) out.push({ code: 'twice', id, match, line: `${name(id)} cannot play twice` });
        if (day.absent.includes(id)) out.push({ code: 'absent', id, match, line: `${name(id)} cannot play today` });
        seen.add(id);
      }
    }
    if (p.tactic === 'targetOne' && p.target === undefined)
      out.push({ code: 'noTarget', id: null, match, line: `Choose who match ${match + 1} should target` });
  });
  if (!seen.has(day.me)) out.push({ code: 'meMissing', id: day.me, match: null, line: 'You always play one of the matches' });
  return out;
}

/** The people who watch from the bar. Does not include those who are not there at all. */
export const benchOf = (day: Pick<MatchDay, 'us' | 'absent'>, l: LineUp): Member[] =>
  day.us.members.filter((m) => !day.absent.includes(m.player.id) && matchOf(l, m.player.id) < 0);

/** All ways to make three pairs out of six people. */
export function pairings<T>(six: readonly T[]): [T, T][][] {
  if (six.length === 0) return [[]];
  const [first, ...rest] = six as [T, ...T[]];
  return rest.flatMap((other, i) => pairings(rest.filter((_, k) => k !== i)).map((more) => [[first, other] as [T, T], ...more]));
}

/** Puts two people on the sides that suit them best together. */
export function sidesFor(a: Member, b: Member): [left: Member, right: Member] {
  const cost = (l: Member, r: Member): number =>
    (l.player.side === 'left' ? 0 : 0.2 + l.oneSided) + (r.player.side === 'right' ? 0 : 0.2 + r.oneSided);
  const ab = cost(a, b);
  const ba = cost(b, a);
  if (ab !== ba) return ab < ba ? [a, b] : [b, a];
  // A tie: the stronger one takes the left, as in most clubs.
  return a.player.rating <= b.player.rating ? [a, b] : [b, a];
}

/**
 * The line-up a computer captain makes: mostly the best six, in pairs that fit, strongest first.
 * A captain knows the ratings and the people, and does not calculate match-ups.
 */
export function captainsLineUp(squad: Squad, seed: number, absent: readonly string[] = []): LineUp {
  const rng = new Rng(hash(seed, hashText(squad.id), 51));
  const free = squad.members.filter((m) => !absent.includes(m.player.id));
  // Somebody who has been waiting gets a turn now and then.
  const order = free
    .map((m) => ({ m, at: m.player.rating - 0.25 * m.benchRun + 0.12 * rng.tri() }))
    .sort((x, y) => x.at - y.at)
    .slice(0, 6)
    .map((x) => x.m);
  if (order.length < 6) throw new Error(`${squad.name} cannot field three pairs`);
  let best: [Member, Member][] = [];
  let bestScore = -Infinity;
  for (const pairs of pairings(order)) {
    let score = 0.25 * rng.tri();
    for (const [a, b] of pairs) {
      score += 0.6 * chemistryOf(squad, a.player.id, b.player.id);
      if (a.player.side === b.player.side) score -= 0.15 + 0.3 * Math.min(a.oneSided, b.oneSided);
      if (a.favourite === b.player.id) score += 0.08;
      if (b.favourite === a.player.id) score += 0.08;
      if (a.sore === b.player.id || b.sore === a.player.id) score -= 0.15;
      score -= 0.12 * Math.abs(a.player.rating - b.player.rating);
    }
    if (score > bestScore) {
      bestScore = score;
      best = pairs;
    }
  }
  return best
    .map(([a, b]): PairPlan => {
      const [left, right] = sidesFor(a, b);
      const leader = rng.next() < 0.5 ? left : right;
      const tactic = rng.pick(STYLE_TACTICS[leader.player.style]);
      // Whom they target is decided when they see who is across the net.
      return { left: left.player.id, right: right.player.id, tactic };
    })
    .sort((x, y) => pairRating(squad, x) - pairRating(squad, y)) as LineUp;
}

/** Sorted by rating and nothing else. The yardstick a smart line-up is measured against. */
export function naiveLineUp(squad: Squad, me: string, absent: readonly string[] = []): LineUp {
  const free = squad.members.filter((m) => !absent.includes(m.player.id)).sort((a, b) => a.player.rating - b.player.rating);
  const six = free.slice(0, 6);
  if (!six.some((m) => m.player.id === me)) six[5] = memberOf(squad, me);
  six.sort((a, b) => a.player.rating - b.player.rating);
  return [0, 2, 4].map((i): PairPlan => {
    const [left, right] = sidesFor(six[i]!, six[i + 1]!);
    return { left: left.player.id, right: right.player.id, tactic: 'balanced' };
  }) as LineUp;
}
