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

export function guardTaps(): void {
  let last: Tap | null = null;
  addEventListener('click', (e) => {
    // Keys and screen readers have no place on the screen, and choose what they press.
    if (e.detail === 0 || !(e.target instanceof Element)) return;
    const now: Tap = { at: e.timeStamp, x: e.clientX, y: e.clientY, on: e.target.closest('button, a, label, input') ?? e.target };
    if (strayed(last, now)) {
      e.stopPropagation();
      e.preventDefault();
    } else last = now;
  }, { capture: true });
}
