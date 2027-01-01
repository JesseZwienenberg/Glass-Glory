/**
 * The court, in metres. x runs across (-5..5), y along (-10..10), z up; the net is at y = 0.
 * Team 0 always plays from y < 0 and faces +y. Team 1 plays from y > 0.
 */
export const HALF_WIDTH = 5;
export const HALF_LENGTH = 10;
export const SERVICE_LINE = 6.95;
export const NET_CENTRE = 0.88;
export const NET_POST = 0.92;

/** The last 4 m of a side wall are glass, 3 m high, as on the courts of today. Only the last 2 of those have a metre of wire on top. */
export const SIDE_HIGH_FROM = 8;
export const SIDE_GLASS_FROM = 6;
const SIDE_GLASS = 3;
/** On an older court the first pane was this high, with wire above it: see `Rules.Clear`. */
const SIDE_GLASS_WAS = 2;

export type Team = 0 | 1;

export const teamOf = (player: number): Team => (player < 2 ? 0 : 1);
export const partnerOf = (player: number): number => player ^ 1;
/** The direction a team hits in: +1 for team 0, -1 for team 1. */
export const facing = (team: number): 1 | -1 => (team === 0 ? 1 : -1);

export const netHeight = (x: number): number =>
  NET_CENTRE + (NET_POST - NET_CENTRE) * Math.min(1, Math.abs(x) / HALF_WIDTH);

/** Height of the glass on a side wall at distance `depth` from the net. Not `clear` is an older court, with wire on top of the first pane. */
export const sideGlassHeight = (depth: number, clear = true): number =>
  depth < SIDE_GLASS_FROM ? 0 : clear || depth >= SIDE_HIGH_FROM ? SIDE_GLASS : SIDE_GLASS_WAS;

/** Height of the whole side wall, glass and mesh together. */
export const sideFenceHeight = (depth: number): number => (depth >= SIDE_HIGH_FROM ? 4 : 3);

/** Beside the net the fence is open on both sides of the court: this far from the net, and this high. */
export const GATE = 1;
export const GATE_HEIGHT = 2.1;
/** Whether a ball at this height gets out of the court (or back in) where the side fence is, `depth` from the net. */
export const pastFence = (depth: number, z: number, room = 0): boolean =>
  z > sideFenceHeight(depth) + room || (depth < GATE - room && z < GATE_HEIGHT - room);
/** The free floor around the court: a ball that goes further hits something, and nobody runs there. */
export const OUTER_WIDTH = 11;
export const OUTER_LENGTH = 11;

export const BACK_GLASS = 3;
export const BACK_FENCE = 4;
