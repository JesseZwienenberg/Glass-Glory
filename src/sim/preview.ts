import { rollOn, roomToRoll, standAt } from './contact.ts';
import { sideOf } from './context.ts';
import { HALF_WIDTH, SERVICE_LINE, facing, partnerOf, teamOf } from './court.ts';
import { Rules } from './craft.ts';
import { waitFor } from './formation.ts';
import { brake, timeToReach, type Body } from './movement.ts';
import { BALL_RADIUS, End, Ev, Flight, free, freeFlight, losesPoint, simulate, type Launch, type OwnGlass, type Physics, type ServeBox } from './physics.ts';
import { advance, awaited, followDelay, leavesNow, readDelay, readiness, recoverDelay, runsOn, strainOf, type Choice, type Rally } from './rally.ts';
import { Rng } from './rng.ts';
import { SHOT_SPECS, comesUp, flightTime, floatOf, intoNet, isLob, newStroke, paceOf, perturb, raised, solveLaunch, spreadFactor, spreadOf, startX, strays, strokeAt, type Spread } from './shots.ts';
import { keptOf } from './weak.ts';

/**
 * What the player may see while choosing. Everything here comes from the functions that also
 * decide the real stroke, so the picture on screen is never kinder than the game.
 */
export interface ShotPreview {
  /** The path without any error. When the wire might hold the ball, it does whatever is more likely. */
  flight: Flight;
  /** Seconds from the hit to the first bounce. */
  time: number;
  /** Centre, half axes (one standard deviation) and direction of the longest one, in radians. */
  ellipse: { x: number; y: number; long: number; short: number; angle: number };
  /** Chance that the ball is good: over the net, bounced on their side before any wall. */
  chanceIn: number;
  /** The part of that which only just comes back, high or short: see `weak.ts`. */
  weak: number;
  /** The part that goes wrong where the ellipse doesn't show it: in the net, or in the box and then into the side fence. */
  net: number;
  fence: number;
  /** Where along the net the ones that hit it end up: the middle, and half the width of most of them. */
  low: { x: number; wide: number };
  /** How hard it goes into that wire, over all tries: 0 for the ones that are out or that don't get there. See `Flight.into`. */
  into: number;
  /** Metres that one in six of them comes over the net higher than it was meant to, or more: see `CRAFT.rise`. They still land in the ring. */
  rise: number;
  /** Speed at the racket in m/s. */
  speed: number;
  /** The share of the pace of this swing that is lost because the ball has to get up over the net first. */
  slowed: number;
}

/** The mean and the standard deviation of what comes by. */
class Moments {
  private n = 0;
  private sum = 0;
  private squares = 0;
  add(v: number): void {
    this.n++;
    this.sum += v;
    this.squares += v * v;
  }
  get mean(): number {
    return this.sum / this.n;
  }
  get spread(): number {
    return Math.sqrt(Math.max(0, this.squares / this.n - this.mean ** 2));
  }
}
/** Metres that the ring is wide at the least along the net, or nobody would see it. */
const FLAT = 0.09;

const BITS = 9;
const DRAWS = 2 ** BITS;
const draws = new Float64Array(DRAWS * 4);
{
  // Sobol's points fill four dimensions so evenly that 512 of them say as much as thousands of random tries.
  const odd = [new Array<number>(BITS).fill(1), [1, 3, 5, 15, 17, 51, 85, 255, 257], [1, 3, 3, 9, 29, 23, 71, 197, 209], [1, 3, 1, 5, 31, 29, 81, 147, 433]];
  const at = (i: number, k: number): number => (odd[k]!.reduce((x, m, b) => ((i >> b) & 1 ? x ^ (m << (BITS - 1 - b)) : x), 0) + 0.5) / DRAWS;
  for (let i = 0; i < DRAWS; i++)
    for (const k of [0, 2]) {
      const far = Math.sqrt(-2 * Math.log(at(i, k)));
      const angle = 2 * Math.PI * at(i, k + 1);
      draws[4 * i + k] = far * Math.cos(angle);
      draws[4 * i + k + 1] = far * Math.sin(angle);
    }
}

/**
 * What luck does to a ball that keeps coming (see `CRAFT.pressed`): in half of the cases nothing, and otherwise one of these standard normal draws, each as likely as the others. Every one of them gets as many of the draws above, side by side, so that they are as even as all together.
 */
const LUCK = [0, 0, 0, 0, 0, 0, 0, 0, 0.078, 0.237, 0.402, 0.579, 0.776, 1.01, 1.318, 1.863];
const PER_LUCK = DRAWS / LUCK.length;

const newLaunch = (): Launch => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
const nominal = newLaunch();
const varied = newLaunch();
/** What is meant with this much luck: see `LUCK`. */
const lucky = newLaunch();
const spread: Spread = { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity };
const trial = new Flight();
const stroke = newStroke();
const rng = new Rng();

/** Where a ball would land without a net or walls in the way. */
function landing(ph: Physics, l: Launch, guess: number, own: OwnGlass): { x: number; y: number } {
  // Secant steps on the height: the last metres of a flight are nearly a straight line.
  let t0 = guess * 0.94;
  let z0 = freeFlight(ph, l, t0, own, 0.02).z - BALL_RADIUS;
  let t1 = guess;
  let z1 = freeFlight(ph, l, t1, own, 0.02).z - BALL_RADIUS;
  for (let i = 0; i < 6 && Math.abs(z1) > 0.002 && z1 !== z0; i++) {
    const t = Math.max(0.05, t1 - (z1 * (t1 - t0)) / (z1 - z0));
    t0 = t1;
    z0 = z1;
    t1 = t;
    z1 = freeFlight(ph, l, t, own, 0.02).z - BALL_RADIUS;
  }
  return { x: free.x, y: free.y };
}

const serveBoxOf = (r: Rally, ch: Choice): ServeBox | null =>
  ch.shot === 'serve' ? { side: (-facing(teamOf(r.hitter)) * (r.fromRight ? 1 : -1)) as 1 | -1 } : null;

/** The launch this player is trying to produce, and `stroke`. Returns the planned time to the target. `luck` is what makes a ball that keeps coming fall short or come up. */
function plan(r: Rally, ch: Choice, l: Launch, luck = 0): number {
  const { skills } = r.ctx.seats[r.hitter]!;
  const c = r.contacts[ch.contact]!;
  strokeAt(skills, ch, c, stroke);
  const ty = ch.ty + Math.sign(ch.ty) * strays(c, stroke, luck);
  // At full stretch it goes up in any case, and that is in the picture.
  const time = raised(flightTime(c, stroke, ch.tx, ty), c, stroke, ty, luck > 0 ? comesUp(c, stroke, luck) : floatOf(c, stroke));
  solveLaunch(r.ctx.physics, stroke, c, time, ch.tx, ty, l);
  return time;
}

/** No luck at all: every draw is the average one, and the wire never holds a ball, or always when it might. */
class Calm extends Rng {
  private readonly draw: number;
  constructor(draw: number) {
    super();
    this.draw = draw;
  }
  override next(): number {
    return this.draw;
  }
  override tri(): number {
    return 0;
  }
}
const letsGo = new Calm(1 - 1e-9);
const holds = new Calm(0);

/** The path of a choice if the player hits it perfectly: whatever the tape would do to it is luck. When the wire might hold the ball, `held` says whether it does, and `out.hold` is the chance. */
export function perfectFlight(r: Rally, ch: Choice, out: Flight = new Flight(), held = false): Flight {
  plan(r, ch, nominal);
  return simulate(out, r.ctx.physics, teamOf(r.hitter), nominal, held ? holds : letsGo, serveBoxOf(r, ch), false, true);
}

export function previewShot(r: Rally, ch: Choice, out: Flight = new Flight()): ShotPreview {
  const seat = r.ctx.seats[r.hitter]!;
  const team = teamOf(r.hitter);
  const ph = r.ctx.physics;
  if (perfectFlight(r, ch, out).hold >= 0.5) perfectFlight(r, ch, out, true);
  const time = plan(r, ch, nominal);
  const factor = spreadFactor(stroke, r.contacts[ch.contact]!, strainOf(r, seat, ch.tx), ch.tx, ch.ty);
  spreadOf(factor, spread, stroke);
  const serveBox = serveBoxOf(r, ch);
  // How often one that goes wrong still comes back.
  const kept = r.ctx.rules >= Rules.Kept ? keptOf(r.contacts[ch.contact]!, stroke, factor, seat.green, r.ctx.rules) : 0;

  let good = 0;
  let weak = 0;
  let net = 0;
  let fence = 0;
  let sum = 0;
  let squares = 0;
  let into = 0;
  let counted = 0;
  const behind = intoNet(r.contacts[ch.contact]!, ch.shot);
  const [atX, atY] = [new Moments(), new Moments()];
  const { pressed } = r.contacts[ch.contact]!;
  const astray = new Moments();
  Object.assign(lucky, nominal);
  for (let i = 0; i < DRAWS; i++) {
    if (pressed > 0 && i % PER_LUCK === 0) {
      const luck = LUCK[i / PER_LUCK]!;
      if (luck > 0) plan(r, ch, lucky, luck);
      astray.add(strays(r.contacts[ch.contact]!, stroke, luck));
    }
    Object.assign(varied, lucky);
    perturb(varied, spread, draws[4 * i]!, draws[4 * i + 1]!, draws[4 * i + 2]!, draws[4 * i + 3]!);
    rng.reseed(i);
    simulate(trial, ph, team, varied, rng, serveBox);
    if (trial.end === End.Let) continue;
    counted++;
    if (!losesPoint(trial.end)) {
      good++;
      into += trial.into;
      if (behind) {
        atX.add(trial.evX[0]!);
        atY.add(trial.evY[0]!);
      }
      continue;
    }
    // Nobody can do anything about the tape.
    const lost = trial.clipT < Infinity ? 1 : 1 - kept;
    weak += 1 - lost;
    if (trial.end === End.Net || (trial.clipT < Infinity && trial.clipOn < 0)) {
      // Or it falls back off the tape.
      net += lost;
      const x = trial.end === End.Net ? trial.evX[trial.events - 1]! : trial.clipX;
      sum += lost * x;
      squares += lost * x * x;
    } else if (trial.events > 1 && trial.evKind[trial.events - 1] === Ev.Mesh && trial.bounced) fence += lost;
  }

  // The ellipse: how far one standard deviation of each error moves the landing point.
  const own = ch.shot === 'boast' ? 'back' : ch.shot === 'sidewall' ? 'side' : null;
  const middle = { x: ch.tx, y: ch.ty };
  if (spread.dip) {
    // Whoever tends to miss low lands a little shorter on average.
    Object.assign(varied, nominal);
    perturb(varied, spread, 0, 0, 0, 0);
    Object.assign(middle, landing(ph, varied, time, own));
  }
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let k = 0; k < 4; k++) {
    const ends = [1, -1].map((s) => {
      Object.assign(varied, nominal);
      perturb(varied, spread, k === 0 ? s : 0, k === 1 ? s : 0, k === 2 ? s : 0, k === 3 ? s : 0);
      return landing(ph, varied, time, own);
    });
    const dx = (ends[0]!.x - ends[1]!.x) / 2;
    const dy = (ends[0]!.y - ends[1]!.y) / 2;
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }
  if (pressed > 0) {
    // A lob off a ball that keeps coming falls short now and then, and a soft one goes long.
    middle.y += Math.sign(ch.ty) * astray.mean;
    yy += astray.spread ** 2;
  }
  if (behind && good) {
    // Into the net: where it gets there, or how close to it on the floor.
    [middle.x, middle.y] = [atX.mean, atY.mean];
    [xx, xy, yy] = [atX.spread ** 2, 0, Math.max(FLAT, atY.spread) ** 2];
  }
  const mid = (xx + yy) / 2;
  const off = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  const ellipse = {
    ...middle,
    long: Math.sqrt(mid + off),
    short: Math.sqrt(Math.max(0, mid - off)),
    angle: 0.5 * Math.atan2(2 * xy, xx - yy),
  };

  return {
    flight: out,
    time: out.bounced ? out.bounceT : time,
    ellipse,
    chanceIn: counted ? (good + weak) / counted : 0,
    weak: counted ? weak / counted : 0,
    net: counted ? net / counted : 0,
    fence: counted ? fence / counted : 0,
    low: { x: net ? sum / net : 0, wide: net ? 1.6 * Math.sqrt(Math.max(0, squares / net - (sum / net) ** 2)) : 0 },
    into: counted ? into / counted : 0,
    rise: comesUp(r.contacts[ch.contact]!, stroke, 1) - floatOf(r.contacts[ch.contact]!, stroke),
    speed: Math.hypot(nominal.vx, nominal.vy, nominal.vz),
    slowed: stroke.apex > 0 ? 0 : Math.max(0, 1 - Math.hypot(ch.tx - startX(nominal, ch.shot), ch.ty - nominal.y) / (paceOf(stroke, r.contacts[ch.contact]!) * time)),
  };
}

/** Rows of the service box, from the net to its line, for which `fenceEdge` has an answer. */
export const FENCE_ROWS = 8;

/**
 * How far from the middle a serve like this may land, in metres, for every row of the box: any further and it
 * bounces on into the side fence, which is a fault.
 */
export function fenceEdge(r: Rally, ch: Choice): number[] {
  const box = serveBoxOf(r, ch)!;
  const team = teamOf(r.hitter);
  const hits = (across: number, depth: number): boolean => {
    plan(r, { ...ch, tx: across * box.side, ty: depth * facing(team) }, nominal);
    simulate(trial, r.ctx.physics, team, nominal, letsGo, box, false, true);
    return trial.bounced && trial.end === End.Fault && trial.evKind[trial.events - 1] === Ev.Mesh;
  };
  return Array.from({ length: FENCE_ROWS }, (_, i) => {
    const depth = Math.max(1, (i / (FENCE_ROWS - 1)) * (SERVICE_LINE - 0.05));
    let lo = 0;
    let hi = HALF_WIDTH - 0.05;
    if (!hits(hi, depth)) return HALF_WIDTH;
    while (hi - lo > 0.05) {
      const half = (lo + hi) / 2;
      if (hits(half, depth)) hi = half;
      else lo = half;
    }
    return hi;
  });
}

/**
 * All four players at the moment this choice is hit, with the delay before each can move.
 * Feed them to `arrival` to draw who reaches what, and when.
 */
export function bodiesAfter(r: Rally, ch: Choice): Body[] {
  const { seats, chemistry } = r.ctx;
  const h = r.hitter;
  const { skills } = seats[h]!;
  const team = teamOf(h);
  const c = r.contacts[ch.contact]!;
  const { read } = strokeAt(skills, ch, c, stroke);
  const bodies = r.bodies.map((_, i) => {
    const b = { ...r.bodyOf(i, c.t) };
    const legs = seats[i]!.legs;
    if (i !== h) advance(b, legs, c.t);
    else if (ch.shot !== 'serve') standAt(b, legs, c);
    return b;
  });
  const surprise = ch.shot === 'serve' ? 1 : readyFor(r, bodies)[sideOf(team, ch.tx)]!;
  bodies.forEach((b, i) => {
    if (i === h) {
      if (c.rolls && roomToRoll(b, c, bodies[partnerOf(h)]!)) rollOn(b, c);
      b.delay = recoverDelay(stroke, c);
    }
    else if (i === partnerOf(h)) b.delay = followDelay(b, chemistry[team], r.ctx.seats[i]!.sense);
    else b.delay = readDelay(r.ctx, i, b, h, awaited(r.ctx, c, b, read), surprise) * waitFor(r.ctx, i, isLob(SHOT_SPECS[ch.shot]));
    if (teamOf(i) !== team && r.ctx.rules >= Rules.Brake) brake(b);
    if (teamOf(i) !== team && leavesNow(r.ctx.rules, b)) [b.delay, b.on] = [0, true];
    else if (teamOf(i) !== team && runsOn(r.ctx.rules, b)) b.on = true;
  });
  return bodies;
}

/** How ready the opponents are for a ball to my left, the middle and my right, with everybody at the moment I hit. */
function readyFor(r: Rally, bodies: readonly Body[], habits = r.ctx.seats[r.hitter]!.flair?.habits): Float64Array {
  const first = teamOf(r.hitter) === 0 ? 2 : 0;
  return readiness(r.aims, r.hitter, bodies[first]!, bodies[first + 1]!, new Float64Array(3), habits);
}

/** The factor on the opponents' reaction time for this choice: below 1 they were waiting for it. `habits` is how strongly they go by where I aim. */
export const surpriseOf = (r: Rally, ch: Choice, habits?: number): number =>
  ch.shot === 'serve' ? 1 : readyFor(r, bodiesAfter(r, ch), habits)[sideOf(teamOf(r.hitter), ch.tx)]!;

/** Seconds after the hit until this player can play a ball at (x, y). The engine asks the same. */
export const arrival = (r: Rally, bodies: readonly Body[], player: number, x: number, y: number): number =>
  timeToReach(bodies[player]!, r.ctx.seats[player]!.legs, x, y, r.ctx.seats[player]!.legs.stretch);
