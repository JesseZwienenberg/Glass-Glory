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
      0.3396,
      0.2174,
      0.0651,
      -0.0156,
      -0.0046,
      0.0471,
      -0.0891,
      0.0322,
      -0.0096,
      -0.006,
      0.0006,
      0.0888,
      0.0642,
      0.0463,
      0.0824,
      -0.0234,
      0,
      0.0176
    ],
    [
      0.458,
      -0.0023,
      0.058,
      -0.0143,
      -0.0183,
      -0.0415,
      -0.0802,
      0.0984,
      -0.0209,
      -0.0125,
      0.0069,
      0.038,
      0,
      0.0317,
      -0.0854,
      -0.0128,
      0.0437,
      0.0107
    ],
    [
      0.337,
      0.2438,
      0.0172,
      0.024,
      -0.0013,
      0.0149,
      0.018,
      0.1903,
      0.0337,
      -0.0075,
      0.008,
      0.0287,
      0.1207,
      -0.0515,
      0.0673,
      -0.0303,
      0,
      -0.0063
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0618,
    ground: 0.0226,
    chiquita: -0.0116,
    lob: 0.0697,
    bajada: -0.0008,
    boast: -0.0239,
    volley: 0.0375,
    block: 0.017,
    bandeja: 0.0052,
    vibora: 0.0529,
    smash: -0.0271,
    kick: 0.0027,
    drop: 0.0311
  },
  kind: [
    0.0168,
    0.0292,
    0.0239,
    0.0266,
    0.0169
  ]
};
