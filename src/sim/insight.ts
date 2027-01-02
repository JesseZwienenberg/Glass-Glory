/**
 * How the very best judge a ball. `estimate` in `policy.ts` adds up what is good and bad about an option, and that is how most people think: a
 * lob is worth this much, a hard ball that much. What it misses is everything that hangs together: a deep volley is worth little when the others stand halfway, and a lot when one of
 * them is still running. Here a small network looks at the option as a whole: the ball, the swing, where all four are and the best answer. It is fitted on what really happens after it
 * (`npm run train:insight`), with nothing but additions and multiplications, so it gives the same answer on every device.
 *
 * `lookAtBall` comes once per ball, `lookAtOption` for every way to play it, and then `insight` says what that is worth.
 */
import { Kind, jamOf, pinnedOf, pressedOf, type Contact, type ContactKind } from './contact.ts';
import type { Seat } from './context.ts';
import { CRAFT, Rules } from './craft.ts';
import { INSIGHT, INSIGHT_BEFORE } from './insightWeights.ts';
import type { Body, Spot } from './movement.ts';
import type { Arc, reply as Reply } from './reply.ts';
import { SHOT_SPECS, type Spread, type Stroke } from './shots.ts';
import type { Shot } from './types.ts';

const SHOTS_SEEN: readonly Shot[] = ['return', 'ground', 'chiquita', 'lob', 'bajada', 'boast', 'volley', 'block', 'bandeja', 'vibora', 'smash', 'kick', 'drop', 'rulo', 'sidewall'];
const OWN_KINDS: readonly ContactKind[] = [Kind.Overhead, Kind.Volley, Kind.Ground, Kind.Glass, Kind.High];
const THEIR_KINDS: readonly ContactKind[] = [Kind.Overhead, Kind.Volley, Kind.Ground, Kind.Glass, Kind.High, Kind.Outside];

/** How many things it looks at: these are about the ball, and the rest about the option. */
const BALL = 32;
export const LOOKS = 121;
/** What it looks at for the option of this moment. */
export const seen = new Float64Array(LOOKS);

/** Nothing counts for more than this. */
const FAR = 3;
const put = (at: number, v: number): void => {
  seen[at] = v < -FAR ? -FAR : v > FAR ? FAR : v;
};
const long = (x: number, y: number, z = 0): number => Math.sqrt(x * x + y * y + z * z);

/** The ball of this moment: who plays it, which way they face, and who the others are. */
let ball: Contact;
let dir = 1;
let us: readonly [Seat, Seat];
let them: readonly [Seat, Seat];

/** The ball that somebody can hit, how much of a lob it is (`lobbed`), and where the partner is by then. Points from before `Rules.Televised` are judged as they were then. */
export function lookAtBall(seats: readonly Seat[], who: number, facing: number, c: Contact, lobbed: number, mate: Spot, rules: Rules): void {
  net = rules >= Rules.Televised ? now : before;
  ball = c;
  dir = facing;
  const first = who < 2 ? 2 : 0;
  us = [seats[who]!, seats[who ^ 1]!];
  them = [seats[first]!, seats[first + 1]!];
  let n = 0;
  for (const k of OWN_KINDS) put(n++, c.kind === k ? 1 : 0);
  put(n++, c.t);
  put(n++, Math.abs(c.y) * 0.1);
  put(n++, c.x * dir * 0.2);
  put(n++, Math.abs(c.x) * 0.2);
  put(n++, c.z);
  put(n++, long(c.vx, c.vy, c.vz) * 0.05);
  put(n++, c.comfort);
  put(n++, c.slack);
  put(n++, c.pressed);
  put(n++, c.hard);
  put(n++, c.reflex);
  put(n++, c.lunge);
  put(n++, c.jam);
  put(n++, c.midway);
  put(n++, c.unready);
  put(n++, c.forehand ? 1 : 0);
  put(n++, c.walls > 0 ? 1 : 0);
  put(n++, lobbed);
  put(n++, c.gamble);
  put(n++, c.pinned);
  put(n++, c.strained);
  put(n++, c.loaded);
  put(n++, mate.x * dir * 0.2);
  put(n++, Math.abs(mate.y) * 0.1);
  put(n++, Math.abs(mate.x - c.x) * 0.1);
  // How far both of them still have to come.
  put(n++, us[0].green);
  put(n++, us[1].green);
  filled = n;
  net.known.fill(0);
  gather(seen, net.layers[0]!, 0, BALL, net.known);
}

/** One way to play it, right after `judge` in `policy.ts` has looked at it: the features, what that makes of them, the swing, the target, how it gets there, and the best answer. */
export function lookAtOption(features: Float64Array, estimate: number, s: Stroke, power: number, tx: number, ty: number, arc: Arc, spread: Spread, a: typeof Reply, foes: readonly [Body, Body]): void {
  let n = BALL;
  for (let k = 0; k < features.length; k++) put(n++, features[k]!);
  put(n++, estimate);
  // The swing.
  for (const name of SHOTS_SEEN) seen[n++] = s.spec === SHOT_SPECS[name] ? 1 : 0;
  put(n++, power);
  put(n++, s.heavy);
  put(n++, s.top * s.spin * 0.005);
  put(n++, s.read);
  put(n++, s.recovery);
  // Where it goes.
  put(n++, arc.inChance);
  put(n++, arc.time);
  put(n++, long(arc.vx, arc.vy) * 0.05);
  put(n++, arc.vz * 0.1);
  put(n++, tx * dir * 0.2);
  put(n++, Math.abs(tx) * 0.2);
  put(n++, Math.abs(ty) * 0.1);
  put(n++, Math.abs(tx - ball.x) * 0.1);
  put(n++, spread.aim * 10);
  put(n++, spread.speed * 10);
  // The best answer.
  const taker = (a.who & 1) as 0 | 1;
  const one = foes[taker];
  const other = foes[(1 - taker) as 0 | 1];
  put(n++, a.reach);
  for (const k of THEIR_KINDS) seen[n++] = a.kind === k ? 1 : 0;
  put(n++, a.slack);
  put(n++, a.z);
  put(n++, a.depth * 0.1);
  put(n++, a.x * dir * 0.2);
  put(n++, Math.abs(a.x) * 0.2);
  put(n++, a.speed * 0.05);
  put(n++, a.halfVolley);
  put(n++, a.reflex);
  put(n++, a.dropped);
  put(n++, a.over);
  put(n++, a.home);
  put(n++, a.leaves);
  put(n++, a.score);
  put(n++, pressedOf(a.kind, a.z, a.depth, a.speed, s.heavy, CRAFT.pressed));
  put(n++, pinnedOf(a.kind, a.z, a.depth, CRAFT.pinned));
  put(n++, jamOf(a.kind, a.speed, a.z, Math.abs(a.x - one.x), a.slack, a.halfVolley, CRAFT.jam));
  // Where the two of them are, and where they are going.
  for (let k = 0; k < 2; k++) {
    const b = k === 0 ? one : other;
    put(n++, b.x * dir * 0.2);
    put(n++, Math.abs(b.y) * 0.1);
    put(n++, b.vx * dir * 0.2);
    put(n++, b.vy * dir * 0.2);
    put(n++, Math.abs(b.x - tx) * 0.1);
  }
  put(n++, Math.abs(one.x - other.x) * 0.1);
  put(n++, them[taker].green);
  put(n++, them[(1 - taker) as 0 | 1].green);
  filled = n;
}
/** How many of them were filled in. */
export let filled = 0;

/** What is in `insightWeights.ts`, ready to count with. */
interface Net {
  /** A row of weights per input, one for every neuron after it. The last row is the bias. */
  layers: Float64Array[];
  states: Float64Array[];
  /** What the ball itself adds to every neuron of the first layer, which is the same for every option. */
  known: Float64Array;
}

/** Adds what the inputs from `from` until `to` count for to the neurons in `out`. Four at a time, because that is a lot quicker. */
function gather(input: Float64Array, w: Float64Array, from: number, to: number, out: Float64Array): void {
  const n = out.length;
  for (let i = from; i < to; i++) {
    const v = input[i]!;
    if (v === 0) continue;
    const at = i * n;
    for (let j = 0; j < n; j += 4) {
      out[j]! += v * w[at + j]!;
      out[j + 1]! += v * w[at + j + 1]!;
      out[j + 2]! += v * w[at + j + 2]!;
      out[j + 3]! += v * w[at + j + 3]!;
    }
  }
}

function load({ sizes, layers }: typeof INSIGHT): Net {
  // Every layer gets a multiple of four neurons, so `gather` can take four at a time. The ones that are not in the file stay zero.
  const wide = sizes.map((n, k) => (k === 0 ? n : Math.ceil(n / 4) * 4));
  return {
    // In the file the weights stand per neuron, the bias first.
    layers: layers.map((l, k) => {
      const [m, n] = [sizes[k]!, wide[k + 1]!];
      const w = new Float64Array((wide[k]! + 1) * n);
      for (let j = 0; j < sizes[k + 1]!; j++) for (let i = 0; i <= m; i++) w[(i === 0 ? wide[k]! : i - 1) * n + j] = l[j * (m + 1) + i]!;
      return w;
    }),
    states: wide.slice(1).map((n) => new Float64Array(n)),
    known: new Float64Array(wide[1]!),
  };
}
const before = load(INSIGHT_BEFORE);
let now = load(INSIGHT);
let net = now;
/** Call this after changing `INSIGHT`. */
export function loadInsight(): void {
  net = now = load(INSIGHT);
}

/** What `seen` is worth: the chance to win the point, give or take what is the same for every option. */
export function insight(): number {
  const { layers, states, known } = net;
  const w = layers[0]!;
  let from = states[0]!;
  const bias = LOOKS * from.length;
  for (let j = 0; j < from.length; j++) from[j] = known[j]! + w[bias + j]!;
  gather(seen, w, BALL, LOOKS, from);
  for (let k = 1; k < layers.length; k++) {
    const to = states[k]!;
    const m = from.length;
    // Whatever ends up below zero stays silent.
    for (let i = 0; i < m; i++) if (from[i]! < 0) from[i] = 0;
    to.set(layers[k]!.subarray(m * to.length));
    gather(from, layers[k]!, 0, m, to);
    from = to;
  }
  return from[0]!;
}
