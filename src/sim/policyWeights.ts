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
      0.3852,
      0.1394,
      0.0378,
      -0.0114,
      -0.0025,
      0.0692,
      -0.1085,
      -0.0521,
      -0.0162,
      -0.0077,
      0.0043,
      0.0451,
      0.0708,
      0.0826,
      0.0549,
      -0.014,
      0,
      0.0222
    ],
    [
      0.3959,
      0,
      0.0126,
      -0.0149,
      0.0089,
      0.0088,
      -0.0868,
      0.0553,
      0.0015,
      -0.0197,
      -0.0031,
      0.0467,
      0,
      0.0407,
      -0.016,
      0.0073,
      0.0085,
      0.0158
    ],
    [
      0.3102,
      0.2785,
      0.0023,
      0.0786,
      0.0282,
      0.0614,
      0.0231,
      0.1687,
      0.0737,
      -0.0189,
      0.0064,
      0.013,
      0.0721,
      -0.0066,
      0.1052,
      -0.0084,
      0,
      -0.0136
    ]
  ],
  shot: {
    serve: 0,
    return: -0.0195,
    ground: 0.0184,
    chiquita: -0.0041,
    lob: 0.0696,
    bajada: 0.0159,
    boast: -0.03,
    volley: 0.0205,
    block: 0.0037,
    bandeja: 0.0186,
    vibora: 0.018,
    smash: -0.0034,
    kick: -0.0022,
    drop: 0.0036
  },
  kind: [
    0.0168,
    0.0327,
    0.0179,
    0.0276,
    0.0142
  ]
};
