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
      0.3968,
      0.2948,
      0.0119,
      -0.0297,
      -0.0149,
      0.0436,
      -0.1154,
      -0.0092,
      0.0014,
      -0.0082,
      0.0076,
      0.0326,
      0.0666,
      -0.0282,
      0.0504,
      -0.0182,
      0,
      -0.0102
    ],
    [
      0.3745,
      0.0145,
      0.0492,
      -0.0064,
      -0.0095,
      0.0374,
      -0.18,
      0.0882,
      0.0212,
      -0.0096,
      0.0018,
      0.0402,
      0,
      0.0197,
      0.0385,
      0.0027,
      0.0283,
      -0.0025
    ],
    [
      0.4154,
      0.1358,
      -0.0032,
      -0.0458,
      -0.0092,
      -0.0201,
      -0.0207,
      0.0143,
      0.0138,
      -0.0359,
      0.0185,
      0.049,
      0.0515,
      -0.0101,
      0.0571,
      -0.0605,
      0,
      -0.0341
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0212,
    ground: 0.0323,
    chiquita: 0.0036,
    lob: 0.0614,
    bajada: -0.0373,
    boast: -0.024,
    volley: 0.0308,
    block: 0,
    bandeja: 0.0695,
    vibora: 0.0381,
    smash: -0.0299,
    kick: -0.0361,
    drop: -0.011
  },
  kind: [
    -0.0046,
    0.0286,
    0.0282,
    0.0203,
    0.0461
  ]
};
