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
  /** A kick from too far back to get it over the fence, at people who are at the back themselves. */
  back: Worth;
} = {
  shot: {
    smash: [-0.06, 0.146],
    kick: [-0.054, 0.17],
    rulo: [-0.044, 0.047],
    vibora: [-0.008, 0.063],
    bandeja: [-0.012, 0.034],
  },
  air: [0.05, -0.05],
  past: [0.054, -0.106],
  volley: [-0.011, -0.015],
  behind: [-0.016, -0.004],
  back: [-0.108, 0.082],
};
