/**
 * The shape of the window. On an upright phone everything lies over the court. A wide window, on a computer, shows a match as
 * television does: the court fills all of it, and a menu is a column on the left with the court beside it.
 */
import { computed, signal } from '@preact/signals';
import { bench } from './career.ts';
import { play, screen, type Screen } from './state.ts';

/** Whether this is a computer. A window there can be as low as a phone on its side, when somebody has made the page larger. */
const mouse = matchMedia('(pointer: fine)').matches;

/** From here on a window is wide. A phone on its side is not, and is asked to turn upright. With a `mouse` a lower window counts too. */
export const isWide = (w: number, h: number, mouse = false): boolean => w >= 900 && h > (mouse ? LOWEST : 480) && w / h >= 1.25;
/** Below this many pixels there is no room for what I choose from. */
const LOWEST = 400;

/** Pixels that a menu takes of a wide window this many pixels across. */
export const columnFor = (w: number): number => Math.round(Math.min(480, Math.max(400, w * 0.34)));

const size = signal({ w: 0, h: 0 });
export const wide = computed(() => isWide(size.value.w, size.value.h, mouse));

/** Screens that use all of a wide window. Any other one is a menu and gets the column. */
const FILLS: ReadonlySet<Screen> = new Set<Screen>(['match', 'watch']);
/** Whether what is open now does. A puzzle is on court too, and from the bench somebody watches a match as well. */
export const fills = computed(() => FILLS.has(screen.value) || (screen.value === 'puzzles' && play.value !== null) || bench.value !== null);

/** Pixels on the left that a menu takes of the court now: 0 on a phone and during a match. */
export const column = computed(() => (wide.value && !fills.value ? columnFor(size.value.w) : 0));

/** Keeps up with the window. Styles for a wide one start with `.wide`, and `--column` is the width of a menu there. One that is `.flat` is too low to play in. */
export function watchShape(): void {
  const look = (): void => {
    size.value = { w: innerWidth, h: innerHeight };
    const { classList, style } = document.documentElement;
    classList.toggle('wide', wide.value);
    classList.toggle('flat', !wide.value && innerHeight <= 480 && innerWidth > innerHeight);
    style.setProperty('--column', `${columnFor(innerWidth)}px`);
  };
  look();
  addEventListener('resize', look);
}
