/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred that a signature wins, per style in the order of `STYLES`. */
export const WORTH: Readonly<Record<string, readonly number[]>> = {};

/** What an evening adds to that: per unit of `strayOn`, or of tiredness at the start. `usual` is the average. */
export const EXTRA: Readonly<Record<string, { by: 'stray' | 'fatigue'; usual: number; worth: number }>> = {};
