import { sideOf, zoneOf, type PointContext, type Seat } from './context.ts';
import { Contact, FRESH, KINDS, Kind, chanceOf, jamOf, pinnedOf, pressedOf, ranFor, roomScore, rushOf, awaits, type ContactKind } from './contact.ts';
import { GATE, GATE_HEIGHT, HALF_LENGTH, HALF_WIDTH, facing, SIDE_GLASS_FROM, netHeight, sideFenceHeight, teamOf } from './court.ts';
import { FOOTWORK, isOutside, lightOf, bodyAt, outerX, outerY, timeToReach, type Body, type Spot } from './movement.ts';
import { OVERHEADS, OVERHEADS_CALM, OVERHEADS_HUNG, OVERHEADS_BEFORE, OVERHEADS_FREE, OVERHEADS_SELDOM, type Overheads, type Worth } from './overheadWeights.ts';
import { WEIGHTS } from './policyWeights.ts';
import { CAUGHT, awaited, daringIn, readiness, strainOf, type Choice, type Rally } from './rally.ts';
import { CRAFT, Rules } from './craft.ts';
import { VENTURE } from './formation.ts';
import { POST } from './physics.ts';
import { qualitiesOf } from './qualities.ts';
import { insight, lookAtBall, lookAtOption } from './insight.ts';
import { foreseeReply, reply, soft, type Arc } from './reply.ts';
import { Rng, hash } from './rng.ts';
import {
  HARD_FLAT,
  RISK_SPECS,
  SERVE_TARGETS,
  AIM_SIGMA,
  SHOT_SPECS,
  HOMEWARD,
  OVER_SIDE,
  POWER_OF,
  SPINS,
  caught,
  entryOf,
  flightTime,
  gapOf,
  netSpot,
  ideasFor,
  intoNet,
  isLob,
  legalShots,
  newStroke,
  homeward,
  outOver,
  overSide,
  paceOf,
  plainStroke,
  raised,
  movedOf,
  runsFor,
  standsOf,
  comesUp,
  riskAt,
  shareToSide,
  spreadFactor,
  spreadOf,
  startX,
  FAMILIES,
  STRAIGHT,
  SWEET,
  straightBack,
  tapAim,
  strays,
  strokeAt,
  strokeOf,
  type Idea,
  type RiskSpec,
  type ShotSpec,
  type Spread,
  type Stroke,
  type Swing,
} from './shots.ts';
import { never, spinBy, type Manner } from './traits.ts';
import { SHOTS, type Shot } from './types.ts';

const G = 9.81;

/** The normal distribution function, to three decimals and without an exponential (A&S 26.2.18). */
function cdf(x: number): number {
  const a = x < 0 ? -x : x;
  let q = 1 + a * (0.196854 + a * (0.115194 + a * (0.000344 + a * 0.019527)));
  q *= q;
  q = 0.5 / (q * q);
  return x < 0 ? q : 1 - q;
}

/** Names of the features behind every estimate, in the order of `WEIGHTS.features`. */
export const FEATURES = [
  'landsIn',
  'winner',
  'hurried',
  'volley',
  'volleyHigh',
  'overhead',
  'overheadClose',
  'smashable',
  'glass',
  'skill',
  'backhand',
  'pace',
  'low',
  'tight',
  'depth',
  'time',
  'liftsThem',
  'middle',
  'heavy',
  'jammed',
  'outside',
  'over',
] as const;
export const FEATURE_COUNT = FEATURES.length;

/** Features of the option evaluated last, already multiplied by the chance to land in. */
export const F = new Float64Array(FEATURE_COUNT);

const rng = new Rng();
const spread: Spread = { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity };
const stroke = newStroke();
const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
const foes: [Body, Body] = [
  { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 },
  { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 },
];

const shotWeights = new Float64Array(SHOTS.length);
/** Call this after changing `WEIGHTS`. */
export function loadWeights(): void {
  for (const name of SHOTS) shotWeights[SHOT_SPECS[name].id] = WEIGHTS.shot[name] ?? 0;
}
loadWeights();

/** Shape of a shot on paper: a drag-free arc from contact to target. */
const arc: Arc = { time: 0, vx: 0, vy: 0, vz: 0, g: G, inChance: 0 };

/** How spin bends the ball on paper, in m/s2 per rad/s of topspin and m/s. */
const BEND = 0.0012;

/**
 * The same for a ball into the net from behind: past the post, in through the gate and no higher than the net. `arc.time` and the rest are filled
 * in, and `down` is the chance that it gets to the net at all and does not fly along it.
 */
function estimateNet(c: Contact, tx: number, ty: number, time: number, s: Spread): number {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const flat = dist / time;
  const up = 0.5 * G * time - (c.z - netSpot(c)) / time;
  Object.assign(arc, { g: G, time, vx: dx / time, vy: dy / time, vz: up });
  const { share, y } = entryOf(c, tx, ty)!;
  const off = (share * dist * s.aim * dist) / Math.abs(dx) + 0.02;
  const gate = cdf((GATE - Math.abs(y)) / off) - cdf((POST - Math.abs(y)) / off);
  const lift = dist * s.lift * (1 + (up * up) / (flat * flat));
  const speed = G * time * time * s.speed;
  const low = cdf((netHeight(tx) - netSpot(c) - s.dip * lift) / (Math.sqrt(lift * lift + speed * speed) + 0.03));
  down = cdf((Math.abs(dy / dx) - Math.abs(c.y) / (Math.abs(c.x) + HALF_WIDTH)) / s.aim);
  arc.inChance = gate * low;
  return arc.inChance;
}
let down = 1;

/**
 * And for one that goes back over the net by itself. Reaching over it after the ball, the net itself is all there is to hit, and nobody gets it back from
 * there. A tap out is worth as much as its chance to leave over the side, and that hangs on how steep it goes down. A touch is a ball like any other.
 */
function estimateCaught(c: Contact, shot: Shot, tx: number, ty: number, time: number, s: Spread, seats: readonly Seat[]): number {
  if (shot === 'hook') {
    const dist = Math.hypot(tx - c.x, ty - c.y, c.z - netSpot(c));
    Object.assign(arc, { g: G, time, vx: (tx - c.x) / time, vy: (ty - c.y) / time, vz: (netSpot(c) - c.z) / time });
    arc.inChance = cdf((netHeight(tx) - netSpot(c)) / (dist * s.lift + 0.02));
    down = CAUGHT_IN_NET;
    return arc.inChance;
  }
  const good = estimateIn(c, tx, ty, time, s);
  const { out, stays } = c.kind === Kind.Tap ? HANGING : TAPS;
  if (shot === 'tapout') {
    const over = leaves(tx, ty, s);
    down = stays + (out * (1 - FETCHED.worth * fetched(seats, tx, ty)) - stays) * over;
  } else down = venturer < 0 ? TOUCH_WORTH : FETCHED.touch;
  return good;
}
/** The chance that the ball in `arc` bounces out over the side fence: how high it is when it gets there. */
function leaves(tx: number, ty: number, s: Spread): number {
  const fall = G * arc.time - arc.vz;
  const up = LIVELY * 0.77 * (1 - 0.0125 * Math.min(20, fall)) * fall;
  const there = (HALF_WIDTH - tx * Math.sign(arc.vx)) / Math.max(0.1, Math.abs(arc.vx) * 0.9);
  const high = up * there - 0.5 * G * there * there;
  return cdf((high - sideFenceHeight(Math.abs(ty))) / (TAPS.loose + TAPS.spread * s.speed));
}
/** What the air leaves of a bounce, as in `reply.ts`. */
const LIVELY = 0.91;
/** What a tap is worth when it leaves the court and when it doesn't, and how far the height at the fence is off, in metres: always, and for every bit of spread. */
const TAPS = { out: 0.8, stays: 0.28, loose: 0.1, spread: 12 };
/** The same for a weak ball that hangs above the net: the others are far back, so nobody gets to it outside the court, and half of the time not to one that stays in either. */
const HANGING = { out: 0.97, stays: 0.5 };
const TOUCH_WORTH = 0.37;
const CAUGHT_IN_NET = 0.95;
/**
 * Once somebody has walked out of the court for the tap that is coming (`VENTURE`), one to that side is worth less: `worth` of it is gone when they are sure to get to it. They are when they can be there `late` seconds before it is `low` metres from the floor, give or take `by`.
 * A `touch` is worth more than usual then, because there is only one left on court.
 */
export const FETCHED = { worth: 0.3, late: 0.55, by: 0.25, touch: 0.45, low: 1 };
/** Who of the others is out of the court already, or on the way there, when whoever decides hits the ball, as an index in `foes`. -1 when that is nobody, or when they don't see it. */
let venturer = -1;
const goer: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };
/** The chance that they get to the tap in `arc`, that comes down at (tx, ty) and leaves over the side. */
function fetched(seats: readonly Seat[], tx: number, ty: number): number {
  if (venturer < 0) return 0;
  const { legs } = seats[(ty > 0 ? 2 : 0) + venturer]!;
  const fall = G * arc.time - arc.vz;
  const up = LIVELY * 0.77 * (1 - 0.0125 * Math.min(20, fall)) * fall;
  const lasts = (up + Math.sqrt(Math.max(0, up * up - 2 * G * FETCHED.low))) / G;
  Object.assign(goer, foes[venturer as 0 | 1]);
  goer.delay = legs.reaction;
  const x = outerX(tx + arc.vx * 0.9 * lasts);
  const y = outerY(ty + arc.vy * 0.9 * lasts);
  return cdf((arc.time + lasts - FETCHED.late - timeToReach(goer, legs, x, y, legs.stretch)) / FETCHED.by);
}

/** Chance that a stroke clears the net and stays in, from the same spread the stroke will get. `top` is topspin in rad/s, `from` where it seems to come from across the court: see `startX`. */
export function estimateIn(c: Contact, tx: number, ty: number, time: number, s: Spread, top = 0, from = c.x): number {
  const dx = tx - from;
  const dy = ty - c.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const flat = dist / time;
  // Topspin pulls the ball down and slice holds it up.
  const g = G + BEND * top * flat;
  const up = 0.5 * g * time - c.z / time;
  const fall = Math.sqrt(up * up + 2 * g * c.z);
  arc.g = g;
  arc.time = time;
  arc.vx = dx / time;
  arc.vy = dy / time;
  arc.vz = up;
  const bySpeed = dist * (1 + up / fall) * s.speed;
  const byLift = time * ((flat * flat) / fall - up) * s.lift;
  // The air takes some of the error out of long balls.
  const long = 0.86 * Math.sqrt(bySpeed * bySpeed + byLift * byLift);
  const wide = dist * s.aim;
  const ux = Math.abs(dx) / dist;
  const uy = Math.abs(dy) / dist;
  const sy = Math.sqrt(long * long * uy * uy + wide * wide * ux * ux) + 0.05;
  const sx = Math.sqrt(long * long * ux * ux + wide * wide * uy * uy) + 0.05;

  const share = Math.abs(c.y) / Math.abs(dy);
  const tn = share * time;
  const height = c.z + up * tn - 0.5 * g * tn * tn;
  const reach = share * dist;
  const lifts = s.lift * (1 + (up * up) / (flat * flat));
  const nLift = reach * lifts;
  const nSpeed = g * tn * tn * s.speed;
  const sn = Math.sqrt(nLift * nLift + nSpeed * nSpeed) + 0.03;
  const atNet = from + dx * share;
  // Whoever tends to miss low hits the net more often, and the glass less.
  let over = cdf((height - netHeight(atNet) - s.dip * nLift) / sn);
  if (c.kind === Kind.Outside) {
    // Around the post there is no net, but it has to get in: through the gate or over the fence.
    if (c.past) over = 1;
    else if (c.posts) {
      // Wide of the post there is nothing, inside it there is the net, and the post itself stops everything.
      const room = Math.abs(atNet) - HALF_WIDTH;
      const off = (reach * s.aim) / Math.max(0.1, uy) + 0.02;
      over = cdf((room - POST) / off) + cdf(-room / off) * over;
    } else if (Math.abs(atNet) > HALF_WIDTH) over = 1;
    // Past the net the post is on this side of the gate.
    const post = c.past && c.netCounts ? POST : -GATE;
    const { share: part, y } = entryOf(c, tx, ty)!;
    const line = post > 0 ? Math.abs(y) : y;
    const t = part * time;
    const z = c.z + up * t - 0.5 * g * t * t;
    const eLift = part * dist * lifts;
    const eSpeed = g * t * t * s.speed;
    const high = Math.sqrt(eLift * eLift + eSpeed * eSpeed) + 0.03;
    const across = (part * dist * s.aim) / Math.max(0.1, ux) + 0.03;
    const gate = cdf((GATE - line) / across) - cdf((post - line) / across);
    over *= gate * cdf((GATE_HEIGHT - z) / high) + cdf((z - sideFenceHeight(Math.abs(y)) - s.dip * eLift) / high);
  }
  const deep = cdf((HALF_LENGTH - Math.abs(ty) + s.dip * byLift * 0.86 * uy) / sy);
  const inside = cdf((HALF_WIDTH - tx) / sx) - cdf((-HALF_WIDTH - tx) / sx);
  arc.inChance = over * deep * inside;
  return arc.inChance;
}

/**
 * Judges the arc in `arc`: who can reach it, how, and how good that ball is for them.
 * Fills F and returns the expected chance to win the point.
 */
function judge(ctx: PointContext, team: number, c: Contact, s: Stroke, kind: ContactKind, tx: number, ty: number): number {
  const seats = ctx.seats;
  const { spec } = s;
  if (caught(c)) {
    F.fill(0);
    F[0] = arc.inChance;
    F[1] = arc.inChance * down;
    Object.assign(reply, { reach: 1 - down, dropped: 0, over: 0, home: 0, who: -1 });
    return arc.inChance * down;
  }
  const lean = ready[sideOf(team, tx)]!;
  const first = team === 0 ? 2 : 0;
  for (let k = 0; k < 2; k++) {
    const f = foes[k as 0 | 1];
    f.delay = seats[first + k]!.legs.reaction * awaited(ctx, c, f, s.read) * lean + CAUGHT * (Math.abs(f.vx) + Math.abs(f.vy)) * (1 - FOOTWORK.less * (f.light ?? 0));
  }
  if (intoNet(c, spec.name)) {
    // Off the net it drops right there, and nobody gets to that in time, unless they were waiting for it.
    const dug = ctx.physics.guards ? dugOut(seats, first, tx, Math.sign(c.y)) : 0;
    F.fill(0);
    F[0] = arc.inChance;
    F[1] = arc.inChance * (1 - dug);
    Object.assign(reply, { reach: dug, dropped: 0, over: 0, home: 0, who: -1 });
    return arc.inChance * (EVEN + (BEST_CASE - dug * (BEST_CASE - DUG) - EVEN) * down);
  }
  const land = Math.abs(ty);
  foreseeReply(seats, foes, team, startX(c, spec.name), c.y, c.z, arc, tx, land, s.top * s.spin, ctx.physics.holds ? Math.hypot(s.top, s.side) * s.spin : 0, spread.aim / AIM_SIGMA, ctx.physics, s.lent);

  const p = arc.inChance;
  const q = p * reply.reach * (1 - reply.dropped);
  const known = ctx.beliefs[team as 0 | 1][reply.who]!;
  const who = seats[reply.who]!.player;
  const q1 = qualitiesOf(who);
  // What they do not show in a warm-up only comes out during the match.
  const eye = ctx.memory[team as 0 | 1].known[(reply.who - first) as 0 | 1];
  const them = foes[(reply.who - first) as 0 | 1];
  const { z, depth } = reply;
  F.fill(0);
  F[0] = p;
  F[1] = p - q;
  F[2] = q * rushOf(reply.kind, reply.slack);
  let skill: number;
  switch (reply.kind) {
    case Kind.Volley:
      F[3] = q;
      F[4] = q * Math.max(-1, Math.min(1, (z - 0.95) * 1.3));
      skill = known.net + eye * q1.volley;
      break;
    case Kind.Overhead:
      F[5] = q;
      F[6] = q * Math.max(0, 1 - depth / 7.5);
      skill = (known.smash + known.overhead + eye * (q1.smash + q1.bandeja)) * 0.5;
      break;
    case Kind.High:
      F[7] = q * Math.max(0, 1 - depth / 9);
      skill = known.smash + eye * q1.smash;
      break;
    case Kind.Glass:
      F[8] = q;
      skill = known.glass + eye * q1.offGlass;
      break;
    default:
      skill = known.ground + eye * q1.beforeGlass;
  }
  F[9] = q * (skill - 50) * 0.02;
  // Seen from behind the player who has to answer: is the ball on the backhand side?
  const right = facing(1 - team) * (who.leftHanded ? -1 : 1);
  F[10] = (reply.x - them.x) * right < -0.5 && reply.kind !== Kind.Overhead && reply.kind !== Kind.High ? q * (1 + eye * (gapOf(who, q1) / USUAL_GAP - 1)) : 0;
  F[11] = reply.speed > 9 ? q * (reply.speed - 9) * 0.1 * (reply.kind === Kind.Volley ? Math.exp(-0.5 * CRAFT.quality.blocking * eye * q1.blocking) : 1) : 0;
  F[12] = q * ((z < 0.7 ? 0.7 - z : 0) + 0.5 * reply.halfVolley);
  F[13] = reply.kind === Kind.Ground || reply.kind === Kind.Glass ? q * (1 - roomScore(reply.x, depth)) : 0;
  F[14] = q * depth * 0.1;
  F[15] = p * Math.min(2, arc.time) * (Math.abs(c.y) > 5.5 ? 1 : 0.3);
  // A lob over somebody who holds the net takes the net away, whatever they do with the ball.
  F[16] = isLob(spec) ? p * ((Math.abs(foes[0].y) < 5 ? 0.5 : 0) + (Math.abs(foes[1].y) < 5 ? 0.5 : 0)) : 0;
  F[17] = p * Math.max(0, 1 - Math.abs(tx) * 0.7);
  F[18] = q * s.heavy;
  F[19] = q * jamOf(reply.kind, reply.speed, z, Math.abs(reply.x - them.x), reply.slack, reply.halfVolley, CRAFT.jam) * Math.exp(-CRAFT.jam.block * eye * q1.blocking);
  F[20] = reply.kind === Kind.Outside ? q : 0;
  // A por tres is worth a lot when it is as good as sure, and nothing extra when it is a gamble.
  F[21] = p * Math.max(0, reply.over + reply.home - 0.5);

  let v = p * (shotWeights[spec.id]! + WEIGHTS.kind[kind]! + IN_THE_AIR[kind]);
  const w = WEIGHTS.features[spec.family]!;
  for (let j = 0; j < FEATURE_COUNT; j++) v += w[j]! * F[j]!;
  if (ctx.rules >= Rules.Reflex) v += (FAMILIES[spec.family] === 'overhead' ? 0 : NO_TIME.theirs * q * reply.reflex) - NO_TIME.mine * p * c.reflex;
  if (ctx.rules >= Rules.Rise) v += overheadExtra(ctx.rules >= Rules.Hammer ? OVERHEADS : ctx.rules >= Rules.Home ? OVERHEADS_CALM : ctx.rules >= Rules.Viper ? OVERHEADS_HUNG : ctx.rules >= Rules.Pinned ? OVERHEADS_SELDOM : ctx.rules >= Rules.Between ? OVERHEADS_FREE : OVERHEADS_BEFORE, seats, spec.name, kind, Math.abs(c.y), (1 - c.unready) * (HAMMERS.includes(spec.name) ? ON_IT.easy + (1 - ON_IT.easy) * between(SWEET / s.most, ON_IT.usual, 1) : 1), land, foes[reply.who === first ? 0 : 1]);
  if (ctx.rules >= Rules.Patient && FAMILIES[spec.family] === 'drive') v += q * (PRESSES.worth * pressedOf(reply.kind, z, depth, reply.speed, s.heavy, CRAFT.pressed) + (spec.name === 'volley' ? PRESSES.back * between(depth, PRESSES.from, PRESSES.to) : 0));
  if (ctx.rules >= Rules.Home && isLob(spec) && reply.kind === Kind.Overhead) v -= q * PUNISHED.costs * (1 - between(reply.depth, PUNISHED.short, PUNISHED.deep)) * Math.max(0, 1 - seats[reply.who]!.green / PUNISHED.green);
  if (s.lent > 0) v += spunHome(s);
  if (ctx.rules >= Rules.Knows && spec.name === 'boast' && kind !== Kind.Behind) v -= p * spoiltBy(seats, first);
  if (!c.strewn || kind !== Kind.Outside) return v;
  return isLob(spec) ? v + p * (ALONG.at + ALONG.on * tx * Math.sign(c.x)) : c.slam ? v : v - THROUGH;
}

/**
 * What a kick is `worth` more that flies home with the spin of a boast on it (`LENT` in `shots.ts`), in full with `all` rad/s of that. It goes so high over the net that nobody who runs in gets to it, and one over the side they still fetch: at level 0 the first wins
 * 94 points in 100 and the second 65, and they thought that there was nothing between them.
 */
export const SPUN = { worth: 0.1, all: 90 };
/** That for the option in `arc` and `reply`. */
const spunHome = (s: Stroke): number => SPUN.worth * Math.min(1, s.lent / SPUN.all) * arc.inChance * reply.home;

/**
 * And what a boast `costs` whoever plays it, because it gives the others that spin: in full against people up to `strong`, and nothing against those from `weak` on, who don't have the arm to bring such a ball back (`green`, about levels 3 and 6). At level 2
 * a boast won 25 points in 100 before `Rules.Lent` and 16 since, and the best other shot on the same balls 24, but they boasted as often as ever. Not for somebody who has been passed: that boast is the save it is there for.
 */
export const SPOILS = { costs: 0.08, strong: 0.3, weak: 0.7 };
/** That against the two from this seat on. */
const spoiltBy = (seats: readonly Seat[], first: number): number => SPOILS.costs * (1 - between((seats[first]!.green + seats[first + 1]!.green) / 2, SPOILS.strong, SPOILS.weak));

/**
 * And what a lob costs that somebody strong takes close enough to the net to smash it home or out, in full up to `short` metres from it and nothing from `deep` on. Nobody as `green` as this does that often.
 * At level 0 a lob that is aimed a metre deeper wins 7 points in 100 more since `Rules.Home`, and they thought that it made no difference; at level 3 it still makes none. So the best also aim their deep ones
 * `deeper`, in metres.
 */
export const PUNISHED = { costs: 0.14, short: 5.6, deep: 6.8, green: 0.35, deeper: 0.5 };

/**
 * What the fit on rollouts misses, per kind of contact: a lob that is let go looks almost as good as one that is taken
 * out of the air, and it is worth about ten points in a hundred less. Without this they let two out of five bounce that
 * they could have smashed, and lobbing every ball won three matches out of four.
 */
const IN_THE_AIR: Record<ContactKind, number> = { [Kind.Overhead]: 0.06, [Kind.Volley]: 0.04, [Kind.Ground]: -0.025, [Kind.Glass]: 0, [Kind.High]: -0.05, [Kind.Serve]: 0, [Kind.Outside]: 0, [Kind.Behind]: 0, [Kind.Legs]: 0, [Kind.Leap]: 0, [Kind.Over]: 0, [Kind.Tap]: 0, [Kind.Front]: 0 };

/**
 * And what a ball is worth that leaves somebody no time: from close by at whoever is at the net. The fit is from before `Rules.Reflex`, when they had an answer to
 * that. In rollouts it wins 8 to 13 points in 100 more than it thought, and their own reflexes about 5 less, so a ball that they can let go for the glass is let go more often. Of a
 * smash at somebody they already thought enough.
 */
const NO_TIME = { theirs: 0.1, mine: 0.05 };

/**
 * What a ball that isn't an overhead is `worth` when it keeps coming, low and fast (see `CRAFT.pressed`), so that they can hardly lob it or play it at the feet of the two at the net: the fit is from before `Rules.Patient`. And what a volley is worth that they
 * have to play from far `back`, in full `to` metres from their net and nothing at `from`: by itself that wins as much as a short one, but whoever plays short every time soon has them at the net.
 */
export const PRESSES = { worth: 0.12, back: 0.06, from: 4, to: 7 };

/**
 * The fit also misses that whoever plays it low through the gate is still outside when it comes back, and mostly too soon. They thought to win
 * 58 points in 100 with it and won 30, against 45 with a lob, which gives them the time to come back in.
 */
const THROUGH = 0.15;
/**
 * And a lob from there is best along the fence, over whoever waits at the net and into the corner behind them: across the court it comes off the
 * side glass there and is an easy ball. At level 0 that is 50 points in 100 against 28. `on` is per metre from the middle to their own side.
 */
export const ALONG = { on: 0.03, at: -0.06 };

/** The backhand of an average player: see `gapOf`. */
const USUAL_GAP = 0.27;

/** What `OVERHEADS` looks at in the option in `F` and `reply`. `far` is how far everybody on court is from level 0, with level 5 and up as 1. */
export const overheadSeen = { far: 0, past: 0, volley: 0, behind: 0, long: 0, back: 0, met: 0, stopped: 0, slow: 0, pinned: 0, close: 0, calm: 0 };
const worthOf = ([top, more]: Worth): number => top + more * overheadSeen.far;

/** What `OVERHEADS` adds to the option in `F` and `reply`, hit `from` metres from the net, which lands `land` metres from it and is for `them`. */
function overheadExtra(table: Overheads, seats: readonly Seat[], shot: Shot, kind: ContactKind, from: number, ready: number, land: number, them: Body): number {
  const own = table.shot[shot];
  if (!own) return 0;
  let green = 0;
  for (const s of seats) green += s.green / 4;
  const p = F[0]!;
  const o = overheadSeen;
  o.far = Math.max(0, Math.min(1, green / (5 / 8)));
  o.past = F[1]!;
  o.volley = F[3]!;
  o.behind = p * Math.max(0, land - Math.abs(them.y) - BEHIND_THEM);
  o.long = shot === 'kick' ? p * between(from, KICKED.near, KICKED.far) : 0;
  o.back = o.long * between(Math.abs(them.y), KICKED.up, KICKED.back);
  const met = !lobbed ? 0 : lobbed * p * (1 - between(from, GAP.from, GAP.to)) * (1 - between(Math.max(Math.abs(foes[0].y), Math.abs(foes[1].y)), KICKED.up, KICKED.back));
  o.met = shot === 'kick' ? met : 0;
  o.stopped = shot === 'rulo' ? met : 0;
  o.slow = shot === 'bandeja' && lobbed ? lobbed * p * (1 - between(Math.max(Math.abs(foes[0].y), Math.abs(foes[1].y)), KICKED.up, KICKED.back)) : 0;
  o.pinned = p * reply.reach * (1 - reply.dropped) * pinnedOf(reply.kind, reply.z, reply.depth, CRAFT.pinned);
  const on = p * ready * (1 - between(from, ON_IT.near, ON_IT.far));
  o.close = HAMMERS.includes(shot) ? on * reply.leaves : 0;
  o.calm = CALM.includes(shot) ? on : 0;
  return (
    p * (worthOf(own) + (kind === Kind.Overhead ? worthOf(table.air) : 0)) +
    o.past * worthOf(table.past) + o.volley * worthOf(table.volley) + o.behind * worthOf(table.behind) + o.long * worthOf(table.long) +
    o.back * worthOf(table.back) + o.met * worthOf(table.met) + o.stopped * worthOf(table.stopped) + o.slow * worthOf(table.slow) + o.pinned * worthOf(table.pinned) +
    o.close * worthOf(table.close) + o.calm * worthOf(table.calm)
  );
}
/** How close to the net a lob is one to smash: in full up to `near` metres from it, and from `far` on it is like any other. One at the `usual` share of full speed or less counts for this much (`easy`) of a hard one. */
export const ON_IT = { near: 5, far: 7, usual: 0.8, easy: 0.5 };
const HAMMERS: readonly Shot[] = ['smash', 'kick'];
/** Metres behind somebody up to which a ball is still at their feet. */
const BEHIND_THEM = 1.5;
/** Metres from the net from where a kick doesn't leave the court any more, and where the others stand when they get to whatever comes back off the glass. */
const KICKED = { near: 4.5, far: 5.5, up: 5, back: 7.5 };
const between = (v: number, from: number, to: number): number => Math.max(0, Math.min(1, (v - from) / (to - from)));

/**
 * How much the ball they have to answer is a lob, from 0 to 1: whoever is at the net then has walked up behind it. What comes back after a last long step
 * is one for `lob`: high and slow, and both others can be at the net.
 */
let lobbed = 0;
export const LOOSE = { lob: 1 };
/** How ready the opponents are per side, for `judge`. */
const ready = new Float64Array(3);

/** How often somebody who is about to smash, with their eyes on the ball, doesn't see that one of the others is running to the net (`DASH`). So now and then the smash goes right to them, or out where they can get it. The same goes for two who walk up while somebody turns to their own back glass (`Rules.Opened`). `two` is how often since `Rules.Fakes` when they both run in for the smash. */
export const EYES = { onTheBall: 0.6, two: 0.2 };
/** Whether that is so for this ball: then the others are where they would have been without that. */
const missesThem = (r: Rally, team: number): boolean => {
  const first = team === 0 ? 2 : 0;
  return r.ctx.rules >= Rules.Home && (r.later[first] ?? r.later[first + 1]) !== null && (hash(r.seed, r.strokes, 16) >>> 0) / 2 ** 32 < (bothRun(r, team) ? EYES.two : EYES.onTheBall);
};
/** Whether both of the others are running to the net for the smash that they expect. */
const bothRun = (r: Rally, team: number): boolean => {
  const first = team === 0 ? 2 : 0;
  return r.ctx.rules >= Rules.Fakes && [r.later[first], r.later[first + 1]].every((b) => b && awaits(true, b));
};
/**
 * Jesse: "or they both run to the net, but that is dangerous against a fake smash". With nobody left at the back a `calm` overhead behind them is worth that much more than it looks like, and `hammer` is what is left of how much a master would rather
 * smash (`SHARP.hammer`).
 */
export const FAKE = { calm: 0.06, hammer: 0 };
/** Whether that goes for the ball that `foresee` was last about. */
let nobodyBack = false;

/** Puts the opponents where the hitter will see them at the moment of contact, or where they thought that they would be (`missed`). */
function foresee(r: Rally, team: number, t: number, missed = false, blind = false): void {
  lobbed = isLob(SHOT_SPECS[r.incoming]) ? 1 : r.loose && r.ctx.rules >= Rules.Punish ? LOOSE.lob : 0;
  nobodyBack = !missed && bothRun(r, team);
  venturer = -1;
  const first = team === 0 ? 2 : 0;
  for (let k = 0; k < 2; k++) {
    const i = first + k;
    const legs = r.ctx.seats[i]!.legs;
    const b = missed ? r.bodies[i]! : r.bodyOf(i, t);
    bodyAt(b, legs, t, spot);
    const f = foes[k as 0 | 1];
    f.x = spot.x;
    f.y = spot.y;
    f.vx = spot.vx;
    f.vy = spot.vy;
    f.tx = b.tx;
    f.ty = b.ty;
    f.out = spot.out ?? false;
    if (!blind && !missed && r.ctx.rules >= Rules.Ventures && (f.out || isOutside(f.tx))) venturer = k;
    f.light = f.out ? 0 : lightOf(legs, Math.hypot(f.vx, f.vy));
  }
  readiness(r.aims, r.hitter, foes[0], foes[1], ready, r.ctx.seats[r.hitter]!.flair?.habits);
}

/** Chance that a ball off the own side glass does get to that glass, and not to the wire in front of it. */
function meetsGlass(c: Contact, tx: number, ty: number, aim: number): number {
  const room = HALF_WIDTH - Math.abs(c.x);
  const along = shareToSide(c, tx) * (Math.abs(c.y) + Math.abs(ty));
  return cdf((Math.abs(c.y) - along - SIDE_GLASS_FROM) / (((room * room + along * along) / room) * aim + 0.03));
}

/** What luck does to the height of an awkward ball on average, and to how short a lob off a ball that keeps coming falls. */
const MEAN_RISE = 0.4;
/** Where a ball that is meant for `ty` comes down on average. */
const comesDown = (c: Contact, s: Stroke, ty: number): number => (c.pressed === 0 ? ty : ty + Math.sign(ty) * strays(c, s, MEAN_RISE));

/** Fills `arc` for a stroke, chance to land in included. */
function weighArc(c: Contact, s: Stroke, tx: number, ty: number, strain: number, seats: readonly Seat[]): void {
  spreadOf(spreadFactor(s, c, strain, tx, ty), spread, s);
  const time = raised(flightTime(c, s, tx, ty), c, s, ty, comesUp(c, s, MEAN_RISE));
  if (caught(c)) estimateCaught(c, s.spec.name, tx, ty, time, spread, seats);
  else if (intoNet(c, s.spec.name)) estimateNet(c, tx, ty, time, spread);
  else {
    estimateIn(c, tx, ty, time, spread, s.top * s.spin, startX(c, s.spec.name));
    if (s.spec.name === 'sidewall') arc.inChance *= meetsGlass(c, tx, ty, spread.aim);
  }
}

/**
 * What it is worth that somebody has to run for the ball that `judge` has just looked at, and what it costs to play it to where they stand already (see `MOVED` in `shots.ts`): measured in rollouts, on top of what both looks see in it. Without this
 * they kept volleying into the same corner, four times in a row in about three of 100 points.
 */
export const OPEN = { run: 0.09, stand: 0.035 };
function openness(r: Rally): number {
  const team = teamOf(r.hitter);
  const behind = nobodyBack && CALM.includes(stroke.spec.name) ? FAKE.calm * arc.inChance : 0;
  if (r.ctx.rules < Rules.Moved || reply.who < 0) return behind;
  const runs = runsFor(reply.kind, reply.depth);
  if (runs === 0) return behind;
  const them = foes[(reply.who - (team === 0 ? 2 : 0)) as 0 | 1];
  const ran = ranFor(reply.x - them.x, reply.depth - Math.abs(them.y));
  return behind + arc.inChance * reply.reach * (1 - reply.dropped) * (OPEN.run * runs * movedOf(ran, reply.slack, r.chased[reply.who]!) - (reply.kind === Kind.Volley ? 0 : OPEN.stand * standsOf(ran, reply.slack)));
}

/**
 * What somebody would rather do with an overhead that is no real chance to score (Jesse: "a bigger percentage needs to be a víbora cross-court"): a víbora across the court is `worth` more, in full when it lands `wide` metres on the other side, and a smash
 * or a kick `big` less. In full when there is no chance at all, and nothing from a chance of `real` on (see `chanceOf`). It takes skill, so it is less for whoever is greener and nothing for somebody as green as `green`.
 * Since `Rules.Measured` that counts a lot more for good players (`PATIENT`): professionals on television play two in three of all their overheads as a bandeja or a víbora, and from 6 metres or further nearly all of them.
 */
export const CROSS = { worth: 0.1, greener: 0.2, wide: 3, spin: 0.3, big: 0.06, real: 0.4, near: 6.6, far: 9, from: 0.3, green: 0.8 };
/**
 * A smash or a kick is up to `big` less and a bandeja or a víbora up to `holds` more, or they would leave the ball for the glass and the net to the others. From a chance of `real` on, about 6 metres from the net, nothing changes: a bad lob has to be
 * punished. In full for whoever is at most as green as `from` (a level 0 and the professionals), and not for `to` and greener (a level 2.5): a smash from far back is brought back less often there, so leaving it out costs them up to a point in 100. More than this (`big` 0.45) costs the best a point as well, and a third of the balls that are saved from outside the court.
 */
export const PATIENT = { big: 0.25, holds: 0.05, real: 0.5, from: 0, to: 0.2 };
/**
 * Where a víbora goes that has to get past somebody who runs in, in metres from the middle and from the net. From 7 metres they stand right in the way of one that goes deep into the corner, so that one wins 35 points in 100 then. This one goes by
 * on the other side of them and into the fence, and wins 57.
 */
export const ANGLED = { x: 4.3, y: 3.6 };
/**
 * And how much that differs from one ball to the next (since `Rules.Varied`), or nine in ten would go to exactly the same spot: up to `x` metres to either side and `y` metres shorter or deeper around `wide` and `deep`. Somebody greener aims up to
 * `inside` metres further from the fence, because more of theirs end up in it. All of these win about the same.
 */
export const VARIED = { wide: 4.1, deep: 3.4, x: 0.5, y: 1, inside: 1.7 };
function crossing(r: Rally, c: Contact, s: Stroke, tx: number): number {
  if (r.ctx.rules < Rules.Crossed || c.kind !== Kind.Overhead) return 0;
  const { green } = r.ctx.seats[r.hitter]!;
  const shot = s.spec.name;
  const chance = chanceOf(c, green);
  const quiet = Math.max(0, 1 - chance / CROSS.real) * (1 - between(green, CROSS.from, CROSS.green));
  const patient = r.ctx.rules >= Rules.Measured ? 1 - between(green, PATIENT.from, PATIENT.to) : 0;
  const calm = patient * Math.max(0, 1 - chance / PATIENT.real);
  if (HAMMERS.includes(shot)) return -Math.max(CROSS.big * quiet, PATIENT.big * calm);
  const holds = PATIENT.holds * calm;
  if (shot !== 'vibora') return shot === 'bandeja' ? holds : 0;
  const worth = (CROSS.worth + CROSS.greener * Math.max(0, green)) * (1 + CROSS.spin * s.heavy) * (1 - between(Math.abs(c.y), CROSS.near, CROSS.far));
  return holds + worth * quiet * between(-tx * Math.sign(c.x), 0, CROSS.wide);
}

/**
 * How much more good players like a lob from the back with both of the others at the net, since `Rules.Lofts`, for one with all of a master's eye (`Mind.sharp`). `from` and `deep`: from how many metres behind the net it
 * counts, and from where in full. `up` and `away`: how close to the net the one furthest from it has to be, and where it counts no more. `pressed`: nothing of it is left for a ball that keeps coming (`Contact.pressed`), because
 * strong volleys have to stay hard to lob.
 */
export const LOFTS = { by: 0.08, from: 5, deep: 6.5, up: 4.5, away: 6, pressed: [0.5, 1] };
function lofts(r: Rally, c: Contact, s: Stroke): number {
  if (r.ctx.rules < Rules.Lofts || !isLob(s.spec) || r.isReturn || (c.kind !== Kind.Ground && c.kind !== Kind.Glass && c.kind !== Kind.High)) return 0;
  const there = 1 - between(Math.max(Math.abs(foes[0].y), Math.abs(foes[1].y)), LOFTS.up, LOFTS.away);
  return LOFTS.by * r.ctx.seats[r.hitter]!.mind.sharp * between(Math.abs(c.y), LOFTS.from, LOFTS.deep) * there * (1 - between(c.pressed, LOFTS.pressed[0]!, LOFTS.pressed[1]!));
}

/** The AI's own estimate for one option: the chance to win the point with it. */
export function estimate(r: Rally, ch: Choice): number {
  const v = firstLook(r, ch);
  return v + openness(r);
}
/** The same without `openness`: what `insight.ts` was trained with. */
function firstLook(r: Rally, ch: Choice): number {
  const seat = r.ctx.seats[r.hitter]!;
  const team = teamOf(r.hitter);
  const c = r.contacts[ch.contact]!;
  foresee(r, team, c.t);
  strokeAt(seat.skills, ch, c, stroke);
  const ty = comesDown(c, stroke, ch.ty);
  weighArc(c, stroke, ch.tx, ty, strainOf(r, seat, ch.tx), r.ctx.seats);
  return judge(r.ctx, team, c, stroke, ch.contact, ch.tx, ty);
}

/**
 * What a master's eye is (`Mind.sharp`), since `Rules.Sharp`: how much they still misjudge, which share of the shots there are they think of, how much they go by a second look at an option as a
 * whole (`insight.ts`) instead of by the first, and how much worse than the best so far an option may look at first to be worth that second look (a third of that for whoever has hardly any of the eye). What wins as much isn't always what somebody
 * would do: a boast off the own side glass is for when there is nothing better (`sidewall`), and a high ball that they have the time for close to the net is one to smash (`hammer`, up to where `ON_IT` says), and hard (`full`),
 * and an easy volley at the net is not one to let go by for the glass (`leaves`).
 */
export const SHARP = { noise: 0.015, sight: 0.95, look: 1, within: 0.12, sidewall: 0.05, hammer: 0.08, full: 1, leaves: 0.06, punch: 0.08, flat: { by: 0.06, near: 2.8, far: 3.8, half: 0.35, slow: [33.5, 37.5], fast: [42, 45] } };
const mateSpot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** Has `insight.ts` look at a ball, after `foresee` for the same moment. */
function watch(r: Rally, c: Contact): void {
  const mate = r.hitter ^ 1;
  bodyAt(r.bodyOf(mate, c.t), r.ctx.seats[mate]!.legs, c.t, mateSpot);
  lookAtBall(r.ctx.seats, r.hitter, facing(teamOf(r.hitter)), c, lobbed, mateSpot);
}
/** What the option that `judge` has just looked at is worth to somebody who sees the whole of it: see `insight.ts`. `first` is what it looked like. */
function lookAgain(s: Stroke, power: number, tx: number, ty: number, first: number): number {
  lookAtOption(F, first, s, power, tx, ty, arc, spread, reply, foes);
  return insight();
}
/** Whether there is anything to look at twice: a ball that nobody can answer speaks for itself. */
const plain = (c: Contact, shot: Shot): boolean => caught(c) || intoNet(c, shot);
/** Fills `seen` of `insight.ts` for this option, for the training. Returns false if there is nothing to see. */
export function notice(r: Rally, ch: Choice): boolean {
  const c = r.contacts[ch.contact]!;
  if (plain(c, ch.shot)) return false;
  const first = firstLook(r, ch);
  watch(r, c);
  lookAgain(stroke, ch.power ?? POWER_OF[ch.risk], ch.tx, comesDown(c, stroke, ch.ty), first);
  return true;
}

/** How much this is a ball to smash flat and hard, see `SHARP.flat`: 1 for somebody who is ready for it really close to the net. */
function flatFor(r: Rally, c: Contact): number {
  return c.kind === Kind.Overhead && r.ctx.rules >= Rules.Bullet ? (1 - c.unready) * (1 - between(Math.abs(c.y), SHARP.flat.near, SHARP.flat.far)) : 0;
}
/** What somebody would rather do or not do than what wins the most, see `SHARP`. */
function rather(r: Rally, c: Contact, spec: ShotSpec, power: number): number {
  let by = spec === SHOT_SPECS.sidewall ? -SHARP.sidewall : 0;
  if (c.kind === Kind.Overhead && HAMMERS.includes(spec.name)) by += SHARP.hammer * (nobodyBack ? FAKE.hammer : 1) * (1 + SHARP.full * power) * (1 - c.unready) * (1 - between(Math.abs(c.y), ON_IT.near, ON_IT.far));
  if (spec === SHOT_SPECS.smash) {
    const fast = r.ctx.rules >= Rules.Knows && c.kind === Kind.Overhead ? between(paceOf(stroke, c), SHARP.flat.fast[0]!, SHARP.flat.fast[1]!) : 1;
    by += SHARP.flat.by * (2 * Math.min(1, power) - 1) * flatFor(r, c) * fast;
    if (fast < 1) by -= SHARP.flat.half * (1 - fast) * between(paceOf(stroke, c), SHARP.flat.slow[0]!, SHARP.flat.slow[1]!);
  }
  if (c.kind === Kind.Ground || c.kind === Kind.Glass || c.kind === Kind.High) by -= SHARP.leaves * easyOf(r);
  if (spec === SHOT_SPECS.volley && c.kind === Kind.Volley) by += SHARP.punch * power * easyOf(r);
  if (stroke.lent > 0) by += spunHome(stroke);
  if (r.ctx.rules >= Rules.Knows && spec === SHOT_SPECS.boast && c.kind !== Kind.Behind) by -= arc.inChance * spoiltBy(r.ctx.seats, teamOf(r.hitter) === 0 ? 2 : 0);
  return by;
}
/** How easy the volley is that somebody at the net lets go by when they take this ball after the bounce, from 0 to 1. */
function easyOf(r: Rally): number {
  const v = r.contacts[Kind.Volley]!;
  if (!v.ok) return 0;
  return between(v.comfort, EASY_ONE.comfort[0], EASY_ONE.comfort[1]) * between(v.z, EASY_ONE.high[0], EASY_ONE.high[1]) * (1 - between(Math.abs(v.y), EASY_ONE.near, EASY_ONE.far));
}
/** What such an easy volley is: how much at ease, how high in metres, and how far from the net. */
const EASY_ONE = { comfort: [0.35, 0.55], high: [0.8, 1.1], near: 5, far: 6 } as const;

/** How much of a master's eye whoever plays this ball has. */
export const eyeOf = (r: Rally): number => (r.ctx.rules >= Rules.Sharp ? r.ctx.seats[r.hitter]!.mind.sharp * SHARP.look : 0);
/** What `estimate` says, looked at twice as far as this player has an eye for it. */
export function estimateTwice(r: Rally, ch: Choice): number {
  const eye = eyeOf(r);
  const c = r.contacts[ch.contact]!;
  const first = firstLook(r, ch);
  if (eye === 0 || plain(c, ch.shot)) return first + openness(r);
  watch(r, c);
  const power = ch.power ?? POWER_OF[ch.risk];
  return openness(r) + first + eye * (lookAgain(stroke, power, ch.tx, comesDown(c, stroke, ch.ty), first) + rather(r, c, stroke.spec, power) - first);
}

/** The same, with what makes a good player choose a calm overhead from far back (`CROSS`, `PATIENT`) and a lob from the back (`LOFTS`), for what stands ready on the screen. */
export const estimateCalmly = (r: Rally, ch: Choice): number => estimateTwice(r, ch) + crossing(r, r.contacts[ch.contact]!, stroke, ch.tx) + lofts(r, r.contacts[ch.contact]!, stroke);
/** Where a víbora across the court goes that somebody plays from `c`, see `VARIED`. */
export const acrossFrom = (r: Rally, c: Contact): [x: number, y: number] => [
  -(Math.sign(c.x) || 1) * (VARIED.wide - VARIED.inside * Math.max(0, r.ctx.seats[r.hitter]!.green)),
  VARIED.deep * facing(teamOf(r.hitter)),
];

const shotNoise = new Float64Array(SHOTS.length);
/** How many shots that is drawn for. The front tweener is the last one and isn't weighed against any other, and with a draw for it everybody would decide differently in every older point. */
const MISJUDGED = SHOTS.indexOf('front');

/**
 * What it costs to wait for a ball that the wire of the fence may hold, for every bit of chance that it does. By the time somebody plays it
 * the wire has let it go, but they had to choose before they knew: so a rulo is better stopped before it gets there.
 */
const WAIT_AND_SEE = 0.45;

/** What people hit at each other, and how far behind somebody a ball lands that passes them at their feet. */
const HARD: readonly Shot[] = ['smash', 'volley'];
const FEET = 0.8;
/**
 * What goes between two people who are both at the net, or on their way there. Everybody sees that place from up to `from` metres from the net and
 * nobody from `to`: with it from everywhere a pair that walked up lost behind every lob, also behind the deepest.
 */
const CALM: readonly Shot[] = ['bandeja', 'vibora'];
const GAP = { from: 4.25, to: 5.5 };
/** Where the open side is of whoever of the two at the back has played their last ball: this share of the way to their partner, and so many metres behind the net. */
const INSIDE = { way: 0.4, deep: 6.8 };
function insideOf(r: Rally, team: number): number {
  const first = team === 0 ? 2 : 0;
  const one = r.chased[first] === FRESH ? 1 : 0;
  return foes[one].x + INSIDE.way * (foes[1 - one as 0 | 1].x - foes[one].x);
}
/** How close to the net both of them have to be for that. */
const AT_NET = 5.5;

/** What a ball is worth that was meant for the net and flies along it. */
const EVEN = 0.4;
/** And one that they get out of the net. */
const DUG = 0.54;
/** The chance that one of them gets to a ball into their own net before it is down for the second time: seconds after it is there, and metres that it goes on along the net for every m/s. */
function dugOut(seats: readonly Seat[], first: number, tx: number, side: number): number {
  const slack = foes.map((f, k) => {
    const { legs } = seats[first + k]!;
    return arc.time + IN_NET.time - timeToReach(f, legs, tx + arc.vx * IN_NET.on, side * 0.2, legs.stretch);
  });
  return soft(Math.max(...slack));
}
const IN_NET = { time: 0.45, on: 0.1 };
/** No ball that lands in is worth more than this to the AI, not even one that nobody can reach. */
const BEST_CASE = 0.78;

const TOP = 3;
const topValue = new Float64Array(TOP);
const topNoise = new Float64Array(TOP);
const topKind = new Int32Array(TOP);
const topIdea: (Idea | null)[] = [null, null, null];
const topX = new Float64Array(TOP);
const topY = new Float64Array(TOP);

/** How a team's plan for the match changes the appeal of the option in `reply`. */
function tacticBonus(ctx: PointContext, team: 0 | 1, idea: Idea, tx: number, contactDepth: number): number {
  const shot = idea.as.name;
  switch (ctx.tactic[team]) {
    case 'balanced':
      return 0;
    case 'netEarly':
      return contactDepth > 5.5 && (shot === 'lob' || shot === 'chiquita') ? 0.03 : 0;
    case 'lobFirst':
      return shot === 'lob' ? 0.06 : 0;
    case 'targetOne':
      // Not a side of the court but a person: the ball they will have to answer themselves.
      return reply.who === ctx.target[team] ? 0.03 : 0;
    case 'playMiddle':
      return Math.abs(tx) < 1.3 ? 0.03 : 0;
    case 'slowDown':
      return shot === 'lob' || shot === 'block' || shot === 'bandeja' || shot === 'chiquita' ? 0.025 : -0.01;
    case 'protectPartner':
      // This one is about who takes the ball, not about where it goes: see `guard`.
      return 0;
  }
}

const { safe: SAFE, normal: NORMAL, bold: BOLD } = RISK_SPECS;

/**
 * Whether somebody feels like it: a ball between the legs, now that they can, with the back to the net or with the face to it. It is not weighed against a boast or a volley, because nobody does it for the
 * points. The answer hangs on the rally alone, so the same ball always gets the same one. It is the kind of contact that they take then, or -1.
 */
const showsOff = (r: Rally, { legs }: Seat): number =>
  r.contacts[Kind.Legs]!.ok && (hash(r.seed, r.strokes, 7) >>> 0) / 2 ** 32 < DARES.back * legs.showy * daringIn(r) ? Kind.Legs
    : r.contacts[Kind.Front]!.ok && (hash(r.seed, r.strokes, 50) >>> 0) / 2 ** 32 < (legs.astride ? DARES.astride : DARES.front) * legs.fronts * daringIn(r) ? Kind.Front : -1;
/** How often somebody with all the flair in the world does. A ball at the feet is a lot less rare than one to run after, and one that comes straight at their legs is rarer than one that they can get over (`front`, until `Rules.Astride`). */
const DARES = { back: 0.5, front: 0.16, astride: 0.33 };

/** Shots that somebody really hits, so that hitting them harder says something. */
const DRIVEN: ReadonlySet<Shot> = new Set<Shot>(['ground', 'return', 'bajada', 'volley', 'bandeja', 'vibora', 'smash', 'kick']);
/** From how far from the net on a ball is one from the back, for whoever only wants to keep it in play there. */
const FROM_THE_BACK = 5.5;
/** What somebody wants on top of that who is beside themselves, like the same things in `Manner`, and how much more they misjudge. */
const FUMES = { swing: 0.12, punch: 0.1, winner: 0.12, noise: 0.5 };
/** Hitting softer than this is another kind of shot, and says nothing about how hard somebody likes to hit. */
const SOFTEST = -0.5;
/** How fast a ball has to come, in m/s at the racket, for somebody who lives from the pace of others, and from when it counts in full. */
const FED = { from: 8, to: 14 };
/** How close to somebody a ball has to go past to be one at the body, in metres, and which part of the room between two people is the middle of it. They have to be more than `least` metres apart for that. */
const AIMED = { body: 0.9, middle: 0.35, least: 1.6 };
/** Where across the court the ball from `c` to (tx, ty) is when it is as far as somebody at `y`. */
const passes = (c: Contact, tx: number, ty: number, y: number): number => {
  const share = (y - c.y) / (ty - c.y || 1);
  return share > 0 && share < 1 ? c.x + (tx - c.x) * share : tx;
};

/** The one of the opponents of `team` who is easier to beat, as far as they know. */
function weakerOf(ctx: PointContext, team: 0 | 1): number {
  const first = team === 0 ? 2 : 0;
  const good = (i: number): number => {
    const a = ctx.beliefs[team][i]!;
    return a.glass + a.ground + a.net + 0.5 * (a.overhead + a.speed) - 40 * ctx.seats[i]!.player.backhandGap;
  };
  return good(first) < good(first + 1) ? first : first + 1;
}

/**
 * What the option that `judge` has just looked at is worth to somebody who plays like this, on top of the chance to win the point: see `Manner`. That is what makes two people of the same level play the same ball in another way. `weak` is
 * the opponent who is easier to beat, or -1 when it makes no difference to them.
 */
function wants(m: Manner, hot: number, c: Contact, kind: ContactKind, shot: Shot, power: number, tx: number, ty: number, weak: number): number {
  let v = 0;
  if (DRIVEN.has(shot)) v += (kind === Kind.Ground || kind === Kind.Glass ? m.swing + FUMES.swing * hot : m.punch + FUMES.punch * hot) * Math.max(SOFTEST, power);
  if (m.feeds) v += m.feeds * power * between(c.speed, FED.from, FED.to);
  v += (m.winner + FUMES.winner * hot) * F[1]!;
  if (m.steady && Math.abs(c.y) > FROM_THE_BACK) v += m.steady * (F[0]! - 1);
  if (m.weaker && reply.who === weak) v += m.weaker * F[0]!;
  if ((m.atBody || m.between) && !isLob(SHOT_SPECS[shot])) {
    const [a, b] = foes;
    const [atA, atB] = [passes(c, tx, ty, a.y), passes(c, tx, ty, b.y)];
    if (m.atBody) v += m.atBody * Math.max(0, 1 - Math.min(Math.abs(atA - a.x), Math.abs(atB - b.x)) / AIMED.body);
    const apart = Math.abs(a.x - b.x);
    if (m.between && apart > AIMED.least) v += m.between * Math.max(0, 1 - Math.abs((atA + atB) / 2 - (a.x + b.x) / 2) / (AIMED.middle * apart));
  }
  return v;
}
/** The most that can be. */
const mostOf = (m: Manner, hot: number): number =>
  Math.max(0, m.swing + FUMES.swing * hot, m.punch + FUMES.punch * hot, -m.swing, -m.punch) + m.feeds + Math.max(0, m.winner + FUMES.winner * hot) + m.weaker + m.atBody + m.between;
/** Where people aim at who like to play between two opponents: past them when they are at the net, and else deep. */
const MIDDLE_DEEP = 8;

/** Limits a player to some shots or to one risk. Used by the bots that test for dominant habits. */
export interface Habit {
  shots?: readonly ShotSpec[];
  risk?: RiskSpec;
}

/** Chooses the way a player of this skill, style and state of mind would. */
export function decide(r: Rally, out: Choice, habit: Habit | null = null): Choice {
  const { ctx } = r;
  const seat = ctx.seats[r.hitter]!;
  const { player, mind } = seat;
  const team = teamOf(r.hitter);
  out.px = NaN;
  out.py = NaN;
  out.power = undefined;
  out.spin = undefined;
  rng.reseed(hash(r.seed, r.strokes, 2));
  if (r.contacts[Kind.Serve]!.ok) return decideServe(r, seat, team, out, habit?.risk);

  const memory = ctx.memory[team];
  const execution = 0.55 + 0.45 * ctx.chemistry[team];
  // Nerves blur the picture.
  const sharp = ctx.rules >= Rules.Sharp ? mind.sharp : 0;
  const { manner, hot } = seat;
  const noise = (mind.noise + (SHARP.noise - mind.noise) * sharp) * (1 + ctx.pressure * (0.6 - 0.006 * player.attributes.composure)) * (1 + FUMES.noise * hot);
  const weak = manner && manner.weaker > 0 ? weakerOf(ctx, team) : -1;
  const hope = manner ? mostOf(manner, hot) : 0;
  // A misjudgement is about a shot, a moment or a spot. Drawing it per option would favour the
  // shots with the most options.
  for (let i = 0; i < MISJUDGED; i++) shotNoise[i] = noise * 0.9 * rng.tri();
  const sees = mind.sight + (SHARP.sight - mind.sight) * sharp;
  const varied = ctx.rules >= Rules.Varied;
  /** Where a víbora across the court would go this time. */
  const angled = varied ? { x: VARIED.wide - VARIED.inside * Math.max(0, seat.green) + VARIED.x * (2 * rng.next() - 1), y: VARIED.deep + VARIED.y * (2 * rng.next() - 1) } : ANGLED;
  topValue.fill(-9);
  const only = habit?.risk && POWER_OF[habit.risk.name];
  // For somebody in a groove the side matters as well.
  const groove = seat.flair !== null && seat.flair.same !== seat.flair.other;

  const showing = habit ? -1 : showsOff(r, seat);
  const missed = missesThem(r, team);
  // Whoever jumps for a ball doesn't always see that one of the others is on the way out for it.
  const blind = ctx.rules >= Rules.Ventures && (hash(r.seed, r.strokes, 18) >>> 0) / 2 ** 32 >= seat.alert * VENTURE.seen;
  /** How much they go by what they see at a second look, and how good the best option looked at the first. */
  const deep = sharp * SHARP.look;
  const within = SHARP.within * (1 + 2 * sharp) / 3;
  let brightest = -9;
  const weighed = (c: Contact, k: ContactKind, power: number, tx: number, ty: number): number => {
    const good = seen(c, k, power, tx, ty);
    return manner ? good + extra : good;
  };
  /** What somebody of this kind wants from it besides that, see `wants`. */
  let extra = 0;
  /** The softest that comes to mind. Nobody runs out of the court and jumps for a ball to tap it: at 50 km/h they were back in time. */
  const gentlest = (c: Contact): number => (c.slam && ctx.rules >= Rules.Meant ? 0 : -1);
  const seen = (c: Contact, k: ContactKind, power: number, tx: number, ty: number): number => {
    const raw = judge(ctx, team, c, stroke, k, tx, ty);
    const open = openness(r) + crossing(r, c, stroke, tx) + lofts(r, c, stroke);
    const first = raw + open;
    if (manner) extra = wants(manner, hot, c, k, stroke.spec.name, power, tx, ty, weak);
    if (first > brightest) brightest = first;
    if (deep === 0 || plain(c, stroke.spec.name)) return first;
    if (first < brightest - within) return first * (1 - deep) + (first - within / 2) * deep;
    const more = open + lookAgain(stroke, power, tx, ty, raw) + rather(r, c, stroke.spec, power);
    return first + deep * (more - first);
  };
  for (let k = 0; k < KINDS; k++) {
    const c = r.contacts[k]!;
    if (!c.ok || (showing < 0 ? k === Kind.Legs || k === Kind.Front : k !== showing)) continue;
    foresee(r, team, c.t, missed && k === Kind.Overhead, blind);
    if (deep > 0) watch(r, c);
    const depth = Math.abs(c.y);
    // Beginners hit the ball as soon as they can, also when the glass would give them time.
    const rush = k === Kind.Ground && depth > 6.8 && r.contacts[Kind.Glass]!.ok ? mind.rush : 0;
    const moment = rush - WAIT_AND_SEE * c.gamble + noise * 0.6 * rng.tri() + (manner ? fondOf(manner, c) : 0);
    const shots = legalShots(c, r.isReturn);
    for (let s = 0; s < shots.length; s++) {
      const spec = shots[s]!;
      if (habit?.shots && !habit.shots.includes(spec)) continue;
      if (manner && !habit && never(manner, spec.name)) continue;
      const ideas = ideasFor(spec, c);
      const lob = isLob(spec);
      for (let n = 0; n < ideas.length; n++) {
        const idea = ideas[n]!;
        // Whoever knows only one way to hit has one kind of volley.
        if (only !== undefined && n > 0) break;
        if (idea === HARD_FLAT && flatFor(r, c) < 0.5) continue;
        if (only === undefined && idea.power! < gentlest(c)) continue;
        strokeAt(seat.skills, only !== undefined ? { ...idea, power: only } : manner ? { ...idea, spin: spinOf(manner, idea.shot, idea.spin!) } : idea, c, stroke);
        const strain = strainOf(r, seat, 0);
        const taste = seat.taste[idea.as.id]! + shotNoise[idea.as.id]! + moment;
        const { targets } = idea;
        const deeper = lob && ctx.rules >= Rules.Home ? PUNISHED.deeper * Math.max(0, 1 - seat.green / PUNISHED.green) : 0;
        // A hard ball also goes at somebody: to the feet of whoever is at the net.
        const spots = targets.length + (HARD.includes(idea.as.name) || (manner && manner.atBody > 0 && DRIVEN.has(idea.as.name)) ? 2 : 0);
        // And a kick goes to where it leaves over the side, or flies home.
        const outs = idea.as.name === 'kick' ? (ctx.rules >= Rules.Home ? 3 : 2) : 0;
        // And a calm overhead goes between two who are both there.
        const gap = ctx.rules >= Rules.Between && lobbed > 0 && CALM.includes(idea.as.name) && depth < GAP.to && Math.max(Math.abs(foes[0].y), Math.abs(foes[1].y)) < AT_NET ? 1 : 0;
        // And a ball that comes too hard or too soon for anything else goes back the way it came.
        const straight = c.stiff > STRAIGHT.from && STRAIGHT.shots.includes(idea.as.name) ? 1 : 0;
        // And some people always see the room between two others.
        const mid = manner && manner.between > 0 && DRIVEN.has(idea.as.name) && !caught(c) && c.kind !== Kind.Outside ? 1 : 0;
        // And a volley goes into the open side of whoever has just hit from a corner, so that they have to run again.
        const inside = ctx.rules >= Rules.Moved && idea.as.name === 'volley' && Math.min(Math.abs(foes[0].y), Math.abs(foes[1].y)) > AT_NET ? 1 : 0;
        // And a víbora goes short to the other side, where nobody who runs in is in its way.
        const angle = ctx.rules >= Rules.Crossed && idea.as.name === 'vibora' ? 1 : 0;
        // And a tap out goes to the other side, when somebody is waiting for it on this one.
        const away = idea.as.name === 'tapout' && venturer >= 0 ? 1 : 0;
        const known = spots + outs + gap + straight + inside + away;
        for (let i = 0; i < known + mid + angle; i++) {
          const middle = mid === 1 && i === known;
          const sharply = angle === 1 && i === known + mid;
          const inGap = gap === 1 && i === spots + outs;
          const back = straight === 1 && i === spots + outs + gap;
          const past = inside === 1 && i === spots + outs + gap + straight;
          const far = away === 1 && i === known - 1;
          const sight = inGap ? sees * (1 - between(depth, GAP.from, GAP.to)) : sees;
          // There is only one thing to do with a ball that flies back, and nobody overlooks that.
          if (!caught(c) && rng.next() > sight) continue;
          const at = i < spots ? foes[(i - targets.length) as 0 | 1] : undefined;
          if (at && Math.abs(at.y) > AT_NET) continue;
          const side = i === spots ? 1 : -1;
          const over = i < spots || i >= spots + outs ? null : i === spots + 2 ? ([homeward(c.x), HOMEWARD] as const) : outs === 3 ? outOver(c.x, side) : ([overSide(c.x, side), OVER_SIDE] as const);
          const tx = far ? tapAim(c, -1)[0] : sharply ? -angled.x * (Math.sign(c.x) || 1) : middle ? (foes[0].x + foes[1].x) / 2 : back ? straightBack(c, STRAIGHT.deep) : past ? insideOf(r, team) : inGap ? (foes[0].x + foes[1].x) / 2 : over ? over[0] : at ? at.x : targets[i]![0] * facing(team);
          const ty = far ? tapAim(c)[1] : sharply ? angled.y * facing(team) : middle ? facing(team) * (Math.max(Math.abs(foes[0].y), Math.abs(foes[1].y)) < AT_NET ? Math.abs(foes[0].y + foes[1].y) / 2 + FEET : MIDDLE_DEEP) : back ? STRAIGHT.deep * facing(team) : past ? INSIDE.deep * facing(team) : inGap ? (foes[0].y + foes[1].y) / 2 + FEET * facing(team) : over ? over[1] * facing(team) : at ? at.y + FEET * facing(team) : (targets[i]![1] + (targets[i]![1] > 8 ? deeper : 0)) * facing(team);
          const lands = comesDown(c, stroke, ty);
          weighArc(c, stroke, tx, lands, groove ? strainOf(r, seat, tx) : strain, ctx.seats);
          let own =
            taste +
            noise * 0.45 * rng.tri() +
            memory.zones[zoneOf(team, tx, lob)]!;
          // Even a perfect answer to this ball would not make up for the chance to miss it.
          if (arc.inChance * BEST_CASE + own + hope <= topValue[TOP - 1]!) continue;
          const worth = weighed(c, k as ContactKind, only ?? idea.power!, tx, lands);
          own += execution * tacticBonus(ctx, team, idea, tx, depth);
          const v = worth + own;
          if (v <= topValue[TOP - 1]!) continue;
          let place = TOP - 1;
          while (place > 0 && v > topValue[place - 1]!) {
            topValue[place] = topValue[place - 1]!;
            topNoise[place] = topNoise[place - 1]!;
            topKind[place] = topKind[place - 1]!;
            topIdea[place] = topIdea[place - 1]!;
            topX[place] = topX[place - 1]!;
            topY[place] = topY[place - 1]!;
            place--;
          }
          topValue[place] = v;
          topNoise[place] = own;
          topKind[place] = k;
          topIdea[place] = idea;
          topX[place] = tx;
          topY[place] = ty;
        }
      }
    }
  }

  let best = topValue[0]!;
  // Nothing came to mind, or the habit does not fit this ball: take any sensible option.
  if (best <= -9) return habit ? decide(r, out) : firstThought(r, out);
  const first = topIdea[0]!;
  out.contact = topKind[0]! as ContactKind;
  out.shot = first.shot;
  out.power = only ?? first.power;
  out.risk = riskAt(out.power!);
  out.spin = manner ? spinOf(manner, first.shot, first.spin!) : first.spin;
  out.tx = topX[0]!;
  out.ty = topY[0]!;
  if (only !== undefined) return out;
  // The best few thoughts once more: harder and softer, and then with less and more spin.
  for (let i = 0; i < TOP && topValue[i]! > -9; i++) {
    const k = topKind[i]! as ContactKind;
    const c = r.contacts[k]!;
    foresee(r, team, c.t);
    if (deep > 0) watch(r, c);
    const { shot, power: from, spin: usual } = topIdea[i]!;
    const tx = topX[i]!;
    const ty = topY[i]!;
    const strain = strainOf(r, seat, tx);
    const swing = again;
    swing.shot = shot;
    const weigh = (power: number, spin: number): number => {
      swing.power = power;
      swing.spin = spin;
      strokeAt(seat.skills, swing, c, stroke);
      const lands = comesDown(c, stroke, ty);
      weighArc(c, stroke, tx, lands, strain, ctx.seats);
      const daring = power > from! ? mind.bold : power < from! ? -mind.bold * 0.5 : 0;
      return weighed(c, k, power, tx, lands) + topNoise[i]! + daring + noise * 0.35 * rng.tri();
    };
    let own = topValue[i]!;
    let power = from!;
    let spin = manner ? spinOf(manner, shot, usual!) : usual!;
    for (const step of caught(c) ? [] : [-0.5, 0.5, 1]) {
      const p = from! + step;
      // Full power only comes to mind when a hard swing already looked good.
      if (p < gentlest(c) || (step === 1 && power <= from!)) continue;
      const v = weigh(p, spin);
      if (v <= own) continue;
      own = v;
      power = p;
    }
    // Whoever wants topspin on a smash has already thought of a kick.
    for (const t of shot === 'smash' && ctx.rules >= Rules.Rolled ? [] : SPINS[shot].tries) {
      const s = manner ? spinOf(manner, shot, t) : t;
      if (manner && s === spin) continue;
      const v = weigh(power, s);
      if (v <= own) continue;
      own = v;
      spin = s;
    }
    if (own <= best) continue;
    best = own;
    out.contact = k;
    out.shot = shot;
    out.risk = riskAt(power);
    out.power = power;
    out.spin = spin;
    out.tx = tx;
    out.ty = ty;
  }
  return out;
}
const spinOf = (m: Manner, shot: Shot, spin: number): number => spinBy(m, shot, spin, SPINS[shot].kind === 'both');
/** What somebody thinks of this moment to hit it, whatever they do with it. */
const fondOf = (m: Manner, { kind, walls }: Contact): number =>
  kind === Kind.Glass || (kind === Kind.High && walls > 0) ? m.glass : kind === Kind.Volley || kind === Kind.Overhead || kind === Kind.Tap ? m.air : kind === Kind.Outside ? m.outside : 0;
const again: Swing = { shot: 'volley', risk: 'normal', power: 0, spin: 0 };

/** The safest version of the first shot in the book. Only when a player sees no option at all. */
function firstThought(r: Rally, out: Choice): Choice {
  const team = teamOf(r.hitter);
  let k = 0;
  while (!r.contacts[k]!.ok) k++;
  const c = r.contacts[k]!;
  const spec = legalShots(c, r.isReturn)[0]!;
  const [across, depth] = caught(c) ? ideasFor(spec, c)[0]!.targets[0]! : spec.targets[2]!;
  out.contact = k as ContactKind;
  out.shot = spec.name;
  out.risk = 'safe';
  out.power = POWER_OF.safe;
  out.spin = SPINS[spec.name].usual;
  out.tx = across * facing(team);
  out.ty = depth * facing(team);
  return out;
}

const SERVE = SHOT_SPECS.serve;
const SERVE_RISKS: readonly RiskSpec[] = [SAFE, NORMAL, BOLD];
/** The slice of whoever slices everything, on the dial of a serve. */
const CUT_SERVE = 0.9;

function decideServe(r: Rally, seat: Seat, team: number, out: Choice, only?: RiskSpec): Choice {
  const { ctx } = r;
  const c = r.contacts[Kind.Serve]!;
  const receiver = ctx.seats[r.receiver]!;
  const side = -Math.sign(c.x) as 1 | -1;
  // Which way is the receiver's backhand, seen in court coordinates?
  const back = -facing(1 - team) * (receiver.player.leftHanded ? -1 : 1);
  let best = -9;
  out.contact = Kind.Serve;
  out.shot = 'serve';
  const cuts = seat.manner?.cuts === true;
  const wish = seat.manner ? seat.manner.swing + FUMES.swing * seat.hot : 0;
  if (cuts) out.spin = CUT_SERVE;
  for (const risk of SERVE_RISKS) {
    if (only && risk !== only) continue;
    if (cuts) strokeOf(seat.skills, { shot: 'serve', risk: risk.name, power: POWER_OF[risk.name], spin: CUT_SERVE }, stroke);
    else plainStroke(seat.skills, SERVE, risk, stroke);
    const strain = strainOf(r, seat, 0);
    for (let i = 0; i < SERVE_TARGETS.length; i++) {
      const tx = SERVE_TARGETS[i]![0] * side;
      const ty = SERVE_TARGETS[i]![1] * facing(team);
      weighArc(c, stroke, tx, ty, strain, ctx.seats);
      // The box ends at the service line and at the centre line, not at the glass.
      const p =
        arc.inChance *
        cdf((6.95 - Math.abs(ty)) / (Math.abs(ty) * 0.09 * (spread.speed / 0.04))) *
        cdf(Math.abs(tx) / (13 * spread.aim));
      const toBackhand = (tx - receiver.homeX * 1.12) * back > 0 ? receiver.player.backhandGap * 0.12 : 0;
      const gain = 0.53 + toBackhand + (risk === BOLD ? 0.045 : risk === SAFE ? -0.03 : 0) + (i === 2 ? 0.012 : 0) + wish * POWER_OF[risk.name];
      const v = p * gain + (r.second ? 0 : (1 - p) * 0.44) + seat.mind.noise * 0.35 * rng.tri();
      if (v > best) {
        best = v;
        out.risk = risk.name;
        out.tx = tx;
        out.ty = ty;
      }
    }
  }
  return out;
}

/** Plays the rally to its end with the AI in charge of everybody. */
export function playOut(r: Rally, ch: Choice): Rally {
  while (r.winner === -1) {
    decide(r, ch);
    r.play(ch);
  }
  return r;
}

