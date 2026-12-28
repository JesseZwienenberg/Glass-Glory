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
      0.3655,
      0.3523,
      0.0737,
      -0.0794,
      -0.0183,
      0.0001,
      -0.1077,
      0,
      0.0269,
      -0.0114,
      0.0133,
      0.1234,
      0.1886,
      0.0454,
      0.0255,
      -0.0978,
      0,
      -0.0012,
      0.0511,
      0.0935,
      0,
      0
    ],
    [
      0.2174,
      0.0115,
      0.3112,
      0.02,
      -0.0065,
      0.021,
      -0.1135,
      0,
      0.0486,
      -0.1222,
      -0.0005,
      0.0693,
      -0.1566,
      0.1395,
      0.0152,
      -0.0439,
      0.0827,
      0.0005,
      -0.0957,
      -0.0006,
      0,
      0
    ],
    [
      0.3709,
      0.2854,
      0.1528,
      -0.0499,
      -0.0739,
      -0.0503,
      -0.0464,
      0,
      0.0744,
      -0.0665,
      0.0041,
      0.0754,
      0.0488,
      0.0063,
      -0.0044,
      -0.106,
      0,
      0.0147,
      0.0841,
      0.0426,
      0.0579,
      0.4051
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0072,
    ground: 0.0057,
    chiquita: 0.0071,
    lob: 0.0601,
    bajada: -0.0042,
    boast: -0.0384,
    volley: 0.0359,
    block: 0,
    bandeja: 0.0689,
    vibora: 0.0459,
    smash: -0.0511,
    kick: -0.0417,
    drop: -0.0008,
    rulo: 0.0151
  },
  kind: [
    0.0012,
    0.0352,
    0.0495,
    0.0447,
    -0.0117,
    0,
    -0.0236
  ]
};
