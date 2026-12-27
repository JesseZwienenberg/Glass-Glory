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
      0.3894,
      0.2995,
      0.0351,
      -0.045,
      -0.0152,
      0.01,
      -0.0285,
      0.0241,
      0.0268,
      -0.0197,
      0.0153,
      0.0643,
      0.0946,
      0.0277,
      0.0203,
      -0.041,
      0,
      -0.015,
      0.0754
    ],
    [
      0.3876,
      -0.0036,
      0.1461,
      -0.0287,
      -0.018,
      0.0246,
      -0.1784,
      -0.0107,
      0.0199,
      -0.0104,
      0.0092,
      0.1116,
      0.0022,
      0.0688,
      -0.0592,
      -0.0109,
      0.0531,
      -0.0154,
      0.1598
    ],
    [
      0.4136,
      0.133,
      0.0567,
      -0.0341,
      -0.02,
      -0.0038,
      -0.0391,
      0.0438,
      -0.0002,
      -0.0349,
      -0.0048,
      0.0141,
      0.0904,
      -0.0322,
      0.0209,
      -0.0401,
      0,
      0.0087,
      0.1159
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0161,
    ground: 0.013,
    chiquita: -0.0097,
    lob: 0.0643,
    bajada: -0.0047,
    boast: -0.0256,
    volley: 0.0408,
    block: 0,
    bandeja: 0.063,
    vibora: 0.0341,
    smash: -0.0626,
    kick: -0.0115,
    drop: -0.0166,
    rulo: 0.0184
  },
  kind: [
    0.0098,
    0.027,
    0.0275,
    0.0232,
    0.0315
  ]
};
