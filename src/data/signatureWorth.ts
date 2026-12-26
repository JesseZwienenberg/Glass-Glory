/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred that a signature wins: at usual strength, and what every whole signature on top of that adds (`fitOf`). */
export const WORTH: Readonly<Record<string, { usual: number; stronger: number }>> = {
  fish: { usual: 0.55, stronger: 0.43 },
  eye: { usual: 0.49, stronger: 0.22 },
  story: { usual: 0.62, stronger: 1.46 },
  still: { usual: 0.61, stronger: 0.84 },
  con: { usual: 0.53, stronger: 0.2 },
  ice: { usual: 0.49, stronger: 0.93 },
  vanish: { usual: 0.47, stronger: 1.03 },
  hands: { usual: 0.47, stronger: 0.95 },
  nose: { usual: 0.47, stronger: 0.26 },
  mouth: { usual: 0.47, stronger: 0.63 },
  low: { usual: 0.45, stronger: 0.77 },
  diesel: { usual: 0.44, stronger: 0.46 },
  start: { usual: 0.44, stronger: 0.77 },
  whisperer: { usual: 0.39, stronger: 0.72 },
  foul: { usual: 0.34, stronger: 0.51 },
  moonball: { usual: 0.34, stronger: 1.22 },
  arm: { usual: 0.33, stronger: 1.04 },
  corner: { usual: 0.33, stronger: 0.39 },
  shadow: { usual: 0.33, stronger: 1.3 },
  first: { usual: 0.33, stronger: 1.41 },
  fence: { usual: 0.31, stronger: 0.68 },
  swing: { usual: 0.29, stronger: 0.63 },
  record: { usual: 0.21, stronger: 0.92 },
  heavy: { usual: 0.16, stronger: 0.87 },
};

/** For a signature that is about the weather: points on top of that, per unit of `strayOn` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
  foul: 2.15,
};
