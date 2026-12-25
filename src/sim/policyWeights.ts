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
      0.3864,
      0.1811,
      0.0435,
      -0.0191,
      -0.0153,
      0.0613,
      -0.0882,
      -0.0024,
      -0.0157,
      -0.0119,
      0.0087,
      0.061,
      0.0565,
      -0.0077,
      0.0353,
      -0.0505,
      0,
      0.0315
    ],
    [
      0.4409,
      0.0958,
      0.0196,
      -0.0279,
      -0.0269,
      -0.0013,
      -0.1542,
      0.0491,
      -0.0117,
      -0.0166,
      0.0003,
      0.0676,
      0.0005,
      0.0444,
      -0.0527,
      -0.0166,
      0.0426,
      0.0118
    ],
    [
      0.324,
      0.2746,
      0.0141,
      0.0783,
      -0.0227,
      0.0451,
      0.0049,
      0.1758,
      0.0775,
      0.0031,
      -0.0137,
      -0.0089,
      0.0973,
      -0.0307,
      0.0363,
      -0.0127,
      0,
      -0.0148
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0521,
    ground: 0.0234,
    chiquita: -0.0093,
    lob: 0.0614,
    bajada: -0.0062,
    boast: -0.0173,
    volley: 0.0442,
    block: 0.0198,
    bandeja: 0.0014,
    vibora: 0.0659,
    smash: -0.0364,
    kick: 0.0015,
    drop: 0.0188
  },
  kind: [
    0.0083,
    0.0302,
    0.0251,
    0.0274,
    0.0241
  ]
};
