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
      0.371,
      0.298,
      0.0063,
      -0.0037,
      -0.0067,
      0.0002,
      -0.0075,
      0.0151,
      0.0069,
      -0.0301,
      0.0156,
      0.0166,
      0.0796,
      0.0312,
      0.091,
      -0.0285,
      0,
      -0.0119,
      0.0802
    ],
    [
      0.3357,
      0,
      0.0036,
      0.0076,
      -0.0239,
      0.0422,
      -0.1133,
      0.0313,
      0.0302,
      -0.0154,
      0.0007,
      0.0713,
      0,
      0.038,
      0.0439,
      0.0038,
      0.0274,
      0.0035,
      0.1581
    ],
    [
      0.3807,
      0.1778,
      0.0071,
      -0.0453,
      -0.0092,
      -0.0371,
      -0.0006,
      0.0269,
      0.002,
      -0.0075,
      0.0132,
      0.04,
      0.05,
      0.0315,
      0.0588,
      -0.0407,
      0,
      -0.0064,
      0.1289
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0142,
    ground: 0.0046,
    chiquita: -0.0031,
    lob: 0.059,
    bajada: -0.0157,
    boast: -0.0255,
    volley: 0.024,
    block: 0,
    bandeja: 0.0747,
    vibora: 0.029,
    smash: -0.0707,
    kick: -0.0166,
    drop: 0.0132,
    rulo: 0.0216
  },
  kind: [
    0.0117,
    0.0273,
    0.0224,
    0.021,
    0.0264
  ]
};
