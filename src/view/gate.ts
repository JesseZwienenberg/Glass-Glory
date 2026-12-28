/**
 * The opening in the fence beside the net, for the bodies on screen: whoever ran after a ball that left the court goes out and
 * comes back in through there, and never through the wire. The engine has its own rules for the run itself, in `src/sim/movement.ts`.
 */
import { HALF_WIDTH } from '../sim/court.ts';
import { clamp, mix, smooth, type P2 } from './space.ts';

/** How close to the fence the middle of a body gets, on the inside and on the outside, and how far to the ends of the court. */
const INSIDE = 4.75;
const OUTSIDE = 5.35;
const BACK = 9.72;
const FAR = 10.3;
/** From this far from the net on there is only fence beside them, and this much closer there is none at all. */
const FENCE = 1.45;
const OPENS = 1;
/** In the middle of the gate there is nothing to keep clear of but the post, and that begins to count from here. */
const GONE = 4.7;
const POST = 5.25;

/** Keeps a body clear of net, glass and fence, on the side of the fence where it is. Between inside and outside nothing jumps. */
export function clear(p: P2, out: boolean): P2 {
  let x = Math.abs(p.x);
  // Beside the court somebody runs on past the net, around the post, and in the gate they turn towards it.
  const z = out ? clamp(p.z, -FAR, FAR) : Math.sign(p.z) * clamp(Math.abs(p.z), mix(0.35, 0.05, smooth((x - 4.75) / 0.45)), BACK);
  const open = smooth((FENCE - Math.abs(z)) / OPENS);
  const least = Math.max(mix(GONE, POST, smooth((0.62 - Math.abs(z)) / 0.55)), out ? mix(OUTSIDE, GONE, open) : 0);
  if (!out) x = Math.min(x, mix(INSIDE, 5.7, open));
  // In the gate itself it makes no difference on which side of the line they are.
  if (x < least) x = mix(out ? least : x, mix(x, least, smooth((x - GONE) / 0.6)), open);
  return { x: Math.sign(p.x) * x, z };
}

/**
 * A body stands where its stroke wants it, and that can be a metre from where the engine has them. While the engine takes somebody through the
 * gate (`spot`, on the court), the body goes through there with them, and not through the wire beside it.
 */
export function through(p: P2, spot: { x: number; y: number }): P2 {
  const past = Math.abs(spot.x) - HALF_WIDTH;
  const k = (1 - smooth(past < 0 ? -past / 0.8 : past / 0.38)) * smooth((1.4 - Math.abs(spot.y)) / 0.4);
  return { x: p.x, z: mix(p.z, clamp(p.z, -WITHIN, WITHIN), k) };
}
const WITHIN = 0.9;

/** The last step outside and the first one inside, on this `side` of the court and at this `end` of it: 1 or -1. */
export const gateway = (side: number, end: number): readonly [P2, P2] => [{ x: 5.45 * side, z: 0.62 * end }, { x: 4.4 * side, z: 0.85 * end }];

/** The place at share `k` of the way from somewhere outside the court, through the gate, to a place inside. */
export function backIn(from: P2, to: P2, k: number): P2 {
  const way = [from, ...gateway(Math.sign(from.x), Math.sign(to.z)), to];
  let left = k * wayBack(from, to);
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1]!, way[i]!];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= long) return { x: mix(a.x, b.x, left / long), z: mix(a.z, b.z, left / long) };
    left -= long;
  }
  return to;
}
/** Metres of that way. */
export const wayBack = (from: P2, to: P2): number => {
  const [a, b] = gateway(Math.sign(from.x), Math.sign(to.z));
  return Math.hypot(a.x - from.x, a.z - from.z) + Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(to.x - b.x, to.z - b.z);
};
