/**
 * The main button of every screen is in the same place, so the second half of a double tap would
 * decide something nobody has seen yet. A quick second tap in the same place only counts on the
 * button that was there at the first one.
 */
const QUICK = 450;
const NEAR = 40;

export interface Tap { at: number; x: number; y: number; on: unknown }

/** Whoever taps something away that goes dark first may tap again. What comes out of the dark has to be seen for so long before that counts. */
const LOOKS = 900;
let cut = -Infinity;
/** What could be tapped away is over. What comes next counts as seen from its first picture on, which takes a slow phone a while. */
export const cameOut = (): void => {
  cut = Infinity;
  requestAnimationFrame(() => setTimeout(() => { cut = performance.now(); }));
};

/** Whether this tap was meant for what was here before. `out`: when something came out of the dark. */
export const strayed = (last: Tap | null, now: Tap, out = -Infinity): boolean =>
  last !== null && now.on !== last.on && Math.hypot(now.x - last.x, now.y - last.y) < NEAR
  && (now.at - last.at < QUICK || (out > last.at && now.at - out < LOOKS));

/** Milliseconds in which nobody can have seen what has just come up. */
const RISING = 350;
let risen = -Infinity;
/** The buttons of a stop come up by themselves, and maybe right under a thumb that was swiping. */
export const rising = (): void => {
  risen = performance.now();
};
export const unseen = (at: number, since: number): boolean => at - since < RISING;

/** Pixels that a finger may slip while it presses a button. */
const SLIP = 24;

/** Pixels that another finger has to move, and milliseconds that the first one has to be there, before that one is only holding on. */
const MOVES = 8;
const HOLDS = 200;
interface Finger { on: HTMLElement | null; x: number; y: number; at: number; alone: boolean; held: boolean }

/** A finger moves: whoever was on the screen before it is holding the phone, or is the thumb of a pinch. */
export function holdOn(fingers: Iterable<Finger>, one: Finger, x: number, y: number): void {
  if (Math.hypot(x - one.x, y - one.y) > MOVES) for (const p of fingers) p.held ||= p.at < one.at;
}

/** Whether a finger that is not alone on the screen presses its button when it goes up here. */
export const presses = (p: Finger, x: number, y: number, now: number): boolean =>
  !p.alone && !(p.held && now - p.at > HOLDS) && Math.hypot(x - p.x, y - p.y) <= SLIP;

/**
 * A browser only makes a click for a finger that is alone on the screen. A thumb that is still looking around should not keep the other one
 * from pressing a button, so with two of them we make the click ourselves.
 */
function manyFingers(): void {
  const down = new Map<number, Finger>();
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) down.clear();
    for (const p of down.values()) p.alone = false;
    const on = e.target instanceof Element ? e.target.closest<HTMLElement>('button, a, label') : null;
    down.set(e.pointerId, { on, x: e.clientX, y: e.clientY, at: e.timeStamp, alone: down.size === 0, held: false });
  }, { capture: true });
  addEventListener('pointermove', (e) => {
    const p = down.size > 1 && down.get(e.pointerId);
    if (p) holdOn(down.values(), p, e.clientX, e.clientY);
  }, { capture: true });
  addEventListener('pointerup', (e) => {
    const p = down.get(e.pointerId);
    down.delete(e.pointerId);
    if (!p?.on || p.on.matches(':disabled') || !presses(p, e.clientX, e.clientY, e.timeStamp)) return;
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

export function guardTaps(): void {
  manyFingers();
  addEventListener('pointerdown', (e) => {
    echo = strayed(last, { at: e.timeStamp, x: e.clientX, y: e.clientY, on: e.target instanceof Element ? e.target.closest('button, a, label, input') ?? e.target : null }, cut);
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
    if (twice(e) || strayed(last, now, cut) || (unseen(now.at, risen) && e.target.closest('.panel'))) {
      e.stopPropagation();
      e.preventDefault();
    } else last = now;
  }, { capture: true });
}
