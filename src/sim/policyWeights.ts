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
      0.3339,
      0.3573,
      0.0407,
      -0.0681,
      -0.0232,
      -0.0262,
      -0.0243,
      0,
      0.0261,
      -0.0093,
      0.0176,
      0.1292,
      0.1502,
      0.0232,
      0.0574,
      -0.0508,
      0,
      -0.0082,
      0.0982,
      -0.0188,
      0,
      -0.038
    ],
    [
      0.2296,
      0.0226,
      0.1755,
      0.0078,
      0.0465,
      0.0572,
      -0.096,
      0,
      0.0736,
      -0.0361,
      0.0106,
      0.0173,
      -0.2031,
      0.0818,
      0.0013,
      -0.0164,
      0.0586,
      0.0023,
      0.0018,
      0,
      0,
      0
    ],
    [
      0.4082,
      0.258,
      0.1613,
      -0.0428,
      -0.1219,
      -0.0435,
      -0.0254,
      0,
      0.0612,
      -0.0341,
      0.0128,
      0.0634,
      0.0336,
      0.0807,
      0.011,
      -0.0831,
      0,
      -0.0052,
      0.115,
      0.0113,
      0.0321,
      0
    ]
  ],
  shot: {
    serve: 0,
    return: -0.006,
    ground: 0.0077,
    chiquita: -0.0038,
    lob: 0.0541,
    bajada: -0.0077,
    boast: -0.0312,
    volley: 0.0372,
    block: 0,
    bandeja: 0.0678,
    vibora: 0.0352,
    smash: -0.072,
    kick: -0.0124,
    drop: 0.006,
    rulo: 0.0221
  },
  kind: [
    -0.0259,
    0.0529,
    0.0507,
    0.0474,
    -0.0055,
    0,
    -0.0225
  ]
};
