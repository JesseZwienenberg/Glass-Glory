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
      0.3928,
      0.3286,
      0.0478,
      -0.0665,
      -0.0233,
      0.0023,
      -0.0789,
      0,
      0.0279,
      -0.0189,
      0.0113,
      0.1351,
      0.1227,
      0.0308,
      0.0451,
      -0.0979,
      0,
      -0.0012,
      0.0997,
      0.0474,
      0,
      0
    ],
    [
      0.2271,
      0.0082,
      0.1431,
      0.0508,
      -0.0296,
      0.0927,
      -0.1547,
      0.0028,
      0.0789,
      -0.0231,
      0.0022,
      0.0609,
      -0.1115,
      0.0754,
      0.0711,
      -0.0381,
      0.0434,
      -0.0136,
      0.0527,
      -0.0021,
      0,
      0
    ],
    [
      0.3744,
      0.2702,
      0.1045,
      -0.0203,
      -0.0717,
      -0.0356,
      -0.0256,
      0,
      0.0749,
      -0.0487,
      0.0128,
      0.0903,
      0.1119,
      0.023,
      0.0401,
      -0.0813,
      0,
      0.0162,
      0.0871,
      0.016,
      0.0027,
      0.2777
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0033,
    ground: 0.0125,
    chiquita: -0.0058,
    lob: 0.064,
    bajada: 0.0283,
    boast: -0.0413,
    volley: 0.0265,
    block: 0,
    bandeja: 0.0527,
    vibora: 0.0221,
    smash: -0.0167,
    kick: -0.0221,
    drop: -0.0255,
    rulo: 0.0015
  },
  kind: [
    -0.008,
    0.0364,
    0.0435,
    0.0433,
    -0.0033,
    0,
    -0.0259,
    0.0134
  ]
};
