/**
 * The opening in the fence beside the net, for the bodies on screen: whoever ran after a ball that left the court goes out and
 * comes back in through there, and never through the wire. The engine has its own rules for the run itself, in `src/sim/movement.ts`.
 */
import { GATE, HALF_LENGTH, HALF_WIDTH, netHeight, sideFenceHeight } from '../sim/court.ts';
import { BENCH, clamp, smooth, type P2 } from './space.ts';

/**
 * Whether the engine has somebody outside the fence. Where they are doesn't say that by itself: whoever brakes or turns beside the fence comes up to
 * half a metre through it there, and they are still inside.
 */
export const beside = ({ x, out }: { x: number; out?: boolean }): boolean => !!out && Math.abs(x) > HALF_WIDTH;

/** Half of how wide a body is: that close its middle gets to the fence, the glass and the end of the wire beside the gate. And how close to the post of the net. */
const BODY = 0.4;
const POST = 0.36;
/** How close it gets to the net and to the back glass, and how far to the ends of the free floor beside the court. */
const NET = 0.35;
const BACK = 9.72;
const FAR = 10.3;
/** How far from the net somebody goes through the gate, and this much more or less is all right. */
export const MIDDLE = 0.48;
const ASIDE = 0.05;

/**
 * How far from the line of the fence a body stays when it passes something round of size `r`, `u` metres before the middle of that: not right around
 * it, but along a line that starts `from` metres before it. Right around it they would have to turn a corner in one picture.
 */
function around(u: number, r: number, from: number): number {
  if (u <= 0) return r;
  return u < (r * r) / from ? Math.sqrt(r * r - u * u) : ((from - u) * r) / Math.sqrt(from * from - r * r);
}
/** How far from the line of the fence a body is at the least, this deep in its own half: between the post of the net and the end of the wire. Less than 0 is on the other side of it. */
const least = (deep: number): number => Math.max(around(GATE - Math.abs(deep), BODY, GATE - MIDDLE - ASIDE), around(deep, POST, MIDDLE - ASIDE));
/** And outside, where a bench stands against the glass: from how many metres before it they go around it, and the same behind it. */
const PAST_BENCH = 2.4;
const SEAT = BENCH.x + BENCH.wide / 2 + BODY - HALF_WIDTH;
const pastBench = (deep: number): number => around(Math.abs(deep - BENCH.z) - BENCH.long / 2, SEAT, PAST_BENCH);

/** How much more room somebody needs than the middle of a body does, in metres: beside the wire and the glass at the side, at the net and at the glass behind them. */
export interface Room { side: number; net: number; back: number; /** How fast that grows, in metres per second. */ goes?: { side: number; net: number; back: number } }
const NONE: Room = { side: 0, net: 0, back: 0 };
/** How thick an arm or a leg is, and how quickly a body moves away when one of them would go through something, and comes back after that: per second. */
const LIMB = 0.05;
const GIVES = { away: 30, back: 1.5 } as const;
/** How suddenly that is, in metres per second per second. An arm bends before the body has to move (`gives` in pose.ts), so this is about a few centimetres. */
const SUDDEN = 14;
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
  const goes = (is.goes ??= { side: 0, net: 0, back: 0 });
  for (const [k, by] of [['side', side], ['net', net], ['back', back]] as const) {
    const wants = (by * (1 - Math.exp(-(by > 0 ? GIVES.away : GIVES.back) * dt))) / dt;
    goes[k] += clamp(wants - goes[k], -SUDDEN * dt, SUDDEN * dt);
    const now = clamp(is[k] + goes[k] * dt, 0, MOST);
    if (now === 0 || now === MOST) goes[k] = 0;
    is[k] = now;
  }
}

/** How much further from something that is `far` away a body has to go to have this much `room`. */
const more = (far: number, room: number, softly: boolean): number =>
  Math.max(0, (softly && room > 1e-3 && far < 2 * room ? room * (1 + Math.exp(far / room - 2)) : room) - far);

/**
 * Keeps a body clear of net, glass, fence and posts, on the side of the fence where it is, and on its own `end` of the court: 1 or -1. Beside the
 * end of the wire and the post of the net it only moves sideways: whoever walks along the fence goes on as they went. `softly` they slow down before
 * the room that an arm needs, instead of running into it.
 */
export function clear(p: P2, out: boolean, end = Math.sign(p.z), room: Room = NONE, softly = false): P2 {
  const way = out ? 1 : -1;
  // In the gate there is no net any more.
  const net = NET + room.net * smooth((HALF_WIDTH - Math.abs(p.x)) / 0.5);
  const deep = out ? clamp(p.z * end, -FAR, FAR) : clamp(p.z * end - more(BACK - p.z * end, room.back, softly), net, BACK);
  const wall = out ? Math.max(least(deep), pastBench(deep)) : least(deep);
  const is = (Math.abs(p.x) - HALF_WIDTH) * way;
  const off = is + more(is - wall, room.side * smooth((Math.abs(deep) - GATE) / 0.4), softly);
  return { x: Math.sign(p.x) * (HALF_WIDTH + off * way), z: end * deep };
}

/** Whether a body is so far in the gate that it can stand on the other side of the line where it is. */
function between(p: P2, beyond: boolean, end: number, more: Room): boolean {
  const there = clear(p, beyond, end, more);
  return Math.abs(there.x - p.x) + Math.abs(there.z - p.z) < 0.07;
}

/**
 * The next place of a body that is at `now`, inside the fence or `out`, and wants to be at `to`, which is `beyond` the fence or not. It goes no
 * further than `most` metres, and whatever it wants, the only way to the other side of the fence is through the gate at its own end.
 */
export function towards(now: P2, out: boolean, to: P2, beyond: boolean, end: number, most: number, more: Room = NONE): P2 & { out: boolean } {
  const is = out !== beyond && between(now, beyond, end, more) ? beyond : out;
  const goal = clear(is === beyond ? to : { x: Math.sign(beyond ? to.x : now.x) * HALF_WIDTH, z: end * clamp(now.z * end, MIDDLE - ASIDE, MIDDLE + ASIDE) }, is, end, more, true);
  const step = (share: number): P2 => (share < 1 ? clear({ x: now.x + (goal.x - now.x) * share, z: now.z + (goal.z - now.z) * share }, is, end, more) : goal);
  const far = (p: P2): number => Math.hypot(p.x - now.x, p.z - now.z);
  let share = Math.min(1, most / Math.max(1e-6, far(goal)));
  let next = step(share);
  // Around the end of the wire the way is longer than the straight line that they wanted to go.
  for (let i = 0; i < 2 && far(next) > most; i++) next = step((share *= most / far(next)));
  return { ...next, out: is };
}

/** The first step inside for whoever comes in on this `side` of the court and at this `end` of it: 1 or -1. */
export const doorstep = (side: number, end: number): P2 => ({ x: 4.5 * side, z: 0.55 * end });
