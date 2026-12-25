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
      0.392,
      0.2616,
      0.0496,
      -0.0028,
      0.0131,
      0.0511,
      -0.0681,
      -0.0357,
      -0.0038,
      -0.0009,
      0.0083,
      0.0308,
      0.0863,
      0.0138,
      0.0727,
      -0.0297,
      0,
      -0.0052
    ],
    [
      0.3759,
      -0.0725,
      0.1545,
      -0.037,
      0.0036,
      0.0183,
      -0.0972,
      0.0436,
      0.0272,
      -0.0133,
      -0.0024,
      0.1324,
      -0.0384,
      0.0199,
      0.003,
      -0.0191,
      0.0266,
      0.0226
    ],
    [
      0.2669,
      0.3459,
      0.0259,
      0.1158,
      0.005,
      0.0818,
      0.0286,
      0.3729,
      0.1032,
      -0.0035,
      0.0075,
      0.0318,
      0.0933,
      -0.0297,
      0.1242,
      -0.0255,
      0,
      -0.0178
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0344,
    ground: 0.0156,
    chiquita: 0.0228,
    lob: 0.0571,
    bajada: -0.0127,
    boast: -0.0195,
    volley: 0.0319,
    block: -0.0045,
    bandeja: 0.0235,
    vibora: 0.0377,
    smash: -0.056,
    kick: 0.0215,
    drop: 0.0205
  },
  kind: [
    -0.0031,
    0.0194,
    0.0301,
    0.0272,
    0.0298
  ]
};
