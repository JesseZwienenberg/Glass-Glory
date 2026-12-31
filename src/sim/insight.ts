/**
 * How the very best judge a ball. `estimate` in `policy.ts` adds up what is good and bad about an option, and that is how most people think: a
 * lob is worth this much, a hard ball that much. What it misses is everything that hangs together: a deep volley is worth little when the others stand halfway, and a lot when one of
 * them is still running. Here a small network looks at the option as a whole: the ball, the swing, where all four are and the best answer. It is fitted on what really happens after it
 * (`npm run train:insight`), with nothing but additions and multiplications, so it gives the same answer on every device.
 */
import { Kind, jamOf, pinnedOf, pressedOf, type Contact, type ContactKind } from './contact.ts';
import type { PointContext } from './context.ts';
import { CRAFT } from './craft.ts';
import { facing } from './court.ts';
import { INSIGHT } from './insightWeights.ts';
import type { Body, Spot } from './movement.ts';
import type { Arc, reply as Reply } from './reply.ts';
import { SHOT_SPECS, type Spread, type Stroke } from './shots.ts';
import type { Shot } from './types.ts';

const SHOTS_SEEN: readonly Shot[] = ['return', 'ground', 'chiquita', 'lob', 'bajada', 'boast', 'volley', 'block', 'bandeja', 'vibora', 'smash', 'kick', 'drop', 'rulo', 'sidewall'];
const OWN_KINDS: readonly ContactKind[] = [Kind.Overhead, Kind.Volley, Kind.Ground, Kind.Glass, Kind.High];
const THEIR_KINDS: readonly ContactKind[] = [Kind.Overhead, Kind.Volley, Kind.Ground, Kind.Glass, Kind.High, Kind.Outside];

/** How many things it looks at. */
export const LOOKS = 121;
/** What it looks at for the option of this moment. */
export const seen = new Float64Array(LOOKS);

/** Everything there is to know about one option. */
export interface Option {
  ctx: PointContext;
  team: number;
  /** Whoever hits. */
  who: number;
  c: Contact;
  stroke: Stroke;
  /** How hard and with how much spin, on the dials. */
  power: number;
  tx: number;
  ty: number;
  arc: Arc;
  spread: Spread;
  reply: typeof Reply;
  /** The features of `estimate`, and what it makes of them. */
  features: Float64Array;
  estimate: number;
  foes: readonly [Body, Body];
  /** The partner of whoever hits, at that moment. */
  mate: Spot;
  /** How much the ball that they hit is a lob. */
  lobbed: number;
}

/** Fills `seen` for an option that `estimate` has just judged. */
export function lookAt(o: Option): void {
  const { ctx, team, c, stroke: s, arc, reply: a } = o;
  const dir = facing(team);
  let n = 0;
  const put = (v: number): void => { seen[n++] = v < -3 ? -3 : v > 3 ? 3 : v; };
  for (let k = 0; k < o.features.length; k++) put(o.features[k]!);
  put(o.estimate);
  // The ball that they hit.
  for (const k of OWN_KINDS) put(c.kind === k ? 1 : 0);
  put(c.t);
  put(Math.abs(c.y) * 0.1);
  put(c.x * dir * 0.2);
  put(Math.abs(c.x) * 0.2);
  put(c.z);
  put(Math.hypot(c.vx, c.vy, c.vz) * 0.05);
  put(c.comfort);
  put(c.slack);
  put(c.pressed);
  put(c.hard);
  put(c.reflex);
  put(c.lunge);
  put(c.jam);
  put(c.midway);
  put(c.unready);
  put(c.forehand ? 1 : 0);
  put(c.walls > 0 ? 1 : 0);
  put(o.lobbed);
  put(c.gamble);
  put(c.pinned);
  put(c.strained);
  put(c.loaded);
  // The swing.
  for (const name of SHOTS_SEEN) put(s.spec === SHOT_SPECS[name] ? 1 : 0);
  put(o.power);
  put(s.heavy);
  put(s.top * s.spin * 0.005);
  put(s.read);
  put(s.recovery);
  // Where it goes.
  put(arc.inChance);
  put(arc.time);
  put(Math.hypot(arc.vx, arc.vy) * 0.05);
  put(arc.vz * 0.1);
  put(o.tx * dir * 0.2);
  put(Math.abs(o.tx) * 0.2);
  put(Math.abs(o.ty) * 0.1);
  put(Math.abs(o.tx - c.x) * 0.1);
  put(o.spread.aim * 10);
  put(o.spread.speed * 10);
  // The best answer.
  const first = team === 0 ? 2 : 0;
  const them = o.foes[(a.who - first) as 0 | 1];
  const other = o.foes[(1 - (a.who - first)) as 0 | 1];
  put(a.reach);
  for (const k of THEIR_KINDS) put(a.kind === k ? 1 : 0);
  put(a.slack);
  put(a.z);
  put(a.depth * 0.1);
  put(a.x * dir * 0.2);
  put(Math.abs(a.x) * 0.2);
  put(a.speed * 0.05);
  put(a.halfVolley);
  put(a.reflex);
  put(a.dropped);
  put(a.over);
  put(a.home);
  put(a.leaves);
  put(a.score);
  put(pressedOf(a.kind, a.z, a.depth, a.speed, s.heavy, CRAFT.pressed));
  put(pinnedOf(a.kind, a.z, a.depth, CRAFT.pinned));
  put(jamOf(a.kind, a.speed, a.z, Math.abs(a.x - them.x), a.slack, a.halfVolley, CRAFT.jam));
  // Where everybody is, and where they are going.
  for (const b of [them, other]) {
    put(b.x * dir * 0.2);
    put(Math.abs(b.y) * 0.1);
    put(b.vx * dir * 0.2);
    put(b.vy * dir * 0.2);
    put(Math.abs(b.x - o.tx) * 0.1);
  }
  put(Math.abs(them.x - other.x) * 0.1);
  put(o.mate.x * dir * 0.2);
  put(Math.abs(o.mate.y) * 0.1);
  put(Math.abs(o.mate.x - c.x) * 0.1);
  // How far each of them still has to come.
  const own = 2 - first;
  const hitter = ctx.seats[o.who]!.green;
  put(hitter);
  put(ctx.seats[own]!.green + ctx.seats[own + 1]!.green - hitter);
  put(ctx.seats[a.who]!.green);
  put(ctx.seats[first]!.green + ctx.seats[first + 1]!.green - ctx.seats[a.who]!.green);
  filled = n;
}
/** How many of them were filled in. */
export let filled = 0;

/** One layer. `w` has the bias of every neuron first and then, for every input, what it adds to each of them: half of the inputs are zero, and those are skipped. */
const next = (from: Float64Array, w: Float64Array, to: Float64Array, bend: boolean): void => {
  const n = to.length;
  for (let j = 0; j < n; j++) to[j] = w[j]!;
  for (let i = 0; i < from.length; i++) {
    const v = from[i]!;
    if (v === 0) continue;
    const at = (i + 1) * n;
    for (let j = 0; j < n; j++) to[j]! += v * w[at + j]!;
  }
  if (bend) for (let j = 0; j < n; j++) if (to[j]! < 0) to[j] = 0;
};
let layers: Float64Array[] = [];
let states: Float64Array[] = [];
/** Call this after changing `INSIGHT`. */
export function loadInsight(): void {
  const { sizes } = INSIGHT;
  // In the file they stand per neuron, `bias` first.
  layers = INSIGHT.layers.map((l, k) => {
    const [m, n] = [sizes[k]! + 1, sizes[k + 1]!];
    const w = new Float64Array(l.length);
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) w[i * n + j] = l[j * m + i]!;
    return w;
  });
  states = INSIGHT.sizes.slice(1).map((n) => new Float64Array(n));
}
loadInsight();

/** What `seen` is worth: the chance to win the point, give or take what is the same for every option. */
export function insight(): number {
  let from: Float64Array = seen;
  for (let k = 0; k < layers.length; k++) {
    next(from, layers[k]!, states[k]!, k < layers.length - 1);
    from = states[k]!;
  }
  return from[0]!;
}
