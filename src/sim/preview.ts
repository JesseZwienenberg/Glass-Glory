import { standAt } from './contact.ts';
import { sideOf } from './context.ts';
import { facing, partnerOf, teamOf } from './court.ts';
import { timeToReach, type Body } from './movement.ts';
import { BALL_RADIUS, End, Flight, free, freeFlight, losesPoint, simulate, type Launch, type Physics, type ServeBox } from './physics.ts';
import { advance, followDelay, readDelay, readiness, recoverDelay, strainOf, type Choice, type Rally } from './rally.ts';
import { Rng } from './rng.ts';
import { SHOT_SPECS, flightTime, paceOf, perturb, solveLaunch, spreadFactor, spreadOf, swingOf, type Spread } from './shots.ts';

/**
 * What the player may see while choosing. Everything here comes from the functions that also
 * decide the real stroke, so the picture on screen is never kinder than the game.
 */
export interface ShotPreview {
  /** The path without any error. */
  flight: Flight;
  /** Seconds from the hit to the first bounce. */
  time: number;
  /** Centre, half axes (one standard deviation) and direction of the longest one, in radians. */
  ellipse: { x: number; y: number; long: number; short: number; angle: number };
  /** Chance that the ball is good: over the net, bounced on their side before any wall. */
  chanceIn: number;
  /** Speed at the racket in m/s. */
  speed: number;
}

const DRAWS = 256;
const draws = new Float64Array(DRAWS * 4);
{
  const rng = new Rng(20);
  // Every draw comes with its mirror image, so the average error is exactly zero.
  for (let i = 0; i < DRAWS * 4; i += 8)
    for (let k = 0; k < 4; k++) {
      draws[i + k] = rng.gauss();
      draws[i + 4 + k] = -draws[i + k]!;
    }
}

const newLaunch = (): Launch => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
const nominal = newLaunch();
const varied = newLaunch();
const spread: Spread = { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0 };
const trial = new Flight();
const rng = new Rng();

/** Where a ball would land without a net or walls in the way. */
function landing(ph: Physics, l: Launch, guess: number, ownGlass: boolean): { x: number; y: number } {
  // Secant steps on the height: the last metres of a flight are nearly a straight line.
  let t0 = guess * 0.94;
  let z0 = freeFlight(ph, l, t0, ownGlass, 0.02).z - BALL_RADIUS;
  let t1 = guess;
  let z1 = freeFlight(ph, l, t1, ownGlass, 0.02).z - BALL_RADIUS;
  for (let i = 0; i < 6 && Math.abs(z1) > 0.002 && z1 !== z0; i++) {
    const t = Math.max(0.05, t1 - (z1 * (t1 - t0)) / (z1 - z0));
    t0 = t1;
    z0 = z1;
    t1 = t;
    z1 = freeFlight(ph, l, t, ownGlass, 0.02).z - BALL_RADIUS;
  }
  return { x: free.x, y: free.y };
}

const serveBoxOf = (r: Rally, ch: Choice): ServeBox | null =>
  ch.shot === 'serve' ? { side: (-facing(teamOf(r.hitter)) * (r.fromRight ? 1 : -1)) as 1 | -1 } : null;

/** The launch this player is trying to produce. Returns the planned time to the target. */
function plan(r: Rally, ch: Choice, l: Launch): number {
  const { skills } = r.ctx.seats[r.hitter]!;
  const c = r.contacts[ch.contact]!;
  const spec = SHOT_SPECS[ch.shot];
  const risk = swingOf(ch);
  const time = flightTime(c, spec, risk, paceOf(skills, c, spec, risk), ch.tx, ch.ty);
  solveLaunch(r.ctx.physics, skills, c, spec, time, ch.tx, ch.ty, l);
  return time;
}

/** The path of a choice if the player hits it perfectly. */
export function perfectFlight(r: Rally, ch: Choice, out: Flight = new Flight()): Flight {
  plan(r, ch, nominal);
  rng.reseed(0);
  return simulate(out, r.ctx.physics, teamOf(r.hitter), nominal, rng, serveBoxOf(r, ch));
}

export function previewShot(r: Rally, ch: Choice, out: Flight = new Flight()): ShotPreview {
  const seat = r.ctx.seats[r.hitter]!;
  const team = teamOf(r.hitter);
  const ph = r.ctx.physics;
  perfectFlight(r, ch, out);
  const time = plan(r, ch, nominal);
  const spec = SHOT_SPECS[ch.shot];
  spreadOf(spreadFactor(seat.skills, r.contacts[ch.contact]!, spec, swingOf(ch), strainOf(r, seat, ch.tx)), spread, seat.skills.dip[spec.id]);
  const serveBox = serveBoxOf(r, ch);

  let good = 0;
  let counted = 0;
  for (let i = 0; i < DRAWS; i++) {
    Object.assign(varied, nominal);
    perturb(varied, spread, draws[4 * i]!, draws[4 * i + 1]!, draws[4 * i + 2]!, draws[4 * i + 3]!);
    rng.reseed(i);
    simulate(trial, ph, team, varied, rng, serveBox);
    if (trial.end === End.Let) continue;
    counted++;
    if (!losesPoint(trial.end)) good++;
  }

  // The ellipse: how far one standard deviation of each error moves the landing point.
  const own = ch.shot === 'boast';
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
    chanceIn: counted ? good / counted : 0,
    speed: Math.hypot(nominal.vx, nominal.vy, nominal.vz),
  };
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
  const spec = SHOT_SPECS[ch.shot];
  const bodies = r.bodies.map((from, i) => {
    const b = { ...from };
    const legs = seats[i]!.legs;
    if (i !== h) advance(b, legs, c.t);
    else if (ch.shot !== 'serve') standAt(b, legs, c);
    return b;
  });
  const surprise = ch.shot === 'serve' ? 1 : readyFor(r, bodies)[sideOf(team, ch.tx)]!;
  bodies.forEach((b, i) => {
    if (i === h) b.delay = recoverDelay(skills, spec, c);
    else if (i === partnerOf(h)) b.delay = followDelay(b, chemistry[team]);
    else b.delay = readDelay(r.ctx, i, b, h, spec, surprise);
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
