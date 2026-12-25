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
      0.3621,
      0.0416,
      -0.0384,
      -0.0452,
      0.0602,
      -0.0378,
      0.0222,
      0.0397,
      -0.0091,
      0.1541,
      -0.0085,
      0.0002,
      0,
      -0.0126,
      0.0033
    ],
    [
      0.1976,
      0.019,
      -0.0137,
      0.0255,
      0.0119,
      -0.0152,
      -0.0402,
      0.0006,
      0.0029,
      0.056,
      0.0059,
      0.2502,
      0.0207,
      0,
      -0.0072
    ],
    [
      0.4546,
      0.0455,
      -0.0073,
      -0.0393,
      -0.0126,
      -0.0275,
      -0.0214,
      0.0312,
      0.0161,
      0.1025,
      0.0136,
      -0.1165,
      0,
      0,
      -0.0074
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0015,
    ground: 0.0333,
    chiquita: 0.0055,
    lob: 0.0417,
    bajada: -0.0324,
    boast: -0.022,
    volley: 0.0371,
    block: 0.0158,
    bandeja: 0.045,
    vibora: 0.0306,
    smash: -0.023,
    kick: -0.0072,
    drop: -0.0217
  },
  kind: [
    0.0285,
    0.0163,
    0.0169,
    0.0228,
    0.0169
  ]
};
