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
      0.3984,
      0.2723,
      0.0475,
      -0.0319,
      -0.0036,
      -0.0082,
      -0.0276,
      0.07,
      0.0285,
      -0.0271,
      0.0079,
      0.0743,
      0.0552,
      0.0272,
      0.0093,
      -0.0252,
      0,
      -0.01,
      0.0911
    ],
    [
      0.399,
      -0.0018,
      0.1094,
      -0.0828,
      0.0417,
      0.0253,
      -0.1782,
      0.0305,
      0.0078,
      0.0003,
      0.0061,
      0.061,
      0,
      0.035,
      -0.0305,
      0.0062,
      0.0345,
      -0.0117,
      0.1687
    ],
    [
      0.4387,
      0.1005,
      0.0698,
      -0.0334,
      -0.0267,
      -0.0277,
      0.0184,
      0.0549,
      -0.0024,
      -0.0168,
      0.0027,
      0.0082,
      0.063,
      -0.0225,
      0.0202,
      -0.0224,
      0,
      0.0069,
      0.1302
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0183,
    ground: 0.0223,
    chiquita: 0.012,
    lob: 0.0611,
    bajada: -0.0393,
    boast: -0.0212,
    volley: 0.0435,
    block: 0,
    bandeja: 0.0446,
    vibora: 0.0187,
    smash: -0.0279,
    kick: -0.0102,
    drop: -0.017,
    rulo: 0.0187
  },
  kind: [
    0.0109,
    0.0272,
    0.0278,
    0.0247,
    0.033
  ]
};
