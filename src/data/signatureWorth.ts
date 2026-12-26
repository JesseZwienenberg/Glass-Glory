/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred that a signature wins: at usual strength, and what every whole signature on top of that adds (`fitOf`). */
export const WORTH: Readonly<Record<string, { usual: number; stronger: number }>> = {
  whisperer: { usual: 0.41, stronger: 0.51 },
  moonball: { usual: 0.42, stronger: 1.18 },
  story: { usual: 0.31, stronger: 1.64 },
  hands: { usual: 0.36, stronger: 0.65 },
  nose: { usual: 0.54, stronger: 0.97 },
  fish: { usual: 0.56, stronger: 0.83 },
  corner: { usual: 0.45, stronger: 0.41 },
  swing: { usual: 0.29, stronger: 0.68 },
  still: { usual: 0.51, stronger: 1.07 },
  fence: { usual: 0.34, stronger: 0.77 },
  heavy: { usual: 0.12, stronger: 0.8 },
  first: { usual: 0.4, stronger: 1.48 },
  arm: { usual: 0.25, stronger: 1.01 },
  start: { usual: 0.42, stronger: 0.5 },
  diesel: { usual: 0.47, stronger: 0.74 },
  vanish: { usual: 0.47, stronger: 0.87 },
  low: { usual: 0.49, stronger: 0.63 },
  con: { usual: 0.53, stronger: 0.48 },
  ice: { usual: 0.48, stronger: 0.91 },
  eye: { usual: 0.5, stronger: 0.56 },
  record: { usual: 0.19, stronger: 0.76 },
  mouth: { usual: 0.39, stronger: 0.74 },
  shadow: { usual: 0.36, stronger: 1.03 },
  foul: { usual: 0.23, stronger: 0.88 },
};

/** For a signature that is about the weather: points on top of that, per unit of `strayOn` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
  foul: 2.29,
};
