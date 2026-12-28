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
      0.3502,
      0.3427,
      0.0558,
      -0.0615,
      -0.0291,
      -0.0007,
      -0.0635,
      0,
      0.0252,
      -0.0195,
      0.0089,
      0.1002,
      0.1407,
      0.0177,
      0.0527,
      -0.062,
      0,
      -0.0068,
      0.0831,
      0.1021,
      0.0001,
      0
    ],
    [
      0.207,
      -0.0021,
      0.2063,
      0.0011,
      0.0219,
      0.0924,
      -0.2193,
      0,
      0.063,
      -0.0424,
      -0.0006,
      0.1272,
      -0.2662,
      0.1702,
      0.0714,
      -0.0242,
      0.0409,
      0.0059,
      0.0227,
      -0.0004,
      0,
      0
    ],
    [
      0.3951,
      0.2667,
      0.1144,
      -0.0379,
      -0.0558,
      -0.0248,
      -0.0239,
      0,
      0.0608,
      -0.0314,
      0.0077,
      0.0637,
      0.0476,
      -0.0095,
      0.0032,
      -0.0944,
      0,
      0.0215,
      0.0558,
      0.0479,
      0.1102,
      0.4619
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0061,
    ground: 0.0077,
    chiquita: -0.0086,
    lob: 0.0669,
    bajada: 0.0043,
    boast: -0.0462,
    volley: 0.0292,
    block: 0,
    bandeja: 0.065,
    vibora: 0.0365,
    smash: -0.0511,
    kick: -0.0517,
    drop: -0.0036,
    rulo: 0.0407
  },
  kind: [
    -0.0113,
    0.0447,
    0.0463,
    0.0415,
    -0.0052,
    0,
    -0.0208
  ]
};
