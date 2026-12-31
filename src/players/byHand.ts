/** Stats set by hand, on the scale of the screens. Pure. */
import { STATS, madeOf, pointsFor, type StatId } from '../data/stats.ts';
import { attributeLevel, talentOf } from '../sim/players.ts';
import { pointsIn, qualitiesOf, type Quality } from '../sim/qualities.ts';
import { strengthOf } from '../sim/traits.ts';
import { ATTRIBUTES, type Attribute, type SimPlayer } from '../sim/types.ts';

export type StatsByHand = Partial<Record<StatId, number>>;

/** The rest moves at most this many points to keep somebody at their level. Whoever has everything set by hand is as good as that makes them. */
const MOVES = 14;
const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** The same player with these stats, from 0 to 100. What isn't mentioned stays as it was drawn, a little higher or lower, so that the rating still says how good they are. */
export function withStats(p: SimPlayer, stats: StatsByHand): SimPlayer {
  const set = STATS.filter((s) => stats[s.id] !== undefined).map((s) => ({ ...s, points: pointsFor(stats[s.id]!) }));
  if (!set.length) return p;
  const q: Record<Quality, number> = { ...qualitiesOf(p) };
  const byHand = new Set<Attribute>(set.flatMap((s) => (s.attribute ? [s.attribute] : [])));
  const attributes = { ...p.attributes };
  for (const s of set) if (s.attribute) attributes[s.attribute] = clamp(s.points, 1, 99);
  const goal = attributeLevel(p.rating) + talentOf(p, p.rating);
  let moved = 0;
  // A quality is what is left between a stat and the attributes, and those move with the rest: a few rounds and both are right.
  for (let round = 0; round < 12; round++) {
    for (const k of ATTRIBUTES) if (!byHand.has(k)) attributes[k] = clamp(p.attributes[k] + moved, 1, 99);
    for (const { quality, of, points } of set) {
      if (!quality) continue;
      q[quality] = 0;
      q[quality] = points - of(madeOf({ ...p, attributes }, q));
    }
    const off = goal - strengthOf(attributes, p.rating) - pointsIn(q, p.rating);
    moved = clamp(moved + off * 0.8, -MOVES, MOVES);
  }
  const tidy = (v: number): number => Math.round(v * 10) / 10;
  for (const k of ATTRIBUTES) attributes[k] = tidy(attributes[k]);
  return { ...p, attributes, qualities: Object.fromEntries(Object.entries(q).map(([k, v]) => [k, tidy(v)])) };
}
