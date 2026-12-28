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
      0.3667,
      0.3476,
      0.0671,
      -0.053,
      -0.0179,
      -0.0119,
      -0.0273,
      0,
      0.0293,
      -0.0373,
      0.0149,
      0.1229,
      0.1694,
      -0.0063,
      0.0625,
      -0.0924,
      0,
      -0.0044,
      0.0475,
      0.0693,
      0,
      0
    ],
    [
      0.255,
      0.0483,
      0.187,
      -0.0047,
      0.0137,
      0.0554,
      -0.1312,
      0,
      0.0465,
      -0.0294,
      -0.0033,
      0.07,
      -0.1421,
      0.0645,
      0.0318,
      -0.0244,
      0.0563,
      -0.0213,
      0.0408,
      -0.0003,
      0,
      0
    ],
    [
      0.3787,
      0.2801,
      0.1386,
      -0.0185,
      -0.033,
      0.0044,
      -0.0202,
      0,
      0.0863,
      -0.0271,
      0.0113,
      0.1051,
      0.0955,
      0.0531,
      0.0149,
      -0.081,
      0,
      0.0035,
      0.117,
      0.0437,
      0.0585,
      0.339
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0046,
    ground: 0.017,
    chiquita: 0.0048,
    lob: 0.0712,
    bajada: -0.009,
    boast: -0.0457,
    volley: 0.0271,
    block: 0,
    bandeja: 0.0487,
    vibora: 0.0236,
    smash: -0.0219,
    kick: -0.0169,
    drop: -0.0078,
    rulo: 0.0045
  },
  kind: [
    -0.0052,
    0.0345,
    0.0407,
    0.0402,
    0.0102,
    0,
    -0.0204
  ]
};
