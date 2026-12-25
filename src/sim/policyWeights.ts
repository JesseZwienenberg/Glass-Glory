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
      0.3515,
      0.0424,
      -0.051,
      -0.0422,
      0.0564,
      -0.0163,
      -0.0311,
      0.0381,
      -0.0135,
      0.1635,
      0.0015,
      0.0002,
      0,
      0.0028,
      0.0042
    ],
    [
      0.2736,
      -0.0118,
      0.0127,
      -0.0072,
      -0.0127,
      -0.052,
      0.0007,
      -0.0004,
      -0.0098,
      0.0105,
      0.018,
      0.1645,
      0.026,
      0,
      0.0011
    ],
    [
      0.4285,
      0.0722,
      -0.0316,
      0.0033,
      0.02,
      -0.0006,
      -0.0243,
      0.0466,
      -0.0448,
      0.1727,
      0.0037,
      -0.1274,
      0,
      0,
      -0.0353
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0006,
    ground: 0.0282,
    chiquita: 0.0109,
    lob: 0.0344,
    bajada: 0.0024,
    boast: -0.0071,
    volley: 0.0198,
    block: -0.006,
    bandeja: 0.0577,
    vibora: 0.0366,
    smash: -0.017,
    kick: -0.0345,
    drop: -0.0207
  },
  kind: [
    0.0122,
    0.0308,
    0.0119,
    0.0198,
    0.0306
  ]
};
