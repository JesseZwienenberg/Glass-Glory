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
      0.3672,
      0.202,
      0.0521,
      -0.0061,
      -0.013,
      0.0942,
      -0.1404,
      -0.0039,
      -0.028,
      -0.0297,
      0.004,
      0.0709,
      0.0813,
      0.0398,
      0.0737,
      -0.0517,
      0,
      0.0307
    ],
    [
      0.3593,
      0.1376,
      0.0196,
      -0.0267,
      0.004,
      0.0307,
      -0.1551,
      0.0624,
      -0.0076,
      -0.0111,
      0.0057,
      -0.0206,
      0.0167,
      0.029,
      0.0368,
      -0.0134,
      0.045,
      0.0137
    ],
    [
      0.4299,
      0.1782,
      0.0189,
      -0.0066,
      0.0028,
      -0.0427,
      -0.0095,
      0.1046,
      -0.0144,
      -0.0245,
      0.0058,
      -0.0171,
      0.0292,
      -0.0082,
      0.0113,
      -0.0365,
      0,
      -0.0296
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0642,
    ground: 0.0238,
    chiquita: -0.0137,
    lob: 0.0542,
    bajada: 0.0052,
    boast: -0.0183,
    volley: 0.0331,
    block: 0.006,
    bandeja: 0.0123,
    vibora: 0.072,
    smash: -0.042,
    kick: 0.0007,
    drop: 0.0465
  },
  kind: [
    0.0071,
    0.0255,
    0.0232,
    0.024,
    0.0359
  ]
};
