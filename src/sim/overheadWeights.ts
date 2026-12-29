import type { Shot } from './types.ts';

/** What something is worth in chance to win the point: at level 0, and how much that changes up to level 5. */
export type Worth = readonly [top: number, more: number];

/**
 * What the fit in `policyWeights.ts` misses about overheads, because it is the same for every level and hardly looks at where everybody stands. At
 * level 0 it thought to win 74 points in 100 with a kick from far back at people who had stayed at the back, and won 49, against 59 with a bandeja.
 * Over people who had just come to the net a kick won 53 there, and a bandeja into the space behind them 70. Fitted on rollouts by
 * `npm run train:overheads`, which has to run again after `npm run train`.
 */
export const OVERHEADS: {
  shot: Partial<Record<Shot, Worth>>;
  /** Taking a lob out of the air rather than letting it go: set by hand, on matches against computer players without it. */
  air: Worth;
  /** A ball that nobody gets to, one that is taken out of the air, and every metre behind whoever has to answer it. */
  past: Worth;
  volley: Worth;
  behind: Worth;
  /** A kick from too far back to get it over the fence, and what it is worth on top of that when the others are at the back themselves. */
  long: Worth;
  back: Worth;
} = {
  shot: {
    smash: [-0.063, 0.148],
    kick: [-0.062, 0.225],
    rulo: [-0.049, 0.053],
    vibora: [-0.01, 0.063],
    bandeja: [-0.013, 0.034],
  },
  air: [0.05, -0.05],
  past: [0.068, -0.121],
  volley: [-0.01, -0.017],
  behind: [-0.018, -0.002],
  long: [0.007, -0.087],
  back: [-0.152, 0.121],
};
