/**
 * The shape of the window. On an upright phone everything lies over the court. A wide window, on a computer, shows a match as
 * television does: the court fills all of it, and a menu is a column on the left with the court beside it. A phone on its side is
 * a wide window too, but a low one, with a thumb on either side.
 */
import { computed, signal } from '@preact/signals';
import { bench } from './career.ts';
import { play, screen, type Screen } from './state.ts';

/** Up to here a window is low: a phone on its side, or a laptop with the page made larger. */
const LOW = 480;
export const isLow = (w: number, h: number): boolean => h <= LOW && w >= NARROWEST && w / h >= 1.5;
/** Nothing that lies on its side is narrower than this. */
const NARROWEST = 560;

/** From here on a window is wide. */
export const isWide = (w: number, h: number): boolean => isLow(w, h) || (w >= 900 && h > LOW && w / h >= 1.25);

/** Pixels that a menu takes of a wide window of this size. */
export const columnFor = (w: number, h: number): number => Math.round(isLow(w, h) ? Math.min(400, Math.max(320, w * 0.42)) : Math.min(480, Math.max(400, w * 0.34)));

/** `edge` is what the phone keeps for its camera on the left. */
const size = signal({ w: 0, h: 0, edge: 0 });
export const wide = computed(() => isWide(size.value.w, size.value.h));
/** And it is a low one. */
export const low = computed(() => isLow(size.value.w, size.value.h));

/** Screens that use all of a wide window. Any other one is a menu and gets the column. */
const FILLS: ReadonlySet<Screen> = new Set<Screen>(['match', 'watch']);
/** Whether what is open now does. A puzzle is on court too, and from the bench somebody watches a match as well. */
export const fills = computed(() => FILLS.has(screen.value) || (screen.value === 'puzzles' && play.value !== null) || bench.value !== null);

/** Pixels on the left that a menu takes of the court now: 0 on an upright phone and during a match. */
export const column = computed(() => (wide.value && !fills.value ? size.value.edge + columnFor(size.value.w, size.value.h) : 0));

/** Keeps up with the window. Styles for a wide one start with `.wide`, those for a low one with `.low`, and `--column` is the width of a menu there. */
export function watchShape(): void {
  const look = (): void => {
    const root = document.documentElement;
    const { classList, style } = root;
    size.value = { w: innerWidth, h: innerHeight, edge: parseFloat(getComputedStyle(root).getPropertyValue('--safe-left')) || 0 };
    classList.toggle('wide', wide.value);
    classList.toggle('low', low.value);
    style.setProperty('--column', `${columnFor(innerWidth, innerHeight)}px`);
  };
  look();
  addEventListener('resize', look);
  // Whoever installed the game when it was locked to upright keeps that until their phone looks for changes. In a tab nothing is locked, and there this is refused.
  const { orientation } = window.screen as { orientation?: { lock?: (to: string) => Promise<void> } };
  void orientation?.lock?.('any').catch(() => {});
}
