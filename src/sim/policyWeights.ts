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
      0.3667,
      0.3614,
      0.0786,
      -0.0569,
      -0.0171,
      0.039,
      -0.11,
      0,
      0.0227,
      -0.0267,
      0.0095,
      0.1099,
      0.175,
      0.0589,
      0.0672,
      -0.0954,
      0,
      -0.0023,
      0.0768,
      0.0734,
      0,
      0.0042
    ],
    [
      0.2449,
      0.0505,
      0.1809,
      0.0239,
      -0.0053,
      0.0767,
      -0.2186,
      0,
      0.0528,
      -0.0397,
      -0.0064,
      0.0472,
      -0.1234,
      0.1361,
      0.0812,
      -0.0429,
      0.0463,
      -0.019,
      0.0896,
      -0.0001,
      0,
      0
    ],
    [
      0.3795,
      0.2589,
      0.1683,
      -0.0581,
      -0.0457,
      -0.0471,
      -0.0742,
      0,
      0.057,
      -0.0315,
      0.0043,
      0.0934,
      0.1442,
      -0.0277,
      0.0205,
      -0.0764,
      0,
      -0.008,
      0.1665,
      0.0273,
      0.016,
      0.2977
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0113,
    ground: 0.0049,
    chiquita: -0.0069,
    lob: 0.0575,
    bajada: 0.0305,
    boast: -0.033,
    volley: 0.0264,
    block: 0,
    bandeja: 0.0593,
    vibora: 0.0145,
    smash: -0.0323,
    kick: -0.0102,
    drop: -0.0068,
    rulo: 0.0067,
    tweener: 0,
    sidewall: -0.03,
    tapout: 0,
    touch: 0,
    hook: 0,
    front: 0
  },
  kind: [
    0.0031,
    0.0343,
    0.0482,
    0.0499,
    -0.0132,
    0,
    -0.0232,
    0,
    0,
    0,
    0,
    0,
    0
  ]
};
