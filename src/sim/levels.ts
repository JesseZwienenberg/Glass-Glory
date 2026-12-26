/** All level boundaries of the game. Level n runs from n - 0.5 up to n + 0.5. */
export const LEVELS = {
  start: 8.4,
  top: 1,
  bottom: 8,
  /** The best and the worst rating there is. */
  best: 0,
  worst: 8.95,
  halfWidth: 0.5,
} as const;

/** The level that goes with a rating. A rating of exactly n + 0.5 has reached level n. */
export function levelOf(rating: number): number {
  const level = Math.ceil(rating - LEVELS.halfWidth - 1e-9);
  return Math.max(LEVELS.top, Math.min(LEVELS.bottom, level));
}

export const reachesLevel = (rating: number, level: number): boolean => rating <= level + LEVELS.halfWidth + 1e-9;
