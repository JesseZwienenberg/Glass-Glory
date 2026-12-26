/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred that a signature wins: for somebody of usual strength at what it leans on, and what one more whole signature adds (`fitOf`). */
export const WORTH: Readonly<Record<string, { usual: number; stronger: number }>> = {};

/** For a signature that is about the weather: points on top of that, per unit of `strayOn` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {};
