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
      0.3827,
      0.2829,
      0.0533,
      0.0037,
      0.0016,
      0.0476,
      -0.014,
      -0.0848,
      0.0193,
      -0.0167,
      0.0112,
      0.0716,
      0.0872,
      0.0041,
      0.0614,
      -0.0127,
      0,
      -0.0071
    ],
    [
      0.3564,
      0.0017,
      0.0907,
      0.0005,
      0.0249,
      0.002,
      0.0201,
      0.061,
      0.0215,
      -0.0228,
      0.0074,
      0.0426,
      0.0365,
      -0.0146,
      0.0395,
      -0.0088,
      0.0331,
      0.0143
    ],
    [
      0.3872,
      0.2467,
      -0.0497,
      0.0313,
      0.0263,
      0.0438,
      -0.008,
      0.2774,
      0.0273,
      -0.0204,
      0.02,
      0.0306,
      0.1268,
      -0.0327,
      0.0739,
      -0.0352,
      0,
      -0.019
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0364,
    ground: 0.0044,
    chiquita: 0.0089,
    lob: 0.0468,
    bajada: 0.0288,
    boast: -0.0112,
    volley: 0.0081,
    block: -0.0154,
    bandeja: 0.0316,
    vibora: 0.0501,
    smash: -0.0484,
    kick: 0.0054,
    drop: 0.0399
  },
  kind: [
    -0.0024,
    0.0218,
    0.0272,
    0.0249,
    0.0412
  ]
};
