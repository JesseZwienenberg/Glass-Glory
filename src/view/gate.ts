/**
 * The opening in the fence beside the net, for the bodies on screen: whoever ran after a ball that left the court goes out and
 * comes back in through there, and never through the wire. The engine has its own rules for the run itself, in `src/sim/movement.ts`.
 */
import { GATE, HALF_LENGTH, HALF_WIDTH, netHeight, sideFenceHeight } from '../sim/court.ts';
import { clamp, mix, smooth, type P2 } from './space.ts';

/** Half of how wide a body is: that close its middle gets to the fence, the glass and the end of the wire beside the gate. And how close to the post of the net. */
const BODY = 0.4;
const POST = 0.36;
/** How close it gets to the net and to the back glass, and how far to the ends of the free floor beside the court. */
const NET = 0.35;
const BACK = 9.72;
const FAR = 10.3;
/** In the middle of the gate somebody may be past the line of the fence by this much for every metre from its sides, so that nothing jumps when they are through. */
const WIDENS = 4;
const past = (deep: number): number => Math.max(0, WIDENS * Math.min(deep - POST, GATE - BODY - deep));

/** How much more room somebody needs than the middle of a body does, in metres: beside the wire and the glass at the side, at the net and at the glass behind them. */
export interface Room { side: number; net: number; back: number }
const NONE: Room = { side: 0, net: 0, back: 0 };
/** How thick an arm or a leg is, and how quickly a body moves away when one of them would go through something, and comes back after that: per second. */
const LIMB = 0.05;
const GIVES = { away: 30, back: 1.5 } as const;
/** And no further than this. */
const MOST = 0.2;

/** After a step of `dt` seconds: more room for whoever has a hand, a knee or a foot (`joints`: x, y and z of each) in the fence, the glass or the net, and less for whoever has that no more. */
export function giveRoom(is: Room, joints: Iterable<readonly [number, number, number]>, out: boolean, end: number, dt: number): void {
  let [side, net, back] = [-MOST, -MOST, -MOST];
  for (const [x, y, z] of joints) {
    const deep = z * end;
    const wide = Math.abs(x) - HALF_WIDTH;
    if (Math.abs(deep) > GATE && Math.abs(deep) < HALF_LENGTH && y < sideFenceHeight(Math.abs(deep))) side = Math.max(side, (out ? -wide : wide) + LIMB);
    if (out || wide > 0) continue;
    if (y < netHeight(x)) net = Math.max(net, LIMB - deep);
    back = Math.max(back, deep - HALF_LENGTH + LIMB);
  }
  for (const [k, by] of [['side', side], ['net', net], ['back', back]] as const) is[k] = clamp(is[k] + by * (1 - Math.exp(-(by > 0 ? GIVES.away : GIVES.back) * dt)), 0, MOST);
}

/**
 * Keeps a body clear of net, glass, fence and posts, on the side of the fence where it is, and on its own `end` of the court: 1 or -1. Around the end of
 * the wire and around the post of the net it slides, by the shortest way.
 */
export function clear(p: P2, out: boolean, end = Math.sign(p.z), more: Room = NONE): P2 {
  const way = out ? 1 : -1;
  let deep = out ? clamp(p.z * end, -FAR, FAR) : clamp(p.z * end, NET + more.net, BACK - more.back);
  /** Metres from the line of the fence, on the side where they are. */
  let off = (Math.abs(p.x) - HALF_WIDTH) * way;
  const beyond = Math.abs(deep) - GATE;
  if (beyond >= 0) off = Math.max(off, BODY + more.side * smooth(beyond / 0.4));
  else {
    off = Math.max(off, -past(deep));
    const far = Math.max(1e-6, Math.hypot(off, beyond));
    if (far < BODY) {
      off *= BODY / far;
      deep = Math.sign(deep) * (GATE + (beyond * BODY) / far);
    }
    // Beside the court somebody may run on past the net, and that isn't their gate any more.
    const post = Math.max(1e-6, Math.hypot(off, deep));
    if (deep < 0) off = Math.max(off, POST);
    else if (post < POST) [off, deep] = [(off * POST) / post, (deep * POST) / post];
  }
  return { x: Math.sign(p.x) * (HALF_WIDTH + off * way), z: end * deep };
}

/** Whether a body is so far in the gate that it can stand on the other side of the line where it is. */
function between(p: P2, beyond: boolean, end: number, more: Room): boolean {
  const there = clear(p, beyond, end, more);
  return Math.abs(there.x - p.x) + Math.abs(there.z - p.z) < 0.02;
}

/**
 * The next place of a body that is at `now`, inside the fence or `out`, and wants to be at `to`, which is `beyond` the fence or not. It goes no
 * further than `most` metres, and whatever it wants, the only way to the other side of the fence is through the gate at its own end.
 */
export function towards(now: P2, out: boolean, to: P2, beyond: boolean, end: number, most: number, more: Room = NONE): P2 & { out: boolean } {
  const is = out !== beyond && between(now, beyond, end, more) ? beyond : out;
  const goal = clear(is === beyond ? to : { x: Math.sign(beyond ? to.x : now.x) * HALF_WIDTH, z: end * clamp(now.z * end, MIDDLE - ASIDE, MIDDLE + ASIDE) }, is, end, more);
  const far = Math.hypot(goal.x - now.x, goal.z - now.z) / most;
  return { ...(far > 1 ? clear({ x: now.x + (goal.x - now.x) / far, z: now.z + (goal.z - now.z) / far }, is, end, more) : goal), out: is };
}
/** Metres from the net to the middle of what a gate leaves free for a body, and how far from there somebody may go through it. */
const MIDDLE = (POST + GATE - BODY) / 2;
const ASIDE = 0.1;

/**
 * A body stands where its stroke wants it, and that can be a metre from where the engine has them. While the engine takes somebody through the
 * gate (`spot`, on the court), the body goes through there with them, and not through the wire beside it or over the net. `end` is their own end.
 */
export function through(p: P2, spot: { x: number; y: number; out?: boolean }, end: number): P2 {
  const x = Math.abs(spot.x);
  const past = x - HALF_WIDTH;
  const deep = -spot.y * end;
  // Whoever goes on past the net turns around the post, so they are in the gate a little longer.
  const turn = AROUND * smooth((0.5 - deep) / 0.4);
  const k = 1 - smooth(past < 0 ? -past / 0.8 : spot.out ? (past - turn) / 0.38 : 0);
  if (k === 0) return p;
  const side = Math.sign(spot.x);
  const near = smooth((1.6 - Math.abs(spot.y)) / 0.6);
  // No further from the net than the engine has them yet, or they would shoot ahead. And right at the line where a body gets through without waiting.
  const most = mix(Math.max(GATE - BODY, Math.abs(spot.y)), MIDDLE + ASIDE, smooth((past + 0.5) / 0.4) * smooth((GATE - Math.abs(spot.y)) / 0.3));
  const least = mix(-most, Math.min(deep, most) - 0.3, near);
  return { x: side * mix(p.x * side, clamp(p.x * side, x - 0.2, x + 0.2), k * near), z: end * mix(p.z * end, clamp(p.z * end, least, most), k) };
}
/** How far beside the fence the way around the post turns, as in `gateFor` in `src/sim/movement.ts`. */
const AROUND = 0.28;

/** The last step outside and the first one inside, on this `side` of the court and at this `end` of it: 1 or -1. */
export const gateway = (side: number, end: number): readonly [P2, P2] => [{ x: 5.4 * side, z: MIDDLE * end }, { x: 4.5 * side, z: 0.55 * end }];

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
