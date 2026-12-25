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
      0.2884,
      0.0197,
      -0.0244,
      -0.0361,
      0.0365,
      -0.0154,
      -0.02,
      0.0496,
      -0.044,
      0.1537,
      -0.0174,
      0.0205,
      0,
      -0.0122,
      0.0144
    ],
    [
      0.1386,
      0.0062,
      0.0199,
      0.0143,
      0.007,
      -0.108,
      -0.0205,
      -0.0033,
      -0.0317,
      0.0187,
      0.0066,
      0.2719,
      0.0391,
      0,
      -0.0047
    ],
    [
      0.3639,
      0.0552,
      -0.0265,
      0.0099,
      0.0379,
      0.0361,
      0.0644,
      0.0701,
      -0.0296,
      0.1501,
      -0.0046,
      -0.1077,
      0,
      0,
      -0.0223
    ]
  ],
  shot: {
    serve: 0,
    return: 0.006,
    ground: 0.0205,
    chiquita: -0.0043,
    lob: 0.0341,
    bajada: 0.0015,
    boast: -0.0202,
    volley: 0.0247,
    block: 0.0119,
    bandeja: 0.0565,
    vibora: 0.0228,
    smash: -0.0158,
    kick: -0.0272,
    drop: -0.0314
  },
  kind: [
    0.0199,
    0.0148,
    0.01,
    0.0178,
    0.0165
  ]
};
