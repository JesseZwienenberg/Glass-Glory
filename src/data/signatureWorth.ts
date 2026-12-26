/** Written by `npm run calibrate:signatures`. Do not change it by hand. */

/** Points out of a hundred: what the upside of a signature brings at usual strength (`fitOf` is 1), and what its price costs. */
export const WORTH: Readonly<Record<string, { upside: number; price: number }>> = {
  whisperer: { upside: 0.54, price: 0.44 },
  moonball: { upside: 0.69, price: 0.51 },
  story: { upside: 0.68, price: 0.62 },
  hands: { upside: 0.55, price: 0.5 },
  nose: { upside: 0.63, price: 0.38 },
  fish: { upside: 0.62, price: 0.45 },
  corner: { upside: 0.52, price: 0.27 },
  swing: { upside: 0.54, price: 0.31 },
  still: { upside: 0.56, price: 0.35 },
  fence: { upside: 0.49, price: 0.44 },
  heavy: { upside: 0.64, price: 0.41 },
  first: { upside: 0.68, price: 0.56 },
  arm: { upside: 0.66, price: 0.6 },
  start: { upside: 0.68, price: 0.44 },
  diesel: { upside: 0.74, price: 0.48 },
  vanish: { upside: 0.74, price: 0.61 },
  low: { upside: 0.62, price: 0.36 },
  con: { upside: 0.59, price: 0.6 },
  ice: { upside: 0.74, price: 0.62 },
  eye: { upside: 0.62, price: 0.36 },
  record: { upside: 0.73, price: 0.54 },
  mouth: { upside: 0.63, price: 0.55 },
  shadow: { upside: 0.53, price: 0.41 },
  foul: { upside: 0.7, price: 0.58 },
};

/** For a signature that is about the weather: points on top of that, per unit of `strayOn` above an average evening. */
export const IN_THE_WIND: Readonly<Record<string, number>> = {
  foul: 1.23,
};
