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
      0.3905,
      0.3152,
      0.0454,
      -0.0521,
      -0.0253,
      0.0266,
      -0.0855,
      0.0586,
      0.0069,
      -0.0137,
      0.0142,
      0.0695,
      0.1417,
      0.0538,
      0.0442,
      -0.0473,
      0,
      -0.0102,
      0.02,
      0.0902,
      -0.12
    ],
    [
      0.3658,
      0.0742,
      0.1269,
      -0.0329,
      0.0101,
      0.0115,
      -0.1667,
      0.0404,
      0.0134,
      -0.0255,
      0.0059,
      0.108,
      0.0034,
      0.1698,
      -0.0263,
      -0.0167,
      0.0515,
      -0.0067,
      0.1184,
      -0.0014,
      -0.12
    ],
    [
      0.4011,
      0.1841,
      0.07,
      -0.0655,
      -0.0365,
      -0.011,
      -0.0593,
      0.0974,
      -0.0198,
      -0.0266,
      0.0015,
      0.0206,
      0.0808,
      0.0152,
      0.0468,
      -0.0481,
      0,
      -0.0089,
      0.0823,
      0.0351,
      -0.12
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0054,
    ground: 0.0194,
    chiquita: -0.0029,
    lob: 0.0641,
    bajada: -0.0125,
    boast: -0.0276,
    volley: 0.0191,
    block: 0,
    bandeja: 0.0837,
    vibora: 0.0409,
    smash: -0.068,
    kick: -0.0185,
    drop: 0.0106,
    rulo: 0.002
  },
  kind: [
    0.009,
    0.0368,
    0.0177,
    0.0211,
    0.0311,
    0,
    0
  ]
};
