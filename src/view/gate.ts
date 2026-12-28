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

/** How far the middle of a body stays from the net, this far (`x`) from the middle of the court: beside the post there is no net any more. */
const fromNet = (x: number): number => mix(0.35, 0.05, smooth((x - 4.75) / 0.45));

/** Keeps a body clear of net, glass and fence, on the side of the fence where it is. Between inside and outside nothing jumps. */
export function clear(p: P2, out: boolean): P2 {
  let x = Math.abs(p.x);
  // Beside the court somebody runs on past the net, around the post, and in the gate they turn towards it.
  const z = out ? clamp(p.z, -FAR, FAR) : Math.sign(p.z) * clamp(Math.abs(p.z), fromNet(x), BACK);
  const open = smooth((FENCE - Math.abs(z)) / OPENS);
  const least = Math.max(mix(GONE, POST, smooth((0.62 - Math.abs(z)) / 0.55)), out ? mix(OUTSIDE, GONE, open) : 0);
  if (!out) x = Math.min(x, mix(INSIDE, 5.7, open));
  // In the gate itself it makes no difference on which side of the line they are.
  if (x < least) x = mix(out ? least : x, mix(x, least, smooth((x - GONE) / 0.6)), open);
  return { x: Math.sign(p.x) * x, z };
}

/**
 * A body stands where its stroke wants it, and that can be a metre from where the engine has them. While the engine takes somebody through the
 * gate (`spot`, on the court), the body goes through there with them, and not through the wire beside it. And as long as they are inside, a
 * stroke further on, past the net, doesn't pull the body over the net already.
 */
export function through(p: P2, spot: { x: number; y: number }): P2 {
  const x = Math.abs(spot.x);
  const past = x - HALF_WIDTH;
  const side = Math.sign(spot.x);
  const own = spot.y > 0 ? -1 : 1;
  const k = 1 - smooth(past < 0 ? -past / 0.8 : past / 0.38);
  // Beside the post they stay with the engine for longer: a body that waits in the opening would walk through the net.
  const by = past < 0 ? k : Math.max(k, 1 - smooth((Math.abs(p.z) - 0.5) / 0.6));
  const at = side * mix(p.x * side, clamp(p.x * side, x - 0.2, x + 0.2), by * smooth((1.6 - Math.abs(spot.y)) / 0.6));
  const free = past < 0 ? Math.max(p.z * own, fromNet(Math.abs(at))) : p.z * own;
  // No closer to the net than the engine has them yet, or they would shoot ahead.
  const most = Math.max(0.9, Math.abs(spot.y));
  const least = mix(-most, fromNet(Math.abs(at)), smooth((Math.abs(spot.y) - 0.05) / 0.2));
  return { x: at, z: own * mix(free, clamp(free, least, most), k) };
}

/** The last step outside and the first one inside, on this `side` of the court and at this `end` of it: 1 or -1. */
export const gateway = (side: number, end: number): readonly [P2, P2] => [{ x: 5.45 * side, z: 0.62 * end }, { x: 4.4 * side, z: 0.85 * end }];

/** From somewhere outside the court, through the gate, to a place inside. Whoever is on the way in already doesn't step out again first. */
function wayIn(from: P2, to: P2): P2[] {
  const side = Math.sign(from.x);
  const x = Math.abs(from.x);
  const [last, first] = gateway(side, Math.sign(to.z));
  return [
    from,
    // The closer they are to the line already, the less they still have to go along the fence.
    { x: side * Math.min(x, Math.abs(last.x)), z: mix(from.z, last.z, clamp((x - HALF_WIDTH) / (Math.abs(last.x) - HALF_WIDTH), 0, 1)) },
    { x: side * Math.min(x, Math.abs(first.x)), z: first.z },
    to,
  ];
}

/** The place at share `k` of that way. */
export function backIn(from: P2, to: P2, k: number): P2 {
  const way = wayIn(from, to);
  let left = k * wayBack(from, to);
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1]!, way[i]!];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= long && long > 0) return { x: mix(a.x, b.x, left / long), z: mix(a.z, b.z, left / long) };
    left -= long;
  }
  return to;
}
/** Metres of that way. */
export const wayBack = (from: P2, to: P2): number => {
  const way = wayIn(from, to);
  return way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - way[i]!.x, p.z - way[i]!.z), 0);
};
