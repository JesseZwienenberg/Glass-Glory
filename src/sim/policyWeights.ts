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
      0.3743,
      0.1988,
      0.0279,
      -0.029,
      -0.0125,
      0.0441,
      -0.0607,
      -0.0496,
      -0.0101,
      -0.0258,
      0.0024,
      0.1067,
      0.0628,
      0.113,
      0.0532,
      -0.0311,
      0,
      0.0302
    ],
    [
      0.4306,
      0.0362,
      -0.0063,
      -0.0475,
      -0.0281,
      0.0006,
      -0.1902,
      0.0856,
      -0.0171,
      -0.0187,
      0.0011,
      0.053,
      0.0075,
      0.0433,
      -0.0458,
      -0.008,
      0.0349,
      0.0093
    ],
    [
      0.3445,
      0.2636,
      0.0379,
      0.0653,
      -0.0052,
      0.0081,
      -0.0159,
      0.1802,
      0.074,
      0.0059,
      0.0037,
      0.0221,
      0.0714,
      0.0349,
      -0.0042,
      -0.0218,
      0,
      -0.0244
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0478,
    ground: 0.0062,
    chiquita: -0.0095,
    lob: 0.0611,
    bajada: 0.0293,
    boast: -0.018,
    volley: 0.0348,
    block: 0.0021,
    bandeja: 0.0082,
    vibora: 0.076,
    smash: -0.0401,
    kick: -0.0096,
    drop: 0.0225
  },
  kind: [
    0.003,
    0.0271,
    0.0301,
    0.0233,
    0.0315
  ]
};
