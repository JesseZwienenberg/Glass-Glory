import type { Shot } from './types.ts';

/**
 * What the AI expects from a shot that lands in, in chance to win the point.
 * Fitted on rollouts by `npm run train`; do not edit by hand.
 */
export const WEIGHTS: {
  /** One list per family: drives, lobs and overheads. */
  features: number[][];
  shot: Partial<Record<Shot, number>>;
  kind: number[];
} = {
  features: [
    [
      0.3397,
      0.3537,
      0.0647,
      -0.0548,
      -0.0345,
      0.0102,
      -0.079,
      0,
      0.028,
      -0.0117,
      0.0102,
      0.1037,
      0.1402,
      0.0054,
      0.0621,
      -0.0711,
      0,
      -0.0012,
      0.116,
      0.0753,
      0.0092,
      -0.0016
    ],
    [
      0.2007,
      0.0047,
      0.1789,
      0.008,
      -0.0156,
      0.0936,
      -0.2716,
      0,
      0.0445,
      -0.0265,
      0.0044,
      0.0931,
      -0.2928,
      0.1624,
      0.0773,
      -0.0259,
      0.0498,
      0.0125,
      0.0178,
      0.0007,
      0,
      0
    ],
    [
      0.3802,
      0.2909,
      0.1273,
      -0.0255,
      -0.0511,
      -0.0141,
      -0.0455,
      0,
      0.1016,
      -0.0182,
      0.0035,
      0.1099,
      0.0726,
      0.0251,
      -0.0007,
      -0.1033,
      0,
      0.0097,
      0.1072,
      0.0252,
      0.1272,
      0.4812
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0041,
    ground: 0.0032,
    chiquita: -0.0093,
    lob: 0.0703,
    bajada: 0.0254,
    boast: -0.0503,
    volley: 0.025,
    block: 0,
    bandeja: 0.0613,
    vibora: 0.0321,
    smash: -0.0527,
    kick: -0.0508,
    drop: -0.0063,
    rulo: 0.0481
  },
  kind: [
    -0.0226,
    0.0506,
    0.0603,
    0.0542,
    -0.0057,
    0,
    -0.0447
  ]
};
