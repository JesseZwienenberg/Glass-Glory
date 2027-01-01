/** What people do with their hands before a match: a wave, an arm around their partner, a racket to show. Places as in an `Act`: see `manner.ts`. */
import type { Act } from '../manner.ts';
import type { N3 } from '../motion.ts';
import { mix, smooth } from '../space.ts';

const sway = (t: number, each: number): number => Math.sin((t / each) * 2 * Math.PI);

/** The free hand is up, and waves. */
export const waves = (t: number): Act => ({
  l: [0.44 + 0.07 * sway(t, 0.62), 1.88, 0.12], bow: [0.9, -0.5, 0.1], palm: [[-0.28 * sway(t - 0.06, 0.62), -1, 0.05], [-1, 0, 0.15]],
});
/** So is the racket. */
export const lifts = (t: number): Act => ({ r: [-0.42, 1.78 + 0.03 * sway(t, 0.9), 0.14], d: [-0.12 + 0.24 * sway(t, 0.9), 1, 0.05], face: [0, 0, 1] });
/** Both hands, for everybody in the hall. */
export const salutes = (t: number): Act => ({ ...waves(t), ...lifts(t + 0.2) });
/** Applause of somebody with a racket in the other hand, for who came to watch. */
export const claps = (t: number): Act => {
  const k = 0.5 + 0.5 * sway(t, 0.42);
  return { r: [-0.13, 1.16, 0.32], d: [0.1, 0.95, 0.15], face: [1, 0, 0.1], l: [0.06 + 0.12 * k, 1.38, 0.33], bow: [0.8, -0.6, -0.1], palm: [[0.1, -0.75, -0.6], [0, 0.6, -0.8]] };
};
/** A thumb for a friend. */
export const points = (t: number): Act => ({ l: [0.3, 1.3 + 0.015 * sway(t, 0.8), 0.46], bow: [0.7, -0.7, -0.1], palm: [[0.15, -0.35, -0.9], [-0.5, 0.8, -0.2]] });

/** The racket stands in front of them, with its face to the camera. */
const SHOWS: readonly Pick<Act, 'r' | 'd' | 'face'>[] = [
  { r: [-0.16, 0.98, 0.3], d: [0.28, 0.95, 0.06], face: [0, 0.05, 1] },
  { r: [-0.2, 0.92, 0.27], d: [0.06, 0.98, 0.08], face: [0.15, 0, 1] },
  { r: [-0.14, 1.06, 0.28], d: [0.75, 0.62, 0.05], face: [0, 0.1, 1] },
];
/** For a photo. `beside`: how far to their free hand the partner stands, in metres, and how high those shoulders are, for an arm around them. */
export function poses(mood: number, beside: { far: number; high: number } | null): Act {
  const shows = SHOWS[Math.floor(mood * 0.999 * SHOWS.length)]!;
  if (!beside) return { ...shows, l: [0.25, 0.92, 0.05], bow: [0.7, 0, -0.7] };
  return { ...shows, l: [beside.far + 0.06, beside.high + 0.13, -0.07], bow: [0.45, 0.1, -0.9], palm: [[-0.72, 0.42, -0.55], [-0.5, 0.25, 0.83]] };
}
/** And after it: the racket says thank you, low enough to keep everybody's face in the picture. */
export const thanks = (a: Act, t: number, k: number): Act => (k <= 0 ? a : { ...a, r: between(a.r!, [a.r![0], a.r![1] + 0.07 + 0.03 * sway(t, 0.6), a.r![2] + 0.06], smooth(k)) });

/** A racket held out over the net, to touch the other ones. */
export const reaches = (k: number, tap: number): Act => ({ r: between([-0.2, 1.05, 0.3], [-0.1, 1.24, 0.5], smooth(k)), d: [0.12 + 0.1 * tap, 0.62, 0.72], face: [1, 0, 0] });
/** Something large in both hands. `half` is half of how wide it is. */
export const holdsUp = (half: number): Act => ({ r: [-half, 1.08, 0.36], l: [half, 1.08, 0.36], bow: [0.8, -0.5, -0.2], palm: [[0.1, -0.4, -0.9], [0, 0.9, -0.3]], d: [0, 0, 1] });
/** A phone, upright in front of the eyes. */
export const films = (t: number): Act => ({ l: [0.1, 1.6 + 0.006 * sway(t, 1.7), 0.42], bow: [0.6, -0.8, -0.1], palm: [[0.6, -0.8, 0], [0.8, 0.6, 0.05]] });
/** The umpire holds the coin, and it goes up at `k` = 0. */
export const tosses = (k: number): Act => ({ l: [0.12, 1.12 + 0.24 * smooth((k + 0.12) / 0.12) * (1 - smooth(k / 0.3)), 0.42], bow: [0.7, -0.6, -0.2], palm: [[0.1, -0.1, -1], [1, 0.1, 0]] });
/** The face of the racket lies flat in front of them, for a ball to bounce on. */
export const juggles = (k: number): Act => ({ r: [-0.3, 1.0 + 0.05 * k, 0.26], d: [0.3, -0.05, 0.95], face: [0, 1, 0], l: [0.3, 1.08, 0.1], bow: [0.8, -0.3, -0.5], nod: 0.28 });

const between = (a: N3, b: N3, k: number): N3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
