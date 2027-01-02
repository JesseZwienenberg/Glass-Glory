import { HALF_WIDTH, OUTER_LENGTH, OUTER_WIDTH } from './court.ts';
import { NOW, Rules, averageOf, dialsOf, greenOf } from './craft.ts';
import type { Flair } from './signature.ts';
import type { Attributes } from './types.ts';

/** Distance from body to ball at full stretch. */
export const STRETCH = 1.45;
/**
 * What a last long step and a stretched body add to that, in metres, for a ball that is out of reach otherwise: `best` at level 0, `least` at level 8, and a tired one gets `tired` of it less.
 * It is no longer a stroke, only a racket that gets there: see `Contact.lunge`.
 */
export const LUNGE = { best: 0.4, least: 0.15, tired: 0.3 };
/** And what a dive adds to that, in metres, in the same way: see `DIVES` in `contact.ts`. */
export const LEAPS = { best: 0.9, least: 0.4, tired: 0.4 };
/** Running back from the net is slower than running in: you turn, or you shuffle. */
const RETREAT = 0.26;

/** What a player's legs can do right now. */
export interface Legs {
  /** Seconds before a player reacts to what the opponents just hit. */
  reaction: number;
  /** Metres per second. */
  topSpeed: number;
  /** Metres per second squared. */
  acceleration: number;
  /** Distance from body to ball at full stretch. */
  stretch: number;
  /** Metres that they get further than that when they throw themselves at it: see `LUNGE`. */
  lunge: number;
  /** Metres that they get further than that when they dive for it, and how likely they are to do that, 0 to 1: see `DIVES` in `contact.ts`. */
  dive: number;
  dives: number;
  /** And for what share of those dives they feel like rolling on over a shoulder: see `ROLLS` there. */
  rolls: number;
  /** Share of the speed that is lost in running straight back. */
  retreat: number;
  /** How much they like to show off, 0 to 1: see `flairIn`. */
  showy: number;
  /** The same for a ball between the legs with the face to the net: see `FRONT` in `contact.ts`. */
  fronts: number;
  /** And only when it comes straight at their legs, see `FRONT.astride` there. */
  astride: boolean;
  /** How well they catch a ball that goes back over the net, 0 to 1: see `leapOf`. */
  leap: number;
  /** Seconds after its bounce before they see that a ball is going to go back over the net, and run after it. */
  wonder: number;
  /** Seconds more than anybody needs to get there that they need for such a ball: see `PRACTICE`. */
  unsure: number;
  /** Seconds after they have read a ball before they see that it is one to step in for and tap out: see `HANGS` in `contact.ts`. Endless for whoever never does that. */
  taps: number;
  /** How quickly somebody steps in for an easy ball above the net, from 0 to 1 for the very best: see `HANGS` in `contact.ts`. */
  pounces: number;
  /** How good their footwork is, 0 to 1: see `FOOTWORK`. */
  nimble: number;
  /** The share of the wait before they run out of the court after a ball that they don't need, and whether they also go when a smash finds them right at the back. */
  eager: number;
  bold: boolean;
  /** How much faster they run on a way out of the court or back in, and how much sooner they are at that speed: see `OUT_THERE`. */
  sprint: number;
  bursts: number;
}

/**
 * On court people run to a ball with the next stroke in mind. Whoever runs out through the gate after a smash just runs (Jesse: "players that are moving outside of the court to retrieve a smash are
 * oftentimes not really running that fast [...] You can make them a bit faster"), so that is this much faster, and they are this much sooner at that speed. `was` is from before `Rules.Bolts`
 * ("Still feels like they're so slow to go out of the court"). But nobody gets any faster by it than `most`, in metres per second and per second squared, since `Rules.Human` ("so much faster than
 * the ball [...] This is not realistic at all"): professionals went up to 7.5 and 9.7. Real ones reach 4.2 at the most in an average match, and the best young tennis players 6.7 in the second five
 * metres of a sprint in a straight line, where these have a bend in the gate and a ball to hit.
 */
export const OUT_THERE = { speed: 1.25, start: 1.5, most: { speed: 5.8, start: 7 }, was: { speed: 1.12, start: 1.2 } } as const;

/** `by` is the quality of their legs, see `qualities.ts`. */
export function legsOf(a: Attributes, fatigue = 0, flair: Flair | null = null, rules: Rules = NOW, by = 0): Legs {
  const own = flair?.legs;
  const tired = own ? fatigue * own.tired : fatigue;
  const legs = {
    reaction: 0.2 - 0.0006 * a.anticipation + 0.05 * tired,
    topSpeed: (3.48 + 0.0198 * a.speed) * (1 - 0.16 * tired),
    acceleration: (3.81 + 0.028 * a.speed) * (1 - 0.2 * tired),
    stretch: STRETCH,
    lunge: 0,
    dive: 0,
    dives: 0,
    rolls: 0,
    retreat: RETREAT,
    showy: 0,
    fronts: 0,
    astride: false,
    leap: 0,
    wonder: -Infinity,
    unsure: 0,
    taps: Infinity,
    pounces: 0,
    nimble: 0,
    eager: 0,
    bold: false,
    sprint: 1,
    bursts: 1,
  };
  if (rules >= Rules.Craft) {
    const dials = dialsOf(rules);
    const green = greenOf(a);
    const raw = Math.max(0, green);
    const slow = dials.legs;
    legs.reaction += slow.all.read + slow.read * raw * Math.sqrt(raw);
    const quick = a.speed - averageOf(a);
    const { speed, legs: own, start } = dials.quick;
    const fresh = 1 - 0.16 * tired;
    legs.topSpeed = (legs.topSpeed + ((speed - 0.0198) * quick + own * by) * fresh) * (1 - slow.all.speed - slow.speed * green);
    legs.acceleration = (legs.acceleration + ((start - 0.028) * quick + (own * start * by) / speed) * fresh) * (1 - slow.all.start - slow.start * green);
  }
  if (rules >= Rules.Steps) legs.nimble = nimbleOf(greenOf(a));
  if (rules >= Rules.Sprints) {
    const { speed, start } = rules >= Rules.Bolts ? OUT_THERE : OUT_THERE.was;
    [legs.sprint, legs.bursts] = [speed, start];
  }
  if (rules >= Rules.Stretch) legs.lunge = (LUNGE.best - (LUNGE.best - LUNGE.least) * Math.max(0, Math.min(1, greenOf(a)))) * (1 - LUNGE.tired * tired);
  if (rules >= Rules.Thrown) legs.dive = (LEAPS.best - (LEAPS.best - LEAPS.least) * Math.max(0, Math.min(1, greenOf(a)))) * (1 - LEAPS.tired * tired);
  if (own) {
    legs.reaction *= own.reaction;
    legs.topSpeed *= own.speed;
    legs.acceleration *= own.speed;
    legs.stretch += own.reach;
    legs.retreat *= own.retreat;
  }
  if (rules >= Rules.Human) {
    const { most } = OUT_THERE;
    legs.sprint = Math.max(1, Math.min(legs.sprint, most.speed / legs.topSpeed));
    legs.bursts = Math.max(1, Math.min(legs.bursts, most.start / legs.acceleration));
  }
  return legs;
}

/**
 * How a good player puts themselves right (Jesse: "if they want to go a little bit to the left, like just do a side step left, and then if the ball comes to the right, they can immediately go right again").
 * For a place that is no further than `way` metres they don't start a run: they get there with small quick steps, looking at the ball, at `speed` metres per second at the most and starting and
 * stopping up to `effort` times as fast as `EASY`. When there is no time for all of it they stop as far as they are when the others hit.
 * On a longer way they run, but not flat out into the next ball: they go as if they wanted to stand still `brakes` seconds after the others hit, so by then they are slowing down.
 * And whoever goes no faster than `from` metres per second at that moment has a foot under them to push off from: they lose `less` of what turning around costs, and from `to` on nothing of that, because that is a run.
 * All of it from level `all` on, less and less often down to level `none`: there everybody runs, as they always did (Jesse: "the way they're walking now is good at lower levels").
 */
export const FOOTWORK = { way: 2, speed: 2.6, effort: 2.2, from: 2.6, to: 4, less: 0.6, all: 1.5, none: 6, brakes: 0.65 };
export const nimbleOf = (green: number): number => Math.max(0, Math.min(1, (FOOTWORK.none / 8 - green) / ((FOOTWORK.none - FOOTWORK.all) / 8)));
/** How light on their feet somebody is who goes this fast at the moment that a ball is hit, 0 to 1. */
export const lightOf = (legs: Legs, speed: number): number => legs.nimble * Math.max(0, Math.min(1, (FOOTWORK.to - speed) / (FOOTWORK.to - FOOTWORK.from)));

/**
 * How well somebody catches a smash that goes back over the net, from 1 at level 0 to 0 from `PRACTICE.most` on (as green as a level 4): whoever is
 * weaker than that never saw it coming, and plays it as any other ball off the glass.
 */
export const leapOf = (a: Attributes, rules: Rules = NOW): number => Math.max(0, Math.min(1, 1 - greenOf(a) / (rules >= Rules.Practice ? PRACTICE.most : PRACTICE.before)));
/** `before` is what `most` was before `Rules.Practice`. `takes` is how many seconds to spare somebody needs who has hardly ever done it. */
export const PRACTICE = { most: 0.45, before: 0.6, takes: 0.5 };
/** `Legs.wonder` since `Rules.Tap`: before that everybody ran as soon as it was hit. */
export const WONDER = { now: 0.5 };

/** Where a body is, how it moves, and where it wants to go. Positions between hits follow from this. */
export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds until the player can start towards the target: reaction plus finishing the last stroke. */
  delay: number;
  tx: number;
  ty: number;
  /** Seconds after the last hit that all of this is about. Zero, unless they changed their mind since: see `Rally.turn`. */
  since: number;
  /** Somebody steers them, see `Rally.steer`: they may turn as often as they like, so no turn is free. */
  steered?: boolean;
  /** Share of their speed that they use, for somebody who is steered: a walk instead of a run. */
  pace?: number;
  /** They are outside the court, where the only way back in is through the gate. */
  out?: boolean;
  /** Seconds that they take to get there once they start, when there is no hurry: see `calmly`. Zero is as fast as they can. */
  over?: number;
  /** How far they go around somebody on such a calm run, in metres of `y`: the most of it halfway. */
  bow?: number;
  /** On a calm run they go on with the speed that they already have, since `Rules.Stride`. */
  keeps?: boolean;
  /** They were running there before the ball was hit and just run on, see `DASH`: no gliding and no turn. */
  on?: boolean;
  /** And a calm run that follows on that begins where they are by then, since `Rules.Tape`. Before that it began a few steps back, and in the picture they jumped there. */
  flows?: boolean;
  /** They were on small steps when the ball was hit, 0 to 1, and can go any way from there: see `FOOTWORK`. */
  light?: number;
}

/** A player who is still moving glides on a little before turning. */
const GLIDE = 0.7;
const TURN = 0.1;
/** Whoever is steered only takes along the speed they already have in the new direction: gliding on at every turn would make zigzagging the fastest way to run. */
const turnOf = (b: Body): number => (b.steered || b.on ? 0 : b.light ? TURN * (1 - FOOTWORK.less * b.light) : TURN);
const slides = (b: Body): number => (b.light ? GLIDE * (1 - FOOTWORK.less * b.light) : GLIDE);
const glideOf = (b: Body): number => (b.on ? 1 : slides(b));
/** The same for a calm run, see `Body.flows`. */
const easesIn = (b: Body): number => (b.flows ? glideOf(b) : slides(b));

/** Share of the top speed for a run from depth `y` in direction (dx, dy). */
const paceFor = (y: number, dy: number, dist: number, retreat: number): number =>
  dy * y > 0 ? 1 - (retreat * Math.abs(dy)) / dist : 1;

const legTime = (d: number, u0: number, top: number, acc: number): number => {
  const tAcc = (top - u0) / acc;
  const dAcc = (u0 + top) * 0.5 * tAcc;
  if (d <= dAcc) return (Math.sqrt(u0 * u0 + 2 * acc * d) - u0) / acc;
  return tAcc + (d - dAcc) / top;
};

/**
 * Seconds this body needs to get within `reach` metres of a point.
 * The reach map on screen and the engine both use this function.
 */
export function timeToReach(b: Body, legs: Legs, x: number, y: number, reach = 0): number {
  if (b.out || isOutside(x)) return timeAround(b, legs, x, y, reach);
  const glide = b.delay * glideOf(b) + turnOf(b);
  const dx = x - b.x - b.vx * glide;
  const dy = y - b.y - b.vy * glide;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const d = dist - reach;
  // Within reach only the racket has to move, which is quicker than the feet.
  if (d <= 0) return b.delay * (reach > 0 ? 0.55 + (0.45 * dist) / reach : 1);
  const u = (b.vx * dx + b.vy * dy) / dist;
  const k = paceFor(b.y, dy, dist, legs.retreat);
  const top = legs.topSpeed * k;
  const u0 = u <= 0 ? 0 : u > top ? top : u;
  return b.delay + legTime(d, u0, top, legs.acceleration * k);
}

/** How many metres this body still is from a point `t` seconds after the last hit, running there flat out: `timeToReach` the other way around, on court. */
export function shortBy(b: Body, legs: Legs, x: number, y: number, t: number): number {
  const glide = b.delay * glideOf(b) + turnOf(b);
  const dx = x - b.x - b.vx * glide;
  const dy = y - b.y - b.vy * glide;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const dt = t - b.delay;
  if (dt <= 0) return dist;
  const u = (b.vx * dx + b.vy * dy) / dist;
  const k = paceFor(b.y, dy, dist, legs.retreat);
  const top = legs.topSpeed * k;
  const acc = legs.acceleration * k;
  const u0 = u <= 0 ? 0 : u > top ? top : u;
  const tAcc = (top - u0) / acc;
  return dist - (dt < tAcc ? u0 * dt + 0.5 * acc * dt * dt : (u0 + top) * 0.5 * tAcc + top * (dt - tAcc));
}

export interface Spot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** See `Body.out`. */
  out?: boolean;
}

export const isOutside = (x: number): boolean => x > HALF_WIDTH || x < -HALF_WIDTH;

/** Between these distances from the net somebody goes through a gate: with their shoulders clear of the net and of the fence. */
const GATE_NEAR = 0.38;
const GATE_FAR = 0.62;
/** Nobody gets closer to the fence than this on the outside, or further away than the free floor goes. */
const CLEAR = 0.4;
/** What is left of their speed for whoever turns right around in the gate. */
const CORNER = 0.35;

/**
 * Keeps somebody outside on the free floor. Out there no net is in the way: whoever runs after a ball may run on past it, beside the
 * court of the opponents. Only back in goes through their own gate.
 */
export const outerX = (x: number): number => Math.sign(x) * Math.max(HALF_WIDTH + CLEAR, Math.min(OUTER_WIDTH - CLEAR, Math.abs(x)));
export const outerY = (y: number): number => Math.max(1.2 - OUTER_LENGTH, Math.min(OUTER_LENGTH - 1.2, y));

/** Where the way from (ax, ay) to (bx, by) goes through the gate on one side of the court, for whoever belongs on the `own` side of the net. */
const gate = { x: 0, y: 0 };
function gateFor(ax: number, ay: number, bx: number, by: number, side: number, own: number): void {
  const share = bx === ax ? 0 : (side * HALF_WIDTH - ax) / (bx - ax);
  gate.x = side * HALF_WIDTH;
  gate.y = own * Math.max(GATE_NEAR, Math.min(GATE_FAR, (ay + (by - ay) * share) * own));
  // On past the net, close to the fence: then the corner is beside the post, or they would run into it.
  const leaves = Math.abs(bx) > HALF_WIDTH;
  const past = -own * (leaves ? by : ay);
  if (past <= 0) return;
  const wide = Math.abs(leaves ? bx : ax) - HALF_WIDTH;
  if ((GATE_NEAR * wide) / (past + GATE_NEAR) >= POST.x) return;
  const depth = own * (leaves ? ay : by);
  const room = HALF_WIDTH - Math.abs(leaves ? ax : bx);
  // Whoever comes along the fence needs the whole gate for the first corner.
  if (POST.y + ((depth - POST.y) * POST.x) / (room + POST.x) > OPEN) return;
  gate.x = side * (HALF_WIDTH + POST.x);
  gate.y = own * POST.y;
}
/** The middle of a body that turns around the post, from the post, and how far from the net it may still go past the end of the fence. */
const POST = { x: 0.28, y: 0.1 } as const;
const OPEN = 0.75;

/** A way with a gate in it, or without one: then the first part has no length. */
const way = { x: 0, y: 0, first: 0, ax: 0, ay: 0, last: 0, bx: 0, by: 0, u0: 0, top: 0, acc: 0, bend: 1 };

/**
 * The way from where a body is (after gliding on for `glide` seconds) to (x, y), when one of the two is outside the court. Through a
 * gate they run a straight line where they can and turn a corner where they can't. False when it is on the other side of the court.
 */
function around(b: Body, legs: Legs, x: number, y: number, glide: number): boolean {
  let sx = b.x + b.vx * glide;
  const sy = b.y + b.vy * glide;
  const from = b.out ?? false;
  const to = isOutside(x);
  if (from && to && x > 0 !== b.x > 0) return false;
  const side = to ? Math.sign(x) : Math.sign(b.x);
  if (from) sx = side * Math.max(HALF_WIDTH, sx * side);
  else sx = Math.max(-HALF_WIDTH, Math.min(HALF_WIDTH, sx));
  way.x = sx;
  way.y = sy;
  let cx = sx;
  let cy = sy;
  if (from !== to) {
    gateFor(sx, sy, x, y, side, Math.sign(from ? y : b.y));
    cx = gate.x;
    cy = gate.y;
  }
  const dx = cx - sx;
  const dy = cy - sy;
  const ex = x - cx;
  const ey = y - cy;
  way.first = Math.sqrt(dx * dx + dy * dy);
  way.last = Math.sqrt(ex * ex + ey * ey);
  way.ax = way.first > 0 ? dx / way.first : 0;
  way.ay = way.first > 0 ? dy / way.first : 0;
  way.bx = way.last > 0 ? ex / way.last : 0;
  way.by = way.last > 0 ? ey / way.last : 0;
  // Out here everybody turns around and runs: there is nothing to keep an eye on in between.
  const u = way.first > 0 ? b.vx * way.ax + b.vy * way.ay : b.vx * way.bx + b.vy * way.by;
  way.top = legs.topSpeed * legs.sprint;
  way.acc = legs.acceleration * legs.bursts;
  way.u0 = u <= 0 ? 0 : u > way.top ? way.top : u;
  way.bend = way.first > 0 ? Math.max(CORNER, way.ax * way.bx + way.ay * way.by) : 1;
  return true;
}

/** Puts somebody in the gate that they go through on their way to (x, y), on the other side of the fence. */
export function throughGate(b: Pick<Body, 'x' | 'y' | 'out'>, x: number, y: number): void {
  gateFor(b.x, b.y, x, y, Math.sign(b.out ? b.x : x), Math.sign(b.out ? y : b.y));
  b.x = gate.x;
  b.y = gate.y;
  b.out = !b.out;
}

/** Speed after `d` metres. */
const speedAfter = (d: number, u0: number, top: number, acc: number): number => Math.min(top, Math.sqrt(u0 * u0 + 2 * acc * d));

function timeAround(b: Body, legs: Legs, x: number, y: number, reach: number): number {
  if (!around(b, legs, x, y, b.delay * glideOf(b) + turnOf(b))) return FAR_AWAY;
  const { first, last, u0, top, acc, bend } = way;
  const d = last - reach;
  if (first === 0 && d <= 0) return b.delay * (reach > 0 ? 0.55 + (0.45 * last) / reach : 1);
  const there = b.delay + legTime(first, u0, top, acc);
  return d <= 0 ? there : there + legTime(d, first > 0 ? speedAfter(first, u0, top, acc) * bend : u0, top, acc);
}
/** Seconds to the other side of the court: more than anybody ever has. */
const FAR_AWAY = 60;

/** `bodyAt` for a way that goes through a gate, or that begins and ends outside. `dt` is in seconds after they started. */
function bodyAround(b: Body, legs: Legs, dt: number, out: Spot): Spot {
  const whole = turnOf(b);
  if (!around(b, legs, b.tx, b.ty, b.delay * glideOf(b) + whole)) {
    out.x = b.x;
    out.y = b.y;
    out.vx = out.vy = 0;
    out.out = b.out ?? false;
    return out;
  }
  const { first, last, u0, bend, x, y, ax, ay, bx, by } = way;
  const top = way.top * (b.pace ?? 1);
  const { acc } = way;
  const slow = Math.min(u0, top);
  const corner = first > 0 ? legTime(first, slow, top, acc) : 0;
  const turned = dt >= corner;
  const from = turned ? (first > 0 ? speedAfter(first, slow, top, acc) * bend : slow) : slow;
  const time = turned ? dt - corner : dt;
  const long = turned ? last : first;
  const tAcc = (top - from) / acc;
  const s = time < tAcc ? from * time + 0.5 * acc * time * time : (from + top) * 0.5 * tAcc + top * (time - tAcc);
  const there = turned && s >= long;
  const speed = there ? 0 : time < tAcc ? from + acc * time : top;
  const at = Math.min(s, long);
  // The turn at the start is spread over the first moments, as on court.
  const left = whole - Math.min(whole, dt);
  const [nx, ny] = turned ? [bx, by] : [ax, ay];
  out.x = x + (turned ? ax * first : 0) + nx * at - b.vx * left;
  out.y = y + (turned ? ay * first : 0) + ny * at - b.vy * left;
  out.vx = nx * speed;
  out.vy = ny * speed;
  out.out = isOutside(out.x);
  return out;
}

/** Where a body is `after` seconds after the last hit, on its way to its target. The inverse of `timeToReach`. */
export function bodyAt(b: Body, legs: Legs, after: number, out: Spot): Spot {
  const time = after - b.since;
  out.out = b.out ?? false;
  if (time <= b.delay) {
    const g = time * glideOf(b);
    out.x = b.x + b.vx * g;
    out.y = b.y + b.vy * g;
    // Nobody glides through a fence.
    if (b.out) out.x = Math.sign(b.x) * Math.max(HALF_WIDTH, Math.abs(out.x));
    const slow = b.delay > 0 && !b.on ? 1 - 0.5 * (time / b.delay) : 1;
    out.vx = b.vx * slow;
    out.vy = b.vy * slow;
    return out;
  }
  const dt = time - b.delay;
  if (b.out || isOutside(b.tx)) return bodyAround(b, legs, dt, out);
  if (b.over) return bodyAtEase(b, dt, b.over, out);
  const glide = b.delay * glideOf(b);
  // The turn is spread over the first moments, so nobody jumps.
  const whole = turnOf(b);
  const turn = Math.min(whole, dt);
  const ox = b.x + b.vx * (glide + turn);
  const oy = b.y + b.vy * (glide + turn);
  const dx = b.tx - b.x - b.vx * (glide + whole);
  const dy = b.ty - b.y - b.vy * (glide + whole);
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1e-6) {
    out.x = ox;
    out.y = oy;
    out.vx = turn < whole ? b.vx : 0;
    out.vy = turn < whole ? b.vy : 0;
    return out;
  }
  const u = (b.vx * dx + b.vy * dy) / dist;
  const k = paceFor(b.y, dy, dist, legs.retreat);
  const top = legs.topSpeed * k * (b.pace ?? 1);
  const acc = legs.acceleration * k;
  const u0 = u <= 0 ? 0 : u > top ? top : u;
  const tAcc = (top - u0) / acc;
  const s = dt < tAcc ? u0 * dt + 0.5 * acc * dt * dt : (u0 + top) * 0.5 * tAcc + top * (dt - tAcc);
  if (s >= dist) {
    // Already there, but a body that came in with speed still finishes its turn.
    const left = whole - turn;
    out.x = b.tx - b.vx * left;
    out.y = b.ty - b.vy * left;
    out.vx = left > 0 ? b.vx : 0;
    out.vy = left > 0 ? b.vy : 0;
    return out;
  }
  const speed = dt < tAcc ? u0 + acc * dt : top;
  const nx = dx / dist;
  const ny = dy / dist;
  out.x = ox + nx * s;
  out.y = oy + ny * s;
  out.vx = nx * speed;
  out.vy = ny * speed;
  return out;
}

/** In m/s²: how a calm run starts and stops, when there is all the time in the world. */
const EASY = { starts: 3, stops: 4 };
const GENTLE = 1 / EASY.starts + 1 / EASY.stops;
/** The least time that has to be left after the start and the stop: 1 is none at all. */
const EVEN = 1.15;
/** Metres per second of somebody who is just strolling to their place, and seconds that the start and the stop of that take. */
const STROLL = { speed: 1.8, around: 0.55 };
/** How many times as fast as `EASY` somebody stops who has to. */
const HARDEST = 3;
/** Seconds in which the speed that somebody still had in another direction is gone. */
const SWERVE = 0.5;

/** How many times as fast as `EASY` somebody stops who is running already: they brake late enough to lose hardly any ground. */
const LIVELY = 1.5;
/** What a calm run looks like: where it starts, the way that is left, the speed that they already have along it, and what they still have in another direction. */
const run = { fromX: 0, fromY: 0, x: 0, y: 0, d: 0, u: 0, wx: 0, wy: 0 };

/** How many times as fast as `EASY` somebody has to start and stop for `d` metres in `over` seconds, with `u` metres per second to begin with. */
function effort(d: number, over: number, u = 0): number {
  if (u <= 0) return Math.max(1, (EVEN * 2 * d * GENTLE) / (over * over));
  let k = u > STROLL.speed ? LIVELY : 1;
  while (k < 9 && !fits(d, over, u, k)) k *= 1.08;
  return k;
}
/** The metres that somebody comes who keeps the speed that they have until they have to stop, or who does nothing but stop. */
const coast = (over: number, u: number, k: number): number => u * over - (u * u) / (2 * EASY.stops * k);
const halt = (u: number, k: number): number => (u * u) / (2 * EASY.stops * k);
function fits(d: number, over: number, u: number, k: number): boolean {
  if (u > EASY.stops * k * over || d < halt(u, k)) return false;
  if (d <= coast(over, u, k)) return true;
  const c = GENTLE / k;
  const p = over + u / (EASY.starts * k);
  return p * p >= 2 * c * (d + (u * u) / (2 * EASY.starts * k));
}
/** Their speed in between, when they start and stop `k` times as fast as `EASY`. */
function cruise(d: number, over: number, u = 0, k = effort(d, over, u)): number {
  const c = GENTLE / k;
  if (u <= 0) return (over - Math.sqrt(Math.max(0, over * over - 2 * d * c))) / c;
  if (d <= coast(over, u, k)) return Math.min(u, Math.max(0, (d - halt(u, k)) / Math.max(1e-6, over - u / (EASY.stops * k))));
  const p = over + u / (EASY.starts * k);
  return (p - Math.sqrt(Math.max(0, p * p - 2 * c * (d + (u * u) / (2 * EASY.starts * k))))) / c;
}
/** The seconds that `d` metres take at `c` metres per second, for somebody who begins with `u` and starts and stops `k` times as fast as `EASY`. */
const strolls = (d: number, c: number, u: number, k = 1): number => d / c + c / (2 * EASY.stops * k) + ((c - u) * Math.abs(c - u)) / (2 * c * k * (u < c ? EASY.starts : EASY.stops));

/** Fills `run`. */
function wayOf(b: Body): typeof run {
  const glide = b.delay * easesIn(b);
  const had = b.delay > 0 ? easesIn(b) : 1;
  const [fx, fy] = [b.tx - b.x - b.vx * glide, b.ty - b.y - b.vy * glide];
  run.x = fx;
  run.y = fy;
  run.d = Math.hypot(fx, fy);
  run.fromX = b.x + b.vx * glide;
  run.fromY = b.y + b.vy * glide;
  run.u = 0;
  run.wx = b.vx * had;
  run.wy = b.vy * had;
  if (!b.keeps) return run;
  // What they have in another direction takes them on a little: the way begins where that ends. Which way that is depends on it, so a few rounds.
  for (let i = 0; i < 4 && run.d > 1e-6; i++) {
    run.u = Math.max(0, (b.vx * run.x + b.vy * run.y) / run.d) * had;
    run.wx = b.vx * had - (run.u * run.x) / run.d;
    run.wy = b.vy * had - (run.u * run.y) / run.d;
    run.x = fx - (run.wx * SWERVE) / 3;
    run.y = fy - (run.wy * SWERVE) / 3;
    run.d = Math.hypot(run.x, run.y);
  }
  run.fromX = b.tx - run.x;
  run.fromY = b.ty - run.y;
  return run;
}

/** `bodyAt` for a calm run, `dt` seconds after they started: it starts and stops smoothly, and what they were doing before fades away. */
function bodyAtEase(b: Body, dt: number, over: number, out: Spot): Spot {
  const { x, y, d, u, wx, wy } = wayOf(b);
  if (dt >= over) {
    out.x = b.tx;
    out.y = b.ty;
    out.vx = 0;
    out.vy = 0;
    return out;
  }
  let s = 0;
  let v = 0;
  if (d > 1e-6) {
    const k = effort(d, over, u);
    const top = cruise(d, over, u, k);
    const first = (top > u ? EASY.starts : -EASY.stops) * k;
    const down = EASY.stops * k;
    const left = over - dt;
    const gets = (top - u) / first;
    if (dt < gets) {
      v = u + first * dt;
      s = ((u + v) * dt) / 2;
    } else if (left < top / down) {
      v = down * left;
      s = d - (v * left) / 2;
    } else {
      v = top;
      s = u > 0 ? ((u + top) * gets) / 2 + top * (dt - gets) : top * (dt - top / first / 2);
    }
  }
  const nx = d > 1e-6 ? x / d : 0;
  const ny = d > 1e-6 ? y / d : 0;
  const glide = b.delay * easesIn(b);
  const fades = b.keeps ? SWERVE : Math.min(SWERVE, over);
  const was = dt < fades ? 1 - dt / fades : 0;
  if (b.keeps) {
    const on = ((1 - was * was * was) * fades) / 3;
    out.x = b.x + b.vx * glide + wx * on + nx * s;
    out.y = b.y + b.vy * glide + wy * on + ny * s;
    out.vx = nx * v + wx * was * was;
    out.vy = ny * v + wy * was * was;
  } else {
    // Before `Rules.Stride` it took them there and back again.
    const had = b.delay > 0 ? slides(b) : 1;
    const on = had * dt * was * was;
    const still = had * was * (1 - (3 * dt) / fades);
    out.x = b.x + b.vx * (glide + on) + nx * s;
    out.y = b.y + b.vy * (glide + on) + ny * s;
    out.vx = nx * v + b.vx * still;
    out.vy = ny * v + b.vy * still;
  }
  if (b.bow) {
    const part = dt / over;
    out.y += b.bow * swingOut(part);
    out.vy += (b.bow * 32 * part * (1 - part) * (1 - 2 * part)) / over;
  }
  return out;
}

/** Which part of their way around somebody has to go is behind `u` of a calm run: 0 at both ends, 1 in the middle. */
export const swingOut = (u: number): number => (u > 0 && u < 1 ? 16 * u * u * (1 - u) * (1 - u) : 0);

/** Seconds for a run that nothing makes any faster: whoever is running already goes on like that, up to `most` metres per second. */
const atEase = ({ d, u }: typeof run, most: number): number => (u > STROLL.speed ? strolls(d, Math.min(u, most), u, LIVELY) : u > 0 ? strolls(d, STROLL.speed, u) : d / STROLL.speed + STROLL.around);

/** Whoever can be at their place `time` seconds after they start without running flat out does that, and is there just in time. False when they have to run. */
export function calmly(b: Body, legs: Legs, time: number, most?: Jog): boolean {
  b.over = 0;
  b.bow = 0;
  if (b.out || isOutside(b.tx) || timeToReach(b, legs, b.tx, b.ty) - b.delay > time) return false;
  const way = wayOf(b);
  const { d, u } = way;
  const over = Math.min(time, Math.max(b.keeps ? SWERVE : 0, atEase(way, most?.speed ?? JOG.speed)));
  if (over <= 0 || (b.keeps && (over < SWERVE || d < halt(u, HARDEST)))) return false;
  const k = d > 1e-6 ? paceFor(b.y, way.y, d, legs.retreat) : 1;
  const hard = effort(d, over, u);
  const fast = cruise(d, over, u, hard);
  if (EASY.starts * hard > legs.acceleration * k || fast > legs.topSpeed * k || (most && (hard > most.effort || fast > most.speed + 1e-6))) return false;
  b.over = over;
  return true;
}

/** How somebody goes to a place that was called: this fast at most in metres per second, starting and stopping this many times as fast as `EASY`. */
export interface Jog {
  speed: number;
  effort: number;
}
/** How a pair goes to where one of them called, and how they change sides. */
export const JOG: Jog = { speed: 3.5, effort: 1.6 };
export const SWITCH: Jog = { speed: 3.9, effort: 2.1 };
/** Seconds that they take when the point is over. */
export const AFTER = 1.6;
/** As fast as these legs go, for whoever still wants to stop in time. */
export const sprint = (legs: Legs): Jog => ({ speed: legs.topSpeed, effort: legs.acceleration / EASY.starts });
/** They go to their place at a jog. When they can't be there in `time` seconds, they only go as far as that takes them. */
export function jog(b: Body, legs: Legs, time: number, { speed, effort: hardest }: Jog): void {
  const way = wayOf(b);
  const { d, u } = way;
  const k = d > 1e-6 ? paceFor(b.y, way.y, d, legs.retreat) : 1;
  const top = Math.min(speed, legs.topSpeed * k);
  const most = Math.min(hardest, (legs.acceleration * k) / EASY.starts);
  const over = Math.max(b.keeps ? SWERVE : LEAST, time);
  b.bow = 0;
  let far = d;
  const tooFast = (m: number): boolean => {
    const hard = effort(m, over, u);
    return hard > most || cruise(m, over, u, hard) > top;
  };
  // Nobody stops on the spot: that much of the way they need in any case.
  if (d < halt(u, HARDEST)) far = halt(u, HARDEST);
  else if (d > halt(u, most) && tooFast(d)) {
    let [lo, hi] = [halt(u, most), d];
    for (let i = 0; i < 14; i++) {
      far = (lo + hi) / 2;
      if (tooFast(far)) hi = far;
      else lo = far;
    }
    far = lo;
  }
  if (far !== d && d > 1e-6) {
    b.tx = way.fromX + (way.x * far) / d;
    b.ty = way.fromY + (way.y * far) / d;
  }
  b.over = Math.min(over, Math.max(b.keeps ? SWERVE : 0, atEase({ ...way, d: far }, speed)));
}
/** Whether somebody still has a run ahead of them that is faster than a jog, `at` seconds after the last hit. */
export function inHaste(b: Body, legs: Legs, at: number): boolean {
  const { x, y } = bodyAt(b, legs, at, stop);
  if (Math.hypot(b.tx - x, b.ty - y) <= 1) return false;
  if (!b.over) return true;
  // Whoever wants to stop in time still runs before that, see `FOOTWORK`.
  const { d, u } = wayOf(b);
  return legs.nimble > 0 && cruise(d, b.over, u) > JOG.speed;
}
/** Nobody stops in less than this many seconds. */
const LEAST = 0.35;

/** Metres that nobody comes any closer to the net while they are still running when a ball is hit. */
const CLOSE = 0.35;
/** Whoever is still on their way to the net when a ball is hit goes on for as long as it takes them to react. This makes them brake in time to stop in front of it. */
export function brake(b: Body): void {
  if (b.out) return;
  const room = Math.max(0, Math.abs(b.y) - CLOSE);
  // Whoever ran on and then slows down calmly, takes longer for that.
  const on = -b.vy * Math.sign(b.y) * (b.delay * glideOf(b) + (b.flows ? SWERVE / 3 : turnOf(b)));
  if (on > room) b.vy *= room / on;
}

const stop: Spot = { x: 0, y: 0, vx: 0, vy: 0 };

/** The share of their speed with which somebody goes along with a ball that should come off the glass, and how far from the net they expect it. */
const ALONG = 0.5;
const OFF_GLASS = 7.6;

/** Sends somebody along with a ball that is on its way to the glass at `x`, to play it when it comes off. */
export function alongWith(b: Body, x: number, out: Body): Body {
  Object.assign(out, b);
  // Whoever is outside already waits there.
  out.tx = b.out ? b.x : Math.max(-4.2, Math.min(4.2, x));
  out.ty = b.out ? b.y : Math.sign(b.y) * Math.max(OFF_GLASS, Math.abs(b.y));
  out.pace = ALONG;
  out.over = 0;
  return out;
}

/** The same body `at` seconds after the last hit, about to run somewhere else. */
export function setOff(b: Body, legs: Legs, at: number, out: Body): Body {
  bodyAt(b, legs, at, stop);
  Object.assign(out, b, stop);
  out.delay = 0;
  out.since = at;
  out.pace = 1;
  out.over = 0;
  out.on = false;
  out.flows = false;
  out.light = 0;
  return out;
}

/**
 * Since when somebody who is steered has had a place within reach, or from when they can, in seconds after the last hit. `now` is the
 * stretch they are on and `trail` the ones before it, the first of which starts at the hit. Whoever has been there for a while has
 * had that time to get ready.
 */
export function reachedAt(trail: readonly Body[], now: Body, legs: Legs, x: number, y: number, reach = legs.stretch): number {
  const beyond = isOutside(x);
  const near = (s: { x: number; y: number; out?: boolean }): boolean => (s.out ?? false) === beyond && Math.hypot(x - s.x, y - s.y) <= reach;
  if (!near(now)) return now.since + timeToReach(now, legs, x, y, reach);
  let end = now.since;
  for (let k = trail.length - 1; k >= 0; k--) {
    const b = trail[k]!;
    if (near(b)) {
      end = b.since;
      continue;
    }
    // They came within reach somewhere on this stretch.
    let from = b.since;
    for (let i = 0; i < 12; i++) {
      const half = (from + end) / 2;
      if (near(bodyAt(b, legs, half, stop))) end = half;
      else from = half;
    }
    return end;
  }
  // From the start: then it only takes as long as reading the ball.
  const first = trail[0] ?? now;
  return first.since + timeToReach(first, legs, x, y, reach);
}
