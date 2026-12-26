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
      0.4077,
      0.2529,
      0.0235,
      -0.0344,
      -0.0113,
      0.0413,
      -0.1294,
      0.0684,
      0.0017,
      -0.0118,
      0.004,
      0.056,
      0.0389,
      0.0022,
      0.0325,
      -0.0195,
      0,
      -0.0068,
      0.0352
    ],
    [
      0.3508,
      0.001,
      0.0768,
      -0.0529,
      0.0409,
      0.0341,
      -0.1274,
      -0.0484,
      0.0178,
      -0.0284,
      0.0026,
      0.0453,
      0,
      0.0938,
      0.0284,
      0.0102,
      0.0382,
      0.0055,
      0.0496
    ],
    [
      0.4276,
      0.133,
      0.0838,
      -0.014,
      -0.0094,
      -0.0424,
      -0.0617,
      0.0499,
      0.0036,
      -0.0382,
      -0.0047,
      -0.0022,
      0.1157,
      -0.0405,
      0.0115,
      -0.0135,
      0,
      -0.01,
      0.0867
    ]
  ],
  shot: {
    serve: 0,
    return: 0.009,
    ground: 0.0171,
    chiquita: -0.0078,
    lob: 0.0634,
    bajada: 0.0071,
    boast: -0.0283,
    volley: 0.0333,
    block: 0,
    bandeja: 0.055,
    vibora: 0.038,
    smash: -0.0598,
    kick: -0.0224,
    drop: -0.018,
    rulo: 0.032
  },
  kind: [
    0.0159,
    0.0309,
    0.0196,
    0.0254,
    0.0269
  ]
};
