import type { Shot } from './types.ts';

/** What something is worth in chance to win the point: at level 0, and how much that changes up to level 5. */
export type Worth = readonly [top: number, more: number];

/**
 * What the fit in `policyWeights.ts` misses about overheads, because it is the same for every level and hardly looks at who is still walking up. At
 * level 0 it thought to win 65 points in 100 with a kick over people who had just come to the net, and won 50, against 75 with a bandeja into the space
 * behind them. Fitted on rollouts by `npm run train:overheads`, which has to run again after `npm run train`.
 */
export const OVERHEADS: {
  shot: Partial<Record<Shot, Worth>>;
  /** Taking a lob out of the air rather than letting it go: set by hand, on matches against computer players without it. */
  air: Worth;
  /** A ball that nobody gets to, one that is taken out of the air, and every metre behind whoever has to answer it. */
  past: Worth;
  volley: Worth;
  behind: Worth;
} = {
  shot: {
    smash: [-0.052, 0.139],
    kick: [-0.059, 0.18],
    rulo: [-0.065, 0.073],
    vibora: [0.007, 0.049],
    bandeja: [-0.006, 0.031],
  },
  air: [0.05, -0.05],
  past: [0.067, -0.111],
  volley: [-0.006, -0.022],
  behind: [-0.02, -0.001],
};
