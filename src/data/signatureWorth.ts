/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred: what the upside of a signature brings at usual strength (`fitOf` is 1), and what its price costs. */
export const WORTH: Readonly<Record<string, { upside: number; price: number }>> = {
  whisperer: { upside: 0.46, price: 0.49 },
  moonball: { upside: 0.61, price: 0.48 },
  story: { upside: 0.54, price: 0.42 },
  hands: { upside: 0.48, price: 0.35 },
  nose: { upside: 0.48, price: 0.39 },
  fish: { upside: 0.52, price: 0.39 },
  corner: { upside: 0.26, price: 0.09 },
  swing: { upside: 0.62, price: 0.26 },
  still: { upside: 0.29, price: 0.02 },
  fence: { upside: 0.37, price: 0.17 },
  heavy: { upside: 0.48, price: 0.44 },
  first: { upside: 0.71, price: 0.49 },
  arm: { upside: 0.81, price: 0.54 },
  start: { upside: 0.67, price: 0.31 },
  diesel: { upside: 0.48, price: 0.29 },
  vanish: { upside: 0.79, price: 0.58 },
  low: { upside: 0.71, price: 0.55 },
  con: { upside: 0.98, price: 0.74 },
  ice: { upside: 0.79, price: 0.59 },
  eye: { upside: 0.65, price: 0.45 },
  record: { upside: 0.75, price: 0.54 },
  mouth: { upside: 0.61, price: 0.41 },
  shadow: { upside: 0.48, price: 0.33 },
  foul: { upside: 0.62, price: 0.22 },
};

/** For a signature that is about the weather: points on top of that, per unit of `strayOn` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
  foul: 1.31,
};
