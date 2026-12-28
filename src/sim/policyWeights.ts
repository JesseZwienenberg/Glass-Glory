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
      0.356,
      0.3443,
      0.0499,
      -0.0598,
      -0.0241,
      -0.0158,
      -0.036,
      0,
      0.0272,
      -0.0076,
      0.0151,
      0.1049,
      0.1577,
      0.0397,
      0.03,
      -0.0665,
      0,
      -0.0009,
      0.0243,
      0.0159,
      0,
      -0.0053
    ],
    [
      0.262,
      0.0575,
      0.1911,
      -0.0182,
      0.0017,
      0.0326,
      -0.1377,
      0.0008,
      0.0308,
      -0.0371,
      0.0051,
      0.0346,
      -0.1415,
      0.141,
      0.0023,
      -0.0193,
      0.0692,
      -0.0012,
      0.0203,
      0,
      0,
      0
    ],
    [
      0.3553,
      0.2976,
      0.1099,
      -0.0507,
      -0.0389,
      -0.0141,
      -0.0452,
      0,
      0.0606,
      -0.0452,
      0.0111,
      0.0988,
      0.1052,
      0.0121,
      0.0492,
      -0.0858,
      0,
      0.0291,
      0.0919,
      0.0114,
      0.0478,
      0.0314
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0011,
    ground: 0.0089,
    chiquita: 0.0015,
    lob: 0.0652,
    bajada: -0.0107,
    boast: -0.039,
    volley: 0.0355,
    block: 0,
    bandeja: 0.0515,
    vibora: 0.0205,
    smash: -0.0488,
    kick: -0.0091,
    drop: -0.0007,
    rulo: 0.0214
  },
  kind: [
    -0.0102,
    0.0471,
    0.0478,
    0.0387,
    -0.0068,
    0,
    -0.0193
  ]
};
