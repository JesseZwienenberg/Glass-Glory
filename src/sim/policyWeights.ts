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
      0.3807,
      0.2409,
      0.0311,
      0.0081,
      0.0161,
      0.0259,
      -0.0508,
      -0.1062,
      -0.0003,
      -0.018,
      0.0046,
      0.045,
      0.0897,
      0.0325,
      0.0691,
      -0.0131,
      0,
      -0.0026
    ],
    [
      0.3335,
      0.0405,
      0.1379,
      0.0617,
      0.0048,
      0.0459,
      -0.172,
      0.0848,
      0.0099,
      -0.0204,
      0.0085,
      -0.0317,
      -0.0349,
      0.0103,
      0.026,
      -0.0078,
      0.0417,
      0.0278
    ],
    [
      0.269,
      0.3739,
      0.0357,
      0.0718,
      0.046,
      0.078,
      0.0188,
      0.4089,
      0.0893,
      0.0031,
      0.0112,
      0.0502,
      0.1088,
      -0.0112,
      0.1416,
      -0.0527,
      0,
      -0.0073
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0426,
    ground: 0.011,
    chiquita: 0.0163,
    lob: 0.0534,
    bajada: -0.0038,
    boast: -0.02,
    volley: 0.0338,
    block: -0.0015,
    bandeja: 0.03,
    vibora: 0.0452,
    smash: -0.0632,
    kick: 0.015,
    drop: 0.0248
  },
  kind: [
    -0.0077,
    0.0295,
    0.0235,
    0.0184,
    0.0346
  ]
};
