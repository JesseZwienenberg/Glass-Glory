import type { Shot } from './types.ts';

/**
 * What the AI expects from a shot that lands in, in chance to win the point.
 * Fitted on rollouts by `npm run train`; do not edit by hand.
 */
export const WEIGHTS: {
  features: number[];
  shot: Partial<Record<Shot, number>>;
  kind: number[];
} = {
  features: [
    0.3302,
    0.0304,
    -0.0152,
    -0.0362,
    0.0689,
    -0.0884,
    0.0121,
    0.022,
    0.004,
    0.1172,
    -0.0046,
    0.0925,
    0.0149,
    0.0059
  ],
  shot: {
    serve: 0,
    return: -0.0145,
    ground: 0.0249,
    chiquita: 0.0474,
    lob: -0.0083,
    bajada: -0.0037,
    boast: -0.0453,
    volley: 0.0138,
    block: 0.0035,
    bandeja: 0.0135,
    vibora: 0.0094,
    smash: -0.027,
    kick: 0.0036,
    drop: -0.0007
  },
  kind: [
    -0.0063,
    0.0045,
    0.0049,
    0.0076,
    0.0058
  ]
};
