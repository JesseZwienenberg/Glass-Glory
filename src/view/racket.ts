/** The shapes of a padel racket, for the figure on court and for the picture in the shop. */
import type { RacketKind } from '../data/rackets.ts';

/** Metres above the hand. */
export const HEAD_MIDDLE = 0.245;

/**
 * The edge of the head, anticlockwise from the bottom, in metres around the hand. A power racket is a
 * diamond with its weight high, a control racket is round, and the rest is a drop in between.
 */
export function headOutline(kind: RacketKind, n: number, scale = 1): [x: number, y: number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const low = Math.max(0, -s);
    if (kind === 'power') {
      const corner = s > 0 ? 1 + 0.1 * Math.sin(2 * a) ** 2 : 1;
      return [c * 0.13 * (1 - 0.52 * low ** 1.15) * corner * scale, HEAD_MIDDLE + s * (0.137 + 0.043 * low) * corner * scale];
    }
    if (kind === 'control') return [c * 0.134 * (1 - 0.34 * low ** 2.4) * scale, HEAD_MIDDLE + s * (0.142 + 0.03 * low) * scale];
    return [c * 0.128 * (1 - 0.42 * low ** 1.6) * scale, HEAD_MIDDLE + s * (0.15 + 0.03 * low) * scale];
  });
}

/** Where the holes are, in steps around the middle of the head. */
export const HOLES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [0, -2]] as const;
export const HOLE = { gap: 0.037, radius: 0.0095, middle: 0.25 } as const;
