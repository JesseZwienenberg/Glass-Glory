import { effect, signal } from '@preact/signals';
import { HOME_COURT, courtOf, type CourtId } from '../data/courts.ts';
import { outfitOf, type OutfitId } from '../data/outfits.ts';
import { LESSON_IDS, STOPS } from '../match/lessons.ts';
import type { View, Watch } from '../view/director.ts';
import type { Group } from '../players/known.ts';
import { USUAL_FORMAT, type Format } from '../sim/score.ts';
import { get, put } from './store.ts';

/** How fast a rally runs while I run along: 1 is real time. */
export const TEMPOS = { slow: { name: 'Slow', speed: 0.85 }, normal: { name: 'Normal', speed: 1.1 }, fast: { name: 'Fast', speed: 1.3 } } as const;
export type Tempo = keyof typeof TEMPOS;
/** From what was saved. The fastest one was called "Real time" until rallies became faster than that. */
export const tempoOf = (saved: string | undefined): Tempo => (saved === 'real' ? 'fast' : saved && Object.hasOwn(TEMPOS, saved) ? saved as Tempo : 'normal');

export interface Settings {
  sound: boolean;
  crowd: boolean;
  /** The umpire calls the score. */
  umpire: boolean;
  /** In English with the voice of the phone, in Spanish with a recorded one. */
  umpireIn: 'en' | 'es';
  /** Somebody comments on the match, in Spanish. */
  commentary: boolean;
  /** Between matches only. */
  music: boolean;
  haptics: boolean;
  /** Null follows the phone. */
  calm: boolean | null;
  /** 0 to 2, or null to let the game find out what the phone can do. */
  quality: number | null;
  /** The level the game settled on by itself. */
  found: number | null;
  /** Where I look from. */
  view: View;
  /** And from where I watch a match in a wide window: from the camera of a broadcast, unless I pick another one. */
  wideView: View;
  /** And who films a replay. */
  watch: Watch;
  tempo: Tempo;
  /** Where I like to play. */
  court: CourtId;
  /** What I wear, except when my team has a kit. */
  outfit: OutfitId;
  /** How the matches that I start from now on are scored, see `Format`. */
  scoring: Format;
  /** Say how often a shot is in as a number too. Without it the ring tells. */
  numbers: boolean;
  /** Which groups of players take part. */
  groups: Readonly<Record<Group, boolean>>;
  /** People I know by their full name, for who may see that. */
  fullNames: boolean;
  /** Who was chosen for the last friendly: four ids. */
  four?: readonly string[];
  /** Things that have been explained once. */
  seen: string[];
  /** Missing on phones where the game was played before there was a tutorial. */
  school?: boolean;
}

const START: Settings = { sound: true, crowd: true, umpire: true, umpireIn: 'en', commentary: true, music: true, haptics: true, calm: null, quality: null, found: null, view: 'behind', wideView: 'tv', watch: 'film', tempo: 'normal', court: HOME_COURT, outfit: 'club', scoring: USUAL_FORMAT, numbers: false, groups: { pros: true, own: true, random: true }, fullNames: false, seen: [], school: true };

export const settings = signal<Settings>(START);

const phoneIsCalm = matchMedia('(prefers-reduced-motion: reduce)');
export const isCalm = (): boolean => settings.value.calm ?? phoneIsCalm.matches;

export const change = (o: Partial<Settings>): void => {
  settings.value = { ...settings.value, ...o };
};

/** True the first time it is asked, and never again. */
export function firstTime(what: string): boolean {
  if (settings.value.seen.includes(what)) return false;
  change({ seen: [...settings.value.seen, what] });
  return true;
}

/** Whether the first match has done its work: from here on nobody needs an empty screen. */
export const schooled = (): boolean => ['aim', 'shot', 'power', 'open'].every((id) => settings.value.seen.includes(id)) && ['swipe', 'steer', 'sticks', 'go', 'run'].some((id) => settings.value.seen.includes(id));

/** Everything about playing a match is told again. */
export const forgetLessons = (): void => change({ seen: settings.value.seen.filter((x) => x !== 'yours' && !LESSON_IDS.includes(x)) });

/** True the first few times. */
export const early = (what: string, times: number): boolean => Array.from({ length: times }, (_, i) => `${what}${i + 1}`).some(firstTime);

export async function loadSettings(): Promise<void> {
  const saved = await get<Partial<Settings>>('settings');
  if (saved) {
    const seen = saved.seen ?? [];
    // Whoever played before the tutorial existed has found out by now. Running came later.
    const old = !saved.school && seen.includes('yours');
    settings.value = { ...START, ...saved, groups: { ...START.groups, ...saved.groups }, scoring: { ...START.scoring, ...saved.scoring }, tempo: tempoOf(saved.tempo), court: courtOf(saved.court ?? HOME_COURT).id, outfit: outfitOf(saved.outfit ?? 'club').id, school: true, seen: old ? [...new Set([...seen, ...LESSON_IDS.filter((id) => !(id in STOPS))])] : seen };
  }
  let first = true;
  effect(() => {
    const now = settings.value;
    if (first) first = false;
    else void put('settings', now);
  });
}

export function buzz(pattern: number | number[]): void {
  if (settings.value.haptics) navigator.vibrate?.(pattern);
}
