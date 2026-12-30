/**
 * What the four on court do between two points: after the high five they walk to where they start the next one. When the pairs
 * change ends first, they walk off the court to the bench beside the net instead, and come back from there at the other end.
 * A walk is worked out once, step by step, so that nobody walks through somebody else. Only looks: the engine starts every point
 * with everybody in place.
 */
import { place, type Film, type Next } from '../match/film.ts';
import { HALF_WIDTH, facing, teamOf } from '../sim/court.ts';
import { isOutside, type Spot } from '../sim/movement.ts';
import { fiveOf } from './five.ts';
import { gateway } from './gate.ts';
import { clamp, looks, smooth, type P2 } from './space.ts';

export interface Step extends P2 { vx: number; vz: number }

/** One of the four: from where and when, along which places, and how fast, in m/s. */
interface Way {
  start: Step;
  from: number;
  via: readonly P2[];
  pace: number;
}

/** Nobody hurries: the slowest and the fastest pace, and the seconds in which somebody likes to be there. */
const PACE = [1.3, 2.1] as const;
const EASY = 2.4;
/** The same for the way out when they change ends: a rest is waiting there. */
const OUT = 1.9;
/** How quickly a walk gets going, and how gently it stops, in m/s². */
const STARTS = 2.6;
const STOPS = 1.3;
/** Somebody who was still running after the ball brakes harder than that. */
const BRAKES = 5;
/** And this hard with the fence in front of them. */
const HARDEST = 7;
/** Metres from which two people make room for each other, and between which they would touch. */
const ROOM = 1.3;
const TOUCH = 0.75;
/** Nobody steps closer to somebody else than this. */
const BODY = 0.45;
/** Metres from a corner of the way at which the next part begins. */
const CORNER = 0.4;
/** A shorter way than this is a step back or aside, with the eyes on the net. */
const SHORT = 1.7;
const TICK = 1 / 30;
const LONGEST = 15;

const wayOf = (start: P2, via: readonly P2[]): number => via.reduce((n, p, i) => n + Math.hypot(p.x - (via[i - 1] ?? start).x, p.z - (via[i - 1] ?? start).z), 0);
export const paceFor = (metres: number): number => clamp(metres / EASY, ...PACE);

/** All four on their way, as they are at every moment. */
export class Walk {
  /** x, z, vx, vz and the metres that are left, of every seat in every step. */
  private readonly keys: number[] = [];
  /** Seconds after the first one starts to walk until each of them is there. */
  readonly takes = [0, 0, 0, 0];
  /** Seconds that everything is moved by. */
  private shift = 0;
  private readonly first: number;
  private readonly from: readonly number[];
  private readonly long: readonly number[];

  constructor(ways: readonly Way[]) {
    this.first = Math.min(...ways.map((w) => w.from));
    this.from = ways.map((w) => w.from);
    this.long = ways.map((w) => wayOf(w.start, w.via));
    const now = ways.map((w) => ({ ...w.start, at: 0 }));
    const there = [false, false, false, false];
    for (let t = this.first; t < this.first + LONGEST; t += TICK) {
      now.forEach((p, i) => {
        const left = Math.hypot(ways[i]!.via[p.at]!.x - p.x, ways[i]!.via[p.at]!.z - p.z);
        this.keys.push(p.x, p.z, p.vx, p.vz, left + wayOf(ways[i]!.via[p.at]!, ways[i]!.via.slice(p.at + 1)));
        // Whoever still runs only comes past it.
        if (!there[i] && p.at === ways[i]!.via.length - 1 && left < 0.04 && Math.hypot(p.vx, p.vz) < 0.4) {
          there[i] = true;
          this.takes[i] = t - this.first;
        }
      });
      if (there.every(Boolean)) break;
      now.forEach((p, i) => t >= ways[i]!.from && stride(p, ways[i]!, now.filter((_, j) => teamOf(j) === teamOf(i) && j !== i)[0]!));
    }
    there.forEach((yes, i) => {
      if (!yes) this.takes[i] = LONGEST;
    });
  }

  /** Lets the first one start at this moment. */
  starting(at: number): this {
    this.shift = at - this.first;
    return this;
  }

  /** Film time at which somebody starts to walk. */
  begins(seat: number): number {
    return this.from[seat]! + this.shift;
  }

  /** Film time at which somebody is there. */
  ends(seat: number): number {
    return this.first + this.shift + this.takes[seat]!;
  }

  at(seat: number, t: number, out: Step): Step {
    const [i, j, s] = this.find(seat, t);
    const { keys } = this;
    const mix = (k: number): number => keys[i + k]! + (keys[j + k]! - keys[i + k]!) * s;
    out.x = mix(0);
    out.z = mix(1);
    out.vx = mix(2);
    out.vz = mix(3);
    return out;
  }

  /** Whether they walk with their back to where they came from, and not a step or two with their eyes on the net. */
  turned(seat: number, t: number): boolean {
    if (this.long[seat]! < SHORT || t < this.begins(seat)) return false;
    const [i, j, s] = this.find(seat, t);
    return this.keys[i + 4]! + (this.keys[j + 4]! - this.keys[i + 4]!) * s > 0.55;
  }

  /** When somebody is this far to the side of the court for the first time, or infinity. */
  passes(seat: number, x: number): number {
    for (let i = seat * 5; i < this.keys.length; i += 20) if (Math.abs(this.keys[i]!) > x) return this.first + this.shift + ((i - seat * 5) / 20) * TICK;
    return Infinity;
  }

  private find(seat: number, t: number): [number, number, number] {
    const steps = this.keys.length / 20 - 1;
    const k = clamp((t - this.first - this.shift) / TICK, 0, steps);
    const i = Math.min(Math.floor(k), Math.max(0, steps - 1));
    return [i * 20 + seat * 5, Math.min(i + 1, steps) * 20 + seat * 5, k - i];
  }
}

/** One step on the way, around `mate`. */
function stride(p: Step & { at: number }, w: Way, mate: Step): void {
  let to = w.via[p.at]!;
  let left = Math.hypot(to.x - p.x, to.z - p.z);
  if (left < CORNER && p.at < w.via.length - 1) {
    p.at++;
    to = w.via[p.at]!;
    left = Math.hypot(to.x - p.x, to.z - p.z);
  }
  const last = p.at === w.via.length - 1;
  const pace = last ? Math.min(w.pace, Math.sqrt(2 * STOPS * left), left * 4) : w.pace;
  let vx = left > 1e-4 ? ((to.x - p.x) / left) * pace : 0;
  let vz = left > 1e-4 ? ((to.z - p.z) / left) * pace : 0;
  const dx = p.x - mate.x;
  const dz = p.z - mate.z;
  const off = Math.max(0.05, Math.hypot(dx, dz));
  if (off < ROOM && left > 0.3) {
    const meets = clamp(-(vx * dx + vz * dz) / (off * Math.max(0.1, pace)), 0, 1);
    // Whoever goes the same way lets the one in front go first. Everybody else keeps to the right, so two who meet go around each other.
    const behind = vx * mate.vx + vz * mate.vz > 0.4;
    const aside = behind ? 0 : meets * smooth((ROOM - off) / (ROOM - TOUCH)) * 1.3;
    const long = behind ? 1 + 2.5 * meets * smooth((1.05 - off) / 0.4) : Math.hypot(1, aside);
    const apart = clamp((TOUCH - off) / 0.3, 0, 1) * 0.9;
    [vx, vz] = [(vx - vz * aside) / long + (dx / off) * apart, (vz + vx * aside) / long + (dz / off) * apart];
  }
  const by = Math.hypot(vx - p.vx, vz - p.vz);
  const most = (Math.hypot(p.vx, p.vz) > w.pace + 0.2 ? BRAKES : STARTS) * TICK;
  const k = by > most ? most / by : 1;
  p.vx += (vx - p.vx) * k;
  p.vz += (vz - p.vz) * k;
  // Whoever still runs to the side when it is over stops in time for the fence, and so does somebody at the bench who steps around their partner.
  const beside = Math.abs(p.x);
  const inside = beside < HALF_WIDTH;
  if (Math.abs(to.x) < HALF_WIDTH === inside && Math.abs(p.z) > OPENING && p.vx * p.x > 0 === inside) {
    const room = Math.max(0, inside ? FENCE[0] - beside : beside - FENCE[1]);
    p.vx = Math.sign(p.vx) * Math.min(Math.abs(p.vx), Math.sqrt(2 * HARDEST * room));
  }
  p.x += p.vx * TICK;
  p.z += p.vz * TICK;
  const near = Math.max(0.05, Math.hypot(p.x - mate.x, p.z - mate.z));
  const least = Math.min(BODY, off);
  if (near < least) {
    p.x = mate.x + ((p.x - mate.x) * least) / near;
    p.z = mate.z + ((p.z - mate.z) * least) / near;
  }
  // Only on the way out or in: somebody who stands against the fence at the start is nowhere near the opening.
  const side = Math.abs(p.x);
  const was = w.via[p.at - 1];
  if (was && Math.abs(was.x) > HALF_WIDTH !== Math.abs(w.via[p.at]!.x) > HALF_WIDTH && side > FENCE[0] && side < FENCE[1]) p.z = clamp(p.z, -OPENING, OPENING);
}

/** Seconds after the hands have met, and after the end of the point for the pair that lost it, before somebody walks off. */
const PARTS = 0.3;
const LOST = 0.75;

/** The way out: through the opening beside the net, on the side where the benches are, and to a place in front of the bench. */
const EXIT = [{ x: 4.1, z: 0.8 }, { x: 5.4, z: 0.6 }] as const;
/** Between these the fence is beside them, and this far from the net there is an opening in it. */
const FENCE = [HALF_WIDTH - 0.35, HALF_WIDTH + 0.35] as const;
const OPENING = 0.9;
const BENCH = [{ x: 5.9, z: 7.5 }, { x: 5.9, z: 8.7 }] as const;
/** Which side that is, for whoever looks from behind us: the benches stay where they are when the pairs change ends. */
export const outOf = ({ swapped }: Pick<Film, 'swapped'>): 1 | -1 => (swapped ? -1 : 1);
const onSide = (seat: number, side: 1 | -1, p: P2): P2 => ({ x: p.x * side, z: -p.z * looks(seat) });

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
const known = new WeakMap<Next, Walk>();

/** The walk after a point that is over, to the places of the next one or to the bench. Null when nothing comes after it. */
export function walkAfter(film: Film): Walk | null {
  const { over, next } = film;
  if (!over || !next) return null;
  const had = known.get(next);
  if (had) return had;
  const five = fiveOf(film)!;
  const side = outOf(film);
  // Whoever stands nearest to the way out goes first, and to the end of the bench.
  const nearest = [0, 2].map((a) => {
    const x = (seat: number): number => place(film, seat, over.at + 0.6, spot).x * side;
    return x(a) > x(a + 1) ? a : a + 1;
  });
  const walk = new Walk([0, 1, 2, 3].map((seat): Way => {
    const mine = over.winner === teamOf(seat) ? five.pair[seat % 2]! : null;
    const first = nearest.includes(seat);
    const late = first ? 0 : 0.25;
    const from = (mine ? five.at + PARTS : over.at + LOST) + late;
    place(film, seat, from, spot);
    const start = mine ? { x: mine.x, z: mine.z, vx: 0, vz: 0 } : { x: spot.x, z: -spot.y, vx: spot.vx, vz: -spot.vy };
    const to = next.places[seat]!;
    const out = !mine && (spot.out ?? false);
    const bench = onSide(seat, side, BENCH[first ? 1 : 0]!);
    // Whoever is still outside comes back in through the gate, except when the bench is on that side.
    const via = [
      ...(out && !(next.change && start.x * side > 0) ? gateway(Math.sign(start.x), facing(teamOf(seat))) : []),
      ...(!next.change ? [{ x: to.x, z: -to.y }] : out && start.x * side > 0 ? [bench] : [...EXIT.map((p) => onSide(seat, side, p)), bench]),
    ];
    return { start, from, via, pace: next.change ? clamp(wayOf(start, via.slice(0, 2)) / OUT, ...PACE) : paceFor(wayOf(start, via)) };
  }));
  known.set(next, walk);
  return walk;
}

/**
 * Film time at which a point has been shown: everybody has seen how it ended, and where they are going. The next one picks them up on the
 * way. `brief`: something else comes first, so nobody has to see them walk off the court.
 */
export function closes(film: Film, linger: number, brief = false): number {
  const { over, next } = film;
  const five = fiveOf(film)!;
  const walk = walkAfter(film);
  if (!walk) return Math.max(over!.at + linger, five.at + 0.6);
  if (brief || !next!.change) return Math.max(over!.at + linger, five.at + PARTS + 0.3);
  // Until the first two are off the court: where the others are going is clear by then.
  const out = [0, 1, 2, 3].map((seat) => walk.passes(seat, 5.05)).sort((a, b) => a - b)[1]!;
  return clamp(out + 0.3, five.at + 1.4, five.at + 3);
}

/** Metres of the way that are left when the picture comes back, and nobody saw them walk the rest. */
const IN_VIEW = 2.3;

/**
 * The walk to the places where a point starts. `now` is where everybody is, or null when we come back to them later: then they are on
 * the last part of the way from the bench.
 */
export function walkTo(places: readonly P2[], now: readonly Step[] | null, film: Pick<Film, 'swapped'>, hurry = 1): Walk {
  const side = outOf(film);
  return new Walk(places.map((to, seat): Way => {
    let start = now?.[seat];
    if (!start) {
      const door = onSide(seat, side, EXIT[1]);
      const far = Math.hypot(door.x - to.x, door.z - to.z);
      const k = Math.min(1, (IN_VIEW - 0.5 * (seat % 2)) / far);
      const [ux, uz] = [(to.x - door.x) / far, (to.z - door.z) / far];
      start = { x: to.x - ux * far * k, z: to.z - uz * far * k, vx: ux * 1.3, vz: uz * 1.3 };
    }
    // Whoever is still outside from the last point comes in through the gate.
    const via = isOutside(start.x) ? [...gateway(Math.sign(start.x), Math.sign(to.z)), to] : [to];
    return { start, from: 0, via, pace: paceFor(wayOf(start, via)) * hurry };
  }));
}
