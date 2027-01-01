/**
 * Where the benches of the players stand: near the corners and against the glass, so that whoever runs after a ball there goes around one side of them (`gate.ts`). The rest of
 * the floor beside the court has to stay free. In metres from the middle, and how broad and how long they are.
 */
export const BENCH = { x: 5.45, z: 8.1, wide: 0.48, long: 2.4 } as const;
/** From court coordinates (x across, y along, z up) to the scene (x across, y up, z towards us). */
export interface P2 { x: number; z: number }
export interface P3 { x: number; y: number; z: number }

export const toScene = (x: number, y: number, z = 0): P3 => ({ x, y: z, z: -y });
/** Which way a seat looks along the scene's z axis: -1 for the near pair. */
export const looks = (seat: number): 1 | -1 => (seat < 2 ? -1 : 1);
/** A body that looks at the net is turned like this. */
export const baseYaw = (seat: number): number => (looks(seat) > 0 ? 0 : Math.PI);
/** The same angle, between half a turn to the left and half a turn to the right. */
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const smooth = (s: number): number => {
  const c = clamp(s, 0, 1);
  return c * c * (3 - 2 * c);
};
export const mix = (a: number, b: number, s: number): number => a + (b - a) * s;
