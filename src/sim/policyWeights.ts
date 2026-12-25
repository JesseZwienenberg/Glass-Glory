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
      0.3697,
      0.215,
      0.0403,
      -0.0185,
      -0.0056,
      -0.0129,
      -0.0023,
      -0.0721,
      -0.012,
      -0.0196,
      0.0008,
      0.0833,
      0.0643,
      -0.0161,
      0.0466,
      0.0141,
      0,
      0.0147
    ],
    [
      0.4522,
      0.0895,
      0.0386,
      -0.0609,
      0.0499,
      -0.0281,
      -0.0303,
      0.0375,
      -0.0103,
      -0.0069,
      0.0101,
      0.0048,
      0.0136,
      0.0563,
      -0.0697,
      -0.0108,
      0.0345,
      0.0118
    ],
    [
      0.3569,
      0.2379,
      0.0416,
      -0.0019,
      0.0265,
      0.0122,
      0.0518,
      0.1712,
      0.0204,
      -0.0175,
      0.007,
      0.0205,
      0.1281,
      -0.0545,
      0.1011,
      -0.0065,
      0,
      -0.0169
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0547,
    ground: 0.0169,
    chiquita: -0.0019,
    lob: 0.0498,
    bajada: 0.0006,
    boast: -0.0046,
    volley: 0.0381,
    block: 0.013,
    bandeja: 0.0214,
    vibora: 0.0277,
    smash: -0.0274,
    kick: 0.0139,
    drop: 0.025
  },
  kind: [
    0.0083,
    0.0356,
    0.0178,
    0.0288,
    0.0274
  ]
};
