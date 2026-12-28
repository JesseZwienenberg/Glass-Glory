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
      0.387,
      0.3173,
      0.0311,
      -0.046,
      -0.0249,
      -0.0037,
      -0.0325,
      0.0292,
      0.0159,
      -0.0058,
      0.0114,
      0.0619,
      0.1135,
      0.0564,
      0.0107,
      -0.0308,
      0,
      -0.0071,
      0.077,
      -0.12
    ],
    [
      0.3358,
      0.1233,
      0.1644,
      0,
      -0.0434,
      0.0281,
      -0.1283,
      0.0113,
      0.0192,
      -0.0218,
      0.0093,
      0.0164,
      0.014,
      0.0892,
      -0.0031,
      -0.0146,
      0.0635,
      -0.0044,
      0.0866,
      -0.12
    ],
    [
      0.3891,
      0.1866,
      0.066,
      -0.033,
      -0.0367,
      0.0013,
      -0.0471,
      0.0428,
      -0.0085,
      -0.0519,
      0.0063,
      0.0121,
      0.1062,
      -0.0037,
      0.063,
      -0.0375,
      0,
      0.015,
      0.0527,
      -0.12
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0121,
    ground: 0.0194,
    chiquita: -0.0132,
    lob: 0.0587,
    bajada: -0.0118,
    boast: -0.0251,
    volley: 0.0436,
    block: 0,
    bandeja: 0.0712,
    vibora: 0.0273,
    smash: -0.0495,
    kick: -0.029,
    drop: -0.0113,
    rulo: 0.0189
  },
  kind: [
    -0.003,
    0.025,
    0.0253,
    0.022,
    0.0419,
    0,
    0
  ]
};
