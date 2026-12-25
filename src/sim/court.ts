/**
 * The court, in metres. x runs across (-5..5), y along (-10..10), z up; the net is at y = 0.
 * Team 0 always plays from y < 0 and faces +y. Team 1 plays from y > 0.
 */
export const HALF_WIDTH = 5;
export const HALF_LENGTH = 10;
export const SERVICE_LINE = 6.95;
export const NET_CENTRE = 0.88;
export const NET_POST = 0.92;

/** Side glass is stepped: 3 m high in the last 2 m, 2 m high in the 2 m before that. */
export const SIDE_HIGH_FROM = 8;
export const SIDE_GLASS_FROM = 6;

export type Team = 0 | 1;

export const teamOf = (player: number): Team => (player < 2 ? 0 : 1);
export const partnerOf = (player: number): number => player ^ 1;
/** The direction a team hits in: +1 for team 0, -1 for team 1. */
export const facing = (team: number): 1 | -1 => (team === 0 ? 1 : -1);

export const netHeight = (x: number): number =>
  NET_CENTRE + (NET_POST - NET_CENTRE) * Math.min(1, Math.abs(x) / HALF_WIDTH);

/** Height of the glass on a side wall at distance `depth` from the net. */
export const sideGlassHeight = (depth: number): number =>
  depth >= SIDE_HIGH_FROM ? 3 : depth >= SIDE_GLASS_FROM ? 2 : 0;

/** Height of the whole side wall, glass and mesh together. */
export const sideFenceHeight = (depth: number): number => (depth >= SIDE_HIGH_FROM ? 4 : 3);

export const BACK_GLASS = 3;
export const BACK_FENCE = 4;
