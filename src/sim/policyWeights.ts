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
      0.3859,
      0.2524,
      0.0489,
      -0.0159,
      0.0168,
      0.0202,
      0.0038,
      0.0076,
      -0.0044,
      -0.0075,
      0.0085,
      0.0597,
      0.0927,
      0.006,
      0.0731,
      -0.0207,
      0,
      0.0011
    ],
    [
      0.3922,
      0.0062,
      0.1122,
      -0.0118,
      0.0063,
      0.0063,
      -0.05,
      0.0293,
      0.0132,
      -0.0099,
      0.0136,
      0.0213,
      -0.0597,
      0.0575,
      -0.012,
      -0.0115,
      0.0302,
      0.0199
    ],
    [
      0.328,
      0.2666,
      0.0571,
      0.0622,
      0.0188,
      0.0659,
      0.0242,
      0.2381,
      0.0663,
      -0.0377,
      -0.0001,
      0.0068,
      0.1004,
      0.0095,
      0.0768,
      -0.0279,
      0,
      -0.0138
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0385,
    ground: 0.0193,
    chiquita: 0.0052,
    lob: 0.0531,
    bajada: 0.0036,
    boast: -0.0139,
    volley: 0.0181,
    block: -0.0057,
    bandeja: 0.0277,
    vibora: 0.0448,
    smash: -0.0465,
    kick: 0.0067,
    drop: 0.0366
  },
  kind: [
    0.0011,
    0.0257,
    0.0249,
    0.0272,
    0.0317
  ]
};
