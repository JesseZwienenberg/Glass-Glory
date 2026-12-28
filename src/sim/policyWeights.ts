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
      0.358,
      0.3334,
      0.0389,
      -0.0659,
      -0.0242,
      -0.0073,
      -0.0466,
      0,
      0.0224,
      -0.0156,
      0.0127,
      0.1039,
      0.1576,
      0.0248,
      0.0287,
      -0.0645,
      0,
      -0.0024,
      0.0518,
      0.0317,
      -0.0034,
      -0.025
    ],
    [
      0.2461,
      0.0224,
      0.2109,
      0,
      0.0114,
      0.047,
      -0.1094,
      0.0003,
      0.0597,
      -0.0405,
      0.0053,
      0.0565,
      -0.1298,
      0.1123,
      0.0013,
      -0.0221,
      0.0645,
      0.0001,
      -0.0088,
      -0.0002,
      0,
      0
    ],
    [
      0.3519,
      0.3171,
      0.1082,
      -0.0296,
      -0.0573,
      0.0065,
      -0.0162,
      0,
      0.0561,
      -0.042,
      0.0126,
      0.0538,
      0.0672,
      0.0285,
      0.0549,
      -0.0632,
      0,
      0.0313,
      0.0755,
      0.0467,
      0.0428,
      -0.0844
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0018,
    ground: 0.0134,
    chiquita: -0.0008,
    lob: 0.0612,
    bajada: -0.0155,
    boast: -0.0366,
    volley: 0.0416,
    block: 0,
    bandeja: 0.0463,
    vibora: 0.0347,
    smash: -0.0509,
    kick: -0.0025,
    drop: -0.0047,
    rulo: 0.0076
  },
  kind: [
    -0.0109,
    0.0458,
    0.052,
    0.0439,
    -0.0051,
    0,
    -0.0301
  ]
};
