/**
 * Landscape for a phone that doesn't turn the picture by itself: its rotation is locked, or the game was installed when it could
 * only be upright. Android renews such a copy when it likes. Full screen a page may choose how it lies, but only after a tap, so
 * when the phone is held on its side and the picture stays upright a button offers it.
 */
import { computed, signal } from '@preact/signals';
import { wide } from './shape.ts';

/** Which side of the picture is up: 0 is the top, 1 the right, -1 the left. */
export type Up = -1 | 0 | 1;

/** One way has to be this much more up than the other, and the phone may not lie flat: then it says nothing. */
const CLEARLY = 1.7;
const STANDS = 0.42;

/** From what a phone says about how it is held (`beta` and `gamma`, in degrees), and how far its picture is turned (`angle`). */
export function upOf(beta: number, gamma: number, angle: number): Up | null {
  const rad = Math.PI / 180;
  // Up, along the short side of the phone to the right and along the long one to the top.
  const x = -Math.cos(beta * rad) * Math.sin(gamma * rad);
  const y = Math.sin(beta * rad);
  const [sin, cos] = [Math.sin(angle * rad), Math.cos(angle * rad)];
  const right = x * cos - y * sin;
  const top = x * sin + y * cos;
  if (Math.abs(right) > STANDS && Math.abs(right) > CLEARLY * Math.abs(top)) return right > 0 ? 1 : -1;
  return Math.abs(top) > STANDS && Math.abs(top) > CLEARLY * Math.abs(right) ? 0 : null;
}

/** So long it has to be held like that, in milliseconds: a phone that turns the picture by itself has done that by then. */
const SURE = 900;
/** And so long the offer stays. Whoever plays lying down has seen it by then. */
const OFFERS = 12_000;

interface Turns { lock?: (to: string) => Promise<void>; unlock?: () => void; angle: number }
const orientation = (): Turns | undefined => window.screen.orientation as Turns | undefined;

/** A phone or tablet that lets a page choose. Others only have the switch of the phone itself. */
export const canTurn = (): boolean => document.fullscreenEnabled && typeof orientation()?.lock === 'function' && matchMedia('(pointer: coarse)').matches;

/** How it is held for sure, seen from the picture. */
const up = signal<Up>(0);
/** We have turned the picture. */
export const turned = signal(false);
/** The phone has been held along with the picture since. */
let along = false;
const offered = signal(false);
/** Which way the offer has to be read, or 0 when there is none. */
export const offer = computed<Up>(() => (offered.value && !wide.value && !turned.value ? up.value : 0));

export async function turn(): Promise<void> {
  along = false;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await orientation()!.lock!('landscape');
    turned.value = true;
  } catch {
    // It may not after all.
    turnBack();
  }
  offered.value = false;
}

/** Without full screen the phone decides again how the picture lies. */
export function turnBack(): void {
  turned.value = false;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

/** Follows how the phone is held. Called once at the start. */
export function watchTurns(): void {
  if (!canTurn()) return;
  let held = { beta: 0, gamma: 0 };
  let now: Up = 0;
  let timer = 0;
  let ends = 0;
  const settle = (): void => {
    up.value = now;
    if (turned.peek()) {
      if (now === 0) along = true;
      // Held upright again.
      else if (along) turnBack();
      return;
    }
    offered.value = now !== 0;
    clearTimeout(ends);
    if (now !== 0) ends = window.setTimeout(() => { offered.value = false; }, OFFERS);
  };
  const look = (): void => {
    const next = upOf(held.beta, held.gamma, orientation()!.angle);
    if (next === null || next === now) return;
    now = next;
    clearTimeout(timer);
    timer = window.setTimeout(settle, SURE);
  };
  addEventListener('deviceorientation', ({ beta, gamma }) => {
    if (beta === null || gamma === null) return;
    held = { beta, gamma };
    look();
  });
  window.screen.orientation.addEventListener('change', look);
  // The back button leaves full screen as well.
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) turned.value = false;
  });
}
