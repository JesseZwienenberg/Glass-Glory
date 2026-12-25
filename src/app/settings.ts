import { effect, signal } from '@preact/signals';
import type { View } from '../view/director.ts';
import { get, put } from './store.ts';

export interface Settings {
  sound: boolean;
  crowd: boolean;
  /** The umpire calls the score. */
  umpire: boolean;
  /** Between matches only. */
  music: boolean;
  haptics: boolean;
  /** Null follows the phone. */
  calm: boolean | null;
  /** 0 to 2, or null to let the game find out what the phone can do. */
  quality: number | null;
  /** The level the game settled on by itself. */
  found: number | null;
  /** Where I look from while I choose. */
  view: View;
  /** Things that have been explained once. */
  seen: string[];
}

const START: Settings = { sound: true, crowd: true, umpire: true, music: true, haptics: true, calm: null, quality: null, found: null, view: 'behind', seen: [] };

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

/** True the first few times. */
export const early = (what: string, times: number): boolean => Array.from({ length: times }, (_, i) => `${what}${i + 1}`).some(firstTime);

export async function loadSettings(): Promise<void> {
  const saved = await get<Partial<Settings>>('settings');
  if (saved) settings.value = { ...START, ...saved };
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
