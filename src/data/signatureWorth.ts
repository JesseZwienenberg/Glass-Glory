/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred that a signature wins: at usual strength, and what every whole signature on top of that adds (`fitOf`). */
export const WORTH: Readonly<Record<string, { usual: number; stronger: number }>> = {
  whisperer: { usual: 0.39, stronger: 0.65 },
  moonball: { usual: 0.42, stronger: 0.98 },
  story: { usual: 0.32, stronger: 1.45 },
  hands: { usual: 0.38, stronger: 0.63 },
  nose: { usual: 0.41, stronger: 0.03 },
  fish: { usual: 0.54, stronger: 0.99 },
  corner: { usual: 0.44, stronger: 0.32 },
  swing: { usual: 0.31, stronger: 0.82 },
  still: { usual: 0.53, stronger: 0.9 },
  fence: { usual: 0.32, stronger: 0.74 },
  heavy: { usual: 0.14, stronger: 0.9 },
  first: { usual: 0.36, stronger: 1.34 },
  arm: { usual: 0.27, stronger: 1.09 },
  start: { usual: 0.39, stronger: 0.56 },
  diesel: { usual: 0.58, stronger: 0.8 },
  vanish: { usual: 0.42, stronger: 1.06 },
  low: { usual: 0.51, stronger: 0.8 },
  con: { usual: 0.6, stronger: 0.43 },
  ice: { usual: 0.44, stronger: 1.09 },
  eye: { usual: 0.48, stronger: 0.57 },
  record: { usual: 0.2, stronger: 0.79 },
  mouth: { usual: 0.47, stronger: 0.54 },
  shadow: { usual: 0.3, stronger: 1.11 },
  foul: { usual: 0.27, stronger: 0.95 },
};

/** For a signature that is about the weather: points on top of that, per unit of `strayOn` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
  foul: 2.21,
};
