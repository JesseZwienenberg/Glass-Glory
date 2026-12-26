/**
 * The main button of every screen is in the same place, so the second half of a double tap would
 * decide something nobody has seen yet. A quick second tap in the same place only counts on the
 * button that was there at the first one.
 */
const QUICK = 450;
const NEAR = 40;

export interface Tap { at: number; x: number; y: number; on: unknown }

/** Whether this tap was meant for what was here before. */
export const strayed = (last: Tap | null, now: Tap): boolean =>
  last !== null && now.on !== last.on && now.at - last.at < QUICK && Math.hypot(now.x - last.x, now.y - last.y) < NEAR;

/** Milliseconds in which nobody can have seen what has just come up. */
const RISING = 350;
let risen = -Infinity;
/** The buttons of a stop come up by themselves, and maybe right under a thumb that was running. */
export const rising = (): void => {
  risen = performance.now();
};
export const unseen = (at: number, since: number): boolean => at - since < RISING;

/** Pixels that a finger may slip while it presses a button. */
const SLIP = 24;

/**
 * A browser only makes a click for a finger that is alone on the screen. A thumb that is still steering should not keep the other one
 * from pressing a button, so with two of them we make the click ourselves.
 */
function manyFingers(): void {
  const down = new Map<number, { on: HTMLElement | null; x: number; y: number; alone: boolean }>();
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) down.clear();
    for (const p of down.values()) p.alone = false;
    const on = e.target instanceof Element ? e.target.closest<HTMLElement>('button, a, label') : null;
    down.set(e.pointerId, { on, x: e.clientX, y: e.clientY, alone: down.size === 0 });
  }, { capture: true });
  addEventListener('pointerup', (e) => {
    const p = down.get(e.pointerId);
    down.delete(e.pointerId);
    if (!p?.on || p.alone || p.on.matches(':disabled') || Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLIP) return;
    p.on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, view: window, clientX: e.clientX, clientY: e.clientY }));
    made = { on: p.on, at: performance.now() };
  }, { capture: true });
  addEventListener('pointercancel', (e) => down.delete(e.pointerId), { capture: true });
}
/** The last click that we made. */
let made: { on: HTMLElement; at: number } | null = null;
/** The browser made one after all. */
const twice = (e: MouseEvent): boolean => e.isTrusted && made !== null && e.timeStamp - made.at < 80 && made.on.contains(e.target as Node);

let last: Tap | null = null;
let echo = false;
/** A slider moves as soon as it is touched, so there is no click to stop. */
const slides = (e: Event): boolean => e.target instanceof HTMLInputElement && e.target.type === 'range';
/** Whether the finger that came down last was the second half of a double tap on a button that has gone since. */
export const echoed = (): boolean => echo;

export function guardTaps(): void {
  manyFingers();
  addEventListener('pointerdown', (e) => {
    echo = strayed(last, { at: e.timeStamp, x: e.clientX, y: e.clientY, on: e.target instanceof Element ? e.target.closest('button, a, label, input') ?? e.target : null });
  }, { capture: true });
  for (const kind of ['touchstart', 'mousedown'] as const) {
    addEventListener(kind, (e) => {
      if (slides(e) && (echo || unseen(e.timeStamp, risen))) e.preventDefault();
    }, { capture: true, passive: false });
  }
  addEventListener('click', (e) => {
    // Keys and screen readers have no place on the screen, and choose what they press.
    if (e.detail === 0 || !(e.target instanceof Element)) return;
    const now: Tap = { at: e.timeStamp, x: e.clientX, y: e.clientY, on: e.target.closest('button, a, label, input') ?? e.target };
    if (twice(e) || strayed(last, now) || (unseen(now.at, risen) && e.target.closest('.panel'))) {
      e.stopPropagation();
      e.preventDefault();
    } else last = now;
  }, { capture: true });
}
