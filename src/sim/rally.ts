import { sideOf, zoneOf, type PointContext, type Seat } from './context.ts';
import { EAGER, FOLLOWS, FRESH, Contact, FLIES, KINDS, Kind, followTo, awaits, findContacts, placeFor, rollOn, roomToRoll, scrambled, standAt, type ContactKind } from './contact.ts';
import { HALF_WIDTH, facing, partnerOf, teamOf, type Team } from './court.ts';
import { CRAFT, Rules } from './craft.ts';
import { AS_USUAL, BACK, COVER, DASH, GAINS, HOLDS, RUSH, SOONER, dashedAt, rushedAt, HUNTS, LOOKOUT, MID, MID_DEPTH, NET, SHORT_LOB, STAYS, TOGETHER, VENTURE, coverSpot, goesFor, hasCalled, heldLine, homeOf, hunterOf, lineAfter, lineDepth, spotX, waitFor, type Called, type Line, type Shout } from './formation.ts';
import { AFTER, JOG, SWITCH, bodyAt, brake, calmly, inHaste, isOutside, jog, lightOf, sprint, FOOTWORK, setOff, swingOut, timeToReach, type Body, type Legs, type Spot } from './movement.ts';
import { End, Flight, losesPoint, simulate, type EndKind, type Launch } from './physics.ts';
import { Rng, hash } from './rng.ts';
import { rhythmOf } from './signature.ts';
import {
  SHOT_SPECS,
  flightTime,
  gauge,
  isLob,
  lungeOf,
  meant,
  newStroke,
  perturb,
  raised,
  comesUp,
  solveLaunch,
  spreadFactor,
  spreadOf,
  strays,
  strokeAt,
  type Spread,
  type Stroke,
  WORN,
  MOVED,
} from './shots.ts';
import type { Risk, Shot } from './types.ts';
import { keptOf, weakly } from './weak.ts';

/** One decision: how to take the ball, what to play, where, how hard, and where to go next. */
export interface Choice {
  contact: ContactKind;
  shot: Shot;
  risk: Risk;
  /** How hard to swing, from -1 (soft) to 1 (full). Takes the place of `risk` when it is given. */
  power?: number | undefined;
  /** How much spin, on the dial of this shot: see `SPINS`. Without it, it is a stroke from before there was a choice. */
  spin?: number | undefined;
  tx: number;
  ty: number;
  /** Where the hitter recovers to. NaN lets the player use their own judgement. */
  px: number;
  py: number;
}

export const newChoice = (): Choice => ({ contact: 2, shot: 'ground', risk: 'normal', power: undefined, spin: undefined, tx: 0, ty: 0, px: NaN, py: NaN });

export type Reason =
  | 'net'
  | 'out'
  | 'ownMesh'
  | 'doubleFault'
  | 'winner'
  | 'leftCourt'
  | 'cameBack'
  | 'confusion';

/** Everything a renderer or a report needs to know about one stroke. */
export interface StrokeRecord {
  hitter: number;
  /** Time of the hit since the start of the point. */
  time: number;
  choice: Choice;
  contact: Contact;
  /** The launch as it was played, error included. */
  launch: Launch;
  /** Seed for the mesh and the net cord, so the flight can be replayed exactly. */
  seed: number;
  serveSide: 1 | -1 | 0;
  /** Everybody at the moment of the hit, with where they are going. */
  bodies: Body[];
  end: EndKind;
  /** What became of it when it would have been a miss and only just came back, see `weak.ts`: the same shot or a short lob. Null for every other ball. */
  weak: Shot | null;
}

/** One of a pair whose ball is about to be smashed: where they would run to, and when they would be there. See `DASH`. */
interface Dasher {
  i: number;
  then: Body;
  side: number;
  at: number;
}

/** The ball that is in the air, enough to let it fly again. */
interface InAir {
  launch: Launch;
  seed: number;
  /** The service box of a serve. */
  side: 1 | -1 | 0;
  heavy: number;
  /** See `Flight.alone`. */
  alone: boolean;
}

const newBody = (): Body => ({ x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0, steered: false, pace: 1, out: false, over: 0, bow: 0, keeps: false, on: false, flows: false, light: 0 });

function copyBody(a: Body, b: Body): void {
  a.x = b.x;
  a.y = b.y;
  a.vx = b.vx;
  a.vy = b.vy;
  a.delay = b.delay;
  a.tx = b.tx;
  a.ty = b.ty;
  a.since = b.since;
  a.steered = b.steered ?? false;
  a.pace = b.pace ?? 1;
  a.out = b.out ?? false;
  a.over = b.over ?? 0;
  a.bow = b.bow ?? 0;
  a.keeps = b.keeps ?? false;
  a.on = b.on ?? false;
  a.flows = b.flows ?? false;
  a.light = b.light ?? 0;
}

/** How much the best way to take this ball is a middle ball: 1 on the centre line, 0 near a side. */
function middleness(list: readonly Contact[]): number {
  let best = 0;
  let x = 5;
  for (let k = 0; k < KINDS; k++) {
    const o = list[k]!;
    if (o.ok && o.comfort > best) {
      best = o.comfort;
      x = o.x;
    }
  }
  return Math.max(0, 1 - Math.abs(x) / 2);
}

/** Moves a body along its way, to `time` seconds after the last hit. */
export function advance(b: Body, legs: Legs, time: number): void {
  bodyAt(b, legs, time, spot);
  b.x = spot.x;
  b.y = spot.y;
  b.vx = spot.vx;
  b.vy = spot.vy;
  b.out = spot.out ?? false;
  b.delay = Math.max(0, b.delay - (time - b.since));
  b.since = 0;
  b.over = 0;
  b.light = b.out ? 0 : lightOf(legs, Math.hypot(b.vx, b.vy));
}

/** How often two partners both wait for a ball that either could take. `gap`: how much better it is for one of them. */
export const doubtOf = (gap: number, chemistry: number, sameHabit = false): number => Math.exp(-gap * gap) * (0.75 - 0.65 * chemistry) * (sameHabit ? 1.5 : 0.85);

/**
 * Seconds before player `i` can react to a shot by `hitter`. A smash is hard to read; a high lob
 * gives everybody time: `read` is from the stroke. A pair that sends every ball to one opponent knows whose answer to watch.
 */
export function readDelay(ctx: PointContext, i: number, b: Body, hitter: number, read: number, surprise = 1): number {
  const seat = ctx.seats[i]!;
  const watched = ctx.target[teamOf(i)] === hitter ? 0.92 : 1;
  // Whoever starts running before they hit has to turn around when the ball goes the other way.
  if (seat.flair && surprise > 1) surprise = 1 + (surprise - 1) * seat.flair.guess;
  const react = seat.legs.reaction * read * watched * surprise;
  return Math.max(b.delay, react) + CAUGHT * Math.hypot(b.vx, b.vy) * (1 - FOOTWORK.less * (b.light ?? 0));
}

/** How much of a surprise it still is, on the scale of `ShotSpec.read`, for whoever waits at the net for a ball from outside, and within how many metres of it that is. */
const AWAITED = { read: 0.8, near: 1.7 };
/**
 * Whoever stands at the net, within `near` metres of it, has the whole court in front of them. A ball that somebody hits from the back without a smash, `from` this many metres behind the net and in full at `to`,
 * they see coming all the way, and only `read` of what it takes to read it is left then.
 */
export const IN_VIEW = { near: 5, from: 5.5, to: 7.5, read: 0.4 };
/** The `read` of a stroke that was hit from `c`, for this body: whoever went to the net for it has been waiting for it. */
export function awaited(ctx: PointContext, c: Contact, b: Pick<Body, 'x' | 'y'>, read: number): number {
  if (ctx.rules >= Rules.Guard && c.kind === Kind.Outside && Math.abs(b.y) < AWAITED.near && b.x * c.x > 0) return Math.min(read, AWAITED.read);
  if (ctx.rules < Rules.Force || (c.kind !== Kind.Ground && c.kind !== Kind.Glass && c.kind !== Kind.Volley) || Math.abs(b.y) > IN_VIEW.near) return read;
  return read * (1 - (1 - IN_VIEW.read) * Math.min(1, Math.max(0, (Math.abs(c.y) - IN_VIEW.from) / (IN_VIEW.to - IN_VIEW.from))));
}

/** How much more of the middle belongs to somebody who calls every ball. */
const CALLED = 0.12;
/** How much closer to the middle somebody stands who stays at the back when their partner goes to the net, as a share. */
const ALONE = 0.55;
/** The share of that which is left for the partner of somebody who lies on the floor: they have the whole court to themselves for a moment. Whoever rolls on comes up in the middle themselves. */
const DOWN = 0.4;
/** How much less of a ball is theirs for somebody who hardly moves, when it is `to` metres away or more and their partner can get there too. */
const LAZY = { from: 1, to: 3.5, less: 0.5 };
/** How comfortable a ball has to be before the stronger player takes it from the partner. */
const MINE = 0.65;

const EXPECT = 0.6;
/** However sure they are, this share of the reaction time is always left. */
const SOONEST = 0.2;
const LEAN = 0.35;
/** Across the court, seen by the hitter: the middle of the left side, the centre and the right side. */
const LANES = [-3.3, 0, 3.3] as const;

/**
 * How ready a pair is for a ball to the left, the middle and the right (seen by the hitter), as
 * factors on their reaction time: 1 is normal, less is a ball they were waiting for.
 *
 * They remember where this player aims: always the same side makes that side 0.6 and the others 1.2.
 * And they know the hole they leave. Everybody leans towards it, so the ball behind them comes as
 * a surprise. `habits` is how strongly they go by where this player aims.
 */
export function readiness(aims: ArrayLike<number>, hitter: number, a: Spot, b: Spot, out: Float64Array, habits = 1): Float64Array {
  const dir = facing(teamOf(hitter));
  let holes = 0;
  for (let k = 0; k < 3; k++) {
    const x = LANES[k]! * dir;
    const free = Math.min(Math.abs(x - a.x - 0.2 * a.vx), Math.abs(x - b.x - 0.2 * b.vx));
    out[k] = Math.max(0, Math.min(1, (free - HOLE) / 2));
    holes += out[k]!;
  }
  for (let k = 0; k < 3; k++) {
    const hole = out[k]!;
    out[k] = Math.max(SOONEST, 1 - EXPECT * habits * (aims[3 * hitter + k]! - 1 / 3) - LEAN * (hole - 0.5 * (holes - hole)));
  }
  return out;
}
/** Metres from the nearest player before a lane counts as a hole: a little more than when they stand in place. */
const HOLE = 2.4;

/**
 * Extra seconds per m/s for somebody who is still running when the opponents hit. Players stop and
 * hop just before that moment, so a place you reach in time beats a better one you don't.
 */
export const CAUGHT = 0.04;
/** Seconds that somebody needs to see that their partner will not get to the ball after all. */
const RESCUE = 0.15;
/** Metres from the middle from which whoever plays the ball there is in the way of a partner who wants to change sides. */
const IN_THE_WAY = 0.8;

/** The share of the way to the other side that has to fit in before the ball is hit: then they are past each other. */
const PAST = { since: 0.55, before: 0.6 };
/** Seconds before the first moment that the ball can be hit at which whoever is in no hurry stands in their place. */
const EARLY = 0.12;
/** And how long after it has probably been hit somebody at a jog still goes on: they stop as they see it. */
const LATE = 0.35;
/** Metres between two places that are the same to them. */
const SAME_PLACE = 0.6;
/** Closer to the middle of the court than this, in metres, a ball is on nobody's side. */
const CENTRAL = 0.5;
/** Seconds before the hitter can move again. */
export const recoverDelay = (s: Stroke, c: Contact): number => s.recovery + 0.22 * c.rush + CRAFT.lunge.down * lungeOf(c) + (c.dive > 0 ? CRAFT.dive.down : 0);
/** Seconds before the partner moves along. Pairs who know each other need less. */
export const followDelay = (b: Body, chemistry: number, sense = 0): number => Math.max(b.delay, 0.27 - 0.2 * chemistry - CRAFT.sense.late * sense);
/** Metres that somebody without much sense of position is off the right spot. Nobody is better than right. */
const offOf = (sense: number): number => Math.max(-0.2, -CRAFT.sense.off * sense);

/**
 * What a long rally does to all four (Jesse: "it should just make the chance of a long rally being really cool a little bit higher"). It begins with the ball after `from` strokes, the serve included, grows with every stroke and is there in full at `full`.
 * `sure` is the share that goes off the spread of every stroke then, and `dares` how much more often somebody feels like something special: a ball between the legs, a dive or a stroke that is only for show. Nobody is told: the
 * ring on the floor is the real one, and that is all there is to see of it.
 */
export const FLOW = { from: 10, full: 20, sure: 0.12, dares: 0.5 };
/** How much of that there is for the ball that is played now, 0 to 1. */
export const flowOf = ({ ctx, shots }: Pick<Rally, 'ctx' | 'shots'>): number => (ctx.rules >= Rules.Flow ? inFull((shots - FLOW.from + 1) / (FLOW.full - FLOW.from + 1)) : 0);
/** How much more often they do something special with it. */
export const daringIn = (r: Pick<Rally, 'ctx' | 'shots'>): number => 1 + FLOW.dares * flowOf(r);

/** Tired legs and nerves, and how the rally went so far: a long one helps everybody a little, and some signatures go by it. */
export function strainOf(r: Rally, s: Seat, tx: number): number {
  const f = s.flair;
  const strain = s.strain * (1 - FLOW.sure * flowOf(r));
  if (!f) return strain;
  return strain * rhythmOf(f, r.shots, r.lastSide[s.index]!, sideOf(teamOf(s.index), tx));
}

const bestIn = (list: readonly Contact[]): Contact => list.reduce((best, k) => (k.ok && (!best.ok || k.comfort > best.comfort) ? k : best));
const contactSet = (): Contact[] => Array.from({ length: KINDS + 1 }, () => new Contact());

// Scratch space shared by all rallies: nothing in here survives a call.
const flight = new Flight();
/** The same ball as they expect it: off a fence that does nothing out of the ordinary. */
const expected = new Flight();
const launch: Launch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
const missed: Launch = { ...launch };
const spread: Spread = { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity };
const stroke = newStroke();
/** Whether somebody is about to go through the gate for a tap out (`VENTURE`) when that is hit. They don't stop there to see what becomes of it. */
export const leavesNow = (rules: Rules, b: Body): boolean => rules >= Rules.Ventures && !b.out && isOutside(b.tx);
/** Whether somebody is out there for it already. They run on while they look where it goes, without a turn on the way. */
export const runsOn = (rules: Rules, b: Body): boolean => rules >= Rules.Ventures && b.out === true && isOutside(b.tx);
/** Somebody who may walk out of the court, and when they are in the gate. */
interface Goer { i: number; then: Body; gate: number }
const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
const cover = { x: 0, y: 0 };
const trial = newBody();
/** Metres that partners leave between them when they pass each other, and the most that one of them goes around for it. */
const ROOM = 0.95;
const AROUND = 0.85;
/**
 * Whoever covers for a partner who comes running for a lob sees them coming, and lets them by: they set off this many seconds later, go around them by this many metres, wait on the other side this
 * many metres further back, and are there this much later than somebody in no hurry. `costs` is what a second or a metre of that is worth in metres between them.
 */
const LETS_BY = { waits: [0, 0.15, 0.3, 0.45, 0.6], around: [0, 0.5, -0.5, 0.9, -0.9], back: [0, 0.8, -0.8, 1.6], late: 0.3, costs: 0.1 };
/** Nobody goes around any closer to the net or to the glass than this, in metres from the net. */
const FREE = { from: 1, to: 9.3 };
/**
 * A pair only walks up behind a ball out of the air or off the turf that stays under `low` metres at the two at the net. From less than `near` metres from their own net they do anyway: they are nearly there. Behind a higher
 * one they wait halfway if they are closer than `half`, unless it is over `high`: then a smash or a hard volley comes.
 */
export const EARNED = { near: 4.2, low: 0.65, half: 6.2, high: 1.3 };

/**
 * Since `Rules.Patient` such a ball also has to be hit from close enough: from at most `near` metres, or `volley` for one out of the air. From further back they come as far as the middle behind it, and look what they get next.
 * And whoever had to play a ball that kept coming (`Contact.pressed`, more than this) stays back for an easier one.
 */
export const PATIENT = { near: 6.5, volley: 4.8, pressed: 0.35 };

/**
 * A ball that the two at the net let through, because it is too hard, too low or too wide for them, is the best moment to go up, whatever their own stroke was. Everybody knows that as soon as it has bounced. It counts when it has to be played
 * from `from` metres from the net or further, and `time` seconds after the bounce or later.
 */
export const OPENED = { from: 5.5, time: 0.3 };
/**
 * Two at the net who have hit a ball that the others only just get back, low, fast or at full stretch (`Contact.pressed`, `pinned` and `lunge`), step in (Jesse: "the attacking team has stepped in"): what comes back is often weak, and hangs above the net.
 * It counts `from` this much of it and in full at `to`, and then the best stand `step` metres closer, but never closer than `least`.
 */
export const CLOSES = { from: 0.25, to: 0.6, step: 0.9, least: 1.7 };
/**
 * A pair that has just hit is in its places for the first moment that the others can hit the ball. When they let it go by, everybody can see that: `sees` seconds later, and up to `slower` more for somebody who is slow to think of such things, they go on to
 * where they should be for what is left, when that is more than `same` metres from where they were going and the next chance is more than `soon` seconds away. The same goes for whoever has run in for a smash that doesn't come (Jesse: they "had super long to position. Yet the player in orange is standing way
 * too far in the middle").
 */
export const ONWARD = { sees: 0.05, slower: 0.3, soon: 0.1, same: 0.3 };
const inFull = (v: number): number => Math.max(0, Math.min(1, v));
const FROM_BEHIND: ReadonlySet<ContactKind> = new Set<ContactKind>([Kind.Ground, Kind.Glass, Kind.Behind, Kind.Legs]);

const FROM_HIGH: ReadonlySet<Shot> = new Set<Shot>(['bandeja', 'vibora', 'rulo', 'smash', 'kick']);
/** How high the ball of `f` is when it gets `depth` metres past the net, in the direction `dir`: 0 when it has bounced before. */
function heightAt(f: Flight, depth: number, dir: number): number {
  for (let i = 1; i < f.n && f.stage[i] === 0; i++) if (f.y[i]! * dir >= depth) return f.z[i]!;
  return 0;
}

/**
 * A ball that comes off the glass and is hit at less than `near` metres from the net and more than `high` metres up is one that a pair at the net has to run back
 * for: they see that `sees` seconds after it came off the glass, and it takes `time` seconds to make any difference.
 * Since `Rules.Braves` only when it is at least `down` metres up, so that the others can hit it down. Behind a lower one they stay.
 */
const COMES_UP = { near: 4.5, high: 0.55, down: 1.05, sees: 0.2, time: 0.5 };
/**
 * Somebody who is less than `near` metres from the net when a smash is hit may catch it there. Whoever is on the way only gets it when they can be `at` metres from it at least `spare` seconds before
 * the ball is over it again, or over the fence: with less than that it hardly ever works. With nobody like that whoever is at the back has to stop it before the glass, see `LAST_BLOCK`.
 */
const UP_FOR = { near: 4, at: 1.5, spare: 0.6 };
const pass = [newBody(), newBody()] as const;
const spots = [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }] as const;
const ready = new Float64Array(3);
const rng = new Rng();
const optionsA = contactSet();
const optionsB = contactSet();
const optionsC = contactSet();
const serveBox: { side: 1 | -1 } = { side: 1 };

const SERVE_DEPTH = 7.15;
const SERVE_HEIGHT = 0.85;

/**
 * One point, from the serve until the ball is dead. Between two calls of `play` the rally always
 * waits for a decision by `hitter`. The same seed and the same choices give the same point.
 */
export class Rally {
  ctx: PointContext;
  seed = 0;
  server = 0;
  /** +1 when the server stands on their own right. */
  fromRight = true;
  second = false;
  hitter = 0;
  /** Strokes in play, the serve included. */
  shots = 0;
  /** All strokes, faults included. Drives the randomness of each stroke. */
  strokes = 0;
  /** Time of the last hit since the start of the point. */
  time = 0;
  readonly bodies: Body[] = [newBody(), newBody(), newBody(), newBody()];
  /** Ways the hitter can take the ball, indexed by kind. Entry `Kind.Serve` is for serves. */
  readonly contacts: Contact[] = contactSet();
  winner: Team | -1 = -1;
  reason: Reason = 'winner';
  /**
   * What somebody does from `Body.since` on while their own ball is still in the air, instead of what stands in `bodies`: when it has gone out of
   * the court and an opponent runs after it, one of the pair waits for it at the net and the other one covers the rest, and when it comes back to the net off
   * the glass of the others, the pair runs back. Null when nothing changes.
   */
  readonly later: (Body | null)[] = [null, null, null, null];
  /** And what they do after that, every time that the others let a chance to hit the ball go by: see `ONWARD`. In order, and mostly empty. */
  readonly onward: Body[][] = [[], [], [], []];
  /** Where each of them wants to be when their ball is hit back, as x and y per seat. They stop earlier when there is no time for that. */
  private readonly aim = new Float64Array(8);
  /** Metres run by each player in this point. */
  readonly run = new Float64Array(4);
  /**
   * Where each player's last balls went, as the opponents remember it: shares of left, middle and
   * right, three numbers per player. A ball where they expect it is read early, a surprise late.
   */
  readonly aims = new Float64Array(12);
  /** Strokes by each player in this point, faults included. */
  readonly hits = new Int32Array(4);
  /** Per team: balls played from the back, and how many of those were lobs. */
  readonly fromBack = new Float64Array(2);
  readonly lobsFromBack = new Float64Array(2);
  /** Per team: the zone of its last shot, or -1 when that shot was a mistake. */
  readonly lastZone = new Int32Array(2);
  /** Side that each player aimed at with their last ball in this rally, or -1. Serves don't count. */
  readonly lastSide = new Int8Array(4).fill(-1);
  /** Shot that is on its way to the hitter. */
  incoming: Shot = 'serve';
  /** They only just got to it, with a last long step: it is loose and high. */
  loose = false;
  /** How that ball came, for whoever explains it: the factor on the reaction time, and from 0 to 1 how much it was between the two partners. */
  surprise = 1;
  between = 0;
  /** How many seconds they both waited for each other before one of them went for that ball. */
  doubt = 0;
  history: StrokeRecord[] | null = null;
  /** The seat of whoever may be steered in this point, see `steer`, or -1. */
  steerable = -1;
  private ball: InAir | null = null;
  /** The stretches that the one who is steered has run since the last hit, before the one they are on. */
  private readonly trail: Body[] = [];
  /**
   * Where a player goes after their partner's next stroke, as x and y per seat. NaN leaves it to
   * their own judgement. Used when the same partner plays two balls in a row.
   */
  readonly wish = new Float64Array(8).fill(NaN);
  /** The line on which the pair that hit last wants to be, and where across the court their ball is played by the others. Until `Rules.Together` that was where it lands. */
  line: Line = NET;
  landX = 0;
  /** The line that each of them goes to by their own judgement, or null for whoever goes to a place that was chosen. Only for `follow`. */
  private readonly stands: (Line | null)[] = [null, null, null, null];
  /** The furthest from the net that each of them goes behind the last ball of their pair, because they give no ground: see `GAINS`. */
  private readonly ground = new Float64Array(4).fill(Infinity);
  /** How many balls in a row each pair has only just got back, see `WORN`. */
  readonly worn: [number, number] = [0, 0];
  /** For every player how many balls in a row they have just had to run for, or `FRESH` when their partner played the last one of their pair: see `MOVED`. */
  readonly chased = new Int32Array(4).fill(FRESH);
  /** Metres that the pair at the net steps in behind their last ball. */
  private closer = 0;
  /** Who of the pair that has just hit an overhead has stayed at the net for it, or -1: see `STAYS`. */
  private front = -1;
  /** Where they would be without a call, and whether everybody can see that their ball is going to be smashed. */
  private usual: Line = NET;
  private exposed = false;
  /** They are changing sides while this ball flies. */
  private changing = false;
  /** On which side whoever takes this ball belongs when it is hit, as the sign of x. By the time that they play it their partner may have taken that side over. */
  belongs = 0;
  /** Somebody has changed sides in this point, so partners can meet. */
  private mixed = false;
  /** Per pair what one of them has called in this point: see `call`. */
  readonly called: readonly [Called, Called] = [{ ...AS_USUAL }, { ...AS_USUAL }];

  constructor(ctx: PointContext) {
    this.ctx = ctx;
  }

  start(seed: number, server: number, fromRight: boolean): this {
    this.seed = seed | 0;
    this.server = server;
    this.fromRight = fromRight;
    this.second = false;
    this.shots = 0;
    this.strokes = 0;
    this.time = 0;
    this.winner = -1;
    this.run.fill(0);
    this.hits.fill(0);
    this.fromBack.fill(0);
    this.lobsFromBack.fill(0);
    this.lastZone.fill(-1);
    this.lastSide.fill(-1);
    this.worn.fill(0);
    this.chased.fill(FRESH);
    this.surprise = 1;
    this.between = 0;
    this.doubt = 0;
    this.front = -1;
    this.ground.fill(Infinity);
    // How somebody ran in the point before this one says nothing about this one.
    if (this.ctx.rules >= Rules.Holds) for (const b of this.bodies) b.keeps = false;
    this.wish.fill(NaN);
    this.later.fill(null);
    for (const on of this.onward) on.length = 0;
    for (const c of this.called) Object.assign(c, AS_USUAL);
    this.mixed = false;
    this.ball = null;
    this.trail.length = 0;
    for (const team of [0, 1] as const) for (let k = 0; k < 6; k++) this.aims[6 * (1 - team) + k] = this.ctx.memory[team].aims[k]!;
    if (this.history) this.history = [];
    this.setUp();
    return this;
  }

  copyFrom(o: Rally): this {
    this.ctx = o.ctx;
    this.seed = o.seed;
    this.server = o.server;
    this.fromRight = o.fromRight;
    this.second = o.second;
    this.hitter = o.hitter;
    this.shots = o.shots;
    this.strokes = o.strokes;
    this.time = o.time;
    this.winner = o.winner;
    this.reason = o.reason;
    this.incoming = o.incoming;
    this.loose = o.loose;
    this.surprise = o.surprise;
    this.between = o.between;
    this.doubt = o.doubt;
    this.line = o.line;
    this.landX = o.landX;
    this.closer = o.closer;
    this.front = o.front;
    this.usual = o.usual;
    this.exposed = o.exposed;
    this.changing = o.changing;
    this.belongs = o.belongs;
    this.mixed = o.mixed;
    for (let i = 0; i < 4; i++) {
      copyBody(this.bodies[i]!, o.bodies[i]!);
      this.run[i] = o.run[i]!;
      this.hits[i] = o.hits[i]!;
      const then = o.later[i];
      this.later[i] = then ? { ...then } : null;
      this.onward[i]!.length = 0;
      for (const b of o.onward[i]!) this.onward[i]!.push({ ...b });
      this.stands[i] = o.stands[i]!;
      this.ground[i] = o.ground[i]!;
    }
    this.aim.set(o.aim);
    this.wish.set(o.wish);
    this.aims.set(o.aims);
    this.lastSide.set(o.lastSide);
    this.chased.set(o.chased);
    for (let k = 0; k < 2; k++) {
      Object.assign(this.called[k]!, o.called[k]!);
      this.fromBack[k] = o.fromBack[k]!;
      this.lobsFromBack[k] = o.lobsFromBack[k]!;
      this.lastZone[k] = o.lastZone[k]!;
      this.worn[k] = o.worn[k]!;
    }
    this.steerable = o.steerable;
    this.ball = o.ball;
    this.trail.length = 0;
    for (const b of o.trail) this.trail.push({ ...b });
    for (let k = 0; k <= KINDS; k++) {
      if (o.contacts[k]!.ok) this.contacts[k]!.copy(o.contacts[k]!);
      else this.contacts[k]!.ok = false;
    }
    return this;
  }

  get over(): boolean {
    return this.winner !== -1;
  }

  get isReturn(): boolean {
    return this.shots === 1;
  }

  /** The player who has to return the serve. */
  get receiver(): number {
    // From the right you serve to the opponents' right.
    return (teamOf(this.server) === 0 ? 2 : 0) + (this.fromRight ? 1 : 0);
  }

  /** The body of player `i` that counts at this moment, in seconds after the last hit: see `later`. */
  bodyOf(i: number, at: number): Body {
    const on = this.onward[i]!;
    for (let k = on.length - 1; k >= 0; k--) if (at >= on[k]!.since) return on[k]!;
    const then = this.later[i];
    return then && at >= then.since ? then : this.bodies[i]!;
  }

  /** Whether one of the pair that has just hit is about to wait at the net for a ball from outside the court. */
  get guarded(): boolean {
    return this.later.some((b) => b && Math.abs(b.ty) <= LOOKOUT.waits.y);
  }

  /** From now on that is the only one there is. */
  private settle(i: number, at: number): void {
    const b = this.bodyOf(i, at);
    if (b !== this.bodies[i]) copyBody(this.bodies[i]!, b);
    this.later[i] = null;
    this.onward[i]!.length = 0;
  }

  /** From the hit on player `i` goes to (x, y), and whatever they do later starts from where they are by then. */
  lead(i: number, x: number, y: number): void {
    const b = this.bodies[i]!;
    [b.tx, b.ty] = [x, y];
    const then = this.later[i];
    // How fast they walk there is known first. Before `Rules.Tapped` that was forgotten afterwards: they ran, waited, and in the picture they were suddenly back where the walk would have brought them.
    if (then && this.ctx.rules >= Rules.Tapped) {
      this.later[i] = null;
      this.unhurried(i);
      this.later[i] = then;
    }
    if (then) bodyAt(b, this.ctx.seats[i]!.legs, then.since, then);
    if (!then || this.ctx.rules < Rules.Tapped) this.unhurried(i);
    if (this.ctx.rules >= Rules.Aside && i !== this.hitter) this.makeRoom([i], 0);
    [this.aim[2 * i], this.aim[2 * i + 1]] = [x, y];
    if (teamOf(i) !== teamOf(this.hitter)) this.goOn([i]);
  }

  private place(i: number, x: number, y: number): void {
    const b = this.bodies[i]!;
    b.x = x;
    b.y = y;
    b.vx = 0;
    b.vy = 0;
    b.delay = 0;
    b.tx = x;
    b.ty = y;
    b.since = 0;
    b.out = false;
    b.over = 0;
    b.bow = 0;
  }

  private setUp(): void {
    const { ctx, server } = this;
    const team = teamOf(server);
    const dir = facing(team);
    const side = this.fromRight ? 1 : -1;
    const x = dir * side * 1.15;
    this.place(server, x, -dir * SERVE_DEPTH);
    const mate = partnerOf(server);
    const line = this.ownLine(mate, NET);
    const c = this.called[team];
    if (ctx.seats[server]!.player.formation === 'normal' && x * ctx.seats[server]!.homeX < 0) {
      // Each on their own half, also when that is the side of the other. They go back when there is time for it, as after they covered for each other.
      c.crossed = true;
      c.covers = this.strokes;
    }
    this.place(mate, spotX(ctx, mate, line, 0, c.crossed), -dir * lineDepth(ctx, mate, line, 0, c.crossed));
    const receiver = this.receiver;
    this.place(receiver, ctx.seats[receiver]!.homeX * 1.12, dir * 8.4);
    const other = partnerOf(receiver);
    this.place(other, ctx.seats[other]!.homeX * 0.95, dir * 8);
    this.hitter = server;
    this.incoming = 'serve';
    this.loose = false;
    for (const o of this.contacts) o.ok = false;
    const o = this.contacts[Kind.Serve]!;
    o.ok = true;
    o.kind = Kind.Serve;
    o.t = 0;
    o.x = x + dir * 0.3;
    o.y = -dir * (SERVE_DEPTH - 0.1);
    o.z = SERVE_HEIGHT;
    o.vx = o.vy = o.vz = o.wx = o.wy = o.wz = 0;
    o.walls = 0;
    o.slack = 2;
    o.comfort = 0.9;
    o.forehand = true;
    gauge(ctx.seats[server]!.player, o, ctx.rules);
  }

  private finish(winner: Team, reason: Reason): void {
    this.winner = winner;
    this.reason = reason;
  }

  /** Plays the hitter's choice and runs the clock to the next decision or the end of the point. */
  play(ch: Choice): void {
    const { ctx, bodies } = this;
    const { seats } = ctx;
    const h = this.hitter;
    const seat = seats[h]!;
    const team = teamOf(h);
    const other = (1 - team) as Team;
    const dir = facing(team);
    const c = this.contacts[ch.contact]!;
    const serving = ch.shot === 'serve';
    this.doubt = 0;

    // 1. Everybody moves on to the moment of contact.
    this.trail.length = 0;
    for (let i = 0; i < 4; i++) {
      const b = bodies[i]!;
      const ox = b.x;
      const oy = b.y;
      this.settle(i, c.t);
      if (i !== h) advance(b, seats[i]!.legs, c.t);
      else if (!serving) {
        standAt(b, seat.legs, c);
        b.since = 0;
        b.over = 0;
        b.light = 0;
      }
      b.steered = false;
      b.pace = 1;
      b.on = false;
      b.flows = false;
      this.run[i] = this.run[i]! + Math.hypot(b.x - ox, b.y - oy);
    }
    if (c.rolls) c.rolls = roomToRoll(bodies[h]!, c, bodies[partnerOf(h)]!);
    this.time += c.t;

    // 2. The stroke, with the error this player makes on this ball.
    const strokeSeed = hash(this.seed, this.strokes, 1);
    rng.reseed(strokeSeed);
    strokeAt(seat.skills, ch, c, stroke);
    // One draw for both: a soft ball that comes up goes long as well.
    const luck = c.rise > 0 || c.pressed > 0 ? rng.gauss() : 0;
    const ty = ch.ty + dir * strays(c, stroke, luck);
    const meantTo = flightTime(c, stroke, ch.tx, ty);
    let time = luck ? raised(meantTo, c, stroke, ty, comesUp(c, stroke, luck)) : meantTo;
    solveLaunch(ctx.physics, stroke, c, time, ch.tx, ty, launch);
    const factor = spreadFactor(stroke, c, strainOf(this, seat, ch.tx), ch.tx, ch.ty);
    spreadOf(factor, spread, stroke);
    perturb(launch, spread, rng.gauss(), rng.gauss(), rng.gauss(), rng.gauss());

    // 3. The flight.
    const flightSeed = hash(this.seed, this.strokes, 3);
    rng.reseed(flightSeed);
    if (serving) serveBox.side = (-dir * (this.fromRight ? 1 : -1)) as 1 | -1;
    simulate(flight, ctx.physics, team, launch, rng, serving ? serveBox : null);
    // What the others see of it: what was meant, or what became of it.
    let sent = ch;
    if (ctx.rules >= Rules.Kept && losesPoint(flight.end) && flight.clipT === Infinity && rng.reseed(hash(this.seed, this.strokes, 60)).next() < keptOf(c, stroke, factor, seat.green, ctx.rules)) {
      const weak = weakly(c, stroke, launch, ch.tx, dir, rng, ctx.rules);
      Object.assign(missed, launch);
      solveLaunch(ctx.physics, stroke, c, weak.time, weak.tx, weak.ty, launch);
      simulate(flight, ctx.physics, team, launch, rng.reseed(flightSeed), null);
      if (losesPoint(flight.end)) simulate(flight, ctx.physics, team, Object.assign(launch, missed), rng.reseed(flightSeed), null);
      else {
        sent = { ...ch, shot: weak.shot, power: 0, tx: weak.tx, ty: weak.ty };
        time = weak.time;
        stroke.heavy = Math.min(0, stroke.heavy);
      }
    }
    const clipped = flight.clipT < Infinity;
    const thrown = clipped || (ctx.physics.astray && ctx.physics.rattles && flight.stray > 0);
    if (thrown) simulate(expected, ctx.physics, team, launch, rng.reseed(flightSeed), serving ? serveBox : null, true);
    this.strokes++;
    this.hits[h]!++;
    if (this.history) this.remember(ch, c, flightSeed, serving ? serveBox.side : 0, sent === ch ? null : sent.shot);
    this.ball = this.steerable >= 0 ? { launch: { ...launch }, seed: flightSeed, side: serving ? serveBox.side : 0, heavy: stroke.heavy, alone: false } : null;

    if (serving) {
      if (flight.end === End.Let) {
        this.setUp();
        return;
      }
      if (flight.end === End.Fault || flight.end === End.Net) {
        if (this.second) {
          this.finish(other, 'doubleFault');
          return;
        }
        this.second = true;
        this.setUp();
        return;
      }
    }
    this.shots++;
    if (ctx.rules >= Rules.Thrown && !serving) flight.dare = this.dare();
    if (!serving) this.lastSide[h] = sideOf(team, sent.tx);
    this.incoming = sent.shot;
    this.loose = this.contacts[ch.contact]!.lunge > 0;
    if (ctx.rules >= Rules.Tapped) this.worn[team] = Math.min(WORN.most, (this.worn[team] + 1) * inFull((scrambled(c) - WORN.from) / (WORN.to - WORN.from)));
    if (ctx.rules >= Rules.Moved) {
      this.chased[h] = c.moved > MOVED.counts ? Math.max(0, this.chased[h]!) + 1 : 0;
      this.chased[partnerOf(h)] = FRESH;
    }
    const lob = isLob(stroke.spec);
    if (-c.y * dir > 6 && !serving) {
      this.fromBack[team] = this.fromBack[team]! + 1;
      if (lob) this.lobsFromBack[team] = this.lobsFromBack[team]! + 1;
    }
    this.lastZone[team] = losesPoint(flight.end) || serving ? -1 : zoneOf(team, sent.tx, isLob(SHOT_SPECS[sent.shot]));
    // Whoever lies on the floor gets up first, also when the ball never leaves their side.
    if (c.rolls) rollOn(bodies[h]!, c);
    if (c.dive > 0) bodies[h]!.delay = recoverDelay(stroke, c);
    if (flight.end === End.Net || flight.end === End.OwnFloor) {
      // Until it touches the tape they go for it as for any other.
      if (clipped) {
        for (const i of [other * 2, other * 2 + 1]) bodies[i]!.delay = readDelay(ctx, i, bodies[i]!, h, awaited(ctx, c, bodies[i]!, stroke.read));
        this.expect(other);
      }
      this.finish(other, 'net');
      return;
    }
    if (flight.end === End.OwnMesh) {
      this.finish(other, 'ownMesh');
      return;
    }

    // 4. The hitting pair recovers.
    rng.reseed(hash(this.seed, this.strokes, 4));
    bodies[h]!.delay = recoverDelay(stroke, c);
    this.recoverTo(sent, c, team, dir, time);

    // 5. The other pair reads the ball and decides whose it is.
    this.receive(other, sent, c, thrown);

    // 6. By now it is known how much time there is.
    if (ctx.rules >= Rules.Wish) this.settleIn(team);
  }

  /**
   * Player `i` changes their mind: from `at` seconds after the last hit they go to (x, y). Only for a player whose
   * pair does not have the ball. Whoever plays it sees that, so ways to take it that have gone by are gone.
   */
  turn(i: number, at: number, x: number, y: number): void {
    const b = this.bodies[i]!;
    this.settle(i, at);
    const { x: ox, y: oy } = b;
    advance(b, this.ctx.seats[i]!.legs, at);
    this.run[i] = this.run[i]! + Math.hypot(b.x - ox, b.y - oy);
    b.since = at;
    b.tx = x;
    b.ty = y;
    for (const c of this.contacts) if (c.t < at) c.ok = false;
  }

  /**
   * Somebody steers player `i`: from `at` seconds after the last hit they run to (x, y). It may be asked many times for one ball, so unlike
   * after a `turn` they only keep the speed they already had in that direction. When the ball comes to them, it decides what they can
   * still do with it: from where they are now, and with the time they have already spent there. When nothing is left their partner tries.
   * `pace` is the share of their speed that they use.
   */
  steer(i: number, at: number, x: number, y: number, pace = 1): void {
    const b = this.bodies[i]!;
    this.settle(i, at);
    this.trail.push({ ...b });
    const { x: ox, y: oy } = b;
    advance(b, this.ctx.seats[i]!.legs, at);
    this.run[i] = this.run[i]! + Math.hypot(b.x - ox, b.y - oy);
    b.since = at;
    b.steered = true;
    b.pace = pace;
    b.tx = x;
    b.ty = y;
    if (teamOf(i) !== teamOf(this.hitter)) {
      for (const c of this.contacts) if (c.t < at) c.ok = false;
    } else if (i === this.hitter && this.chances(i, this.contacts) === 0) this.rescue(at);
  }

  /**
   * One of a pair calls out, `at` seconds after the last hit, and until the end of the point that goes before what they would do by themselves:
   * the line they go to after their own balls, or that they have changed sides. While their own ball is in the air they both go there at once.
   * While a ball comes to them, whoever plays it does that first, and the other one makes room as always. Returns who goes somewhere else now.
   */
  call(team: Team, at: number, what: Shout): number[] {
    const { ctx } = this;
    const c = this.called[team];
    if (ctx.rules >= Rules.Wish) return this.want(team, at, what);
    if (what === 'swap') c.crossed = !c.crossed;
    else c.line = what === 'up' ? NET : BACK;
    if (this.contacts[Kind.Serve]!.ok) return [];
    if (this.over) {
      // Whoever hit last still thinks that there is more to come.
      if (c.line !== null && teamOf(this.hitter) === team) this.line = c.line;
      return [];
    }
    const a = team * 2;
    if (teamOf(this.hitter) === team) {
      const mate = partnerOf(this.hitter);
      const o = this.contacts.reduce((best, k) => (k.ok && (!best.ok || k.comfort > best.comfort) ? k : best));
      if (!o.ok) return [];
      this.cover(mate, o);
      this.turn(mate, at, cover.x, cover.y);
      return [mate];
    }
    if (c.line !== null) this.line = c.line;
    // Whoever is about to wait at the net for a ball from outside the court is up already, and has a better place there.
    if (c.line !== BACK && this.guarded) return [];
    for (const i of [a, a + 1]) this.turn(i, at, spotX(ctx, i, this.line, this.landX, c.crossed), -facing(team) * lineDepth(ctx, i, this.line, this.landX, c.crossed));
    return [a, a + 1];
  }

  /**
   * `call` since `Rules.Wish`: it says what they want, and not that everything else has to wait for it. They go there at a jog, as far as they get
   * before the others hit, and on after their next ball. Nobody goes up when everybody can see a smash coming, whoever doesn't have the ball stays
   * with the one who does, and they change sides when there is time for it.
   */
  private want(team: Team, at: number, what: Shout): number[] {
    const { ctx, hitter } = this;
    const c = this.called[team];
    if (what === 'swap') c.waits = !c.waits;
    else c.line = what === 'up' ? NET : BACK;
    if (this.contacts[Kind.Serve]!.ok) return [];
    const own = teamOf(hitter) === team;
    if (this.over) {
      this.change(c);
      if (own) this.line = heldLine(c.line, this.usual, this.exposed);
      return [];
    }
    if (own) {
      const mate = partnerOf(hitter);
      const o = this.bestOf();
      if (!o.ok) return [];
      this.changeFor(o);
      this.cover(mate, o, at);
      const goes = this.go(mate, at, cover.x, cover.y) ? [mate] : [];
      this.makeRoom(goes, at);
      return goes;
    }
    this.line = heldLine(c.line, this.usual, this.exposed);
    const a = team * 2;
    if (this.line !== BACK && this.guarded) return [];
    if (c.waits && this.timeToChange(team, at)) this.change(c);
    const go = [a, a + 1].filter((i) => {
      [this.aim[2 * i], this.aim[2 * i + 1]] = [spotX(ctx, i, this.line, this.landX, c.crossed), -facing(team) * lineDepth(ctx, i, this.line, this.landX, c.crossed)];
      this.stands[i] = this.line;
      return this.go(i, at, this.aim[2 * i]!, this.aim[2 * i + 1]!);
    });
    this.makeRoom(go, at);
    this.goOn([a, a + 1], at);
    return go;
  }

  /** From `at` seconds after the last hit player `i` goes to (x, y), unless that is where they are going already. */
  private go(i: number, at: number, x: number, y: number): boolean {
    const b = this.bodyOf(i, at);
    // Unless they were about to run in for a smash: that is off now.
    const waits = this.ctx.rules >= Rules.Home && (this.later[i] !== null || this.onward[i]!.length > 0);
    if (!waits && Math.hypot(b.tx - x, b.ty - y) < SAME_PLACE && !inHaste(b, this.ctx.seats[i]!.legs, at)) return false;
    this.turn(i, at, x, y);
    this.unhurried(i);
    return true;
  }

  /** The first moment that the ball in the air can be hit. */
  private firstOf(): number {
    return this.contacts.reduce((t, k) => (k.ok ? Math.min(t, k.t) : t), Infinity);
  }

  private bestOf(): Contact {
    return bestIn(this.contacts);
  }

  private change(c: Called): void {
    if (!c.waits) return;
    c.waits = false;
    // Whatever they had done for each other until now, this is what they want.
    c.covers = -1;
    c.crossed = !c.crossed;
    this.changing = true;
    this.mixed = true;
  }

  /**
   * Whoever takes the ball from `o` leaves their own side open, so their partner goes there: from now on each of them has the side of the other. When they were covering for each other already,
   * they are back on their own sides now. That is for a ball at least `from` metres on the side of the partner. See `COVER`.
   */
  private coverFor(o: Contact, from: number): void {
    const { ctx, hitter } = this;
    const c = this.called[teamOf(hitter)];
    const mate = partnerOf(hitter);
    if (-Math.sign(homeOf(ctx, hitter, c.crossed)) * o.x < from || (ctx.seats[mate]!.manner?.still && mate !== this.steerable)) return;
    const b = this.bodies[mate]!;
    if (timeToReach(b, ctx.seats[mate]!.legs, 0, b.y) > o.t + COVER.time) return;
    c.crossed = !c.crossed;
    c.covers = c.covers < 0 ? this.strokes : -1;
    this.mixed = true;
  }

  /** What a ball is worth to player `i`, who would take it in one of these ways, when it comes on the side of their partner: see `COVER`. */
  private onTheirSide(i: number, list: readonly Contact[]): number {
    const { x } = bestIn(list);
    const over = -Math.sign(homeOf(this.ctx, i, this.called[teamOf(i)].crossed)) * x - COVER.from;
    return 1 - COVER.less * Math.max(0, Math.min(COVER.most, over));
  }

  /** How much more or less than anybody player `i` wants a ball that their partner can take as well: some take everything in the middle, and some don't run for what isn't theirs. */
  private fancies(i: number, list: readonly Contact[]): number {
    const { manner } = this.ctx.seats[i]!;
    if (!manner || i === this.steerable) return 1;
    const b = this.bodies[i]!;
    const o = bestIn(list);
    const far = manner.rooted ? manner.rooted * inFull((Math.hypot(o.x - b.x, o.y - b.y) - LAZY.from) / (LAZY.to - LAZY.from)) : 0;
    return (1 + manner.claims * middleness(list)) * (1 - LAZY.less * far);
  }

  /** Who of this pair runs across to smash the lob that is in the air over their partner, or -1: see `HUNTS`. Whoever is being steered goes where they are sent. */
  private hunterIn(team: Team): number {
    const i = hunterOf(this.ctx, team);
    if (i < 0 || (i === this.steerable && this.bodies[i]!.steered)) return -1;
    const o = (i % 2 ? optionsB : optionsA)[Kind.Overhead]!;
    return goesFor(this.ctx, i, o, this.called[team].crossed, (hash(this.seed, this.strokes, 50 + i) >>> 0) / 2 ** 32) ? i : -1;
  }

  /** A ball that takes one of them across is the best moment of all to change sides. */
  private changeFor(o: Contact): void {
    const { hitter } = this;
    const c = this.called[teamOf(hitter)];
    if (c.waits && o.x * homeOf(this.ctx, hitter, c.crossed) < 0 && Math.abs(o.x) > IN_THE_WAY) this.change(c);
  }

  /** Whether both of a pair can be on the other side before the ball that is in the air is played, when they set off `at` seconds after it was hit. */
  private timeToChange(team: Team, at: number): boolean {
    const { ctx } = this;
    const { t } = this.bestOf();
    const past = ctx.rules >= Rules.Stride ? PAST.since : PAST.before;
    const mostly = (from: number, to: number): number => from + past * (to - from);
    return [team * 2, team * 2 + 1].every((i) => {
      const { legs } = ctx.seats[i]!;
      copyBody(trial, this.bodyOf(i, at));
      advance(trial, legs, at);
      trial.tx = mostly(trial.x, spotX(ctx, i, this.line, this.landX, !this.called[team].crossed));
      trial.ty = mostly(trial.y, -facing(team) * lineDepth(ctx, i, this.line, this.landX, !this.called[team].crossed));
      trial.keeps = ctx.rules >= Rules.Stride;
      return calmly(trial, legs, t + LATE - at - trial.delay, SWITCH);
    });
  }

  /**
   * Whether a pair that has changed sides to cover for each other can go back: both all the way to their own places, at an easy run, by the first moment that the others can hit the ball.
   * Until then the places that they have are as good.
   */
  private timeToGoBack(team: Team): boolean {
    const { ctx } = this;
    return [team * 2, team * 2 + 1].every((i) => {
      copyBody(trial, this.bodies[i]!);
      trial.tx = spotX(ctx, i, this.line, this.landX, !this.called[team].crossed);
      trial.ty = -facing(team) * lineDepth(ctx, i, this.line, this.landX, !this.called[team].crossed);
      trial.keeps = true;
      return calmly(trial, ctx.seats[i]!.legs, this.firstOf() + LATE - trial.since - trial.delay, SWITCH);
    });
  }

  /** The pair that has just hit goes to its places, or as far as there is time for. */
  private settleIn(team: Team): void {
    const { ctx } = this;
    const c = this.called[team];
    const a = team * 2;
    let by = 0;
    this.changing = false;
    if (c.waits && !this.over && !this.later[a] && this.timeToChange(team, 0)) {
      this.change(c);
      for (const i of [a, a + 1]) this.bodies[i]!.tx = spotX(ctx, i, this.line, this.landX, c.crossed);
    } else if (c.covers >= 0 && this.strokes > c.covers + 1 && !this.over && [a, a + 1].every((i) => !this.later[i] && this.stands[i] !== null) && (ctx.rules >= Rules.Settled ? this.timeToGoBack(team) : this.timeToChange(team, 0))) {
      // There is time to go back to their own sides, nobody has been told to go anywhere else, and it is not right after the stroke for which they changed.
      c.covers = -1;
      c.crossed = !c.crossed;
      this.changing = true;
      for (const i of [a, a + 1]) this.bodies[i]!.tx = spotX(ctx, i, this.line, this.landX, c.crossed);
      if (ctx.rules >= Rules.Settled) by = this.firstOf() + LATE;
    }
    if (ctx.rules >= Rules.Tapped) this.closeIn(team);
    for (const i of [a, a + 1]) {
      const b = this.bodies[i]!;
      [this.aim[2 * i], this.aim[2 * i + 1]] = [b.tx, b.ty];
      this.unhurried(i, by);
    }
    this.makeRoom([a, a + 1], 0);
    if (ctx.rules >= Rules.Opened) this.goUp(team);
    this.goOn([a, a + 1]);
  }

  /** What those in `who`, of the pair that has just hit, do each time that the others let the ball go by instead of hitting it, from `since` seconds after the last hit on: see `ONWARD`. */
  private goOn(who: readonly number[], since = 0): void {
    const { ctx, bodies, contacts, later, landX } = this;
    for (const i of who) this.onward[i]!.length = 0;
    const team = teamOf(who[0]!);
    // Partners who are going around each other do that first.
    if (ctx.rules < Rules.Onward || this.over || this.changing || contacts[Kind.Outside]!.ok || bodies[team * 2]!.bow || bodies[team * 2 + 1]!.bow) return;
    const smash = this.smashFor()?.t ?? 0;
    const dir = facing(team);
    const { crossed } = this.called[team];
    const how = hasCalled(this.called[team]) ? JOG : undefined;
    const chances = contacts.flatMap((c) => (c.ok ? [c.t] : [])).sort((p, q) => p - q);
    for (const i of who) {
      const ran = later[i];
      // Whoever goes up or back because of what the ball does, knows where to be already.
      if (ran && !this.dashes(team)) continue;
      const { alert, legs } = ctx.seats[i]!;
      const stands = this.stands[i] ?? null;
      // Whoever has stayed back for the smash comes up as well: a ball that the others let drop is one to take the net behind.
      const line = ran ? NET : stands;
      if (line === null) continue;
      for (const t of chances) {
        const left = contacts.filter((c) => c.ok && c.t > t);
        if (!left.length || (ran && t < smash)) continue;
        const o = bestIn(left);
        const next = Math.min(...left.map((c) => c.t));
        const at = Math.max(t + ONWARD.sees + ONWARD.slower * (1 - alert), bodies[i]!.since + bodies[i]!.delay);
        // There is another chance before this makes any difference.
        if (at < since || at > next - ONWARD.soon) continue;
        const b = this.bodyOf(i, at);
        const then = setOff(b, legs, at, newBody());
        [then.tx, then.ty] = [spotX(ctx, i, line, o.x, crossed), -dir * lineDepth(ctx, i, line, o.x, crossed)];
        if (stands === line) {
          // As far from it as they were going to be.
          then.tx = Math.max(-4.2, Math.min(4.2, then.tx + this.aim[2 * i]! - spotX(ctx, i, line, landX, crossed)));
          then.ty += this.aim[2 * i + 1]! + dir * lineDepth(ctx, i, line, landX, crossed);
        }
        if (Math.hypot(then.tx - b.tx, then.ty - b.ty) < ONWARD.same) continue;
        then.keeps = true;
        if (!calmly(then, legs, next - EARLY - at, how)) jog(then, legs, o.t + FOOTWORK.brakes - at, how ?? sprint(legs));
        this.onward[i]!.push(then);
      }
    }
  }

  /** The pair at the net has just hit a ball that the others can only just get back: they step in for what comes. See `CLOSES`. */
  private closeIn(team: Team): void {
    const { bodies } = this;
    this.closer = 0;
    if (this.over || (this.line !== NET && this.front < 0)) return;
    const o = this.bestOf();
    this.closer = CLOSES.step * inFull((scrambled(o) - CLOSES.from) / (CLOSES.to - CLOSES.from));
    if (!this.closer) return;
    for (const i of [team * 2, team * 2 + 1]) {
      const b = bodies[i]!;
      if (this.stands[i] !== NET) continue;
      b.ty = Math.sign(b.ty) * this.nearer(i, Math.abs(b.ty));
      const then = this.later[i];
      // What they do after that starts from here as well. Before `Rules.Tape` they were suddenly back where they would have been without stepping in.
      if (then && this.ctx.rules >= Rules.Tape) bodyAt(b, this.ctx.seats[i]!.legs, then.since, then);
    }
  }
  /** How far from the net somebody stands who would be at `depth` and steps in. */
  private nearer(i: number, depth: number): number {
    return Math.min(depth, Math.max(CLOSES.least, depth - this.closer * this.ctx.seats[i]!.legs.leap * (i === this.front ? STAYS.step : 1)));
  }

  /** The pair that has just hit stays back, unless the others let the ball bounce and have to play it from behind: from that bounce on they go up. See `OPENED`. */
  private goUp(team: Team): void {
    const { bodies, contacts, ctx } = this;
    const { line, crossed } = this.called[team];
    const on = [team * 2, team * 2 + 1];
    if (this.over || this.line === NET || line !== null || on.some((i) => this.later[i])) return;
    const o = contacts.reduce<Contact | null>((best, c) => (c.ok && FROM_BEHIND.has(c.kind) && (!best || c.comfort > best.comfort) ? c : best), null);
    const at = flight.bounceT;
    if (!o || Math.abs(o.y) < OPENED.from || o.t - at < OPENED.time) return;
    const go = on.map((i) => {
      const b = bodies[i]!;
      const then = setOff(b, ctx.seats[i]!.legs, Math.max(b.since + b.delay, at), newBody());
      then.tx = spotX(ctx, i, NET, this.landX, crossed);
      then.ty = -facing(team) * lineDepth(ctx, i, NET, this.landX, crossed);
      then.keeps = true;
      return then;
    }) as [Body, Body];
    // Partners who are still changing sides do that first, and don't run into each other.
    if ((go[0].x - go[1].x) * (go[0].tx - go[1].tx) <= 0) return;
    on.forEach((i, k) => {
      const { legs } = ctx.seats[i]!;
      const then = go[k]!;
      if (!calmly(then, legs, o.t - EARLY - then.since)) jog(then, legs, o.t + FOOTWORK.brakes - then.since, sprint(legs));
      this.later[i] = then;
    });
  }

  /** Partners who change sides go around each other: one in front, one behind. Only those in `who`, who set off `at` seconds after the last hit, can still do that. */
  private makeRoom(who: readonly number[], at: number): void {
    if (!this.mixed || !who.length) return;
    const team = teamOf(who[0]!);
    const a = team * 2;
    if ( this.over || this.later[a] || this.later[a + 1]) return;
    const { ctx, bodies, hitter } = this;
    const legs = [ctx.seats[a]!.legs, ctx.seats[a + 1]!.legs] as const;
    const o = this.bestOf();
    for (const k of [0, 1] as const) {
      copyBody(pass[k], bodies[a + k]!);
      if (who.includes(a + k)) pass[k].bow = 0;
      // Whoever has the ball runs to it.
      if (a + k === hitter) Object.assign(pass[k], { tx: o.x, ty: o.y, over: 0 });
    }
    let side = 0;
    for (let t = at; t < o.t + LATE; t += 0.04) {
      for (const k of [0, 1] as const) bodyAt(pass[k], legs[k], t, spots[k]);
      const now = Math.sign(spots[0].x - spots[1].x);
      side ||= now;
      if (now === side || !side) continue;
      const depth = spots.map((s) => Math.abs(s.y)) as [number, number];
      const share = pass.map((b, k) => (b.over && who.includes(a + k) ? swingOut((t - b.since - b.delay) / b.over) : 0)) as [number, number];
      const apart = Math.abs(depth[0] - depth[1]);
      const sum = share[0] + share[1];
      if (apart >= ROOM || sum < 0.1) return;
      const behind = depth[0] > depth[1] ? 0 : 1;
      const bow = Math.min(AROUND, (ROOM - apart) / sum);
      for (const k of [0, 1] as const) {
        if (!share[k]) continue;
        const way = k === behind ? Math.min(bow, FREE.to - depth[k]) : -Math.min(bow, depth[k] - FREE.from);
        bodies[a + k]!.bow = -facing(team) * way;
      }
      return;
    }
  }

  /** Player `mate` covers for the partner who runs across to smash the lob from `o`, and gets there without running into them: see `LETS_BY`. */
  private letBy(mate: number, o: Contact): void {
    const { ctx, bodies, hitter } = this;
    const b = bodies[mate]!;
    if (b.steered) return;
    const { legs } = ctx.seats[mate]!;
    const [runs, goes] = pass;
    copyBody(runs, bodies[hitter]!);
    Object.assign(runs, { tx: o.x, ty: o.y, over: 0 });
    const way: number[] = [];
    for (let t = 0; t < o.t + LATE; t += 0.05) {
      const at = bodyAt(runs, ctx.seats[hitter]!.legs, Math.min(t, o.t), spot);
      way.push(at.x, at.y);
    }
    copyBody(trial, b);
    const dir = -facing(teamOf(mate));
    let best = -Infinity;
    for (const wait of LETS_BY.waits)
      for (const back of LETS_BY.back)
        for (const around of LETS_BY.around) {
          copyBody(goes, trial);
          goes.delay += wait;
          goes.ty += dir * back;
          if (Math.abs(goes.ty) < FREE.from || Math.abs(goes.ty) > FREE.to) continue;
          if (!calmly(goes, legs, o.t + LATE + LETS_BY.late - goes.since - goes.delay) && around) continue;
          goes.bow = dir * around;
          const costs = LETS_BY.costs * (wait + Math.abs(back) + Math.abs(around));
          let near = ROOM;
          for (let k = 0; k < way.length && near - costs > best; k += 2) {
            const { x, y } = bodyAt(goes, legs, k * 0.025, spot);
            near = Math.abs(y) < FREE.from || Math.abs(y) > FREE.to ? -1 : Math.min(near, Math.hypot(x - way[k]!, y - way[k + 1]!));
          }
          if (near - costs <= best + 1e-9) continue;
          best = near - costs;
          copyBody(b, goes);
        }
  }

  /**
   * Player `i` is on their way to their place, with no more haste than the ball gives them: just in time for the first moment that it can be played.
   * For a pair that has called something that is a jog. When that doesn't get them there, they stop on the way when the ball is played.
   * When they have looked how long it takes, they are there `by` then.
   */
  private unhurried(i: number, by = 0): void {
    const { ctx } = this;
    const b = this.bodies[i]!;
    b.over = 0;
    if (ctx.rules < Rules.Wish || this.later[i] || b.steered || b.out || isOutside(b.tx)) return;
    b.keeps = ctx.rules >= Rules.Stride;
    const { legs } = ctx.seats[i]!;
    const c = this.called[teamOf(i)];
    let first = AFTER;
    let best = AFTER;
    if (!this.over) {
      first = this.firstOf();
      best = this.bestOf().t;
    }
    const until = b.since + b.delay;
    const mine = i === this.hitter && !this.over && ctx.rules >= Rules.Aside;
    // And nobody jogs back in front of a smash.
    const high = this.contacts[Kind.Overhead]!;
    const hurries = ctx.rules >= Rules.Home && c.line === BACK && !c.waits && !this.changing && high.ok && Math.abs(high.y) < dashedAt(ctx.rules, 0) && isLob(SHOT_SPECS[this.incoming]);
    const called = hasCalled(c) || this.changing;
    // Whoever covers for a partner has to be there when the others hit it back, and that leaves time to go around them.
    if (!this.over && c.covers === this.strokes && i !== this.hitter && teamOf(i) === teamOf(this.hitter)) {
      const time = best + LATE - until;
      if (!this.neat(i) || !calmly(b, legs, time, FOOTWORK)) calmly(b, legs, time);
      return;
    }
    if (by > 0 && calmly(b, legs, by - until, SWITCH)) return;
    if (!mine && !hurries && this.neat(i)) {
      const [time, hit] = [first - EARLY - until, best - until];
      if (calmly(b, legs, time, FOOTWORK)) return;
      if (!this.changing && Math.hypot(b.tx - b.x, b.ty - b.y) <= FOOTWORK.way) return jog(b, legs, hit, FOOTWORK);
      if (!called) return calmly(b, legs, time) ? undefined : jog(b, legs, hit + FOOTWORK.brakes, sprint(legs));
    }
    if (mine || hurries || !called) calmly(b, legs, first - EARLY - until);
    else {
      const how = this.changing ? SWITCH : JOG;
      if (!calmly(b, legs, first - EARLY - until, how)) jog(b, legs, best + LATE - until, how);
    }
  }

  /** Whether the feet of player `i` are where they should be while this ball flies, see `FOOTWORK`: always for the best, and now and then for somebody who is halfway there. */
  private neat(i: number): boolean {
    const { nimble } = this.ctx.seats[i]!.legs;
    return nimble > 0 && (hash(this.seed, this.strokes, 20 + i) >>> 0) / 2 ** 32 < nimble;
  }

  /** Where the partner of whoever plays the ball from `o` goes. When they are about to change sides, but the ball is over there, they hold the side that is free. */
  private cover(mate: number, o: Contact, at = 0): void {
    const { ctx } = this;
    const { line, crossed } = this.called[teamOf(mate)];
    const side = Math.sign(homeOf(ctx, mate, true));
    const high = this.staysFor(mate, at);
    const { x, y } = high ?? o;
    coverSpot(ctx, mate, x, y, cover, { line, crossed: crossed && !(x * side > IN_THE_WAY && this.bodies[mate]!.x * side < 0) }, high !== undefined);
    const { manner } = ctx.seats[mate]!;
    if (manner && mate !== this.steerable && line === null) {
      const near = Math.abs(bodyAt(this.bodyOf(mate, at), ctx.seats[mate]!.legs, at, spot).y);
      const own = manner.still ? (near < MID_DEPTH ? NET : BACK) : manner.stays > 0 && near > MID_DEPTH ? BACK : manner.up > 0 && near < MID_DEPTH ? NET : null;
      if (own !== null) cover.y = Math.sign(cover.y) * lineDepth(ctx, mate, own);
      if (manner.still) cover.x = homeOf(ctx, mate, crossed) * (own === NET ? TOGETHER.width : 1);
    }
    if (ctx.rules < Rules.Stride || line !== BACK) return;
    // Who wants to stay back doesn't come forward because the other one has to.
    const depth = Math.min(Math.abs(bodyAt(this.bodyOf(mate, at), ctx.seats[mate]!.legs, at, spot).y), lineDepth(ctx, mate, BACK));
    if (depth > Math.abs(cover.y)) cover.y = Math.sign(cover.y) * depth;
  }

  /** The overhead of their partner for which `mate` stays at the net, if there is one: see `STAYS`. */
  private staysFor(mate: number, at: number): Contact | undefined {
    const { ctx } = this;
    if (ctx.rules < Rules.Stays || !isLob(SHOT_SPECS[this.incoming]) || this.called[teamOf(mate)].line === BACK) return undefined;
    if (Math.abs(bodyAt(this.bodyOf(mate, at), ctx.seats[mate]!.legs, at, spot).y) > MID_DEPTH) return undefined;
    return [Kind.Overhead, Kind.High].map((k) => this.contacts[k]!).filter((c) => c.ok && c.t > at && c.comfort >= STAYS.comfort && Math.abs(c.y) <= (this.line === NET ? STAYS.deep : STAYS.far)).sort((p, q) => q.comfort - p.comfort)[0];
  }

  /** What somebody who is steered can do with the ball that is on its way to their pair, as they run now. Returns the best comfort. */
  chances(i: number, out: Contact[]): number {
    const { seats } = this.ctx;
    const { legs, player } = seats[i]!;
    const { heavy, side } = this.flyAgain();
    const best = findContacts(flight, teamOf(i), this.bodies[i]!, legs, player.leftHanded, 0, side ? 1 : 0, out, this.trail);
    for (const c of out) {
      if (!c.ok) continue;
      c.heavy = heavy;
      c.worn = this.worn[teamOf(i)];
      c.chased = this.chased[i]!;
      gauge(player, c, this.ctx.rules);
    }
    return best;
  }

  /** Puts the ball that is in the air back in `flight`. */
  private flyAgain(): InAir {
    const ball = this.ball!;
    rng.reseed(ball.seed);
    if (ball.side) serveBox.side = ball.side;
    simulate(flight, this.ctx.physics, 1 - teamOf(this.hitter), ball.launch, rng, ball.side ? serveBox : null);
    if (this.ctx.rules >= Rules.Thrown && !ball.side) flight.dare = this.dare();
    flight.alone = ball.alone;
    return ball;
  }

  /** How much somebody has to feel like it to throw themselves at the ball in the air. It hangs on the rally alone, so the same ball always gets the same answer. */
  private dare(): number {
    return (hash(this.seed, this.strokes, 51) >>> 0) / 2 ** 32 / daringIn(this);
  }

  /** The one who had the ball cannot get there any more: their partner tries. */
  private rescue(at: number): void {
    const { hitter, contacts } = this;
    const { side, heavy } = this.ball!;
    const team = teamOf(hitter);
    const mate = partnerOf(hitter);
    const { legs, player } = this.ctx.seats[mate]!;
    const b = { ...this.bodies[mate]! };
    advance(b, legs, at);
    b.since = at;
    // Nobody returns a serve that was not for them.
    if (side !== 0 || findContacts(flight, team, b, legs, player.leftHanded, at + RESCUE, 0, contacts) === 0) {
      this.miss(team);
      return;
    }
    for (const c of contacts) {
      if (!c.ok) continue;
      c.heavy = heavy;
      c.worn = this.worn[teamOf(mate)];
      c.chased = this.chased[mate]!;
      gauge(player, c, this.ctx.rules);
    }
    this.move(mate, b);
    this.hitter = mate;
  }

  /** The one who is steered takes a ball that was their partner's, who makes room from `at` seconds after the last hit: until then they were on their way to it, `from` there. */
  claim(i: number, at: number, from: Spot): void {
    const { contacts } = this;
    const mate = partnerOf(i);
    this.chances(i, contacts);
    this.hitter = i;
    const o = contacts.reduce((best, c) => (c.ok && (!best.ok || c.comfort > best.comfort) ? c : best));
    this.cover(mate, o);
    const { x, y, vx, vy, out = false } = from;
    const b: Body = { x, y, vx, vy, out, delay: 0, tx: cover.x, ty: cover.y, since: at };
    this.move(mate, b);
  }

  private move(i: number, to: Body): void {
    const b = this.bodies[i]!;
    this.run[i] = this.run[i]! + Math.hypot(to.x - b.x, to.y - b.y);
    copyBody(b, to);
  }

  private recoverTo(ch: Choice, c: Contact, team: Team, dir: number, time: number): void {
    const { ctx, bodies, hitter: h } = this;
    const mate = partnerOf(h);
    const oa = bodies[team === 0 ? 2 : 0]!;
    const ob = bodies[team === 0 ? 3 : 1]!;
    const up = (Math.abs(oa.y) + Math.abs(ob.y)) / 2 < 5;
    // What the tape does to it nobody knows yet, they no more than the others.
    const seen = flight.clipT < Infinity ? expected : flight;
    const landX = seen.bounced ? seen.bounceX : ch.tx;
    const landDepth = seen.bounced ? seen.bounceY * dir : ch.ty * dir;
    const { line: called, crossed } = this.called[team];
    const lob = isLob(SHOT_SPECS[ch.shot]);
    const from = Math.max(0, -c.y * dir);
    let usual = lineAfter(ctx, team, meant(ch, c), from, landDepth, time, up);
    if (ctx.rules >= Rules.Earned && usual === NET && up && !lob && ch.shot !== 'serve' && !FROM_HIGH.has(ch.shot) && from > EARNED.near) {
      const z = heightAt(seen, (Math.abs(oa.y) + Math.abs(ob.y)) / 2, dir);
      if (z > EARNED.low) usual = z > EARNED.high || from > EARNED.half ? BACK : MID;
    }
    if (ctx.rules >= Rules.Patient && usual === NET && up && !lob && ch.shot !== 'serve' && !FROM_HIGH.has(ch.shot)) {
      if (c.pressed > PATIENT.pressed && c.kind !== Kind.Outside) usual = BACK;
      else if (from > (ch.shot === 'volley' ? PATIENT.volley : PATIENT.near)) usual = MID;
    }
    if (ctx.rules >= Rules.Holds && usual !== NET && Math.max(from, Math.abs(bodies[mate]!.y)) < HOLDS.near && (lob ? landDepth >= SHORT_LOB : heightAt(seen, (Math.abs(oa.y) + Math.abs(ob.y)) / 2, dir) <= EARNED.high)) usual = NET;
    this.usual = usual;
    this.exposed = ctx.rules >= Rules.Wish && ctx.rules < Rules.Home && lob && landDepth < SHORT_LOB;
    const line = heldLine(called, usual, this.exposed);
    this.line = line;
    this.landX = landX;
    // Whoever has stayed at the net while the other one hit it from behind is where they both want to be.
    this.front = ctx.rules >= Rules.Stays && line !== BACK && FROM_HIGH.has(ch.shot) && Math.abs(bodies[mate]!.y) < MID_DEPTH ? mate : -1;
    for (const i of [h, mate]) {
      const b = bodies[i]!;
      const mind = ctx.seats[i]!.mind;
      const roll = rng.next();
      const wobble = rng.tri();
      this.stands[i] = null;
      this.ground[i] = Infinity;
      if (i === h && ch.px === ch.px && !(line === BACK && lob && landDepth < SHORT_LOB)) {
        // A chosen spot stands, unless the lob is so short that everybody can see the smash coming.
        b.tx = ch.px;
        b.ty = ch.py;
        continue;
      }
      const { sense } = ctx.seats[i]!;
      if (i === mate) b.delay = followDelay(b, ctx.chemistry[team], sense);
      const wx = this.wish[2 * i]!;
      if (i === mate && wx === wx) {
        b.tx = wx;
        b.ty = this.wish[2 * i + 1]!;
        this.wish[2 * i] = NaN;
        continue;
      }
      const lost = Math.max(0, mind.lost - CRAFT.sense.lost * sense);
      // Whoever has heard where to go knows.
      // And who is at the net already sees that, the more so the better they are.
      const there = ctx.rules >= Rules.Holds && line === NET && Math.abs(b.y) < HOLDS.near;
      const sent = called === null && roll < (there ? lost * ctx.seats[i]!.green : lost) ? MID : line;
      const at = i === this.front ? NET : called === null ? this.ownLine(i, sent, lob && landDepth < SHORT_LOB) : line;
      const still = ctx.seats[i]!.manner?.still === true;
      // Alone at the back somebody has to be able to get to both corners.
      const alone = i === mate && c.dive > 0 && !c.rolls ? DOWN : at === BACK && sent !== BACK ? ALONE : 1;
      b.tx = Math.max(-4.2, Math.min(4.2, spotX(ctx, i, at, landX, crossed) * alone + (still ? 0 : wobble * (0.25 + lost * 2 + offOf(sense)))));
      b.ty = -dir * lineDepth(ctx, i, at, landX, crossed);
      this.stands[i] = at;
    }
  }

  /**
   * The line that player `i` goes to when their pair goes to `line`: most people go along, but some are always at the net, some never leave the back, and whoever hardly moves goes nowhere in between. Not behind a lob that is
   * `exposed`: nobody runs into a smash. Whoever is played by hand has that in their own hands.
   */
  private ownLine(i: number, line: Line, exposed = false): Line {
    const { manner } = this.ctx.seats[i]!;
    if (!manner || i === this.steerable) return line;
    const luck = (): number => (hash(this.seed, this.strokes, 40 + i) >>> 0) / 2 ** 32;
    if (manner.still && line === MID) return Math.abs(this.bodies[i]!.y) < MID_DEPTH ? NET : BACK;
    if (line !== BACK && manner.stays > 0 && luck() < manner.stays) return BACK;
    if (line !== NET && !exposed && manner.up > 0 && luck() < manner.up) return NET;
    return line;
  }

  /** The pair that has just hit sees where the others are going to play the ball, and goes along with it: a ball across the court ends up further aside than where it lands. */
  private follow(team: Team, x: number): void {
    const { ctx, bodies } = this;
    const { crossed } = this.called[team];
    const from = this.landX;
    this.landX = Math.max(-HALF_WIDTH, Math.min(HALF_WIDTH, x));
    for (const i of [team * 2, team * 2 + 1]) {
      const line = this.stands[i] ?? null;
      if (line === null) continue;
      const b = bodies[i]!;
      b.tx = Math.max(-4.2, Math.min(4.2, b.tx + spotX(ctx, i, line, this.landX, crossed) - spotX(ctx, i, line, from, crossed)));
      b.ty -= facing(team) * (lineDepth(ctx, i, line, this.landX, crossed) - lineDepth(ctx, i, line, from, crossed));
    }
    for (const i of [team * 2, team * 2 + 1]) if (this.stands[i] !== null) bodies[i]!.tx = this.beside(i, bodies[i]!.tx);
  }

  /** `x`, or closer to the middle for whoever is far from the ball while their partner is still out at the side by the time that the others hit. */
  private beside(i: number, x: number): number {
    const { ctx, landX, called } = this;
    if (ctx.rules < Rules.Together || this.line !== NET || this.over || Math.abs(landX) < CENTRAL) return x;
    const side = Math.sign(homeOf(ctx, i, called[teamOf(i)].crossed));
    if (side * landX > 0) return x;
    const mate = partnerOf(i);
    const { t } = this.bestOf();
    bodyAt(this.bodyOf(mate, t), ctx.seats[mate]!.legs, t, spot);
    return side * Math.min(side * x, Math.max(0, side * spot.x + TOGETHER.loose));
  }

  /** Where a sensible player of the pair that has just hit goes, without the little that people are off that place. */
  spotOf(i: number): [number, number] {
    const { ctx, landX } = this;
    const { crossed } = this.called[teamOf(i)];
    const line = i === this.front ? NET : this.line;
    const depth = Math.min(lineDepth(ctx, i, line, landX, crossed), this.ground[i]!);
    return [this.beside(i, spotX(ctx, i, line, landX, crossed)), -facing(teamOf(i)) * (line === NET && this.closer ? this.nearer(i, depth) : depth)];
  }

  /** The receiving pair remembers which side this ball went to. Sharp eyes need about four balls. */
  private notice(team: Team, tx: number): void {
    const { seats } = this.ctx;
    const eye = (seats[team * 2]!.player.attributes.anticipation + seats[team * 2 + 1]!.player.attributes.anticipation) / 2;
    const rate = 0.1 + 0.0014 * eye;
    const side = sideOf(1 - team, tx);
    for (let k = 0; k < 3; k++) {
      const at = 3 * this.hitter + k;
      this.aims[at] = this.aims[at]! + ((k === side ? 1 : 0) - this.aims[at]!) * rate;
    }
  }

  /** Whether somebody sets off when they like, instead of waiting to see what the ball does: see `DOUBTS`. */
  private free(i: number): boolean {
    return i === this.steerable && this.ctx.physics.lured;
  }

  /** The fence or the tape is about to throw this ball off, and nobody knows that yet: whoever would have had it sets off for where it should have come. */
  private expect(team: Team): void {
    let much = 0;
    let who = -1;
    let place: [number, number] = [0, 0];
    for (const i of [team * 2, team * 2 + 1]) {
      const { legs, player } = this.ctx.seats[i]!;
      const body = this.bodies[i]!;
      const comfort = findContacts(expected, team, body, legs, player.leftHanded, 0, 0, optionsC, null, this.free(i));
      if (comfort <= much) continue;
      // Whoever lets it go to the fence waits for it there.
      const after = optionsC.some((o) => o.ok && o.t > expected.wireT);
      const o = optionsC.reduce((best, k) => (k.ok && (!after || k.t > expected.wireT) && (!best.ok || k.comfort > best.comfort || (after && best.t <= expected.wireT)) ? k : best));
      if (isOutside(o.x)) continue;
      much = comfort;
      who = i;
      place = placeFor(body, legs, o);
    }
    if (who < 0) return;
    const b = this.bodies[who]!;
    [b.tx, b.ty] = place;
    b.over = 0;
    if (this.ctx.rules >= Rules.Follow) b.pace = 1;
  }

  private receive(team: Team, ch: Choice, c: Contact, strays: boolean): void {
    const { ctx, bodies } = this;
    const { seats } = ctx;
    const a = team * 2;
    const b = a + 1;
    const serve = ch.shot === 'serve';
    readiness(this.aims, this.hitter, bodies[a]!, bodies[b]!, ready, seats[this.hitter]!.flair?.habits);
    const surprise = serve ? 1 : ready[sideOf(1 - team, ch.tx)]!;
    this.surprise = surprise;
    this.between = 0;
    const lob = isLob(SHOT_SPECS[ch.shot]);
    /** Who is still on the way to the gate, and how long it takes them to see that they are not needed out there. */
    let [leaves, reads] = [-1, 0];
    for (const i of [a, b]) {
      const body = bodies[i]!;
      body.delay = readDelay(ctx, i, body, this.hitter, awaited(ctx, c, body, stroke.read), surprise) * waitFor(ctx, i, lob);
      body.on = ctx.rules >= Rules.Home && !serve && Math.abs(body.ty) < FLIES.near;
      body.flows = body.on && ctx.rules >= Rules.Tape;
      if (ctx.rules >= Rules.Brake) brake(body);
      if (leavesNow(ctx.rules, body)) {
        reads = body.delay;
        leaves = i;
        body.delay = 0;
        body.on = true;
      } else if (runsOn(ctx.rules, body)) body.on = true;
      if (ctx.rules >= Rules.Follow && flight.smashed && !body.steered && awaits(true, body)) {
        body.tx = followTo(launch.x, Math.abs(launch.y), launch.vx, Math.abs(launch.vy));
        body.ty = Math.sign(body.ty) * FOLLOWS.y;
        body.pace = FOLLOWS.pace;
        body.on = false;
      }
    }
    if (!serve) this.notice(team, ch.tx);

    if (flight.end === End.Out) {
      // Heading for the glass without a bounce. Good readers let it go.
      const eye = (seats[a]!.player.attributes.anticipation + seats[b]!.player.attributes.anticipation) / 2;
      if (rng.next() < 0.42 + 0.0055 * eye) {
        this.finish(team, 'out');
        return;
      }
    }

    const from = serve ? 1 : 0;
    const receiver = serve ? this.receiver : -1;
    if (strays && !serve) this.expect(team);
    if (ctx.rules >= Rules.Blocks && flight.smashed) {
      flight.alone = ![a, b].some((i) => this.upFor(i));
      if (this.ball) this.ball.alone = flight.alone;
    }
    let ua = 0;
    let ub = 0;
    if (receiver !== b) ua = findContacts(flight, team, bodies[a]!, seats[a]!.legs, seats[a]!.player.leftHanded, 0, from, optionsA, null, this.free(a));
    if (receiver !== a) ub = findContacts(flight, team, bodies[b]!, seats[b]!.legs, seats[b]!.player.leftHanded, 0, from, optionsB, null, this.free(b));
    if (ua === 0 && ub === 0) {
      this.miss(team);
      return;
    }

    // Somebody who is steered may set off at once for a ball that flies back over the net. That is no reason to take it from a partner who is nearer.
    const me = this.steerable;
    if (flight.backT < Infinity && ua > 0 && ub > 0 && (me === a || me === b) && seats[me]!.legs.wonder >= 0) {
      const s = seats[me]!;
      const fair = Math.max(1e-6, findContacts(flight, team, bodies[me]!, s.legs, s.player.leftHanded, 0, from, optionsC));
      if (me === a) ua = fair;
      else ub = fair;
    }

    // "Leave it, mine!" The stronger player takes every ball that comes comfortably, and because
    // that was agreed beforehand there is less doubt.
    const guard = ctx.guard[team];
    if (receiver < 0 && guard >= 0) {
      if (guard === a) ua *= ua > MINE ? 1.25 : 1;
      else ub *= ub > MINE ? 1.25 : 1;
    }
    // Whoever calls every ball gets the ones in the middle, and nobody has to wonder.
    const voices = [a, b].map((i) => seats[i]!.flair?.voice ?? 0) as [number, number];
    let sameHabit = false;
    if (receiver < 0 && ua > 0 && ub > 0) {
      const middle = middleness(ua >= ub ? optionsA : optionsB);
      ua *= 1 + 0.09 * seats[a]!.claim * middle;
      ub *= 1 + 0.09 * seats[b]!.claim * middle;
      sameHabit = middle > 0.3 && seats[a]!.claim === seats[b]!.claim;
      ua *= 1 + CALLED * voices[0] * middle;
      ub *= 1 + CALLED * voices[1] * middle;
    }
    if (receiver < 0 && ua > 0 && ub > 0) {
      ua *= this.fancies(a, optionsA);
      ub *= this.fancies(b, optionsB);
    }
    const hunter = receiver < 0 && guard < 0 && lob ? this.hunterIn(team) : -1;
    // A ball in the corner of the partner is theirs, unless somebody has agreed to take them all.
    if (ctx.rules >= Rules.Cover && receiver < 0 && guard < 0 && hunter < 0 && ua > 0 && ub > 0) {
      ua *= this.onTheirSide(a, optionsA);
      ub *= this.onTheirSide(b, optionsB);
    }
    let taker = hunter >= 0 ? hunter : ua >= ub ? a : b;
    // Whoever goes for every lob has told their partner so.
    if (receiver < 0 && hunter < 0 && ua > 0.2 && ub > 0.2) {
      // "Yours or mine?" The closer the call, the longer the doubt. Pairs who know each other talk.
      const gap = (ua - ub) / 0.13;
      this.between = Math.exp(-gap * gap);
      const doubt = doubtOf(gap, ctx.chemistry[team], sameHabit) * (guard >= 0 ? 0.4 : 1) * (1 - Math.max(...voices));
      if (rng.next() < doubt) {
        const hold = (this.doubt = 0.14 + 0.3 * rng.next());
        if (rng.next() < 0.3) taker = taker === a ? b : a;
        const gets = (i: number): boolean =>
          findContacts(flight, team, bodies[i]!, seats[i]!.legs, seats[i]!.player.leftHanded, hold, from, i === a ? optionsA : optionsB, null, this.free(i)) > 0;
        if (!gets(taker)) {
          // It has cost the other one just as much time, but they may be nearer.
          taker = taker === a ? b : a;
          if (ctx.rules < Rules.Shared || !gets(taker)) {
            this.finish((1 - team) as Team, 'confusion');
            return;
          }
        }
      }
    }

    const list = taker === a ? optionsA : optionsB;
    let best = -1;
    let bestScore = 0;
    for (let k = 0; k < KINDS; k++) {
      const o = list[k]!;
      if (o.ok) {
        o.heavy = stroke.heavy;
        o.worn = this.worn[team];
        o.chased = this.chased[taker]!;
        this.contacts[k]!.copy(gauge(seats[taker]!.player, o, ctx.rules));
        if (o.comfort > bestScore) {
          bestScore = o.comfort;
          best = k;
        }
      } else this.contacts[k]!.ok = false;
    }
    this.contacts[Kind.Serve]!.ok = false;
    this.hitter = taker;
    this.belongs = Math.sign(homeOf(ctx, taker, this.called[team].crossed));
    const mate = partnerOf(taker);
    // Whoever runs across for a lob does that for the smash, whatever else they could do with it.
    const o = this.contacts[hunter >= 0 ? Kind.Overhead : best]!;
    // Going along with a smash is over for whoever goes somewhere else now.
    if (ctx.rules >= Rules.Follow) for (const i of [a, b]) if (i !== taker || i === this.steerable) bodies[i]!.pace = 1;
    this.changing = false;
    this.changeFor(o);
    if (ctx.rules >= Rules.Cover && !serve) this.coverFor(o, hunter >= 0 ? HUNTS.swaps : COVER.over);
    this.cover(mate, o);
    bodies[mate]!.tx = cover.x;
    bodies[mate]!.ty = cover.y;
    if (mate === leaves) Object.assign(bodies[mate]!, { delay: reads, on: false, vx: 0, vy: 0 });
    this.unhurried(mate);
    this.makeRoom([mate], 0);
    if (hunter >= 0) this.letBy(mate, o);
    if (ctx.rules >= Rules.Gains && !serve) this.gain((1 - team) as Team, lob);
    if (ctx.rules >= Rules.Together) this.follow((1 - team) as Team, o.x);
    if (best === Kind.Outside && ctx.rules >= Rules.Guard) this.wait((1 - team) as Team, o);
    else if (ctx.rules >= Rules.Force) this.fallBack((1 - team) as Team, o);
    if (ctx.rules >= Rules.Home) this.dash((1 - team) as Team);
    if (ctx.rules >= Rules.Ventures && best === Kind.Leap) this.venture((1 - team) as Team, o);
  }

  /** Whether player `i` is at the net for the smash that is in the air, or can be there by the time that it comes back or leaves the court: see `UP_FOR`. */
  private upFor(i: number): boolean {
    const b = this.bodies[i]!;
    const depth = Math.abs(b.y);
    if (depth < UP_FOR.near) return true;
    if (!awaits(true, b)) return false;
    return timeToReach(b, this.ctx.seats[i]!.legs, b.tx, Math.sign(b.y) * UP_FOR.at) < Math.min(flight.backT, flight.leftT) - UP_FOR.spare;
  }

  /** Their own smash is about to be caught at the net: one of them is on the way out of the court already for the tap out that is coming, and the other one covers the whole court. See `VENTURE`. */
  private venture(team: Team, o: Contact): void {
    const { bodies, ctx } = this;
    if (o.barely) return;
    const side = Math.sign(o.x) || 1;
    const dir = facing(team);
    const at = flight.wallT + VENTURE.sees;
    const on = [team * 2, team * 2 + 1].map((i) => {
      const { legs } = ctx.seats[i]!;
      const b = bodies[i]!;
      const then = setOff(b, legs, Math.max(b.since + b.delay, at), newBody());
      [then.tx, then.ty] = [side * VENTURE.x, -dir * VENTURE.y];
      return { i, then, gate: then.since + timeToReach(then, legs, side * (HALF_WIDTH + 0.01), -dir * 0.5) };
    }) as [Goer, Goer];
    const k = on[0].gate <= on[1].gate ? 0 : 1;
    const { i, gate } = on[k];
    if (gate > o.t + VENTURE.gate) return;
    if (i !== this.steerable && (hash(this.seed, this.strokes, 17) >>> 0) / 2 ** 32 >= ctx.seats[i]!.alert * VENTURE.often) return;
    const { then: stays } = on[1 - k]!;
    [stays.tx, stays.ty] = [side * VENTURE.covers.x, -dir * VENTURE.covers.y];
    for (const { i: who, then } of on) this.later[who] = then;
  }

  /** Whether the others can punish the ball that is on its way to them: a short lob, a smash from close to the net, or a ball that they can hit down there. See `GAINS`. */
  private punished(lob: boolean): boolean {
    const seen = flight.clipT < Infinity ? expected : flight;
    if (lob && seen.bounced && Math.abs(seen.bounceY) < SHORT_LOB) return true;
    return this.contacts.some(({ ok, kind, comfort, y, z }) => {
      const depth = Math.abs(y);
      if (!ok || comfort < GAINS.any) return false;
      if ((kind === Kind.Overhead || kind === Kind.High) && depth <= (comfort < GAINS.comfort ? GAINS.close : GAINS.smash)) return true;
      return !lob && depth <= GAINS.near && z >= GAINS.high;
    });
  }

  /** The others can't do anything with the ball that this pair has just hit, so nobody goes back behind it: see `GAINS`. */
  private gain(team: Team, lob: boolean): void {
    const { bodies, ctx, landX } = this;
    const { line: called, crossed } = this.called[team];
    if (this.line === NET || called !== null || this.punished(lob)) return;
    const on = [team * 2, team * 2 + 1];
    const depth = (i: number): number => Math.abs(bodies[i]!.y);
    // Who are at the back both of them have no ground to give.
    if (on.every((i) => depth(i) >= GAINS.up)) return;
    const up = on.every((i) => depth(i) < (lob ? GAINS.up : HOLDS.near)) || (lob && on.some((i) => depth(i) < HOLDS.near));
    for (const i of on) {
      const stands = this.stands[i] ?? null;
      // Whoever has chosen a spot of their own goes there.
      if (stands === null) continue;
      const b = bodies[i]!;
      const line = up ? this.ownLine(i, NET) : stands;
      b.tx = Math.max(-4.2, Math.min(4.2, b.tx + spotX(ctx, i, line, landX, crossed) - spotX(ctx, i, stands, landX, crossed)));
      this.ground[i] = Math.max(lineDepth(ctx, i, NET, landX, crossed), depth(i));
      b.ty = -facing(team) * Math.min(lineDepth(ctx, i, line, landX, crossed), this.ground[i]!);
      this.stands[i] = line;
    }
    if (up) this.usual = this.line = NET;
  }

  /** The smash that somebody of the pair that waits runs in for, if there is one: see `DASH`. */
  private smashFor(): Contact | undefined {
    const { green } = this.ctx.seats[this.hitter]!;
    const near = dashedAt(this.ctx.rules, green);
    return [Kind.Overhead, Kind.High].map((k) => this.contacts[k]!).find((c) => c.ok && (
      (c.comfort >= (this.ctx.rules >= Rules.Eager && Math.abs(c.y) < SOONER.near ? SOONER.comfort : DASH.comfort) && Math.abs(c.y) <= near) ||
      (this.linesUp(c) && c.comfort >= RUSH.comfort && Math.abs(c.y) <= rushedAt(this.ctx.rules, green))));
  }
  /** Whether this is a smash that everybody sees coming for so long that one of them always runs in for it: see `RUSH`. */
  private linesUp(c: Contact): boolean {
    return this.ctx.rules >= Rules.Rushes && c.t >= RUSH.slow;
  }
  /** Whether one of this pair does that now. */
  private dashes(team: Team): boolean {
    return [team * 2, team * 2 + 1].some((i) => this.later[i] && awaits(true, this.later[i]!));
  }

  /** Their own ball is about to be smashed: one of them runs to the net before it is, and the other one stays back. See `DASH`. */
  private dash(team: Team): void {
    const { bodies, ctx } = this;
    const o = this.smashFor();
    if (!o) return;
    const { line } = this.called[team];
    if (line === BACK) return;
    const dir = facing(team);
    const rushes = this.linesUp(o);
    // One from that far back is nothing to go back for, when somebody is at the net already or on their way.
    if (rushes && Math.abs(o.y) > dashedAt(ctx.rules, ctx.seats[this.hitter]!.green) && [team * 2, team * 2 + 1].some((i) => Math.abs(bodies[i]!.ty) < RUSH.up)) return;
    // Who is at the net already stays there, unless it comes from so close that one of them has to go back for it.
    if (ctx.rules >= Rules.Holds && Math.abs(o.y) > HOLDS.smash && [team * 2, team * 2 + 1].every((i) => Math.max(Math.abs(bodies[i]!.y), Math.abs(bodies[i]!.ty)) < HOLDS.near)) return;
    // And so do two who are on their way there behind a ball that the others can't do anything with.
    const gains = ctx.rules >= Rules.Gains && this.incoming !== 'serve' && !this.punished(isLob(SHOT_SPECS[this.incoming]));
    if (gains && [team * 2, team * 2 + 1].every((i) => Math.abs(bodies[i]!.ty) < HOLDS.near)) return;
    // Off the glass nobody knows where it goes before it has been there.
    const sees = o.walls ? Math.max(DASH.sees, flight.wallT + COMES_UP.sees) : DASH.sees;
    const both = line === NET || (hash(this.seed, this.strokes, 12) >>> 0) / 2 ** 32 < (ctx.rules >= Rules.Rushes ? RUSH.both : DASH.both);
    const on = [team * 2, team * 2 + 1].map((i) => {
      const { legs } = ctx.seats[i]!;
      const b = bodies[i]!;
      const side = Math.sign(homeOf(ctx, i, this.called[team].crossed));
      const [x, y] = [side * DASH.runs.x, -dir * DASH.runs.y];
      const soon = Math.max(b.since + b.delay, sees);
      const long = (at: number): number => timeToReach(setOff(b, legs, at, trial), legs, x, y);
      const lands = o.t + (rushes ? RUSH : ctx.rules >= Rules.Eager ? SOONER : DASH).lands;
      if (rushes) {
        const then = setOff(b, legs, soon, newBody());
        [then.tx, then.ty] = [x, y];
        if (calmly(then, legs, lands - soon)) return { i, then, side, at: soon + then.over! };
      }
      const since = Math.max(soon, lands - long(soon));
      const then = setOff(b, legs, since, newBody());
      then.tx = x;
      then.ty = y;
      return { i, then, side, at: since + long(since) };
    }) as [Dasher, Dasher];
    const across = on[0].side * o.x < on[1].side * o.x ? 0 : 1;
    const first = on[1 - across]!.at < on[across]!.at - DASH.sooner ? 1 - across : across;
    const obvious = ctx.rules >= Rules.Fakes && Math.abs(o.y) < SOONER.short && isLob(SHOT_SPECS[this.incoming]) ? SOONER.obvious : 0;
    const plain = rushes ? RUSH.obvious : obvious;
    const goes = ({ i, then, at }: Dasher): boolean =>
      at <= o.t + DASH.before && then.since <= o.t - DASH.ahead && (ctx.rules < Rules.Prompt || Math.abs(bodyAt(then, ctx.seats[i]!.legs, o.t, spot).y) <= (ctx.rules >= Rules.Eager ? SOONER : DASH).past) && (i === this.steerable || (hash(this.seed, this.strokes, 13 + i) >>> 0) / 2 ** 32 < ctx.seats[i]!.alert + plain * (1 - ctx.seats[i]!.alert));
    const runs = on.map((d, k) => (k === first || both) && goes(d));
    if (!runs.some(Boolean)) return;
    on.forEach(({ i, then, side }, k) => {
      if (!runs[k]) {
        // Whoever stays has the whole back of the court.
        then.tx = side * DASH.stays.x;
        then.ty = -dir * (gains ? Math.min(DASH.stays.y, Math.max(Math.abs(bodies[i]!.y), lineDepth(ctx, i, NET))) : DASH.stays.y);
      } else if (runs.every(Boolean) && ctx.rules >= Rules.Onward) then.tx = spotX(ctx, i, NET, o.x, this.called[team].crossed);
      // A calm run was worked out for the way to the net. Before `Rules.Kept` whoever stayed back was at the glass in the same time, as fast as a car.
      if (then.over && ctx.rules >= Rules.Kept) {
        // And whoever has no time to be calm runs.
        if (ctx.rules >= Rules.Holds) then.over = 0;
        calmly(then, ctx.seats[i]!.legs, o.t + RUSH.lands - then.since);
      }
      this.later[i] = then;
    });
  }

  /**
   * Their own ball has gone out over the side at `side`, and an opponent runs after it. Whoever is nearest to the gate there waits for it at the
   * net, because it may come back low or into the net itself, and their partner covers the rest of the court. The better somebody is, the more
   * often they think of that; whoever doesn't stays where they were and watches.
   */
  private wait(team: Team, o: Contact): void {
    const side = Math.sign(o.x);
    const { bodies, ctx } = this;
    const dir = facing(team);
    // Whoever goes along with the ball to the gate shows where they are going before they run out.
    const shows = ctx.rules >= Rules.Follow && o.off > 0 && Number.isNaN(o.alongX) ? (flight.eager ? EAGER : FOLLOWS).late : 0;
    const on = [team * 2, team * 2 + 1].map((i) => {
      const { legs } = ctx.seats[i]!;
      const b = bodies[i]!;
      return setOff(b, legs, Math.max(b.since + b.delay, o.off - shows + LOOKOUT.sees), newBody());
    }) as [Body, Body];
    const near = on[0].x * side > on[1].x * side ? 0 : 1;
    const seat = ctx.seats[team * 2 + near]!;
    if (seat.index !== this.steerable && (hash(this.seed, this.strokes, 8) >>> 0) / 2 ** 32 >= seat.alert) return;
    on.forEach((b, k) => {
      const { x, y } = k === near ? LOOKOUT.waits : LOOKOUT.covers;
      b.tx = x * side;
      b.ty = -dir * y;
      this.later[team * 2 + k] = b;
    });
  }

  /**
   * Their own ball, mostly a smash, comes up off the glass of the others and all the way back to the net. Whoever stays at their own net then gets it back from
   * a few metres away, with no time for more than a reflex, so they run back as soon as they see it. The better somebody is, the more often
   * they think of that, and not when they have called that they want to be at the net. Whoever reaches for a ball that is already on its way back over the net can only tip it, and then they had
   * better stay.
   */
  private fallBack(team: Team, o: Contact): void {
    const { bodies, ctx } = this;
    const at = flight.wallT + COMES_UP.sees;
    if (o.walls === 0 || o.kind === Kind.Leap || o.kind === Kind.Over || Math.abs(o.y) > COMES_UP.near || o.z < (ctx.rules >= Rules.Braves ? COMES_UP.down : COMES_UP.high) || o.t - at < COMES_UP.time || this.called[team].line === NET || this.line === BACK) return;
    for (const i of [team * 2, team * 2 + 1]) {
      const { alert, legs } = ctx.seats[i]!;
      const b = bodies[i]!;
      if (i !== this.steerable && (hash(this.seed, this.strokes, 9 + i) >>> 0) / 2 ** 32 >= alert) continue;
      const then = setOff(b, legs, Math.max(b.since + b.delay, at), newBody());
      then.tx = spotX(ctx, i, BACK, this.landX, this.called[team].crossed);
      then.ty = -facing(team) * lineDepth(ctx, i, BACK, this.landX, this.called[team].crossed);
      this.later[i] = then;
    }
  }

  /** Nobody gets there. */
  private miss(team: Team): void {
    const hitters = (1 - team) as Team;
    if (flight.end === End.Out) this.finish(team, 'out');
    else if (flight.end === End.LeftCourt) this.finish(hitters, 'leftCourt');
    else if (flight.end === End.CameBack) this.finish(hitters, 'cameBack');
    else this.finish(hitters, 'winner');
  }

  private remember(ch: Choice, c: Contact, seed: number, serveSide: 1 | -1 | 0, weak: Shot | null): void {
    const contact = new Contact();
    contact.copy(c);
    this.history!.push({
      hitter: this.hitter,
      time: this.time,
      choice: { ...ch },
      contact,
      launch: { ...launch },
      seed,
      serveSide,
      bodies: this.bodies.map((b) => ({ ...b })),
      end: flight.end,
      weak,
    });
  }
}
