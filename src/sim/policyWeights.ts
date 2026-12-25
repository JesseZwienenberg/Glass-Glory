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
      0.3534,
      0.1997,
      0.0365,
      -0.0417,
      0.0117,
      0.0451,
      -0.0778,
      0.1024,
      -0.0221,
      -0.0173,
      0.0093,
      0.1241,
      0.0814,
      0.0791,
      0.0722,
      -0.0366,
      0,
      0.0346
    ],
    [
      0.4283,
      0.1078,
      0.0149,
      -0.0641,
      0.0135,
      -0.0186,
      -0.124,
      0.0219,
      -0.0165,
      -0.0063,
      0.0054,
      0.1242,
      0.0015,
      0.0527,
      -0.0178,
      -0.0122,
      0.0233,
      0.0123
    ],
    [
      0.3195,
      0.2907,
      0.0199,
      0.0897,
      -0.0439,
      0.0327,
      0.0047,
      0.2031,
      0.0702,
      0.0069,
      0.0041,
      -0.0205,
      0.08,
      -0.013,
      0.068,
      -0.0175,
      0,
      -0.0315
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0544,
    ground: 0.0249,
    chiquita: -0.0048,
    lob: 0.0616,
    bajada: -0.0166,
    boast: -0.0187,
    volley: 0.0447,
    block: 0.0194,
    bandeja: 0.0124,
    vibora: 0.0572,
    smash: -0.0433,
    kick: 0.0057,
    drop: 0.0221
  },
  kind: [
    0.0087,
    0.0277,
    0.0257,
    0.0248,
    0.0232
  ]
};
