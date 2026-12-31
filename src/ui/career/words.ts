/** Numbers of the career in words, the same on every screen. */
import { callThem } from '../../app/people.ts';
import { firstName } from '../../career/people.ts';
import type { Career, Season } from '../../career/types.ts';
import { ME } from '../../career/types.ts';
import type { Attribute } from '../../sim/types.ts';
import { ATTRIBUTE_TEXT } from '../../data/shots.ts';
import type { Member } from '../../team/types.ts';
import type { ScoutNote } from '../../team/scouting.ts';

/** Everywhere in the same places: body and head, at the net, at the back. */
export const SKILL_ORDER: readonly Attribute[] = ['speed', 'stamina', 'anticipation', 'composure', 'net', 'overhead', 'smash', 'touch', 'glass', 'lob', 'ground', 'serve'];

export const SEASON_WORDS: Record<Season, string> = { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn' };

export const rated = (rating: number): string => rating.toFixed(2);

/** Two first names as people say them: "You and Bram", never "Bram and You". */
export const pairNames = (a: string, b: string): string => (b === 'You' ? `You and ${a}` : `${a} and ${b}`);

/** First name, and "You" for the player. */
export const short = (m: Member): string => (m.player.id === ME ? 'You' : firstName(m.player.name));

/** What to call people when several teams are on one screen, so that two with the same first name stay apart. */
export function shortIn(...teams: readonly (readonly Member[])[]): (m: Member) => string {
  const names = callThem(teams.flat().filter((m) => m.player.id !== ME).map((m) => m.player));
  return (m) => (m.player.id === ME ? 'You' : (names[m.player.id] ?? firstName(m.player.name)));
}

export const legsWords = (fatigue: number): string =>
  fatigue < 0.12 ? 'Fresh' : fatigue < 0.3 ? 'Fine' : fatigue < 0.5 ? 'A bit heavy' : fatigue < 0.7 ? 'Heavy' : 'Empty';

export const chemistryWords = (v: number): string =>
  v < 0.12 ? 'Strangers' : v < 0.3 ? 'Getting to know each other' : v < 0.55 ? 'Know each other' : v < 0.8 ? 'A real pair' : 'Like an old couple';

export const knownWords = (v: number): string => (v < 0.25 ? 'Only a name and a rating' : v < 0.4 ? 'Seen once' : v < 0.7 ? 'Partly scouted' : v < 0.85 ? 'Well scouted' : 'An open book');

/** Only when there is something to say. */
export const moodWords = (v: number): { text: string; good: boolean } | null =>
  v >= 0.55 ? { text: 'Happy', good: true } : v <= -0.45 ? { text: 'Wants to leave', good: false } : v <= -0.15 ? { text: 'Unhappy', good: false } : null;
export const formWords = (v: number): { text: string; good: boolean } | null =>
  v >= 0.25 ? { text: 'In form', good: true } : v <= -0.25 ? { text: 'Out of form', good: false } : null;

export const noteWords = (n: ScoutNote): string => (n.strong ? ATTRIBUTE_TEXT[n.attribute].strong : ATTRIBUTE_TEXT[n.attribute].weak);

export const nth = (n: number): string => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

export const setsText = (sets: readonly (readonly [number, number])[]): string => sets.map(([a, b]) => `${a}-${b}`).join('  ');

/** A rating goes down when you get better, so the words say which way is good. */
export function changeWords(change: number): { text: string; good: boolean | null } {
  const v = Math.abs(change).toFixed(2);
  return v === '0.00' ? { text: 'No change', good: null } : { text: `${v} ${change < 0 ? 'better' : 'worse'}`, good: change < 0 };
}

export const whenWords = (c: Career): string => {
  const { year, season, week } = c.calendar;
  const at = c.phase === 'break' ? 'the break' : week < 5 ? `match day ${week + 1} of 5` : 'tournament';
  return `Year ${year}, ${SEASON_WORDS[season]}, ${at}`;
};
