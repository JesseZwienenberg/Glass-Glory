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
/** And back. */
export const pointsFor = (stat: number): number => SCALE.middle - SCALE.wide * Math.log(100 / Math.max(1, Math.min(99, stat)) - 1);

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
  /** What decides it most, and what makes the difference on top of that: for whoever sets a stat by hand. */
  attribute?: Attribute;
  quality?: Quality;
}
export const STAT_GROUPS: readonly { title: string; stats: readonly Stat[] }[] = [
  {
    title: 'Legs and head',
    stats: [
      { id: 'speed', name: 'Speed', of: ({ a, q }) => a.speed + q.legs, attribute: 'speed', quality: 'legs' },
      { id: 'stamina', name: 'Stamina', of: ({ a }) => a.stamina, attribute: 'stamina' },
      { id: 'position', name: 'Positioning', of: ({ a, q, all }) => (a.anticipation + all) / 2 + q.position, quality: 'position' },
      { id: 'reading', name: 'Reading', of: ({ a }) => a.anticipation, attribute: 'anticipation' },
      { id: 'composure', name: 'Nerves', of: ({ a }) => a.composure, attribute: 'composure' },
      { id: 'choice', name: 'Shot choice', of: ownOf('choice'), quality: 'choice' },
      { id: 'consistency', name: 'Consistency', of: ownOf('consistency'), quality: 'consistency' },
      { id: 'teamwork', name: 'Teamwork', of: ownOf('teamwork'), quality: 'teamwork' },
    ],
  },
  {
    title: 'In every stroke',
    stats: [
      { id: 'power', name: 'Power', of: ownOf('power'), quality: 'power' },
      { id: 'spin', name: 'Spin', of: ownOf('spin'), quality: 'spin' },
      { id: 'touch', name: 'Touch', of: ({ a }) => a.touch, attribute: 'touch' },
    ],
  },
  {
    title: 'From the back',
    stats: [
      { id: 'forehand', name: 'Forehand', of: ({ a, q }) => a.ground + q.forehand, quality: 'forehand' },
      { id: 'backhand', name: 'Backhand', of: ({ a, q, gap }) => a.ground + q.backhand + (USUAL_GAP - gap) / CRAFT.quality.backhand, quality: 'backhand' },
      { id: 'beforeGlass', name: 'Before the glass', of: ({ a, q }) => a.ground + q.beforeGlass, quality: 'beforeGlass' },
      { id: 'offGlass', name: 'Off the glass', of: ({ a, q }) => a.glass + q.offGlass, attribute: 'glass', quality: 'offGlass' },
      { id: 'lob', name: 'Lob', of: shot('lob'), attribute: 'lob', quality: 'lob' },
      { id: 'chiquita', name: 'Chiquita', of: shot('chiquita'), quality: 'chiquita' },
      { id: 'bajada', name: 'Bajada', of: shot('bajada'), quality: 'bajada' },
      { id: 'smashDefence', name: 'Smash defence', of: ({ a, q }) => (a.glass + a.speed) / 2 + q.smashDefence, quality: 'smashDefence' },
    ],
  },
  {
    title: 'At the net',
    stats: [
      { id: 'volley', name: 'Volley', of: shot('volley'), attribute: 'net', quality: 'volley' },
      { id: 'blocking', name: 'Blocking', of: ({ a, q }) => a.net + q.blocking, quality: 'blocking' },
      { id: 'drop', name: 'Drop shot', of: shot('drop'), quality: 'drop' },
      { id: 'bandeja', name: 'Bandeja', of: shot('bandeja'), attribute: 'overhead', quality: 'bandeja' },
      { id: 'vibora', name: 'Víbora', of: shot('vibora'), quality: 'vibora' },
      { id: 'rulo', name: 'Rulo', of: shot('rulo'), quality: 'rulo' },
      { id: 'smash', name: 'Smash', of: shot('smash'), attribute: 'smash', quality: 'smash' },
      { id: 'kick', name: 'Kick smash', of: shot('kick'), quality: 'kick' },
    ],
  },
  {
    title: 'Serve and return',
    stats: [
      { id: 'serve', name: 'Serve', of: shot('serve'), attribute: 'serve', quality: 'serve' },
      { id: 'return', name: 'Return', of: shot('return'), quality: 'return' },
    ],
  },
];
export const STATS = STAT_GROUPS.flatMap((g) => g.stats);

/** Everything the stats are made of. */
export const madeOf = (p: SimPlayer, q = qualitiesOf(p)): Known => ({ a: p.attributes, q, all: ATTRIBUTES.reduce((s, k) => s + p.attributes[k], 0) / ATTRIBUTES.length, gap: p.backhandGap });

/** Every stat of somebody, 0 to 100. */
export function statsOf(p: SimPlayer): Record<StatId, number> {
  const known = madeOf(p);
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

/** What somebody is like in three numbers, for a quick look. */
const THREE = {
  attack: ['volley', 'smash', 'kick', 'vibora', 'bandeja', 'power'],
  defence: ['lob', 'offGlass', 'smashDefence', 'blocking', 'reading', 'consistency'],
  speed: ['speed', 'stamina'],
} as const satisfies Record<string, readonly StatId[]>;
export function threeOf(p: SimPlayer): Record<keyof typeof THREE, number> {
  const all = statsOf(p);
  const mean = (ids: readonly StatId[]): number => Math.round(ids.reduce((s, id) => s + all[id], 0) / ids.length);
  return { attack: mean(THREE.attack), defence: mean(THREE.defence), speed: mean(THREE.speed) };
}
