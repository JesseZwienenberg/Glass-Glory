import type { Shot } from './types.ts';

/** What something is worth in chance to win the point: at level 0, and how much that changes up to level 5. */
export type Worth = readonly [top: number, more: number];

/**
 * What the fit in `policyWeights.ts` misses about overheads, because it is the same for every level and hardly looks at where everybody stands. At
 * level 0 it thought to win 74 points in 100 with a kick from far back at people who had stayed at the back, and won 49, against 59 with a bandeja.
 * Over people who had just come to the net a kick won 53 there, and a bandeja into the space behind them 70. Fitted on rollouts by
 * `npm run train:overheads`, which has to run again after `npm run train`.
 *
 * What a bandeja is worth is by hand: 0.05 more than the fit said since `Rules.Viper`, and 0.1 since `Rules.Home`. Computer players hit it four times as often with that (33 in
 * 100 points at level 0, and 7 without it) and win as much (12,000 points at level 0 and at 3). Professional men hit it for 56 of 100 overheads.
 */
export interface Overheads {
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
  /** A kick and a rulo from close by at two people who walk up behind their lob: they stop it before it gets to the glass or the fence. By hand, on lobs played on twice. */
  met: Worth;
  stopped: Worth;
  /** A bandeja at those two: since `Rules.Pinned` it is too slow to get past them, and a víbora is not. By hand. */
  slow: Worth;
  /** A ball that has to be dug out right in front of the back glass: see `CRAFT.pinned`. By hand: in 24,000 points it changes nothing about who wins. */
  pinned: Worth;
  /** Close enough to the net to smash it away, and with the time for it: a smash or a kick there, and one of the calm ones. */
  close: Worth;
  calm: Worth;
}

/** Before `Rules.Hammer` nobody looked at that. */
const NOWHERE = { close: [0, 0], calm: [0, 0] } as const;

export const OVERHEADS: Overheads = {
  shot: {
    smash: [-0.005, 0.088],
    kick: [-0.025, 0.122],
    rulo: [0.009, 0.006],
    vibora: [0.023, 0.008],
    bandeja: [0.077, 0.025],
  },
  air: [0.05, -0.05],
  past: [0.005, -0.054],
  volley: [-0.053, 0.01],
  behind: [-0.02, -0.006],
  long: [-0.018, -0.023],
  back: [-0.056, 0.152],
  met: [-0.1, 0.06],
  stopped: [-0.02, 0],
  slow: [-0.1, 0.06],
  pinned: [0.05, 0],
  close: [0.2, 0],
  calm: [-0.07, 0.07],
};

/** From `Rules.Home` until `Rules.Hammer`, for old points: then they played a bandeja on half of the lobs that they could have smashed. */
export const OVERHEADS_CALM: Overheads = {
  shot: {
    smash: [-0.012, 0.101],
    kick: [-0.019, 0.129],
    rulo: [0, 0.001],
    vibora: [0.037, 0.023],
    bandeja: [0.103, 0.022],
  },
  air: [0.05, -0.05],
  past: [0.006, -0.045],
  volley: [-0.068, 0.03],
  behind: [-0.025, -0.002],
  long: [-0.039, 0.002],
  back: [-0.039, 0.091],
  met: [-0.1, 0.06],
  stopped: [-0.02, 0],
  slow: [-0.1, 0.06],
  pinned: [0.05, 0],
  ...NOWHERE,
};

/** From `Rules.Viper` until `Rules.Home`, for old points: then a kick hung in the air after the glass. */
export const OVERHEADS_HUNG: Overheads = {
  shot: {
    smash: [-0.063, 0.148],
    kick: [-0.062, 0.225],
    rulo: [-0.049, 0.053],
    vibora: [-0.01, 0.063],
    bandeja: [0.053, 0.02],
  },
  air: [0.05, -0.05],
  past: [0.068, -0.121],
  volley: [-0.01, -0.017],
  behind: [-0.018, -0.002],
  long: [0.007, -0.087],
  back: [-0.152, 0.121],
  met: [-0.1, 0.06],
  stopped: [-0.02, 0],
  slow: [-0.1, 0.06],
  pinned: [0.05, 0],
  ...NOWHERE,
};

/** From `Rules.Pinned` until `Rules.Viper`, which old points still need: then they played a bandeja half as often. */
export const OVERHEADS_SELDOM: Overheads = { ...OVERHEADS_HUNG, shot: { ...OVERHEADS_HUNG.shot, bandeja: [0.003, 0.02] } };

/** From `Rules.Between` until `Rules.Pinned`, for the same reason. */
export const OVERHEADS_FREE: Overheads = {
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
  met: [-0.1, 0.06],
  stopped: [-0.02, 0],
  slow: [0, 0],
  pinned: [0, 0],
  ...NOWHERE,
};

/** The same in points of before `Rules.Between`. Saved points of that day need it, so it stays as it is. */
export const OVERHEADS_BEFORE: Overheads = {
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
  met: [0, 0],
  stopped: [0, 0],
  slow: [0, 0],
  pinned: [0, 0],
  ...NOWHERE,
};
