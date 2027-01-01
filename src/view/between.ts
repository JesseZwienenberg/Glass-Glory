/**
 * What the four on court do between two points: after the high five they walk to where they start the next one, and one of them fetches the ball
 * on the way (`bring.ts`). When the pairs change ends first, they walk off the court to their seats instead, and come back from there at the other end.
 * A walk is worked out once, step by step, so that nobody walks through somebody else. Only looks: the engine starts every point
 * with everybody in place.
 */
import { place, standsAgain, tryOf, type Film, type Next, type Path } from '../match/film.ts';
import { HALF_WIDTH, facing, teamOf } from '../sim/court.ts';
import { isOutside, type Spot } from '../sim/movement.ts';
import { SLOWLY, bringOf, doneAt, errandOf, leavesAt, liesAt, type Bring, type Errand } from './bring.ts';
import { pastPost } from './dash.ts';
import { fiveOf } from './five.ts';
import { clear } from './gate.ts';
import { chanceOf } from './manner.ts';
import { baseYaw, clamp, looks, mix, smooth, type P2 } from './space.ts';

export interface Step extends P2 { vx: number; vz: number }

/** One of the four: from where and when, along which places, and how fast, in m/s. */
interface Way {
  start: Step;
  from: number;
  via: readonly P2[];
  pace: number;
  /** They stop at one of these places, until the moment that this says for when they got there, and go on from there at another pace. */
  halt?: { at: number; until: (arrives: number) => number; pace: (t: number) => number } | undefined;
}

/** Nobody hurries: the slowest and the fastest pace, and the seconds in which somebody likes to be there. */
const PACE = [1.3, 2.1] as const;
const EASY = 2.4;
/** The same for the way out when they change ends: a rest is waiting there. */
const OUT = 1.9;
/** How quickly a walk gets going, and how gently it stops, in m/s². */
const STARTS = 2.6;
const STOPS = 1.3;
/**
 * Everybody waits for whoever fetches the ball, so they are quicker. The seconds in which they like to be at the ball and at their place after it, and how
 * fast they go at the most on the way there and on the way back. Until they have got rid of the ball they walk.
 */
const FETCH = 1.2;
const RETURN = 1.8;
const FETCHES = 3.6;
const RETURNS = 3.4;
const GIVES = 1.8;
/** How quickly they get going, and how hard they brake for the ball and at the end. */
const SETS_OFF = 5;
const HALTS = 4;
const ARRIVES = 3;
/** Somebody who was still running after the ball brakes harder than that. */
const BRAKES = 5;
/** And this hard with the fence in front of them. */
const HARDEST = 7;
/** Metres from which two people make room for each other, and between which they would touch. */
const ROOM = 1.3;
const TOUCH = 0.75;
/** Whoever goes no faster than this stays where they are. */
const STANDS = 0.3;
/** Metres from the net in which there is no room for somebody else between whoever stands there and the net. */
const BY_NET = 2.1;
/** Nobody steps closer to somebody else than this. */
const BODY = 0.45;
/** Metres from a corner of the way at which the next part begins. */
const CORNER = 0.4;
/** Around the post of the net that is nearer, and there they turn quicker and go no faster than this. */
const POST = { corner: 0.22, turns: 8, pace: 1.8 } as const;
/** A shorter way than this is a step back or aside, with the eyes on the net. */
const SHORT = 1.7;
/** Seconds. */
const BLINK = 0.1;
/** So many metres from where they stop on the way they are there. */
const THERE = 0.07;
const TICK = 1 / 30;
const LONGEST = 15;

const wayOf = (start: P2, via: readonly P2[]): number => via.reduce((n, p, i) => n + Math.hypot(p.x - (via[i - 1] ?? start).x, p.z - (via[i - 1] ?? start).z), 0);
export const paceFor = (metres: number): number => clamp(metres / EASY, ...PACE);

/** All four on their way, as they are at every moment. */
export class Walk {
  /** x, z, vx, vz and the metres that are left, or first those to where they stop on the way, of every seat in every step. */
  private readonly keys: number[] = [];
  /** When each of them got to where they stop on the way, or infinity. */
  private readonly halted = [Infinity, Infinity, Infinity, Infinity];
  /** Seconds after the first one starts to walk until each of them is there. */
  readonly takes = [0, 0, 0, 0];
  /** Seconds that everything is moved by. */
  private shift = 0;
  private readonly first: number;
  private readonly from: readonly number[];
  /** Metres of the whole way, or of the parts before and after that place. */
  private readonly long: readonly (readonly [number, number])[];

  constructor(ways: readonly Way[]) {
    this.first = Math.min(...ways.map((w) => w.from));
    this.from = ways.map((w) => w.from);
    this.long = ways.map(({ start, via, halt }) => (halt ? [wayOf(start, via.slice(0, halt.at + 1)), wayOf(via[halt.at]!, via.slice(halt.at + 1))] : [0, wayOf(start, via)]));
    const now = ways.map((w) => ({ ...w.start, at: 0 }));
    const there = [false, false, false, false];
    const leaves = ways.map((w) => (w.halt ? Infinity : -Infinity));
    for (let t = this.first; t < this.first + LONGEST; t += TICK) {
      now.forEach((p, i) => {
        const { via, halt } = ways[i]!;
        const left = Math.hypot(via[p.at]!.x - p.x, via[p.at]!.z - p.z);
        const until = halt && p.at <= halt.at ? halt.at + 1 : via.length;
        this.keys.push(p.x, p.z, p.vx, p.vz, left + wayOf(via[p.at]!, via.slice(p.at + 1, until)));
        if (halt && p.at === halt.at) {
          if (this.halted[i] === Infinity && left < THERE && Math.hypot(p.vx, p.vz) < 0.4) {
            this.halted[i] = t;
            leaves[i] = halt.until(t);
          }
          if (t >= leaves[i]!) p.at++;
          return;
        }
        // Whoever still runs only comes past it.
        if (!there[i] && p.at === via.length - 1 && left < 0.04 && Math.hypot(p.vx, p.vz) < 0.4) {
          there[i] = true;
          this.takes[i] = t - this.first;
        }
      });
      if (there.every(Boolean)) break;
      now.forEach((p, i) => t >= ways[i]!.from && stride(p, t, ways[i]!, now.filter((_, j) => teamOf(j) === teamOf(i) && j !== i)[0]!));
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

  /** Film time at which somebody got to the place where they stop on the way. */
  arrives(seat: number): number {
    return this.halted[seat]! + this.shift;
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
    if (this.long[seat]![t < this.arrives(seat) && this.halted[seat]! < Infinity ? 0 : 1] < SHORT || t < this.begins(seat)) return false;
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
function stride(p: Step & { at: number }, t: number, w: Way, mate: Step): void {
  let to = w.via[p.at]!;
  let left = Math.hypot(to.x - p.x, to.z - p.z);
  const halts = w.halt?.at === p.at;
  // Around the post they go exactly where the way goes, and not too fast for that.
  const tight = Math.abs(Math.abs(p.x) - HALF_WIDTH) < 1 && Math.abs(p.z) < 1.4 && w.via.some((q) => Math.abs(q.x) > HALF_WIDTH !== Math.abs(w.start.x) > HALF_WIDTH || Math.abs(q.x) > HALF_WIDTH);
  while (p.at < w.via.length - 1 && w.halt?.at !== p.at) {
    const next = w.via[p.at + 1]!;
    const on = Math.hypot(next.x - p.x, next.z - p.z);
    // Whoever has to go around their partner never gets to a place where that one stands: the next one is nearer by then.
    const taken = !tight && Math.hypot(mate.vx, mate.vz) < STANDS && Math.hypot(to.x - mate.x, to.z - mate.z) < TOUCH && Math.abs(next.x) > HALF_WIDTH === Math.abs(p.x) > HALF_WIDTH;
    if (left > (tight ? POST.corner : CORNER) && on > left && !taken) break;
    p.at++;
    [to, left] = [next, on];
  }
  const last = p.at === w.via.length - 1;
  const goes = w.halt && p.at > w.halt.at ? w.halt.pace(t) : w.pace;
  const free = tight ? Math.min(goes, POST.pace) : goes;
  const pace = last || halts ? Math.min(free, Math.sqrt(2 * (halts ? HALTS : w.halt ? ARRIVES : STOPS) * left), left * 4) : free;
  // Whoever ran into the opening after the ball comes back in the way they came: straight to their place is through the fence.
  const strays = !tight && Math.abs(p.x) > FENCE[0] && Math.abs(p.z) < OPENING && Math.abs(to.x) < FENCE[0] && Math.abs(to.z) > OPENING;
  const aim = strays ? { x: Math.sign(p.x) * (FENCE[0] - 0.15), z: clamp(p.z, 0.1 - OPENING, OPENING - 0.1) } : to;
  const far = strays ? Math.hypot(aim.x - p.x, aim.z - p.z) : left;
  let vx = far > 1e-4 ? ((aim.x - p.x) / far) * pace : 0;
  let vz = far > 1e-4 ? ((aim.z - p.z) / far) * pace : 0;
  const dx = p.x - mate.x;
  const dz = p.z - mate.z;
  const off = Math.max(0.05, Math.hypot(dx, dz));
  if (off < ROOM && left > 0.3) {
    const meets = clamp(-(vx * dx + vz * dz) / (off * Math.max(0.1, pace)), 0, 1);
    // Whoever goes the same way lets the one in front go first. Everybody else keeps to the right, so two who meet go around each other.
    const behind = vx * mate.vx + vz * mate.vz > 0.4;
    // Around somebody who stands close to the net they go on the side of the court, because between the two there is no room for a racket.
    const right = !tight && Math.hypot(mate.vx, mate.vz) < STANDS && Math.abs(mate.z) < BY_NET ? Math.sign(vx * p.z) || 1 : 1;
    const aside = behind ? 0 : right * meets * smooth((ROOM - off) / (ROOM - TOUCH)) * 1.3;
    const long = behind ? 1 + 2.5 * meets * smooth((1.05 - off) / 0.4) : Math.hypot(1, aside);
    const apart = clamp((TOUCH - off) / 0.3, 0, 1) * 0.9;
    const straight = vz;
    [vx, vz] = [(vx - vz * aside) / long + (dx / off) * apart, (vz + vx * aside) / long + (dz / off) * apart];
    // But not into the net.
    if (Math.abs(p.x) < FENCE[0] && Math.abs(p.z) < LANE.near + 0.15 && (vz - straight) * p.z < 0) vz = straight;
  }
  const by = Math.hypot(vx - p.vx, vz - p.vz);
  const speed = Math.hypot(p.vx, p.vz);
  // At this pace they would only turn around in the opening beside the net, or outside it.
  const runsOut = !tight && p.vx * p.x > 0 && Math.abs(to.x) < FENCE[0] && Math.abs(p.x) + p.vx ** 2 / (2 * STARTS) > FENCE[0];
  // Or only in the net: whoever was sprinting to it when the point ended.
  const runsIn = p.vz * p.z < 0 && Math.abs(p.x) < FENCE[0] && Math.abs(p.z) - p.vz ** 2 / (2 * STARTS) < LANE.near && Math.abs(to.z) > OPENING;
  const most = (speed > goes + 0.2 || runsOut || runsIn || (halts && speed > pace) ? BRAKES : Math.max(w.halt ? SETS_OFF : STARTS, tight ? POST.turns * smooth((speed - 0.7) / 0.7) : 0)) * TICK;
  const k = by > most ? most / by : 1;
  p.vx += (vx - p.vx) * k;
  p.vz += (vz - p.vz) * k;
  // Whoever still runs to the side when it is over stops in time for the fence, and so does somebody outside who steps around their partner.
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

/** The way in from the gate, with a bend around where their partner is standing by then. */
function roundMate(via: readonly P2[], mate: P2, end: number): P2[] {
  const off = via.map((p) => Math.hypot(p.x - mate.x, p.z - mate.z));
  const near = off.indexOf(Math.min(...off));
  const [a, b] = [via[near - 1], via[near + 1]];
  if (!a || !b) return [...via];
  const long = Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z));
  const [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long];
  const side = Math.sign((via[near]!.z - mate.z) * ux - (via[near]!.x - mate.x) * uz) || 1;
  return via.map((p, i) => {
    if (off[i]! >= AROUND || i === via.length - 1) return p;
    const on = (p.x - mate.x) * ux + (p.z - mate.z) * uz;
    const aside = side * Math.sqrt(AROUND ** 2 - on ** 2);
    return clear({ x: mate.x + ux * on - uz * aside, z: mate.z + uz * on + ux * aside }, false, end);
  });
}
/** Metres that they keep from them. */
const AROUND = 1;
/** And from a partner who is still standing right there after a high five. */
const PASSES = 1.2;

/** Seconds after the hands have met, and after the end of the point for the pair that lost it, before somebody walks off. */
const PARTS = 0.3;
const LOST = 0.75;
/** And after somebody has tapped the net for a ball that was too good. They have given the point away with that, so they don't wait until the ball is dead, and not for anything else either (Jesse: "After they tap it, they should also just immediately walk back"). */
const TAPPED = [0.02, 0.1] as const;
function gaveUp(film: Film, seat: number): number | null {
  const tried = tryOf(film, film.strokes.length - 1, seat);
  if (tried?.how !== 'tap') return null;
  const t = film.strokes.at(-1)!.at + tried.u;
  return t + mix(...TAPPED, chanceOf('tap', Math.round(t * 1000), seat));
}

/** The way out: through the opening beside the net, on the side where they have their seats, and to a place in front of those. */
const EXIT = { x: 5.4, z: 0.6 } as const;
/** And where somebody is well inside again. */
const INSIDE = { x: 3.6, z: 1.4 } as const;
/** From there or from beside the net the shortest curve through the opening goes along the net, and the racket through it. So then they walk to this place in front of the opening first. This near to the net is too near for that. */
const LANE = { x: 3.9, z: 1.15, near: 0.85, pace: 1.5 } as const;
/** The way to a place in front of their `seats` for whoever is on the court. */
function toSeats(at: P2 & Partial<Step>, seats: P2, end: number): P2[] {
  const side = Math.sign(seats.x);
  const way = pastPost(at, seats, end, true);
  const lane = { x: side * LANE.x, z: end * LANE.z };
  const along = way.some((p) => p.x * side < LANE.x && Math.abs(p.z) < LANE.near) && at.x * side < LANE.x - 0.3;
  return along ? [lane, ...pastPost({ ...lane, vx: side * LANE.pace, vz: 0 }, seats, end, true)] : way;
}
/** Between these the fence is beside them, and this far from the net there is an opening in it. */
const FENCE = [HALF_WIDTH - 0.35, HALF_WIDTH + 0.35] as const;
const OPENING = 0.9;
/** In front of the seats in the arenas, on either side of the umpire. Nobody sees them get there: the picture is dark by then. */
const SEATS = [{ x: 10.4, z: 3 }, { x: 10.4, z: 4.2 }] as const;
/** Which side that is, for whoever looks from behind us: the seats stay where they are when the pairs change ends. */
export const outOf = ({ swapped }: Pick<Film, 'swapped'>): 1 | -1 => (swapped ? 1 : -1);
const onSide = (seat: number, side: 1 | -1, p: P2): P2 => ({ x: p.x * side, z: -p.z * looks(seat) });

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** All four on their way, and what happens to the ball meanwhile: null when it stays where it is. */
export interface Pause { walk: Walk; bring: Bring | null }
/** What has been worked out, and the way of the ball that it was worked out for. */
interface Known { pause: Pause; then: Path['then']; lies: ReturnType<typeof liesAt> }
const known = new WeakMap<Next, Known>();

/** The walk after a point that is over, to the places of the next one or to their seats. Null when nothing comes after it. */
export const walkAfter = (film: Film): Walk | null => pauseAfter(film)?.walk ?? null;

/** That walk, and who fetches the ball. */
export function pauseAfter(film: Film): Pause | null {
  const { over, next } = film;
  if (!over || !next) return null;
  const had = known.get(next);
  const then = film.strokes.at(-1)?.path.then;
  if (had && had.then === then) return had.pause;
  const lies = liesAt(film);
  // Until the point is over the ball can still get another way, see `surround`. Most of the time nobody has to walk differently for that.
  if (had && had.lies?.x === lies?.x && had.lies?.z === lies?.z && had.lies?.from === lies?.from) {
    had.then = then;
    return had.pause;
  }
  const pause = planned(film, -AGAIN.sooner);
  known.set(next, { pause, then, lies });
  return pause;
}

/** They hope to be at the ball this much sooner than it looks. When it still rolls and they turn out to be more than `late` seconds too late for it, they go to where it is by then, up to `most` seconds later. */
const AGAIN = { sooner: 0.3, late: 0.05, most: 1.5 } as const;
/** The walk itself. `late`: so many seconds later than it looks they are at the ball. */
function planned(film: Film, late: number): Pause {
  const { over, next } = film as Film & { over: NonNullable<Film['over']>; next: Next };
  const five = fiveOf(film)!;
  const side = outOf(film);
  const wins = (seat: number): boolean => over.winner === teamOf(seat);
  const gave = [0, 1, 2, 3].map((seat) => gaveUp(film, seat));
  const ready = (seat: number): number => (wins(seat) ? five.at + PARTS : Math.max(gave[seat] ?? over.at + LOST, standsAgain(film, seat)));
  const startOf = (seat: number, at: number): Step & { out: boolean } => {
    const mine = five.pair[seat % 2]!;
    if (wins(seat)) return { x: mine.x, z: mine.z, vx: 0, vz: 0, out: false };
    const wasIn = !place(film, seat, at - 0.6, spot).out;
    const { x, y, vx, vy, out = false } = place(film, seat, at, spot);
    // Whoever just came in through the gate has slowed down for that.
    const k = wasIn ? 1 : Math.min(1, POST.pace / Math.max(0.01, Math.hypot(vx, vy)));
    // Whoever is still inside can be a little past the line there.
    const is = out || Math.abs(x) < HALF_WIDTH ? { x, z: -y } : clear({ x, z: -y }, false, facing(teamOf(seat)));
    return { ...is, vx: vx * k, vz: -vy * k, out };
  };
  const errand = errandOf(film, (seat) => ({ ...startOf(seat, ready(seat)), at: ready(seat), yaw: baseYaw(seat) + (wins(seat) ? five.pair[seat % 2]!.turn : 0) }), (metres) => walks(metres) + late);
  // Whoever stands nearest to the way out goes first, and to the seat further on. But not whoever fetches the ball.
  const nearest = [0, 2].map((a) => {
    const x = (seat: number): number => (seat === errand?.seat ? -9 : place(film, seat, over.at + 0.6, spot).x * side);
    return x(a) > x(a + 1) ? a : a + 1;
  });
  /** Where the partner of somebody stands when they set off, seen along their way: how far ahead, how far to the right of it, and a place to go around them, on the right as everybody does. */
  const seen = (seat: number): { ahead: number; right: number; round: P2 } => {
    const [is, mate, place] = [startOf(seat, ready(seat)), startOf(seat ^ 1, ready(seat ^ 1)), next.places[seat]!];
    const to = seat === errand?.seat ? errand.stand : { x: place.x, z: -place.y };
    const long = Math.max(0.01, Math.hypot(to.x - is.x, to.z - is.z));
    const [ux, uz] = [(to.x - is.x) / long, (to.z - is.z) / long];
    const [dx, dz] = [mate.x - is.x, mate.z - is.z];
    return { ahead: dx * ux + dz * uz, right: dz * ux - dx * uz, round: { x: mate.x - uz * PASSES, z: mate.z + ux * PASSES } };
  };
  /** Who sets off first: on the way to the seats the nearest, and otherwise whoever goes away from their partner, because the other one would walk right through them. */
  const leads = (seat: number): boolean => (next.change ? nearest.includes(seat) : seen(seat).ahead < seen(seat ^ 1).ahead || (seen(seat).ahead === seen(seat ^ 1).ahead && seat % 2 === 0));
  /** After a high five both can have to go past the other one. Then they go around each other. */
  const rounds = (seat: number): P2[] => {
    const [mine, theirs] = [seen(seat), seen(seat ^ 1)];
    return !next.change && wins(seat) && Math.min(mine.ahead, theirs.ahead) > 0.15 && Math.abs(mine.right) < TOUCH + 0.1 ? [mine.round] : [];
  };
  const walk = new Walk([0, 1, 2, 3].map((seat): Way => {
    const first = nearest.includes(seat);
    const fetches = seat === errand?.seat;
    const from = ready(seat) + (fetches && wins(seat) ? -0.15 : fetches || leads(seat) || gave[seat] !== null ? 0 : 0.25);
    const { out, ...start } = startOf(seat, from);
    const to = next.places[seat]!;
    const seats = onSide(seat, side, SEATS[first ? 1 : 0]!);
    // Whoever is still outside comes back in through the gate, except when the seats are on that side.
    const beside = out && next.change && start.x * side > 0 && !fetches;
    const end = facing(teamOf(seat));
    const comes = out && !beside;
    const on = (at: Step | P2): P2[] => (!next.change ? [{ x: to.x, z: -to.y }] : beside ? [seats] : toSeats(at, seats, end));
    const door = onSide(seat, side, EXIT);
    const pace = (at: P2, on: readonly P2[]): number => (next.change ? clamp((beside ? wayOf(at, on) : wayOf(at, [door])) / OUT, ...PACE) : paceFor(wayOf(at, on)));
    if (fetches) return fetching(errand!, start, from, comes ? pastPost(start, errand!.stand, end, false).slice(0, -1) : rounds(seat), on(errand!.stand), next.change ? pace : homeFor(1));
    if (!comes) return { start, from, via: [...rounds(seat), ...on(start)], pace: pace(start, on(start)) };
    // Whoever is on the wrong side for the seats first comes all the way in.
    const inside = next.change ? { x: Math.sign(start.x) * INSIDE.x, z: end * INSIDE.z } : { x: to.x, z: -to.y };
    const mate = next.places[seat ^ 1]!;
    const via = [...pastPost(start, inside, end, false), ...(next.change ? on(inside) : [])];
    if (!next.change) return { start, from, via: roundMate(via, { x: mate.x, z: -mate.y }, end), pace: pace(start, via) };
    return { start, from, via, pace: pace(start, via) };
  }));
  const bring = errand && broughtOn(errand, walk);
  const longer = bring && bring.rolls > SLOWLY ? bring.touches - bring.rests : 0;
  return longer > AGAIN.late && late < AGAIN.most ? planned(film, late + longer) : { walk, bring };
}
/** How fast they go to the ball, and how many seconds that takes them. */
const fetchesAt = (metres: number): number => clamp(metres / FETCH, PACE[0], FETCHES);
const walks = (metres: number): number => metres / fetchesAt(metres) + (fetchesAt(metres) * (1 / SETS_OFF + 1 / HALTS)) / 2;

/** How fast they go back from the ball. */
const homeFor = (hurry: number) => (at: P2, on: readonly P2[]): number => Math.min(clamp(wayOf(at, on) / RETURN, PACE[0], RETURNS) * hurry, FETCHES);

/** The way of somebody who goes past the ball first, and through the gate before that when they are outside. */
function fetching(e: Errand, start: Step, from: number, gate: readonly P2[], on: readonly P2[], pace: (at: P2, on: readonly P2[]) => number, hurry = 1): Way {
  const to = [...gate, e.stand];
  const then = pace(e.stand, on);
  e.pace ??= fetchesAt(wayOf(start, to));
  let done = Infinity;
  return {
    start, from, via: [...to, ...on], pace: Math.min(e.pace * hurry, FETCHES),
    halt: { at: gate.length, until: (t) => ((done = doneAt(e, t)), leavesAt(e, t)), pace: (t) => (t < done ? Math.min(then, GIVES) : then) },
  };
}
const at: Step = { x: 0, z: 0, vx: 0, vz: 0 };
/** `planned`: when they were going to be at the ball before this walk was worked out. A blink more or less changes nothing, or their arms jump. */
const broughtOn = (e: Errand, walk: Walk, planned = -Infinity): Bring | null => {
  const now = walk.arrives(e.seat);
  const arrives = Math.abs(now - planned) < BLINK ? planned : now;
  return arrives < Infinity ? bringOf(e, arrives, (seat, t) => ({ x: walk.at(seat, t, at).x, z: at.z })) : null;
};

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
 * the last part of the way from their seats. `was` is what was happening to the ball, with the moment that is now at 0.
 */
export function pauseTo(places: readonly P2[], now: readonly Step[] | null, film: Pick<Film, 'swapped'>, hurry = 1, was: Bring | null = null): Pause {
  const side = outOf(film);
  const walk = new Walk(places.map((to, seat): Way => {
    let start = now?.[seat];
    if (!start) {
      const door = onSide(seat, side, EXIT);
      const far = Math.hypot(door.x - to.x, door.z - to.z);
      const k = Math.min(1, (IN_VIEW - 0.5 * (seat % 2)) / far);
      const [ux, uz] = [(to.x - door.x) / far, (to.z - door.z) / far];
      start = { x: to.x - ux * far * k, z: to.z - uz * far * k, vx: ux * 1.3, vz: uz * 1.3 };
    }
    const pace = (at: P2, on: readonly P2[]): number => paceFor(wayOf(at, on)) * hurry;
    if (was?.seat === seat && was.leaves > 0) {
      // Still on the way to the ball, or busy with it.
      const way = fetching(was, start, 0, [], [to], homeFor(hurry), hurry);
      return was.arrives > 0 ? way : { ...way, via: [start, to], halt: { ...way.halt!, until: () => way.halt!.until(was.arrives) } };
    }
    // Whoever is still outside from the last point comes in through the gate.
    const via = isOutside(start.x) ? roundMate(pastPost(start, to, Math.sign(to.z), false), places[seat ^ 1]!, Math.sign(to.z)) : [to];
    return { start, from: 0, via, pace: pace(start, via) };
  }));
  if (!was) return { walk, bring: null };
  // A ball that is in the air already goes on as it went.
  if (!was.flight ? was.takes <= 0 : was.flight.goes <= 0) return { walk, bring: was };
  return { walk, bring: was.arrives > 0 ? broughtOn(was, walk, was.arrives) : bringOf(was, was.arrives, (seat, t) => ({ x: walk.at(seat, t, at).x, z: at.z })) };
}

/** That walk, when nobody has a ball to bring. */
export const walkTo = (...of: Parameters<typeof pauseTo>): Walk => pauseTo(...of).walk;
