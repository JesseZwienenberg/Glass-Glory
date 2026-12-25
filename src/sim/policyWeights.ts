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
      0.3571,
      0.1985,
      0.0336,
      -0.0143,
      -0.0175,
      0.0905,
      -0.1506,
      -0.075,
      -0.0156,
      -0.0201,
      0.0076,
      0.0916,
      0.0722,
      0.0639,
      0.0581,
      -0.0313,
      0,
      0.0416
    ],
    [
      0.4558,
      0.0496,
      0.1022,
      -0.0253,
      -0.077,
      -0.0166,
      -0.1826,
      0.0735,
      -0.0215,
      -0.0051,
      0.0014,
      0.0968,
      0.0079,
      0.1207,
      -0.0748,
      -0.0092,
      0.0328,
      0.0036
    ],
    [
      0.3286,
      0.2824,
      -0.0051,
      0.069,
      -0.0356,
      0.0202,
      -0.0087,
      0.2156,
      0.0679,
      -0.0243,
      0.002,
      0.0028,
      0.0302,
      -0.0862,
      0.0623,
      -0.0015,
      0,
      -0.0149
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0441,
    ground: 0.0208,
    chiquita: -0.0181,
    lob: 0.0644,
    bajada: -0.0077,
    boast: -0.0188,
    volley: 0.0389,
    block: 0.0114,
    bandeja: 0.0123,
    vibora: 0.063,
    smash: -0.0269,
    kick: -0.0155,
    drop: 0.0345
  },
  kind: [
    0.0073,
    0.0275,
    0.0289,
    0.0249,
    0.0255
  ]
};
