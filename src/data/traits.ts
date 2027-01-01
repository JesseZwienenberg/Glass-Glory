/** What everybody can be known for, in words: see `src/sim/traits.ts` for what it does. */
import { TRAITS, TRAIT_SPECS, goTogether, type Trait } from '../sim/traits.ts';
import type { SimPlayer } from '../sim/types.ts';
import { STYLE_TEXT } from './shots.ts';
import { STATS, statsOf, type StatId } from './stats.ts';

export const TRAIT_TEXT: Record<Trait, { name: string; line: string }> = {
  smasher: { name: 'Smasher', line: 'Sees a smash in every high ball.' },
  flatOverhead: { name: 'Flat Overhead', line: 'Hits every overhead flat, without any spin.' },
  hardHitter: { name: 'Hard Hitter', line: 'Hits everything hard.' },
  aggressive: { name: 'Aggressive', line: 'Goes for the winner, and takes the misses that come with it.' },
  tapOutMerchant: { name: 'Tap Out Merchant', line: 'Jumps on every weak ball at the net and taps it out of the court.' },
  dropshotKing: { name: 'Dropshot King', line: 'Plays drop shots from places where nobody else dares.' },
  serviceMaster: { name: 'Service Master', line: 'A low, sliding serve that is hard to read.' },
  tame: { name: 'Tame', line: 'No threat in attack: soft volleys, and hardly ever a smash.' },
  wall: { name: 'Wall', line: 'Gets everything back.' },
  glassWhisperer: { name: 'Glass Whisperer', line: 'Lets the ball go to the glass, and is at their best off it.' },
  glassShy: { name: 'Glass Shy', line: 'Not used to the glass: hits the ball before it, and struggles after it.' },
  blocker: { name: 'Blocker', line: 'Almost never uses the glass. Blocks the ball before it gets there.' },
  counterpuncher: { name: 'Counterpuncher', line: 'The harder you hit it, the harder it comes back.' },
  boaster: { name: 'Boaster', line: 'Loves a boast off the glass, also when there is no need for one.' },
  lobber: { name: 'Lobber', line: 'Lobs until you have a stiff neck.' },
  chiquitaArtist: { name: 'Chiquita Artist', line: 'Soft, low balls at the feet of whoever is at the net.' },
  slicer: { name: 'Slicer', line: 'Slices every ball, also from the back.' },
  tennisPlayer: { name: 'Tennis Player', line: 'Heavy topspin from the back, and mostly before the glass.' },
  quick: { name: 'Quick', line: 'Super agile: gets to a lot of balls, and is in the right place early.' },
  stationary: { name: 'Stationary', line: 'Walks up to the net with the pair. Apart from that, barely moves.' },
  netRusher: { name: 'Net Rusher', line: 'Goes to the net after almost every ball.' },
  backliner: { name: 'Backline Player', line: 'Stays at the back, also when the partner goes to the net.' },
  poacher: { name: 'Poacher', line: 'Takes balls in the middle that were for the partner.' },
  escapeArtist: { name: 'Escape Artist', line: 'Runs out of the court after smashes that others let go.' },
  lobHunter: { name: 'Lob Hunter', line: 'Runs across to smash the lobs that go over the partner.' },
  bodyHunter: { name: 'Body Hunter', line: 'Hits the ball right at you.' },
  middleMan: { name: 'Middle Man', line: 'Plays every ball between the two of you.' },
  targetFinder: { name: 'Target Finder', line: 'Finds the weaker one of a pair, and plays on them.' },
  flair: { name: 'Flair', line: 'Likes to show off: rulos, boasts and balls between the legs.' },
  iceCold: { name: 'Ice Cold', line: 'Plays best when the point matters most.' },
  choker: { name: 'Choker', line: 'Gets nervous when the point matters.' },
  slowStarter: { name: 'Slow Starter', line: 'Loose at the start of a match, and better the longer it takes.' },
  hothead: { name: 'Hothead', line: 'Hits harder and wilder after a few lost points.' },
};

/** In the order in which they are shown: what wins points, what keeps the ball in play, legs, and the head. */
export const TRAIT_GROUPS: readonly { title: string; traits: readonly Trait[] }[] = [
  { title: 'Attack', traits: ['smasher', 'flatOverhead', 'hardHitter', 'aggressive', 'tapOutMerchant', 'dropshotKing', 'serviceMaster', 'tame'] },
  { title: 'From the back', traits: ['wall', 'glassWhisperer', 'glassShy', 'blocker', 'counterpuncher', 'boaster', 'lobber', 'chiquitaArtist', 'slicer', 'tennisPlayer'] },
  { title: 'Legs and place', traits: ['quick', 'stationary', 'netRusher', 'backliner', 'poacher', 'escapeArtist', 'lobHunter'] },
  { title: 'Head', traits: ['targetFinder', 'middleMan', 'bodyHunter', 'flair', 'iceCold', 'choker', 'slowStarter', 'hothead'] },
];

/** What only says how somebody chooses and where they walk. Whoever is played by hand does that with their own thumbs, so for them it would change nothing. */
const BY_CHOICE: ReadonlySet<Trait> = new Set<Trait>(['aggressive', 'tame', 'stationary', 'netRusher', 'backliner', 'bodyHunter', 'middleMan', 'targetFinder', 'hothead']);
/** What I can be known for myself. */
export const MY_TRAITS: readonly Trait[] = TRAITS.filter((t) => !BY_CHOICE.has(t));

/**
 * How much somebody else notices of a trait during a match, about 0 to 1. By how far the strokes of 96 people with four traits each differ from those of the same person without one of them:
 * whoever slices every ball or never gives a smash any spin is known for that before anything else, and nerves only show on a few points.
 */
const TELLS: Readonly<Record<Trait, number>> = {
  smasher: 1, flatOverhead: 1.2, hardHitter: 0.9, aggressive: 0.7, tapOutMerchant: 0.7, dropshotKing: 0.9, serviceMaster: 0.5, tame: 1,
  wall: 1, glassWhisperer: 0.9, glassShy: 0.7, blocker: 0.8, counterpuncher: 0.7, boaster: 0.8, lobber: 1, chiquitaArtist: 1, slicer: 1.1, tennisPlayer: 1,
  quick: 0.9, stationary: 1, netRusher: 0.8, backliner: 0.9, poacher: 0.6, escapeArtist: 0.6, lobHunter: 0.95,
  bodyHunter: 0.6, middleMan: 0.4, targetFinder: 0.4, flair: 1, iceCold: 0.35, choker: 0.35, slowStarter: 0.3, hothead: 0.35,
};
/** How much their own stats say in that, and how much the place in the list: whoever makes somebody by hand puts what is most like them first. */
const STANDS = { stats: 0.5, order: 0.12 };

/** How far their stats go along with a trait, compared with the rest of their game: about -1 to 1. */
function backs(stats: Readonly<Record<StatId, number>>, usual: number, t: Trait): number {
  const { attributes = {}, qualities = {} } = TRAIT_SPECS[t];
  let sum = 0;
  let whole = 0;
  for (const { id, attribute, quality } of STATS) {
    const by = (attribute ? attributes[attribute] ?? 0 : 0) + (quality ? qualities[quality] ?? 0 : 0);
    sum += by * (stats[id] - usual);
    whole += Math.abs(by);
  }
  return whole ? sum / whole / 50 : 0;
}

/** Everything somebody is known for, what describes them best first. */
export function byTelling(p: SimPlayer): readonly Trait[] {
  const { traits = null } = p;
  if (!traits || traits.length < 2) return traits ?? [];
  const stats = statsOf(p);
  const usual = STATS.reduce((s, { id }) => s + stats[id], 0) / STATS.length;
  const worth = new Map(traits.map((t, i) => [t, TELLS[t] + STANDS.stats * backs(stats, usual, t) - STANDS.order * i]));
  return [...traits].sort((a, b) => worth.get(b)! - worth.get(a)!);
}
/** The two that describe somebody best, for wherever there is no room for all of them (Jesse: "pick 2 standout traits that describe them the best"). */
export const standouts = (p: SimPlayer): readonly Trait[] => byTelling(p).slice(0, 2);

export const traitName = (t: Trait): string => TRAIT_TEXT[t].name;
/** Traits on one line. */
export const traitNames = (list: readonly Trait[], none = 'All-rounder'): string => (list.length ? list.map(traitName).join(', ') : none);
/** For a button, where six names don't fit. */
export const traitsChosen = (list: readonly Trait[]): string => (list.length > 2 ? `These ${list.length} traits` : traitNames(list));
/** What somebody is known for, in short. They may also be from before there were traits. */
export const knownFor = (p: SimPlayer): string => (p.traits ? traitNames(standouts(p)) : STYLE_TEXT[p.style].name);

/** The list after a tap on one: off again when it was there, and otherwise in place of what doesn't go with it, and of the first one when there are more than fit. */
export function tapped(list: readonly Trait[], t: Trait, most: number): Trait[] {
  if (list.includes(t)) return list.filter((x) => x !== t);
  return [...list.filter((x) => goTogether(x, t)), t].slice(-most);
}
