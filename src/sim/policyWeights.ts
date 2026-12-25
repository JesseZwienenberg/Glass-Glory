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
      0.365,
      0.038,
      -0.0414,
      -0.0322,
      0.0143,
      0.006,
      -0.0308,
      0.0403,
      -0.0348,
      0.1515,
      -0.012,
      0.04,
      0,
      -0.0096,
      -0.0035
    ],
    [
      0.2095,
      0.0278,
      -0.0179,
      -0.0047,
      0.0145,
      -0.0778,
      -0.0475,
      0.0007,
      -0.009,
      0.035,
      0.0082,
      0.2694,
      0.0231,
      0,
      -0.0134
    ],
    [
      0.4556,
      0.0431,
      -0.0207,
      -0.0572,
      0.0215,
      0.0366,
      0.0237,
      0.0144,
      -0.0305,
      0.1213,
      -0.0058,
      -0.0946,
      0,
      0,
      -0.0262
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0004,
    ground: 0.0176,
    chiquita: 0.0053,
    lob: 0.028,
    bajada: -0.0005,
    boast: -0.007,
    volley: 0.0202,
    block: 0.003,
    bandeja: 0.0486,
    vibora: 0.0372,
    smash: -0.0299,
    kick: -0.0104,
    drop: -0.0086
  },
  kind: [
    0.017,
    0.0196,
    0.0181,
    0.0198,
    0.0286
  ]
};
