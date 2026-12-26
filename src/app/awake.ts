/** Keeps the screen on while a match waits for a decision. */
import { effect, type ReadonlySignal } from '@preact/signals';

/** Whoever has not touched the phone for this long has put it down. */
const PATIENCE = 4 * 60_000;

export function stayAwake(thinking: ReadonlySignal<boolean>): void {
  if (!('wakeLock' in navigator)) return;
  let lock: WakeLockSentinel | null = null;
  let asking = false;
  let touched = 0;
  let timer = 0;

  const wanted = (): boolean => thinking.peek() && !document.hidden && Date.now() - touched < PATIENCE;
  const look = async (): Promise<void> => {
    if (asking) return;
    if (!wanted()) {
      void lock?.release();
      lock = null;
    } else if (!lock || lock.released) {
      asking = true;
      // The phone may say no, for example when the battery is low.
      lock = await navigator.wakeLock.request('screen').catch(() => null);
      asking = false;
      if (lock && !wanted()) void look();
    }
  };
  const touch = (): void => {
    touched = Date.now();
    clearTimeout(timer);
    timer = window.setTimeout(() => void look(), PATIENCE + 100);
    void look();
  };
  addEventListener('pointerdown', touch);
  // The phone takes the lock away when the game goes out of view.
  document.addEventListener('visibilitychange', () => (document.hidden ? void look() : touch()));
  effect(() => {
    void thinking.value;
    void look();
  });
}
