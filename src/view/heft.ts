/**
 * The way of a body that weighs something. The engine moves points: they set off at once, turn on the spot and are beside the ball in a jump. `Course`
 * takes where a body is wanted at every moment and gives the way that stays close to it with the least pushing, so somebody sets off a little
 * before, leans into a turn long enough to make it, and runs through a ball that they reach at full speed. Only at a hit it goes exactly
 * through where it has to be (`pins`). It is the way that costs the least of (metres from where they are wanted)² + WEIGHS⁴ (metres per second per second)².
 */
import { clamp, type P2 } from './space.ts';

/** How much a body takes its time, in seconds. A sudden change of 1 m/s asks for 0.35 / WEIGHS metres per second per second of the legs. */
export const WEIGHS = 0.2;
/** Seconds between the moments at which the wish is looked up, and how many of them count on either side, the last ones less and less. */
const EVERY = 0.05;
const COUNTS = Math.ceil((8 * WEIGHS) / EVERY);
const FADES = 6;
const RATE = 1 / (Math.SQRT2 * WEIGHS);
/** One moment further away: how much less it counts, and how far it turns. */
const NEXT = { x: Math.exp(-RATE * EVERY) * Math.cos(RATE * EVERY), y: Math.exp(-RATE * EVERY) * Math.sin(RATE * EVERY) } as const;

/** How much a push at one moment still moves the way `u` seconds from there: 1 at the moment itself. */
const echo = (u: number): number => Math.SQRT2 * Math.exp(-RATE * Math.abs(u)) * Math.sin(RATE * Math.abs(u) + Math.PI / 4);

/** A moment at which the way goes exactly through where the body is wanted, and where that is or how hard it pulls. */
interface Pin extends P2 { t: number; /** It is on the way, and nobody stops there. */ on?: boolean }
/** Seconds from which on a pin is too far away to be felt. */
const FEELS = 2.4;
const ZERO: P2 = { x: 0, z: 0 };
/** After a hit somebody looks for so many seconds whether something is in the way, in steps of so many. */
const STOPS = 0.75;
const PAST = 0.08;
/** Metres that don't matter for that. */
const NEAR = 0.02;

export class Course {
  private readonly wishes = new Map<number, P2>();
  private readonly wish: (t: number) => P2;
  /** The nearest place where nothing is in the way. */
  private readonly clear: (p: P2, t: number) => P2;
  private readonly pins: readonly Pin[];
  /** How hard each pin has to pull, for the first and the last one that count at a moment. */
  private readonly pulls = new Map<string, readonly Pin[]>();

  /** `pins` in the order of time, and `gates` where they go through a gate. Nothing is worked out until it is asked for: a film is long, and this one may change in a moment. */
  constructor(wish: (t: number) => P2, pins: readonly number[], clear: (p: P2, t: number) => P2 = (p) => p, gates: readonly number[] = []) {
    this.wish = wish;
    this.clear = clear;
    this.pins = [...pins.map((t) => ({ t, ...ZERO })), ...gates.map((t) => ({ t, ...ZERO, on: true }))].sort((a, b) => a.t - b.t);
  }

  /** The pins that count at this moment, all of them together: they are close enough to feel each other. */
  private pullsAt(t: number): readonly Pin[] {
    const from = this.pins.findIndex((p) => p.t > t - FEELS);
    const to = this.pins.findLastIndex((p) => p.t < t + FEELS);
    if (from < 0 || to < from) return [];
    const key = `${from} ${to}`;
    const had = this.pulls.get(key);
    if (had) return had;
    const hits: Pin[] = this.pins.slice(from, to + 1).map((p) => ({ ...p, ...this.wish(p.t) }));
    let out = this.solved(hits);
    // Whoever hits a ball at full speed right before the glass would run through it: they stop there.
    const stops = hits.flatMap((hit, i): Pin[] => {
      if (hit.on) return [];
      let far = NEAR;
      let stop: Pin | null = null;
      for (let u = PAST; u < STOPS && hit.t + u < (hits[i + 1]?.t ?? Infinity) - PAST; u += PAST) {
        const p = this.through(out, hit.t + u);
        const to = this.clear(p, hit.t + u);
        const by = Math.hypot(to.x - p.x, to.z - p.z);
        if (by > far) [far, stop] = [by, { t: hit.t + u, ...to }];
      }
      return stop ? [stop] : [];
    });
    if (stops.length) out = this.solved([...hits, ...stops].sort((a, b) => a.t - b.t));
    this.pulls.set(key, out);
    return out;
  }

  /** How hard each of these pins has to pull for a way that goes through all of them. */
  private solved(pins: readonly Pin[]): Pin[] {
    const out = pins.map(({ t }) => ({ t, ...ZERO }));
    const n = out.length;
    const rows = pins.map((p, i) => {
      const is = this.eased(p.t);
      return [...pins.map((q, j) => echo(p.t - q.t) + (i === j ? 1e-6 : 0)), p.x - is.x, p.z - is.z];
    });
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const k = rows[j]![i]! / rows[i]![i]!;
        if (k) for (let c = i; c < n + 2; c++) rows[j]![c]! -= k * rows[i]![c]!;
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      const row = rows[i]!;
      let [x, z] = [row[n]!, row[n + 1]!];
      for (let j = i + 1; j < n; j++) {
        x -= row[j]! * out[j]!.x;
        z -= row[j]! * out[j]!.z;
      }
      Object.assign(out[i]!, { x: x / row[i]!, z: z / row[i]! });
    }
    return out;
  }

  /** The middle of where the body is wanted around this moment. */
  private eased(t: number): P2 {
    const first = Math.floor(t / EVERY);
    let [x, z, all] = [0, 0, 0];
    for (const way of [-1, 1] as const) {
      const from = way < 0 ? first : first + 1;
      const a = RATE * Math.abs(t - from * EVERY);
      const e = Math.exp(-a);
      let [c, s] = [e * Math.cos(a + Math.PI / 4), e * Math.sin(a + Math.PI / 4)];
      for (let i = 0; i < COUNTS; i++) {
        const p = this.wished(from + way * i);
        const k = s * Math.min(1, (COUNTS - i - a / (RATE * EVERY)) / FADES);
        x += p.x * k;
        z += p.z * k;
        all += k;
        [c, s] = [c * NEXT.x - s * NEXT.y, s * NEXT.x + c * NEXT.y];
      }
    }
    return { x: x / all, z: z / all };
  }

  private wished(i: number): P2 {
    let p = this.wishes.get(i);
    if (!p) this.wishes.set(i, (p = this.wish(i * EVERY)));
    return p;
  }

  private through(pulls: readonly Pin[], t: number): P2 {
    const out = this.eased(t);
    for (const p of pulls) {
      const k = echo(t - p.t);
      out.x += p.x * k;
      out.z += p.z * k;
    }
    return out;
  }

  at(t: number): P2 {
    return this.through(this.pullsAt(t), t);
  }
}

/** Seconds that a body takes at most for a new way, and at least. */
const TURNS = [0.12, 0.7] as const;

/** Metres that somebody is still away from their way, because it changed while they were on it: less and less, and none when `left` seconds have gone by. */
export function settle(s: { x: number; z: number; vx: number; vz: number }, left: number, dt: number): void {
  const T = Math.min(TURNS[1], Math.max(TURNS[0], left));
  // Small steps, because just before a hit this is a stiff spring.
  const n = Math.max(1, Math.ceil((dt * 12) / T));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.vx -= ((6 * s.x) / T + 4 * s.vx) * (h / T);
    s.vz -= ((6 * s.z) / T + 4 * s.vz) * (h / T);
    s.x += s.vx * h;
    s.z += s.vz * h;
  }
}

/** How suddenly a body goes faster, slower or another way at the most, whatever is in its way: metres per second per second. */
const SUDDEN = 32;
/** How quickly it is back on its way after that, per second, and how many metres it can be off it. */
const BACK = 14;
const OFF = 0.8;
/** Seconds before a hit in which it has to be. */
const SHARP = 0.25;

/**
 * Where the fence, the net and the posts of the gate are in the way, a way has corners. A body goes around those: `s` is how far it is off its way and how
 * fast it goes itself, never faster than `fastest`, and its way goes `x` and `z` further in this picture. A hit is `left` seconds away: then it is exactly in its place.
 */
export function rounds(s: { x: number; z: number; vx: number; vz: number }, { x, z }: P2, left: number, fastest: number, dt: number): void {
  const sudden = SUDDEN * clamp((SHARP / Math.max(left, 1e-3)) ** 2, 1, 2);
  // Not faster than it can still stop.
  const quick = Math.min(1 / dt, Math.max(BACK, 5 / Math.max(left, 1e-3)), Math.sqrt((1.2 * sudden) / Math.max(1e-6, Math.hypot(s.x, s.z))));
  const [ax, az] = [x / dt - quick * s.x - s.vx, z / dt - quick * s.z - s.vz];
  const much = Math.min(1, (sudden * dt) / Math.max(1e-9, Math.hypot(ax, az)));
  s.vx += ax * much;
  s.vz += az * much;
  const slower = Math.min(1, fastest / Math.max(1e-9, Math.hypot(s.vx, s.vz)));
  s.vx *= slower;
  s.vz *= slower;
  s.x += s.vx * dt - x;
  s.z += s.vz * dt - z;
  const off = Math.hypot(s.x, s.z);
  if (off > OFF) {
    s.x *= OFF / off;
    s.z *= OFF / off;
  }
}
