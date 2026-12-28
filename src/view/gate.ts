/**
 * The opening in the fence beside the net, for the bodies on screen: whoever ran after a ball that left the court goes out and
 * comes back in through there, and never through the wire. The engine has its own rules for the run itself, in `src/sim/movement.ts`.
 */
import { clamp, mix, smooth, type P2 } from './space.ts';

/** How close to the fence the middle of a body gets, on the inside and on the outside, and how far to the ends of the court. */
const INSIDE = 4.75;
const OUTSIDE = 5.35;
const BACK = 9.72;
const FAR = 10.3;
/** From this far from the net on there is only fence beside them, and this much closer there is none at all. */
const FENCE = 1.3;
const OPENS = 0.9;

/** Keeps a body clear of net, glass and fence, on the side of the fence where it is. Between inside and outside nothing jumps. */
export function clear(p: P2, out: boolean): P2 {
  // Beside the court somebody runs on past the net, around the post.
  const z = out ? clamp(p.z, -FAR, FAR) : Math.sign(p.z) * clamp(Math.abs(p.z), 0.35, BACK);
  const open = smooth((FENCE - Math.abs(z)) / OPENS) * smooth((Math.abs(z) - 0.1) / 0.25);
  const x = Math.abs(p.x);
  return { x: Math.sign(p.x) * (out ? Math.max(x, mix(OUTSIDE, 4.4, open)) : Math.min(x, mix(INSIDE, 5.7, open))), z };
}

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
