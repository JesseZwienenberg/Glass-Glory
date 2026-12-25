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
      0.3568,
      0.2998,
      0.0238,
      -0.0054,
      -0.0075,
      0.0867,
      -0.1204,
      -0.0273,
      -0.0072,
      -0.0068,
      0.0099,
      0.0679,
      0.0941,
      0.0464,
      0.1135,
      -0.0201,
      0,
      -0.0029
    ],
    [
      0.4094,
      0.0075,
      -0.0073,
      0.0108,
      -0.0606,
      -0.0023,
      -0.1588,
      0.0868,
      -0.0144,
      -0.0064,
      0.0098,
      0.0965,
      0,
      0.0029,
      -0.0166,
      -0.0004,
      0.0195,
      0.0149
    ],
    [
      0.3514,
      0.2911,
      -0.0221,
      0.0223,
      -0.0156,
      0.0153,
      0.017,
      0.1386,
      0.027,
      -0.026,
      0.0088,
      0.0242,
      0.0608,
      -0.0369,
      0.1089,
      -0.02,
      0,
      -0.0226
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0098,
    ground: 0.0066,
    chiquita: -0.0026,
    lob: 0.0747,
    bajada: -0.0141,
    boast: -0.0337,
    volley: 0.0059,
    block: 0.0036,
    bandeja: 0.0389,
    vibora: 0.0268,
    smash: -0.0435,
    kick: 0.0129,
    drop: 0.0266
  },
  kind: [
    0.0046,
    0.0293,
    0.0228,
    0.0245,
    0.0305
  ]
};
