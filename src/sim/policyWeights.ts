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
      0.3807,
      0.294,
      0.005,
      -0.018,
      0.0013,
      0.0638,
      -0.0857,
      -0.0212,
      -0.0199,
      -0.0176,
      0.0099,
      0.0703,
      0.1166,
      0.0221,
      0.1056,
      -0.0203,
      0,
      -0.0085
    ],
    [
      0.4331,
      0,
      0.03,
      -0.0342,
      -0.0347,
      -0.0123,
      -0.0966,
      0.1075,
      -0.0108,
      -0.0198,
      0.0059,
      0.117,
      0,
      0.0493,
      -0.02,
      -0.0007,
      0.0096,
      0.0156
    ],
    [
      0.3502,
      0.3076,
      0.0029,
      0.0117,
      -0.012,
      0.0091,
      0.018,
      0.1398,
      0.0176,
      -0.0277,
      0.0164,
      0.0191,
      0.1101,
      0.0194,
      0.1132,
      -0.0196,
      0,
      -0.0315
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0234,
    ground: 0.0135,
    chiquita: 0.0053,
    lob: 0.0606,
    bajada: -0.0027,
    boast: -0.0173,
    volley: 0.0081,
    block: -0.0014,
    bandeja: 0.0427,
    vibora: 0.0336,
    smash: -0.0464,
    kick: 0.005,
    drop: -0.0081
  },
  kind: [
    0.0055,
    0.0322,
    0.0246,
    0.0246,
    0.0296
  ]
};
