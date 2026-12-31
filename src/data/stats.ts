/** How good everybody is at everything, from 0 to 100: what the screens show of the attributes and the qualities. */
import { CRAFT } from '../sim/craft.ts';
import { qualitiesOf, qualityIn, type Qualities, type Quality } from '../sim/qualities.ts';
import { SHOT_SPECS, skillFor } from '../sim/shots.ts';
import { ATTRIBUTES, type Attribute, type Attributes, type Shot, type SimPlayer } from '../sim/types.ts';

/**
 * From points on court to what is shown. In points a beginner is 41 at everything and the best there are 73, so 0 and 100 would be for nobody. Here a beginner is about 25 on average, a level 4 is 50 and
 * a level 0 is 76, and what somebody is much better or worse at than that goes on from there: a smash of 95 is one of the best there are, and a glass of 5 is hopeless.
 */
const SCALE = { middle: 57, wide: 12 };
export const shown = (points: number): number => 100 / (1 + Math.exp((SCALE.middle - points) / SCALE.wide));

interface Known {
  a: Attributes;
  q: Qualities;
  /** The average of all attributes: how good they are without anything special. */
  all: number;
  gap: number;
}
/** The backhand of an average player: see `gapOf` in `src/sim/shots.ts`. */
const USUAL_GAP = 0.27;
const shot = (s: Shot) => ({ a, q }: Known): number => skillFor(a, SHOT_SPECS[s]) + qualityIn(q, s);
const ownOf = (k: Quality) => ({ all, q }: Known): number => all + q[k];

export type StatId =
  | 'speed' | 'reading' | 'position' | 'stamina' | 'composure' | 'consistency' | 'choice' | 'teamwork'
  | 'forehand' | 'backhand' | 'beforeGlass' | 'offGlass' | 'return' | 'lob' | 'chiquita' | 'bajada' | 'smashDefence'
  | 'volley' | 'blocking' | 'touch' | 'drop' | 'smash' | 'kick' | 'bandeja' | 'vibora' | 'rulo'
  | 'serve' | 'power' | 'spin';

interface Stat {
  id: StatId;
  name: string;
  of: (k: Known) => number;
}
export const STAT_GROUPS: readonly { title: string; stats: readonly Stat[] }[] = [
  {
    title: 'Legs and head',
    stats: [
      { id: 'speed', name: 'Speed', of: ({ a, q }) => a.speed + q.legs },
      { id: 'stamina', name: 'Stamina', of: ({ a }) => a.stamina },
      { id: 'position', name: 'Positioning', of: ({ a, q, all }) => (a.anticipation + all) / 2 + q.position },
      { id: 'reading', name: 'Reading', of: ({ a }) => a.anticipation },
      { id: 'composure', name: 'Nerves', of: ({ a }) => a.composure },
      { id: 'choice', name: 'Shot choice', of: ownOf('choice') },
      { id: 'consistency', name: 'Consistency', of: ownOf('consistency') },
      { id: 'teamwork', name: 'Teamwork', of: ownOf('teamwork') },
    ],
  },
  {
    title: 'In every stroke',
    stats: [
      { id: 'power', name: 'Power', of: ownOf('power') },
      { id: 'spin', name: 'Spin', of: ownOf('spin') },
      { id: 'touch', name: 'Touch', of: ({ a }) => a.touch },
    ],
  },
  {
    title: 'From the back',
    stats: [
      { id: 'forehand', name: 'Forehand', of: ({ a, q }) => a.ground + q.forehand },
      { id: 'backhand', name: 'Backhand', of: ({ a, q, gap }) => a.ground + q.backhand + (USUAL_GAP - gap) / CRAFT.quality.backhand },
      { id: 'beforeGlass', name: 'Before the glass', of: ({ a, q }) => a.ground + q.beforeGlass },
      { id: 'offGlass', name: 'Off the glass', of: ({ a, q }) => a.glass + q.offGlass },
      { id: 'lob', name: 'Lob', of: shot('lob') },
      { id: 'chiquita', name: 'Chiquita', of: shot('chiquita') },
      { id: 'bajada', name: 'Bajada', of: shot('bajada') },
      { id: 'smashDefence', name: 'Smash defence', of: ({ a, q }) => (a.glass + a.speed) / 2 + q.smashDefence },
    ],
  },
  {
    title: 'At the net',
    stats: [
      { id: 'volley', name: 'Volley', of: shot('volley') },
      { id: 'blocking', name: 'Blocking', of: ({ a, q }) => a.net + q.blocking },
      { id: 'drop', name: 'Drop shot', of: shot('drop') },
      { id: 'bandeja', name: 'Bandeja', of: shot('bandeja') },
      { id: 'vibora', name: 'Víbora', of: shot('vibora') },
      { id: 'rulo', name: 'Rulo', of: shot('rulo') },
      { id: 'smash', name: 'Smash', of: shot('smash') },
      { id: 'kick', name: 'Kick smash', of: shot('kick') },
    ],
  },
  {
    title: 'Serve and return',
    stats: [
      { id: 'serve', name: 'Serve', of: shot('serve') },
      { id: 'return', name: 'Return', of: shot('return') },
    ],
  },
];
const STATS = STAT_GROUPS.flatMap((g) => g.stats);

/** Every stat of somebody, 0 to 100. */
export function statsOf(p: SimPlayer): Record<StatId, number> {
  const known: Known = { a: p.attributes, q: qualitiesOf(p), all: ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length, gap: p.backhandGap };
  return Object.fromEntries(STATS.map(({ id, of }) => [id, Math.round(shown(of(known)))])) as Record<StatId, number>;
}
export const statName = (id: StatId): string => STATS.find((s) => s.id === id)!.name;

/** What somebody is much better and much worse at than the rest of their game, the clearest first. */
export function extremes(p: SimPlayer, many = 3): { best: StatId[]; worst: StatId[] } {
  const all = statsOf(p);
  const list = STATS.map((s) => s.id).sort((x, y) => all[y] - all[x]);
  return { best: list.slice(0, many), worst: list.slice(-many).reverse() };
}

/** An attribute as it is shown. */
export const attributeShown = (a: Attributes, k: Attribute): number => Math.round(shown(a[k]));
