import type { Conditions } from './physics.ts';
import type { Racket } from './types.ts';

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** How well a rough face grips the ball: a wet one slides. 1 on an average evening, more when it is dry. */
export const gripOn = (c: Conditions): number => clamp(1.2 - 1.4 * c.damp, 0.2, 1.2);

/**
 * How often the ball misses the middle of the racket, and how hard that is punished: wind, a wet
 * court and fast turf move the ball, and cold foam is as hard as wood. 1 on an average evening.
 */
export function strayOn(c: Conditions): number {
  const wind = c.indoor ? 0 : Math.hypot(c.windX, c.windY);
  return clamp(0.65 + 0.2 * wind + 0.03 * Math.max(0, 14 - c.temperature) + 0.45 * c.damp + 0.2 * c.turfSpeed, 0.45, 1.8);
}

/** What a racket does on this evening. Its power needs nothing here: a dead ball takes that away by itself. */
export const racketOn = (r: Racket, c: Conditions): Racket => ({ ...r, control: r.control * gripOn(c), sweet: r.sweet * strayOn(c) });

/**
 * What a racket's power, control and sweet spot count for on this evening. For power this describes
 * what the ball does by itself in the physics: a dead one takes the smash away, a lively one makes it.
 * It follows the measurements of `npm run calibrate:rackets`; the engine does not use it.
 */
export const tonight = (c: Conditions): Record<'power' | 'control' | 'sweet', number> => ({
  power: clamp(1 + 0.011 * (c.temperature - 16) - 0.5 * (c.damp - 0.14) - 0.05 * (c.ballWear - 0.4), 0.4, 1.4),
  control: gripOn(c),
  sweet: strayOn(c),
});
