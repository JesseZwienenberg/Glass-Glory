/** The wind as somebody on court feels it. The spread and the paths on screen already count with it. */

export interface Wind {
  word: 'Breeze' | 'Wind' | 'Hard wind';
  /** Where it blows to, in degrees clockwise from straight ahead. */
  angle: number;
  /** The same in words. */
  to: string;
  speed: number;
}

/** From here a forecast calls it windy, and from there hard wind, in m/s. */
export const WINDY = 2.5;
export const HARD_WIND = 5;
/** Below this even a high lob drifts less than half a metre. */
const FELT = 1.2;

const EIGHTHS = ['away from you', 'away from you, to the right', 'to the right', 'towards you, to the right', 'towards you', 'towards you, to the left', 'to the left', 'away from you, to the left'] as const;

/** `x` and `y` in court coordinates, for somebody who looks along `facing` (1 is up the court). */
export function windOf({ x, y }: { x: number; y: number }, facing: number): Wind | null {
  const speed = Math.hypot(x, y);
  if (speed < FELT) return null;
  const angle = (Math.atan2(x * facing, y * facing) * 180) / Math.PI;
  return {
    word: speed >= HARD_WIND ? 'Hard wind' : speed >= WINDY ? 'Wind' : 'Breeze',
    angle, speed, to: EIGHTHS[(Math.round(angle / 45) + 8) % 8]!,
  };
}
