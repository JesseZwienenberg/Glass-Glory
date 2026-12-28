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
      0.3732,
      0.3191,
      0.0407,
      -0.0746,
      -0.027,
      -0.0212,
      -0.0508,
      0,
      0.0125,
      -0.0157,
      0.0098,
      0.1079,
      0.1948,
      0.0242,
      0.011,
      -0.0543,
      0,
      -0.0077,
      0.0461,
      0.0202,
      -0.12
    ],
    [
      0.2422,
      -0.0065,
      0.2596,
      0.0437,
      -0.0485,
      0.0247,
      -0.1433,
      0.0006,
      0.0388,
      -0.0459,
      0.0012,
      0.0605,
      -0.1271,
      0.1358,
      0.0014,
      -0.0176,
      0.058,
      -0.0018,
      0.0827,
      0,
      -0.12
    ],
    [
      0.4071,
      0.2672,
      0.1102,
      -0.0528,
      -0.0252,
      0.008,
      -0.036,
      0,
      0.0585,
      -0.066,
      0.0031,
      0.0535,
      0.0404,
      0.0064,
      0.0544,
      -0.0773,
      0,
      0.0125,
      0.0562,
      0.0434,
      -0.12
    ]
  ],
  shot: {
    serve: 0,
    return: 0.0045,
    ground: 0.0039,
    chiquita: -0.0233,
    lob: 0.082,
    bajada: 0.0059,
    boast: -0.0578,
    volley: 0.0377,
    block: 0,
    bandeja: 0.0546,
    vibora: 0.0305,
    smash: -0.0266,
    kick: -0.0387,
    drop: 0.0086,
    rulo: 0.0209
  },
  kind: [
    -0.0377,
    0.0416,
    0.0512,
    0.0416,
    0.0056,
    0,
    0
  ]
};
