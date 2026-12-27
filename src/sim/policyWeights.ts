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
      0.4001,
      0.2814,
      0.0446,
      -0.0416,
      -0.0163,
      -0.0143,
      -0.0363,
      0.0429,
      0.0154,
      -0.0077,
      0.0137,
      0.0594,
      0.0727,
      0.0038,
      0.0205,
      -0.0284,
      0,
      -0.005,
      0.0563
    ],
    [
      0.3797,
      -0.0019,
      0.1067,
      -0.0385,
      0.0189,
      0.0184,
      -0.1421,
      -0.0705,
      0.0132,
      -0.018,
      0.0019,
      0.0499,
      0,
      0.033,
      -0.0221,
      -0.0021,
      0.0493,
      -0.006,
      0.1373
    ],
    [
      0.3921,
      0.1542,
      0.0612,
      -0.0288,
      -0.0115,
      -0.0401,
      -0.0193,
      0.0225,
      -0.024,
      -0.0465,
      0.0101,
      0.0243,
      0.0858,
      -0.0194,
      0.0886,
      -0.0594,
      0,
      0.0163,
      0.0937
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0157,
    ground: 0.01,
    chiquita: -0.0104,
    lob: 0.0568,
    bajada: -0.0181,
    boast: -0.0188,
    volley: 0.034,
    block: 0,
    bandeja: 0.0576,
    vibora: 0.0323,
    smash: -0.0588,
    kick: -0.0121,
    drop: 0.0088,
    rulo: 0.0202
  },
  kind: [
    -0.0004,
    0.0253,
    0.0266,
    0.0261,
    0.0396
  ]
};
