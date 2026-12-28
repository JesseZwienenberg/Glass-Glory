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
      0.3763,
      0.3642,
      0.0718,
      -0.0732,
      -0.0217,
      -0.0127,
      -0.0709,
      0,
      0.0281,
      -0.0059,
      0.0126,
      0.1059,
      0.1975,
      0.0415,
      0.0294,
      -0.1,
      0,
      -0.0014,
      0.0344,
      0.0982,
      0,
      0
    ],
    [
      0.2329,
      -0.0198,
      0.2939,
      -0.0022,
      -0.0117,
      0.0149,
      -0.1081,
      0,
      0.0433,
      -0.1096,
      -0.0048,
      0.1019,
      -0.1913,
      0.2438,
      -0.0018,
      -0.0435,
      0.0843,
      0.0066,
      -0.0902,
      -0.0006,
      0,
      0
    ],
    [
      0.3625,
      0.3103,
      0.118,
      -0.0622,
      -0.0602,
      -0.013,
      -0.025,
      0,
      0.0449,
      -0.0522,
      0.0182,
      0.096,
      0.0724,
      -0.0229,
      0.0431,
      -0.1042,
      0,
      0.0275,
      0.0533,
      -0.003,
      0.0358,
      0.3998
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0073,
    ground: 0.0076,
    chiquita: 0.0017,
    lob: 0.0662,
    bajada: 0.0009,
    boast: -0.0429,
    volley: 0.0299,
    block: 0,
    bandeja: 0.0679,
    vibora: 0.0475,
    smash: -0.0481,
    kick: -0.041,
    drop: 0.0048,
    rulo: 0.01
  },
  kind: [
    -0.0067,
    0.0274,
    0.0386,
    0.0365,
    0.0046,
    0,
    -0.0033
  ]
};
