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
      0.3641,
      0.3063,
      0.0039,
      -0.0101,
      -0.0025,
      0.042,
      -0.0248,
      0.0344,
      -0.0094,
      -0.012,
      0.0103,
      0.0813,
      0.079,
      0.0209,
      0.1242,
      -0.0266,
      0,
      -0.0023
    ],
    [
      0.4233,
      -0.0005,
      0.0179,
      0.0161,
      -0.0535,
      0.0096,
      -0.0959,
      0.0262,
      0.0032,
      -0.0286,
      0.0091,
      0.0914,
      0,
      0.025,
      -0.0255,
      -0.0092,
      0.0185,
      0.0155
    ],
    [
      0.3406,
      0.2911,
      -0.0154,
      0.0196,
      -0.0084,
      0.0322,
      0.0334,
      0.1237,
      0.0258,
      -0.0112,
      -0.0016,
      0.0257,
      0.0862,
      0.0104,
      0.133,
      -0.0199,
      0,
      -0.0168
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0091,
    ground: 0.0174,
    chiquita: -0.0086,
    lob: 0.0648,
    bajada: -0.004,
    boast: -0.0225,
    volley: 0.0084,
    block: 0.0062,
    bandeja: 0.0295,
    vibora: 0.0352,
    smash: -0.0297,
    kick: -0.001,
    drop: 0.0081
  },
  kind: [
    0.0066,
    0.0276,
    0.0219,
    0.0292,
    0.0274
  ]
};
