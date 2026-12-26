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
      0.3659,
      0.3167,
      0.0288,
      -0.0224,
      -0.0161,
      0.0721,
      -0.1195,
      0.0507,
      0.0127,
      -0.0205,
      0.012,
      0.0584,
      0.0498,
      0.035,
      0.0453,
      -0.0099,
      0,
      -0.0025,
      0.0865
    ],
    [
      0.4099,
      0,
      0.0772,
      -0.0409,
      0.0287,
      0.0114,
      -0.1501,
      0.0013,
      0.0109,
      -0.0142,
      0.0077,
      0.1247,
      -0.0006,
      0.055,
      -0.0375,
      -0.0034,
      0.0408,
      0.0155,
      0.0654
    ],
    [
      0.4464,
      0.0754,
      0.0253,
      -0.108,
      -0.0516,
      -0.1007,
      -0.0515,
      0.0231,
      -0.0498,
      -0.0193,
      0.0148,
      0.0826,
      -0.0142,
      0.0087,
      -0.0142,
      -0.0184,
      0,
      -0.0147,
      0.1978
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0048,
    ground: 0.0115,
    chiquita: 0.0044,
    lob: 0.0747,
    bajada: -0.0135,
    boast: -0.0337,
    volley: 0.03,
    block: 0,
    bandeja: 0.112,
    vibora: 0.0531,
    smash: -0.0704,
    kick: -0.0501,
    drop: 0.0091,
    rulo: 0.05
  },
  kind: [
    0.009,
    0.0293,
    0.0262,
    0.0221,
    0.0356
  ]
};
