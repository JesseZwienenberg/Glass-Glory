/** A serve that clips the tape and still lands in the box is played again. The umpire says so, and it stands on the screen for a moment. */
import { signal } from '@preact/signals';

/** Which let of this visit is on the screen, or 0. */
export const letCall = signal(0);

/** Milliseconds that the word is there. */
const SHOWN = 1100;
let nth = 0;
export function callLet(): void {
  const mine = ++nth;
  letCall.value = mine;
  setTimeout(() => {
    if (letCall.peek() === mine) letCall.value = 0;
  }, SHOWN);
}
