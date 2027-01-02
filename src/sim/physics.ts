import {
  BACK_FENCE,
  BACK_GLASS,
  HALF_LENGTH,
  HALF_WIDTH,
  NET_POST,
  OUTER_LENGTH,
  OUTER_WIDTH,
  SERVICE_LINE,
  facing,
  netHeight,
  pastFence,
  sideFenceHeight,
  sideGlassHeight,
} from './court.ts';
import type { Rng } from './rng.ts';

export const BALL_RADIUS = 0.033;
const BALL_MASS = 0.0577;
const GRAVITY = 9.81;
/** Moment of inertia of a hollow ball, as a share of m r^2. */
const INERTIA = 0.55;
/** Fraction of the slip that one bounce removes when the ball grips fully. */
const GRIP = INERTIA / (1 + INERTIA);

/** Integration step in seconds, and the time between two samples of a flight. */
export const STEP = 1 / 60;
const MAX_SAMPLES = 340;

/** What the players find on court. Everything here works through the physics. */
export interface Conditions {
  indoor: boolean;
  /** Degrees Celsius. */
  temperature: number;
  /** Metres per second, across and along the court. */
  windX: number;
  windY: number;
  /** 0 is dry glass and turf, 1 is dripping wet. */
  damp: number;
  /** -1 is slow, sandy turf; +1 is fast and worn. */
  turfSpeed: number;
  /** 0 is a new can, 1 is a ball that should have been binned last month. */
  ballWear: number;
}

export const NORMAL_CONDITIONS: Conditions = {
  indoor: true,
  temperature: 19,
  windX: 0,
  windY: 0,
  damp: 0,
  turfSpeed: 0,
  ballWear: 0.25,
};

export interface Physics {
  drag: number;
  lift: number;
  turfBounce: number;
  turfGrip: number;
  glassBounce: number;
  glassGrip: number;
  meshBounce: number;
  /** The wire can hold a ball, see `holdOf`. False for points from before it could, which have to end the way they did. */
  holds: boolean;
  /**
   * A ball that bounced and then goes out over the side fence, or through a gate, is in play until it is on the ground. False for
   * points from before anybody could run after it: there it was dead as soon as it left.
   */
  outside: boolean;
  /** A hard ball leaves its speed in the glass and one with a lot of topspin climbs it, see `CLIMB`. False for points from before that. */
  climbs: boolean;
  /** A ball that climbs the glass stays lower than it did and keeps little of its speed along it, so it comes down close to the court. False for points from before that. */
  close: boolean;
  /** Seconds that somebody waits to see whether the ball really leaves the court before they run out after it, see `DOUBTS`. */
  doubts: number;
  /** Until then they go along with the ball to the glass, and the seconds count from when it gets there. False for points from before that: then they count from the hit. */
  lured: boolean;
  /** A ball that leaves the glass sideways comes further along the court, and a ball that gets to the net from behind drops down it. */
  netCounts: boolean;
  /** How far along the court it comes depends on how hard it goes into the glass, so a por tres comes down before the gate, at it or well past it, see `CLIMB.on`. */
  strewn: boolean;
  /** From where on a ball goes into the wire too hard for it to hold, see `HOLD`. */
  springs: { from: number; to: number };
  /** Whoever has been passed can still play the ball off their own back glass, see `BEHIND`. */
  rescues: boolean;
  /** Off the side a high ball is no bajada, and a drive with hardly any power is a drop shot. See `Contact.aside` and `dropsFrom`. */
  tidy: boolean;
  /** An overhead is hit where an arm gets to it, and only by a jump when there is no other way, see `ARM`. False for points from before that. */
  arm: boolean;
  /** Whoever has the ball close to their own side glass can play it off there, see `besideGlass`. */
  angles: boolean;
  /** A ball that is tapped down right behind the net shoots up past every racket, see `SPRINGS_UP`. False for points from before that. */
  steep: boolean;
  /** Nobody hits a hard ball at the feet between the legs, or one right in front of the glass, see `LEGS`. False for points from before that. */
  chased: boolean;
  /** The wire of the fence sends every ball its own way, see `WIRE`. False for points from before that: then it was a slow mirror, or it held the ball. */
  rattles: boolean;
  /** Somebody waits at the net for a ball from outside, and may take it from right in front of it: see `Rally.later`. False for points from before that. */
  guards: boolean;
  /** The post of the net also stops a ball that goes past it outside the court. False for points from before that: then only one that came in right beside the net met it. */
  posts: boolean;
  /** A hard ball without topspin comes off the glass slower, but it goes the way it was going, see `skimOf`, and a bajada on the backhand is no smash. False for points from before that: then such a ball dropped dead at the glass, or slid along it. */
  skims: boolean;
  /** How long ago a ball was hit decides what can be done with it, see `REFLEX`. False for points from before that: then a racket was always in time when the legs were. */
  human: boolean;
  /** Half a second is time enough for a volley. False for points from before that: then it counted as hardly any time. */
  ready: boolean;
  /** A ball right above the net is on the side of whoever plays it, and nobody stretches out for a ball behind them before they have set off. False for points from before that. */
  settled: boolean;
  /** A ball above the head has to drop from high up for more than a smash, see `DROPS`. False for points from before that: then any ball that came down a little was enough. */
  drops: boolean;
  /** A ball out of the air is taken above the net when there is time for it, see `ABOVE_NET`. False for points from before that: then nobody minded how low it had come. */
  early: boolean;
  /** What the fence throws off can be played from wherever somebody stands when they see it, see `STRAY`. False for points from before that: then only by whoever caught up with it from where it should have come. */
  astray: boolean;
  /** Nobody boasts a hard ball, and at the back they get a racket in front of one before the glass, see `BRACE`. False for points from before that: then a boast was all there was. */
  braced: boolean;
  /** That racket in front of it is a block and never a lob. False for points from before that. */
  blunt: boolean;
  /** A hard smash with topspin keeps its speed off the back glass and flies home or out, see `KICK`. False for points from before that: then it hung in the air for two seconds and came down at the net. */
  homes: boolean;
  /** Whoever is at the back when a kick is hit doesn't get to it outside the court, see `FLIES.deep` in `contact.ts`. False for points from before that. */
  prompt: boolean;
  /** Whoever has run in for a smash goes along with it to its side, see `FOLLOWS` in `contact.ts`. False for points from before that: then they waited until it had been to the glass. */
  follows: boolean;
  /** Everybody sets off for a smash when it is hit, see `EAGER` in `contact.ts`. False for points from before that: then nobody at the back moved before it was off the glass. */
  eager: boolean;
  /** Somebody who is outside the court already when a ball is hit runs for it as soon as they have read it, see `VENTURE` in `formation.ts`. False for points from before that. */
  ventures: boolean;
  /** A ball that hangs outside the court close to the gate is smashed, see `SLAM` in `contact.ts`. False for points from before that. */
  slams: boolean;
  /** Whoever is still outside the court only gets to a ball inside through the gate, also with a last long step. False for points from before that: then that step went straight through the fence. */
  gated: boolean;
  /** A smash that flies home comes down in front of the smasher, see `KICK`. False for points from before that: then it flew on into their own back glass, see `KICK_BEFORE`. */
  lands: boolean;
  /** What the tape of the net does with a ball that touches it, see `TAPE`, and nobody knows that beforehand. False for points from before that: then it was rarer, took most of the pace off, and everybody saw it coming. */
  clips: boolean;
  /** A fast ball that clips it keeps most of its pace and hardly hops up, see `TAPE.fast`. */
  skips: boolean;
  /** From how close above the edge a ball touches the tape, in metres, see `TAPE.to`. */
  tape: number;
  /** The spin that a boast gets from the glass helps whoever smashes it with topspin, see `LENT` in `shots.ts`. False for points from before that: then a kick after a boast was like any other. */
  lends: boolean;
  /** The turf takes a share of the slice off a flat ball, see `WEARS`. False for points from before that: then a ball with a lot of it was down again before anybody who had been passed could turn around. */
  wears: boolean;
  /** A hard flat smash keeps its speed off the back glass, see `RICOCHET`. False for points from before that: then it dropped down in front of the glass, whatever the speed. */
  drives: boolean;
  /** A hard ball without topspin comes off the back glass faster the harder it goes in, see `LIVELY`. False for points from before that: then a harder one came off slower. */
  lively: boolean;
  /** The first pane of the side glass is glass to the top, see `sideGlassHeight`. False for points from before that: then the last metre of it was wire. */
  clear: boolean;
  windX: number;
  windY: number;
}

export function physicsOf(c: Conditions): Physics {
  const air = 1.2 * (293 / (273 + c.temperature));
  const area = Math.PI * BALL_RADIUS * BALL_RADIUS;
  // Cold rubber is dead rubber; so is an old ball.
  const life = 1 + 0.0042 * (c.temperature - 19) - 0.075 * (c.ballWear - 0.25);
  return {
    drag: (0.5 * air * (0.56 - 0.05 * c.ballWear) * area) / BALL_MASS,
    lift: (0.5 * air * area * BALL_RADIUS * 1.05) / BALL_MASS,
    turfBounce: 0.77 * life * (1 + 0.03 * c.turfSpeed - 0.06 * c.damp),
    turfGrip: 0.5 * (1 - 0.22 * c.turfSpeed) * (1 - 0.25 * c.damp),
    glassBounce: 0.8 * life,
    glassGrip: 0.22 * (1 - 0.65 * c.damp),
    meshBounce: 0.5 * life,
    holds: true,
    outside: true,
    climbs: true,
    close: true,
    doubts: DOUBTS.now,
    lured: true,
    netCounts: true,
    strewn: true,
    springs: HOLD.springs,
    rescues: true,
    tidy: true,
    arm: true,
    angles: true,
    steep: true,
    chased: true,
    rattles: true,
    guards: true,
    posts: true,
    skims: true,
    human: true,
    ready: true,
    drops: true,
    early: true,
    astray: true,
    braced: true,
    blunt: true,
    homes: true,
    prompt: true,
    follows: true,
    eager: true,
    ventures: true,
    slams: true,
    gated: true,
    lands: true,
    clips: true,
    skips: true,
    tape: TAPE.to,
    lends: true,
    wears: true,
    drives: true,
    lively: true,
    clear: true,
    settled: true,
    windX: c.indoor ? 0 : c.windX,
    windY: c.indoor ? 0 : c.windY,
  };
}

/**
 * The chance that the wire of the fence holds a ball, so that it drops straight down instead of coming back into the
 * court. It is all in how the ball gets there, and that is up to whoever hit it: the wire takes hold of `spin` (rad/s,
 * as it left the racket: the turf gives every ball some), a ball that goes `into` it too softly rolls off and one that
 * goes in too hard springs off, and one that mostly runs `along` it slides on. Speeds in m/s.
 */
export function holdOf(ph: Physics, spin: number, into: number, along: number): number {
  const straight = into / Math.sqrt(into * into + along * along);
  return (ph.close ? HOLD.most : HOLD.before) * ramp(spin, 100, 320) * ramp(into, 3.5, 8) * (1 - ramp(into, ph.springs.from, ph.springs.to)) * ramp(straight, 0.25, 0.55);
}
/**
 * Even the best ball is not held more often than `most`. It was `before` until `Rules.Press`. One that goes into the wire faster than
 * `springs` from there on comes off it more and more often. That was `sprang` until `Rules.Spring`, and a hard short rulo was the best ball there is.
 */
export const HOLD = { most: 0.55, before: 0.85, springs: { from: 7, to: 10 }, sprang: { from: 11, to: 15 } };
/**
 * Seconds of `Physics.doubts`: how long after the ball has met the glass somebody sees that it goes over the fence. Since `Rules.Rise` a good pair waits at
 * the back when its lob is short, so it is further from the gate, and it knows what may come. `strewn` was that before, `net` in points from
 * before `Rules.Strewn`, and `chase` before `Rules.IntoNet`. From `Rules.Spring` until `Rules.Chase` it was `then`, and `before` that, both from the hit. Whoever is steered makes up their own mind.
 */
export const DOUBTS = { now: 0.28, strewn: 0.55, net: 0.6, chase: 0.5, then: 1, before: 0.5 };
/** How much a ball climbs the glass, from 0 to 1, for the topspin it left the racket with. */
export const climberOf = (top: number): number => ramp(top, CLIMB.from, CLIMB.to);
/** How much slice it left the racket with, from 0 to 1: see `CLIMB.slices`. */
export const slicerOf = (top: number): number => ramp(-top, CLIMB.slices.from, CLIMB.slices.to);
const ramp = (v: number, from: number, to: number): number => (v <= from ? 0 : v >= to ? 1 : (v - from) / (to - from));

export const Ev = {
  Bounce: 0,
  Glass: 1,
  Mesh: 2,
  NetCord: 3,
} as const;
export type EvKind = (typeof Ev)[keyof typeof Ev];

/** Why a ball is dead when nobody touches it any more. */
export const End = {
  /** Still in play when the simulation stopped. Counts as a second bounce. */
  Open: 0,
  Net: 1,
  /** Bounced on the hitter's own side before crossing. */
  OwnFloor: 2,
  /** Touched the hitter's own mesh, or the fence from the outside: from there it has to get in first. */
  OwnMesh: 3,
  /** Hit the opponents' glass or mesh, or left the court, before bouncing. */
  Out: 4,
  SecondBounce: 5,
  /** Bounced in and then left over the side or the back, and nobody brought it back. */
  LeftCourt: 6,
  /** Bounced in and then came all the way back over the net. */
  CameBack: 7,
  Fault: 8,
  Let: 9,
} as const;
export type EndKind = (typeof End)[keyof typeof End];

/** Ends that cost the hitter the point. */
export const losesPoint = (end: EndKind): boolean =>
  end === End.Net || end === End.OwnFloor || end === End.OwnMesh || end === End.Out || end === End.Fault;

export interface Launch {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Spin in rad/s. */
  wx: number;
  wy: number;
  wz: number;
  /** How much of its topspin the ball had already before it was hit, in rad/s: see `LENT` in `shots.ts`. Nothing for nearly every ball. */
  lent?: number;
}

/** A full ball path, sampled at a fixed step. Reused to avoid garbage in rollouts. */
export class Flight {
  n = 0;
  readonly t = new Float64Array(MAX_SAMPLES);
  readonly x = new Float64Array(MAX_SAMPLES);
  readonly y = new Float64Array(MAX_SAMPLES);
  readonly z = new Float64Array(MAX_SAMPLES);
  readonly vx = new Float64Array(MAX_SAMPLES);
  readonly vy = new Float64Array(MAX_SAMPLES);
  readonly vz = new Float64Array(MAX_SAMPLES);
  /** 0 before the bounce, then 1 plus the number of walls touched since. */
  readonly stage = new Uint8Array(MAX_SAMPLES);

  events = 0;
  readonly evKind = new Uint8Array(16);
  readonly evT = new Float64Array(16);
  readonly evX = new Float64Array(16);
  readonly evY = new Float64Array(16);
  readonly evZ = new Float64Array(16);

  /** Spin after each stage change; index with the stage of a sample. */
  readonly wx = new Float64Array(16);
  readonly wy = new Float64Array(16);
  readonly wz = new Float64Array(16);

  end: EndKind = End.Open;
  endT = 0;
  /** First bounce on the opponents' side. */
  bounced = false;
  bounceT = 0;
  bounceX = 0;
  bounceY = 0;
  /** When the ball got to the wire of the fence after its bounce, and the chance that the wire held it. */
  wireT = Infinity;
  hold = 0;
  /** It did, so the ball dropped. */
  held = false;
  /** When it went out of the court over the side or through a gate, after its bounce. */
  leftT = Infinity;
  /** When it went back over the net after its bounce, inside the court. */
  backT = Infinity;
  /** See `Physics.climbs`. */
  climbs = true;
  /** Whether it goes past every racket while it shoots up off the glass, see `SHOOTS_UP`. */
  shoots = true;
  /** Whether people think of the wire before the ball gets there, see `Contact.gamble`. */
  doubted = true;
  /** `Physics.doubts` and `Physics.lured` of the point it was hit in. */
  doubts = DOUBTS.now;
  lured = true;
  /** Whether the net can be hit from behind, see `Physics.netCounts`. */
  netCounts = true;
  /** `Physics.strewn` of the point it was hit in. */
  strewn = true;
  /** `Physics.posts` of the point it was hit in. */
  posts = true;
  /** When it got to its first wall after the bounce, and where across the court. `wallX` is where it bounced when there was none. */
  wallT = Infinity;
  wallX = 0;
  /** And to the second one, when there is one. */
  secondT = Infinity;
  /** `Physics.rescues` of the point it was hit in. */
  rescues = true;
  /** `Physics.tidy` of the point it was hit in. */
  tidy = true;
  /** `Physics.arm` of the point it was hit in. */
  arm = true;
  /** `Physics.skims` of the point it was hit in. */
  skims = true;
  /** `Physics.angles` of the point it was hit in. */
  angles = true;
  /** `Physics.human` of the point it was hit in. */
  human = true;
  /** `Physics.ready` of the point it was hit in. */
  ready = true;
  /** `Physics.drops` of the point it was hit in. */
  drops = true;
  /** `Physics.early` of the point it was hit in. */
  early = true;
  /** `Physics.astray` of the point it was hit in. */
  astray = true;
  /** `Physics.braced` of the point it was hit in. */
  braced = true;
  /** `Physics.blunt` of the point it was hit in. */
  blunt = true;
  /** A smash with topspin that climbs the glass, in a point with `Physics.homes`: see `KICK`. */
  kick = false;
  /** That, or a hard flat one: whoever is at the back when it is hit doesn't run after it all the way to the net, see `FLIES` in `contact.ts`. */
  smashed = false;
  /** `Physics.prompt` of the point it was hit in. */
  prompt = true;
  /** `Physics.follows` of the point it was hit in. */
  follows = true;
  /** A smash, in a point with `Physics.eager`. */
  eager = false;
  /** See `Physics.ventures`. */
  ventures = false;
  /** See `Physics.slams`. */
  slams = false;
  /** A flat smash that went into the back glass so hard that it flies back, see `RICOCHET`. */
  driven = false;
  /** `Physics.gated` of the point it was hit in. */
  gated = true;
  /** `Physics.steep` of the point it was hit in. */
  steep = true;
  /** `Physics.settled` of the point it was hit in. */
  settled = true;
  /** `Physics.chased` of the point it was hit in. */
  chased = true;
  /** `Physics.rattles` of the point it was hit in. */
  rattles = true;
  /** Metres per second that the wire sent it another way than everybody expected, and how hard it went in: more counts as harder for a ball with a lot of spin. */
  stray = 0;
  /** The same along the two sides of the court. */
  strayX = 0;
  strayY = 0;
  into = 0;
  /** When it clipped the tape of the net, in a point with `Physics.clips`: where that was, how it was going until then, and how many metres per second that sent it another way. */
  clipT = Infinity;
  clipX = 0;
  clipZ = 0;
  clipVx = 0;
  clipVy = 0;
  clipVz = 0;
  clip = 0;
  /** And how fast it still went over the net after that: below 0 when it fell back on their own side. */
  clipOn = 0;
  /** In a point with `Physics.skips`: such a ball also takes them by surprise when they have seen where it goes. */
  skips = false;
  /** It was hit from outside the court, in a point with `Physics.guards`. */
  guarded = false;
  /** How much somebody has to feel like it to dive for this ball, 0 to 1. Only the rally knows: whoever looks ahead sees nobody dive. */
  dare = 1;
  /** It is a smash, and nobody of the pair that it goes to can be at the net in time when it comes back or leaves. Only the rally knows, as with `dare`: see `LAST_BLOCK`. */
  alone = false;
  /** It came off the hitter's own back glass, in a point with `Physics.lends`. */
  boasted = false;
}

/** What the glass gives a ball that climbs it, in m/s, when it would give any other ball `plain`. */
export function glassLift(ph: Physics, plain: number, slip: number, climber: number, along = 0): number {
  const { most, lift, slip: from } = climbOf(ph);
  return climber > 0 ? Math.min(most - CLIMB.shared * along, plain + lift * climber * Math.max(0, slip - from)) : plain;
}
/**
 * What is left of the speed `v` along the back glass for a ball that climbs it, once it has bounced: it grips, so the faster it goes the more
 * it loses.
 */
export function glassAlong(ph: Physics, v: number, climber: number): number {
  if (!ph.close || climber === 0) return v;
  const left = v / Math.sqrt(1 + (v / CLIMB.along) ** 2);
  return v + (left - v) * Math.sqrt(climber);
}
/** What grips along the glass does not lift: the share of `CLIMB.shared` that goes off the climb of a ball that gets there with `v` along the glass. */
export const glassShare = (ph: Physics, v: number, climber: number): number => (ph.close ? climber * ramp(Math.abs(v), CLIMB.slides, CLIMB.across) : 0);
/** What a climber gets on top of its speed off the back glass, along the court, for one that goes into it with `into`, `x` metres from the middle, and gets this `share` of it, see `glassShare`. */
export function glassOn(ph: Physics, into: number, share: number, x: number): number {
  if (!ph.netCounts) return 0;
  const { on, usual, harder, furthest, middle, corner } = CLIMB;
  return share * on * (ph.strewn ? ramp(Math.abs(x), middle, corner) * Math.max(0, Math.min(furthest, 1 + harder * (Math.abs(into) - usual))) : 1);
}

/**
 * A kick smash off the back glass, the way it goes on a real court (`Rules.Home`). It is one of two things, and nothing in between for long: hit hard enough it flies on, and otherwise it is an ordinary
 * ball off the glass that comes to whoever stands there. Before that every one of them went up four or five metres and hung in the air for two seconds, until somebody from the back had walked to the net with it.
 * Hard enough is `from` metres per second straight into the glass, and in full `over` more than that. Speeds are in m/s: `back` along the court, `up`, and `along` the glass at the most.
 */
export const KICK = {
  /**
   * Through the middle: back over the net, and down in front of the smasher. That is at `usual` m/s into the glass; every m/s more than that brings it further and higher, `harder`, up to `most` m/s of them. So the one that was hit
   * right at the net comes down halfway their own side and flies over whoever has run in, and the one from halfway up the court comes lower and shorter, so somebody who is there in time can jump for it.
   */
  home: { from: 17, over: 1.6, back: 9, up: 6.8, usual: 19, harder: { back: 0.1, up: 0.05, most: 5 } },
  /** Into the corner, `middle` to `corner` metres from the middle of the court, and going that way (`goes`, m/s along the glass): out over the side, before it gets to the net. At `usual` m/s into the glass it comes down beside the gate; `harder` than that further on, up to `more` m/s, and softer short of it. */
  out: { from: 12.5, over: 3, back: 7.1, up: 7.2, usual: 18.3, harder: { by: 0.7, less: 1.8, more: 0.9 }, middle: 2.6, corner: 3.2, goes: { from: 1, to: 2.5 } },
  /** What is not hit hard enough: no faster and no higher than this. */
  stays: { back: 6.5, up: 4 },
  along: 1.4,
  /**
   * With the spin of a boast on top of its own (`LENT` in `shots.ts`) it grips the glass more: for every `per` rad/s of that it has to go in `easier` m/s less hard to fly home or out, and it goes `up` m/s faster up the glass.
   */
  lent: { per: 110, easier: 1.5, up: 0.5 },
  /** A flat smash does none of this. It is one from this high and this fast (m/s) on, see `Flight.smashed`. */
  flat: { high: 2, fast: 17 },
};
/** What counted before `Rules.Returns`: every one through the middle that was hard enough went as fast as the others, and landed at the foot of the smasher's own back glass or in it. And the best hit one over the side less hard. */
const KICK_BEFORE: typeof KICK = {
  ...KICK,
  home: { from: 18.2, over: 1.8, back: 12, up: 5.6, usual: 0, harder: { back: 0, up: 0, most: 0 } },
  out: { ...KICK.out, usual: 17, harder: { by: 0.8, less: 1.8, more: 1 } },
};
const kickOf = (ph: Physics): typeof KICK => (ph.lands ? KICK : KICK_BEFORE);
/** Speeds of a ball right after the back glass, in m/s: along the glass, away from it and up. */
export interface OffGlass {
  along: number;
  back: number;
  up: number;
}
const mix = (a: number, b: number, by: number): number => a + (b - a) * by;
/** How much a kick goes out over the side rather than home, 0 to 1, when it gets to the glass `x` metres from the middle and goes outwards with `aside`. */
const sideways = (x: number, aside: number): number => ramp(Math.abs(x), KICK.out.middle, KICK.out.corner) * ramp(aside, KICK.out.goes.from, KICK.out.goes.to);
/** How hard enough a kick is that gets to the back glass with `into`, 0 to 1. `room` is for whoever only guesses at that: the metres per second that they can be off either way. `lent` is the spin of a boast on it, see `KICK.lent`. */
export function hardEnough(ph: Physics, into: number, aside: number, x: number, room = 0, lent = 0): number {
  const { home, out } = kickOf(ph);
  const side = sideways(x, aside);
  const from = mix(home.from, out.from, side) - (KICK.lent.easier * lent) / KICK.lent.per;
  return ramp(Math.abs(into), from - room, from + mix(home.over, out.over, side) + room);
}
/** What `KICK` makes of a ball that would come off the glass with `v`, for one that got there going outwards with `aside`, `x` metres from the middle, and that is `hard` enough. */
export function kicked(ph: Physics, climber: number, hard: number, into: number, aside: number, x: number, v: OffGlass, lent = 0): void {
  const { home, out, stays, along } = kickOf(ph);
  const side = sideways(x, aside);
  const more = Math.max(0, Math.min(home.harder.most, Math.abs(into) - home.usual));
  v.back += climber * (mix(Math.min(v.back, stays.back), mix(home.back + home.harder.back * more, out.back + Math.max(-out.harder.less, Math.min(out.harder.more, out.harder.by * (Math.abs(into) - out.usual))), side), hard) - v.back);
  v.up += climber * (mix(Math.min(v.up, stays.up), mix(home.up + home.harder.up * more, out.up, side) + (KICK.lent.up * lent) / KICK.lent.per, hard) - v.up);
  const most = Math.min(Math.abs(aside), along);
  if (Math.abs(v.along) < most) v.along += climber * hard * (Math.sign(aside) * Math.sign(x) * most - v.along);
}

/**
 * A flat smash off the back glass (`Rules.Bullet`; Jesse: "smashes without topspin should go a lot faster ... especially effective when very close to the net. The ball doesn't necessarily go very high but it will go a lot faster").
 * Into the glass with `from` m/s or more, and in full `over` more than that, it flies back: `back` m/s along the court, which is past everybody before they have turned around, and `up`, so that it just goes over the net again. Every m/s
 * above `usual` makes it `harder`, up to `most` of them. It takes a hard hit from close to the net to get there; one that is less hard drops down in front of the glass, as it did.
 */
export const RICOCHET = { from: 22.5, over: 2.5, back: 9.5, up: 6.2, usual: 25, harder: { back: 0.1, up: 0.1, most: 8 } };
/** How much of that there is in a ball that goes into the glass with `into`, 0 to 1. `room` is for whoever only guesses at that. */
export const ricochetOf = (into: number, room = 0): number => ramp(Math.abs(into), RICOCHET.from - room, RICOCHET.from + RICOCHET.over + room);
/** What that makes of a ball that would come off the glass with `v`. One that still climbs when it gets there goes on up. */
export function ricochet(hard: number, into: number, v: OffGlass): void {
  if (hard <= 0) return;
  const more = Math.max(0, Math.min(RICOCHET.harder.most, Math.abs(into) - RICOCHET.usual));
  v.back += hard * (Math.max(v.back, RICOCHET.back + RICOCHET.harder.back * more) - v.back);
  v.up += hard * (Math.max(v.up, RICOCHET.up + RICOCHET.harder.up * more) - v.up);
}

/** Ball state handed to and from `bounce`: velocity and spin. */
const B = new Float64Array(6);
const OFF: OffGlass = { along: 0, back: 0, up: 0 };

/** Bounces the ball in B on a plane with inward normal n. `climber` is for the glass, see `CLIMB`. */
function bounce(nx: number, ny: number, nz: number, e: number, mu: number, climber = 0, ph: Physics | null = null, along = 0): void {
  let vx = B[0]!;
  let vy = B[1]!;
  let vz = B[2]!;
  const wx = B[3]!;
  const wy = B[4]!;
  const wz = B[5]!;
  const vn = vx * nx + vy * ny + vz * nz;
  if (vn >= 0) return;
  // Speed of the contact point along the surface: v_t + w x (-r n).
  const r = BALL_RADIUS;
  const sx = vx - vn * nx - r * (wy * nz - wz * ny);
  const sy = vy - vn * ny - r * (wz * nx - wx * nz);
  const sz = vz - vn * nz - r * (wx * ny - wy * nx);
  const slip = Math.sqrt(sx * sx + sy * sy + sz * sz);
  vx -= (1 + e) * vn * nx;
  vy -= (1 + e) * vn * ny;
  vz -= (1 + e) * vn * nz;
  if (slip > 1e-9) {
    let k = Math.min(GRIP, (mu * (1 + e) * -vn) / slip);
    if (climber > 0 && ph) k = glassLift(ph, k * slip, slip, climber, along) / slip;
    const dx = -k * sx;
    const dy = -k * sy;
    const dz = -k * sz;
    vx += dx;
    vy += dy;
    vz += dz;
    const q = -1 / (INERTIA * r);
    B[3] = wx + q * (ny * dz - nz * dy);
    B[4] = wy + q * (nz * dx - nx * dz);
    B[5] = wz + q * (nx * dy - ny * dx);
  }
  B[0] = vx;
  B[1] = vy;
  B[2] = vz;
}

/**
 * Jesse: "make slice just a tad weaker", because balls that went past somebody were just out of reach for a boast off the back wall. The turf takes `share` off the backspin of a ball that comes in flat, because that one slides over it: falling less
 * than `flat` metres for every metre along the court. From `steep` on it takes nothing, so a bandeja stays as low at the glass as it was. In the air nothing changes, and a volley skids as low and as fast as before, but it gets to the glass with a bit
 * less slice, so the glass doesn't send it down as steeply and it is a little longer in play.
 */
export const WEARS = { share: 0.55, flat: 0.27, steep: 0.38 };
/** What is left in the turf of this much topspin, for a ball that falls `fall` metres for every metre along the court: all of it, unless it is slice. */
export const wornOf = (ph: Physics, top: number, fall: number): number => (ph.wears && top < 0 ? top * (1 - WEARS.share * (1 - ramp(fall, WEARS.flat, WEARS.steep))) : top);
/** Takes that off the ball in B. */
function wear(ph: Physics): void {
  const [vx, vy] = [B[0]!, B[1]!];
  const v = Math.sqrt(vx * vx + vy * vy);
  if (v < 1e-6) return;
  const top = (B[4]! * vx - B[3]! * vy) / v;
  const less = wornOf(ph, top, Math.abs(B[2]!) / v) - top;
  B[3] = B[3]! - (less * vy) / v;
  B[4] = B[4]! + (less * vx) / v;
}

const turfBounceAt = (ph: Physics, vn: number): number => ph.turfBounce * (1 - 0.0125 * Math.min(20, Math.abs(vn)));
/**
 * What the glass does with a hard ball, in m/s. A flat one that hits it faster than `hard` comes off `slows` slower for every m/s on top of that,
 * in the direction it was going (`skimOf`; `fades` is how soon a little topspin ends that), and with a lot of slice, between `slices.from` and `to`
 * rad/s, it gets the share `keeps` of that back: it stays low and skids on. Before `Rules.Skim` it lost `dies` for every m/s, down to `least`, and
 * dropped dead; that still caps what a ball with some topspin loses. One that left the racket with a lot of topspin grips the glass and goes up instead of back: from `spun` on it
 * comes off with only `rest` of what is on top. How much of a climber a ball is grows between `from` and `to` rad/s; `lift` is what it gets for
 * every m/s that it slips faster than `slip`, and `most` the most that the glass can give any ball. Above 1, `pow` makes a little topspin enough
 * not to die, and `bend` makes the last bit of it count most for climbing. So a kick leaves over the side, a flat smash is hard to dig out of
 * the corner, and only a ball with topspin comes back over the net. Along the glass a climber keeps less than `along`, and one that got there
 * faster than `slides` climbs up to `shared` slower for it, in full from `across`. `curl` is the share of its other spin that is
 * left. That is what keeps a por tres close to the court. `on` is the speed along the court that it gets on top of that, for one that goes into the
 * glass with `usual`: with it a por tres often flies past the net. For every m/s that it goes in faster it gets the share `harder` more, up to
 * `furthest`, and for a slower one that much less, down to nothing. So a hard one flies on past the gate, and a soft one comes down short of it.
 * It is only for a ball that meets the glass towards the corner: nothing up to `middle` metres from the middle and all of it from `corner`. Closer
 * to the middle a ball does not leave over the side in time, and with that speed it would come back over the net instead.
 */
export const CLIMB = { hard: 10.6, spun: 5.3, rest: 0.17, dies: 0.9, slows: 0.13, fades: 8, from: 90, to: 200, slip: 5, lift: 1, most: 5.5, least: 2, pow: 4.2, bend: 1.2, along: 1.4, shared: 1.4, slides: 1, across: 3, curl: 0.3, on: 1, usual: 16, harder: 0.25, furthest: 1.5, middle: 3, corner: 3.4, slices: { from: 100, to: 200, keeps: 0.8 } };
/**
 * A hard ball without topspin, since `Rules.Lively`. Jesse, 1 January, with a film of a flat smash that went into the back glass at 75 km/h and came off it at 24: "Why does the second smash slow down so much? It doesn't look realistic because
 * the initial speed is quite high." With `CLIMB.slows` a harder ball came off slower. Now it comes off `gains` faster for every m/s above `CLIMB.hard`, until it goes as fast as a smash that flies home (`RICOCHET.back`): with more than that
 * such a smash would land in the smasher's own back glass. Real glass gives back a bit more still. Only faster it would be easier for the others, because it floats to them. So it stays lower as well: of its speed up the glass it loses the share
 * `low` of every m/s above `hard` on top of what it lost, but not when it flies home. So it is past them sooner, and sooner down again, and wins what it did. A little topspin ends all of this, see `fades`.
 */
export const LIVELY = { gains: 0.2, low: 0.53 };
/** What counted before `Rules.Outside`, when a hard flat ball came off as fast as a good one. */
const CLIMB_BEFORE = { ...CLIMB, hard: 9.7, spun: 7.1, rest: 0.08, dies: -0.08, least: 0, pow: 1, bend: 1 };
const climbOf = (ph: Physics): typeof CLIMB => (ph.outside ? CLIMB : CLIMB_BEFORE);
const plainGlass = (ph: Physics, vn: number): number => ph.glassBounce * (1 - 0.0085 * Math.min(35, vn));
function heldAt(ph: Physics, vn: number, climber: number, slicer: number): number {
  const v = Math.abs(vn);
  const { hard, spun, rest, dies, least, pow, bend } = climbOf(ph);
  const from = hard + (spun - hard) * climber ** bend;
  if (!ph.climbs || v <= from) return plainGlass(ph, v);
  const lost = dies * (1 - climber) ** pow;
  const e = Math.max(least, plainGlass(ph, from) * from + (rest * climber - (ph.skims ? Math.min(CLIMB.slows, lost) : lost)) * (v - from)) / v;
  return ph.skims && slicer > 0 ? e + slicer * CLIMB.slices.keeps * (plainGlass(ph, v) - e) : e;
}
/** The share of its speed into the glass that a ball comes off with. */
export function glassBounceAt(ph: Physics, vn: number, climber = 0, slicer = 0): number {
  const e = heldAt(ph, vn, climber, slicer);
  const v = Math.abs(vn);
  const { hard, slows, fades, slices } = CLIMB;
  if (!ph.lively || v <= hard) return e;
  const more = slows * (v - hard) + Math.min(LIVELY.gains * (v - hard), RICOCHET.back - plainGlass(ph, hard) * hard);
  return e + ((1 - climber) ** fades * (1 - slicer * slices.keeps) * more) / v;
}

/**
 * What a ball keeps of its speed along the glass and up it when it comes off slower than the glass alone would send it back: just as much as of its
 * speed away from it. So a hard ball is slower, and never goes another way for it: with only its speed away from the glass gone it slid along the
 * glass to the side. A climber has rules of its own for that, see `glassAlong`.
 */
export function skimOf(ph: Physics, vn: number, climber: number, slicer: number): number {
  const v = Math.abs(vn);
  if (!ph.skims || v <= CLIMB.hard) return 1;
  // One that flies home or out goes the way it did before `LIVELY`: faster along the glass it would be at the fence too soon to go over it.
  const e = mix(glassBounceAt(ph, v, 0, slicer), heldAt(ph, v, 0, slicer), ph.lively ? ricochetOf(v) : 0);
  return 1 - (1 - climber) ** CLIMB.fades * (1 - e / plainGlass(ph, v));
}
/** And up the glass: the same, and less since `LIVELY`. */
export function risesOf(ph: Physics, vn: number, climber: number, slicer: number): number {
  const v = Math.abs(vn);
  if (!ph.lively || v <= CLIMB.hard) return skimOf(ph, vn, climber, slicer);
  const lost = 1 - heldAt(ph, v, 0, slicer) / plainGlass(ph, v) + (LIVELY.low * (1 - ricochetOf(v)) * (v - CLIMB.hard)) / v;
  return Math.max(0, 1 - (1 - climber) ** CLIMB.fades * lost);
}

export interface ServeBox {
  /** Sign of x of the box the serve has to land in. */
  side: 1 | -1;
}

/** What the net leaves of the speed of a ball straight back, and half of what it leaves along it. */
const CLOTH = 0.14;
const WALL_X = HALF_WIDTH - BALL_RADIUS;
const WALL_Y = HALF_LENGTH - BALL_RADIUS;
/** Half the width of the post of the net, with the ball. */
export const POST = 0.04 + BALL_RADIUS;

/**
 * The tape of the net (Jesse: "sometimes the ball touches the top of the net and it falls just over the net. Either on the opponent's side or your own side"). A ball whose lowest point goes over it between `from`
 * and `to` metres above the edge touches it, and one that is lower than that is in the net. It is drawn two to three times as large as it is, so these are the balls that everybody sees touch it.
 * `to` was `was` until `Rules.Surer`: since then difficult balls go higher over the net, and fewer of them came this close.
 * How deep it sits, from 0 (it only just skims the tape) to 1, and a little `luck`, say what is left of it. Of its speed over the net the tape leaves `(1 - deep) ** holds`, and at least `drop`, so one that sits deep has none left and
 * falls down right there. Up to `back` of those fall back on the side that they came from: none of the ones that sit less deep than `falls.from`, and all of that from `falls.to` on. Any ball hops up: `hop` for every m/s that it went, along `bend` with how deep it sits,
 * up to `most`, and less for one that sits deep (`dead`). What it was falling with is gone, up to the share `soft`. And it goes up to `aside` of its pace to either side. `spin` of its spin stays there with a ball that sits deep.
 * A `fast` ball, one of more than `to` m/s, keeps more of its speed (`holds`) and goes up less (`hop`), and one up to `from` m/s doesn't. That is for one that only skims the tape: in full up to `skims` deep, and not at all from `sits` on. With half its pace gone and a hop it was an easier ball for them than without the tape (Jesse: "making the opponent miss the ball or miss hit").
 * And by the time that it is down to the edge again it is `clear` metres beside the net, or it would lie on top of it, as large as it is drawn.
 */
export const TAPE = {
  from: -0.035, to: 0.055, was: 0.04, luck: 0.12, holds: 1.7, drop: { from: 0.3, more: 0.8 }, back: 0.85, falls: { from: 0.25, to: 0.95 },
  hop: 0.34, bend: 0.72, most: 3.6, dead: 0.35, soft: 0.5, aside: 0.09, spin: 0.7, clear: 0.11,
  fast: { from: 10.5, to: 14, holds: 0.7, hop: 0.13, skims: 0.45, sits: 0.75 },
};

/** The ball in B touches the tape, `over` metres above the edge. Returns whether it goes on over the net. */
function clip(out: Flight, t: number, over: number, rng: Rng, { skips, tape }: Physics): boolean {
  const [vx, vy, vz] = B as unknown as [number, number, number];
  const pace = Math.abs(vy);
  const deep = 1 - (over - TAPE.from) / (tape - TAPE.from);
  const [luck, side, turns, high, slow] = [rng.tri(), rng.next(), rng.tri(), rng.next(), rng.next()];
  const bite = Math.max(0, Math.min(1, deep + TAPE.luck * luck));
  const fast = skips ? ramp(pace, TAPE.fast.from, TAPE.fast.to) * (1 - ramp(bite, TAPE.fast.skims, TAPE.fast.sits)) : 0;
  const [holds, hop] = [TAPE.holds + (TAPE.fast.holds - TAPE.holds) * fast, TAPE.hop + (TAPE.fast.hop - TAPE.hop) * fast];
  const back = side < TAPE.back * ramp(deep, TAPE.falls.from, TAPE.falls.to);
  const keeps = (1 - bite) ** holds;
  B[0] = vx * keeps + turns * TAPE.aside * pace * Math.sqrt(bite);
  B[2] = vz * (1 - bite) * (vz < 0 ? TAPE.soft : 1) + Math.min(TAPE.most, hop * pace * bite ** TAPE.bend) * (1 - TAPE.dead * bite) * (0.7 + 0.6 * high);
  const up = Math.max(0, over + BALL_RADIUS);
  const drop = Math.max(TAPE.drop.from + TAPE.drop.more * slow, (TAPE.clear * GRAVITY) / (B[2]! + Math.sqrt(B[2]! ** 2 + 2 * GRAVITY * up) + 1e-6));
  B[1] = Math.sign(vy) * (back ? -drop : Math.max(drop, pace * keeps));
  for (let i = 3; i < 6; i++) B[i] = B[i]! * (1 - TAPE.spin * bite);
  flags.climber *= 1 - bite;
  flags.slicer *= 1 - bite;
  flags.lent *= 1 - bite;
  // Whatever it was, it is no smash any more.
  out.kick = out.smashed = out.boasted = flags.flat = false;
  out.clipT = t;
  out.clipX = P[0]!;
  out.clipZ = P[2]!;
  out.clipVx = vx;
  out.clipVy = vy;
  out.clipVz = vz;
  out.clipOn = back ? -drop : Math.abs(B[1]!);
  out.clip = Math.sqrt((B[0]! - vx) ** 2 + (B[1]! - vy) ** 2 + (B[2]! - vz) ** 2);
  return !back;
}

const Hit = { None: 0, Floor: 1, Side: 2, Back: 3, NetPlane: 4, Far: 5 } as const;

/** Flags that only matter when the ball touches something. */
const flags = { stage: 0, crossed: false, cord: false, returned: false, spin: 0, climber: 0, slicer: 0, lent: 0, outside: false, calm: false, passes: false, flat: false };

function mark(out: Flight, kind: EvKind, t: number, x: number, y: number, z: number): void {
  const i = out.events;
  if (i >= 16) return;
  out.evKind[i] = kind;
  out.evT[i] = t;
  out.evX[i] = x;
  out.evY[i] = y;
  out.evZ[i] = z;
  out.events = i + 1;
}

function storeSpin(out: Flight): void {
  out.wx[flags.stage] = B[3]!;
  out.wy[flags.stage] = B[4]!;
  out.wz[flags.stage] = B[5]!;
}

/** The ball in B gets to the wire of a side fence (`axis` 0) or a back one (1). It is held, or comes off it a lot slower. */
function wire(out: Flight, ph: Physics, t: number, axis: 0 | 1, rng: Rng): void {
  const other = 1 - axis;
  const into = B[axis]!;
  const first = out.wireT === Infinity;
  const hold = first ? holdOf(ph, flags.spin, Math.abs(into), Math.abs(B[other]!)) : 0;
  const held = rng.next() < hold;
  if (first) {
    out.wireT = t;
    out.hold = hold;
    out.held = held;
  }
  if (held) {
    // It hangs in the wire for a moment, and then there is only gravity.
    B[axis] = -HELD.back * into;
    B[other] = B[other]! * HELD.along;
    B[2] = B[2]! * HELD_UP;
    for (let i = 3; i < 6; i++) B[i] = B[i]! * HELD.spin;
    return;
  }
  // Wire is not glass, so no two balls come off it the same way. But they come close.
  bounce(axis ? 0 : -Math.sign(into), axis ? -Math.sign(into) : 0, 0, ph.meshBounce * SPRUNG * (1 + 0.1 * rng.tri()), 0.4);
  const rattle = Math.abs(into) * 0.08;
  B[2] = B[2]! + rng.tri() * rattle;
  B[other] = B[other]! + rng.tri() * rattle;
}

/**
 * The wire is a net of squares, and the ball never meets it in the same way twice: against a strand on one side it jumps to the other,
 * and over a gap it goes dead. So it leaves as if the fence stood at a slightly different angle every time, up to `tilt` (radians)
 * sideways and up or down, with `spun` on top of it for a ball with a lot of spin, that bites into the wire. It keeps `keeps` of its speed
 * into the fence, give or take `gives`, and less when it goes in faster than `firm` (`swallows` m/s above that it is half). What all that does
 * to the ball grows with how hard it goes in. At least `least` of its speed is left to come away from the fence.
 */
export const WIRE = { tilt: 0.36, spun: 0.16, keeps: 0.62, firm: 6, swallows: 12, gives: 0.4, least: 0.3, grip: 0.4 };
/** How much the wire gets hold of the spin that a ball left the racket with (rad/s), from 0 to 1. */
export const bites = (spin: number): number => ramp(spin, 100, 320);
const mirror = new Float64Array(6);

function rattle(out: Flight, ph: Physics, t: number, axis: 0 | 1, rng: Rng): void {
  const into = B[axis]!;
  const speed = Math.abs(into);
  const away = -Math.sign(into);
  const first = out.wireT === Infinity;
  const hold = deadOf(ph, flags.spin, speed, Math.abs(B[1 - axis]!));
  // It draws the same luck, so that whatever happens after the fence is the same too.
  const luck = flags.calm ? 0 : 1;
  const held = rng.next() < hold && luck > 0;
  const [aside, lift, give] = [luck * rng.tri(), luck * rng.tri(), luck * rng.tri()];
  // A hard ball leaves most of its speed in the wire.
  const e = ((ph.meshBounce / 0.5) * WIRE.keeps) / (1 + Math.max(0, speed - WIRE.firm) / WIRE.swallows);
  // What everybody expects of it.
  const [vx, vy, vz, wx, wy, wz] = B as unknown as [number, number, number, number, number, number];
  bounce(axis ? 0 : away, axis ? away : 0, 0, e, WIRE.grip);
  mirror.set(B);
  B[0] = vx;
  B[1] = vy;
  B[2] = vz;
  B[3] = wx;
  B[4] = wy;
  B[5] = wz;
  if (held) {
    // It hangs in the wire for a moment, and then there is only gravity.
    B[axis] = -HELD.back * into;
    B[1 - axis] = B[1 - axis]! * HELD.along;
    B[2] = vz * HELD_UP;
    for (let i = 3; i < 6; i++) B[i] = B[i]! * HELD.spin;
  } else {
    const tilt = WIRE.tilt + WIRE.spun * bites(flags.spin);
    const a = Math.tan(tilt * aside);
    const b = Math.tan(tilt * lift);
    const n = 1 / Math.sqrt(1 + a * a + b * b);
    bounce((axis ? a : away) * n, (axis ? away : a) * n, b * n, e * (1 + WIRE.gives * give), WIRE.grip);
    const least = WIRE.least * (1 + WIRE.gives * give) * speed;
    if (B[axis]! * away < least) B[axis] = away * least;
  }
  if (!first) return;
  out.wireT = t;
  out.hold = hold;
  out.held = held;
  out.into = speed * (1 + (WIRE.spun / WIRE.tilt) * bites(flags.spin));
  out.strayX = B[0]! - mirror[0]!;
  out.strayY = B[1]! - mirror[1]!;
  out.stray = Math.sqrt(out.strayX ** 2 + out.strayY ** 2 + (B[2]! - mirror[2]!) ** 2);
}
/** The chance that a ball goes dead in the wire and drops straight down: for any ball that goes in firmly `DEAD.any`, and more for one with a lot of spin that goes straight into it. */
export function deadOf(ph: Physics, spin: number, into: number, along: number): number {
  return ph.rattles ? DEAD.any * ramp(into, 1, 3) + (holdOf(ph, spin, into, along) / HOLD.most) * (DEAD.most - DEAD.any) : holdOf(ph, spin, into, along);
}
export const DEAD = { any: 0.03, most: 0.1 };

/** What is left of a ball that the wire held: of its speed back into the court, along the fence and up, and of its spin. */
const HELD = { back: 0.07, along: 0.12, spin: 0.2 };
export const HELD_UP = 0.12;
/** A ball that the wire lets go comes well off the fence, so that whoever waits for it can play it. */
const SPRUNG = 1.3;

/** Position handed to and from `touch`. */
const P = new Float64Array(3);

/**
 * The same for a ball outside the court: one that was smashed out over the side, or one that somebody hits from there. It has to come
 * in over the fence or through a gate, and beside the net there is nothing to go over.
 */
function touchOutside(out: Flight, ph: Physics, hit: number, t: number): EndKind | -1 {
  const x = P[0]!;
  const y = P[1]!;
  const z = P[2]!;
  const low = z < NET_POST + BALL_RADIUS;
  if (hit === Hit.NetPlane && !(ph.posts && low && Math.abs(x) - HALF_WIDTH < POST)) {
    P[1] = Math.sign(B[1]!) * 1e-6;
    flags.crossed = true;
    return -1;
  }
  const post = Math.abs(y) < POST && low;
  if (hit === Hit.Side && !post && pastFence(Math.abs(y), z, BALL_RADIUS)) {
    flags.outside = false;
    P[0] = Math.sign(x) * (WALL_X - 1e-7);
    return -1;
  }
  if (hit !== Hit.Far) mark(out, hit === Hit.Floor ? Ev.Bounce : Ev.Mesh, t, x, y, z);
  return flags.stage > 0 ? End.LeftCourt : End.OwnMesh;
}

/**
 * The ball touches something: all court rules about where it may do so live here.
 * Works on P (position) and B (velocity, spin). Returns how the ball died, or -1 to play on.
 */
function touch(out: Flight, ph: Physics, hit: number, dir: number, t: number, rng: Rng, serve: ServeBox | null): EndKind | -1 {
  const x = P[0]!;
  const y = P[1]!;
  const z = P[2]!;
  const stage = flags.stage;
  if (flags.outside) return serve && flags.cord && hit !== Hit.NetPlane ? End.Let : touchOutside(out, ph, hit, t);

  if (hit === Hit.NetPlane) {
    const over = z - BALL_RADIUS - netHeight(x);
    if (over < -0.035) {
      mark(out, Ev.NetCord, t, x, 0, z);
      if (ph.netCounts && (stage === 0 || out.guarded) && B[1]! * dir < 0) {
        // From behind, on the side of the opponents: the net takes the pace off it and it drops down there. That is a good ball.
        // When it has bounced before that, there is still a moment until it is down again.
        for (let i = 0; i < 6; i++) B[i] = B[i]! * (i === 1 ? -CLOTH : 2 * CLOTH);
        P[1] = dir * 1e-6;
        return -1;
      }
      return stage > 0 ? End.SecondBounce : End.Net;
    }
    if (ph.clips) {
      if (over < ph.tape && stage === 0 && !flags.passes) {
        mark(out, Ev.NetCord, t, x, 0, z);
        flags.cord = true;
        if (!clip(out, t, over, rng, ph)) {
          P[1] = Math.sign(B[1]!) * 1e-6;
          return -1;
        }
      }
    } else if (over < 0.012 && stage === 0) {
      // As it was until the last day of 2026: the ball loses pace and drops on one side or the other.
      mark(out, Ev.NetCord, t, x, 0, z);
      flags.cord = true;
      const keep = 0.35 + 0.35 * rng.next();
      B[0] = B[0]! * keep;
      B[1] = B[1]! * keep;
      B[2] = Math.abs(B[2]!) * 0.25 + 0.6 + 1.2 * rng.next();
      if (rng.next() > 0.5 + over * 14) {
        B[1] = -B[1]! * 0.3;
        P[1] = Math.sign(B[1]!) * 1e-6;
        return -1;
      }
    }
    P[1] = Math.sign(B[1]!) * 1e-6;
    if (flags.crossed && stage > 0) {
      flags.returned = true;
      out.backT = t;
    }
    flags.crossed = true;
    return -1;
  }

  const ownSide = y * dir < 0;
  const depth = Math.abs(y);

  if (hit === Hit.Floor) {
    mark(out, Ev.Bounce, t, x, y, 0);
    if (stage > 0) {
      if (serve && flags.cord) return End.Let;
      return flags.returned ? End.CameBack : End.SecondBounce;
    }
    if (ownSide) return serve ? End.Fault : End.OwnFloor;
    out.bounced = true;
    out.bounceT = t;
    out.bounceX = x;
    out.wallX = x;
    out.bounceY = y;
    if (serve && (depth > SERVICE_LINE || x * serve.side < 0)) return End.Fault;
    if (ph.wears) wear(ph);
    bounce(0, 0, 1, turfBounceAt(ph, B[2]!), ph.turfGrip);
    P[2] = BALL_RADIUS + 1e-7;
    flags.stage = 1;
    storeSpin(out);
    return -1;
  }

  // A wall. Decide between glass, mesh and over the top.
  const side = hit === Hit.Side;
  const top = side ? sideFenceHeight(depth) : BACK_FENCE;
  const glass = side ? sideGlassHeight(depth, ph.clear) : BACK_GLASS;
  if (side && stage > 0 && ph.outside && pastFence(depth, z)) {
    flags.outside = true;
    out.leftT = t;
    P[0] = Math.sign(x) * (HALF_WIDTH + 1e-7);
    return -1;
  }
  if (z > top) {
    if (stage === 0) return serve ? End.Fault : End.Out;
    return serve && flags.cord ? End.Let : End.LeftCourt;
  }
  const onGlass = z <= glass;
  mark(out, onGlass ? Ev.Glass : Ev.Mesh, t, x, y, z);
  if (stage === 0) {
    if (serve) return End.Fault;
    if (!ownSide) return End.Out;
    if (!onGlass) return End.OwnMesh;
    out.boasted = ph.lends && !side;
  }
  const nx = side ? -Math.sign(x) : 0;
  const ny = side ? 0 : -Math.sign(y);
  const speedIn = side ? B[0]! : B[1]!;
  if (onGlass) {
    // Straight from the racket into the own glass is a boast: that ball has all its speed left for the way back.
    const climber = stage === 0 ? 0 : flags.climber;
    const along = side ? 0 : glassShare(ph, B[0]!, climber);
    bounce(nx, ny, 0, stage === 0 ? plainGlass(ph, Math.abs(speedIn)) : glassBounceAt(ph, speedIn, climber, flags.slicer), ph.glassGrip, climber, ph, along);
    const keeps = stage === 0 ? 1 : skimOf(ph, speedIn, climber, flags.slicer);
    if (keeps < 1) {
      B[side ? 1 : 0] = B[side ? 1 : 0]! * keeps;
      B[2] = B[2]! * risesOf(ph, speedIn, climber, flags.slicer);
    }
    if (!side && ph.close) {
      const aside = B[0]! * Math.sign(x);
      OFF.along = glassAlong(ph, B[0]!, climber);
      OFF.back = -(B[1]! + ny * glassOn(ph, speedIn, along, x)) * Math.sign(y);
      OFF.up = B[2]!;
      if (flags.flat && stage === 1 && climber < 1) {
        const hard = ricochetOf(speedIn) * (1 - climber);
        ricochet(hard, speedIn, OFF);
        if (hard >= 0.5) out.driven = true;
      }
      if (ph.homes && climber > 0) kicked(ph, climber, hardEnough(ph, speedIn, aside, x, 0, flags.lent), speedIn, aside, x, OFF, flags.lent);
      B[0] = OFF.along;
      B[1] = ny * OFF.back;
      B[2] = OFF.up;
      // The spin that made it curve that way stays there as well.
      const left = 1 + (CLIMB.curl - 1) * climber;
      B[4] = B[4]! * left;
      B[5] = B[5]! * left;
    }
  } else {
    // Also after a net cord: a let needs a second bounce before the ball meets the wire.
    if (serve) return End.Fault;
    if (ph.rattles) rattle(out, ph, t, side ? 0 : 1, rng);
    else if (ph.holds) wire(out, ph, t, side ? 0 : 1, rng);
    else {
      // As it was until the end of 2026: the wire sends the ball anywhere.
      bounce(nx, ny, 0, ph.meshBounce * (0.65 + 0.7 * rng.next()), 0.4);
      const kick = Math.abs(speedIn) * 0.2;
      B[2] = B[2]! + rng.tri() * kick;
      const along = side ? 1 : 0;
      B[along] = B[along]! + rng.tri() * kick;
    }
  }
  if (side) P[0] = Math.sign(x) * (WALL_X - 1e-7);
  else P[1] = Math.sign(y) * (WALL_Y - 1e-7);
  if (stage === 1) {
    out.wallT = t;
    out.wallX = x;
  } else if (stage === 2) out.secondT = t;
  if (stage > 0 && stage < 15) flags.stage = stage + 1;
  storeSpin(out);
  return -1;
}

/**
 * Plays a ball struck by `team` until it is dead, as if nobody touches it.
 * The flight formula is written out here and in `freeFlight`, because this is the hottest loop
 * of the game: keep the two the same.
 * `calm` is the same ball with a fence that does nothing out of the ordinary: what everybody expects of it. And one that `passes` doesn't touch the tape.
 */
export function simulate(out: Flight, ph: Physics, team: number, l: Launch, rng: Rng, serve: ServeBox | null = null, calm = false, passes = calm): Flight {
  let { x, y, z, vx, vy, vz, wx, wy, wz } = l;
  const { drag, lift, windX, windY } = ph;
  const dir = facing(team);
  flags.stage = 0;
  // Whoever is outside, or reaches over the net, may hit it from past the net.
  flags.crossed = y * dir > 0;
  flags.cord = false;
  flags.returned = false;
  flags.calm = calm;
  flags.passes = passes;
  flags.outside = Math.abs(x) > HALF_WIDTH;
  flags.spin = Math.sqrt(wx * wx + wy * wy + wz * wz);
  const top = (wy * vx - wx * vy) / Math.sqrt(vx * vx + vy * vy);
  flags.climber = ph.climbs ? climberOf(top) : 0;
  flags.slicer = slicerOf(top);
  flags.lent = l.lent ?? 0;
  out.events = 0;
  out.bounced = false;
  out.wireT = Infinity;
  out.hold = 0;
  out.held = false;
  out.leftT = Infinity;
  out.backT = Infinity;
  out.climbs = ph.climbs;
  out.shoots = ph.outside;
  out.doubted = ph.close;
  out.doubts = ph.doubts;
  out.lured = ph.lured;
  out.netCounts = ph.netCounts;
  out.strewn = ph.strewn;
  out.posts = ph.posts;
  out.wallT = Infinity;
  out.wallX = 0;
  out.secondT = Infinity;
  out.rescues = ph.rescues;
  out.tidy = ph.tidy;
  out.arm = ph.arm;
  out.skims = ph.skims;
  out.angles = ph.angles;
  out.human = ph.human;
  out.ready = ph.ready;
  out.drops = ph.drops;
  out.early = ph.early;
  out.astray = ph.astray;
  out.braced = ph.braced;
  out.blunt = ph.blunt;
  out.prompt = ph.prompt;
  out.follows = ph.follows;
  out.gated = ph.gated;
  out.kick = ph.homes && flags.climber > 0;
  out.smashed = out.kick || (ph.homes && top >= 0 && z > KICK.flat.high && Math.sqrt(vx * vx + vy * vy) > KICK.flat.fast);
  out.ventures = ph.ventures;
  out.slams = ph.slams;
  out.eager = ph.eager && out.smashed && z > KICK.flat.high && top >= 0;
  out.driven = false;
  flags.flat = ph.drives && out.eager && !flags.outside;
  out.settled = ph.settled;
  out.steep = ph.steep;
  out.chased = ph.chased;
  out.rattles = ph.rattles;
  out.stray = 0;
  out.strayX = 0;
  out.strayY = 0;
  out.into = 0;
  out.clipT = Infinity;
  out.skips = ph.skips;
  out.clip = 0;
  out.guarded = ph.guards && flags.outside;
  out.dare = 1;
  out.alone = false;
  out.boasted = false;
  B[3] = wx;
  B[4] = wy;
  B[5] = wz;
  storeSpin(out);

  let t = 0;
  let n = 0;
  let end: EndKind | -1 = -1;
  for (;;) {
    out.t[n] = t;
    out.x[n] = x;
    out.y[n] = y;
    out.z[n] = z;
    out.vx[n] = vx;
    out.vy[n] = vy;
    out.vz[n] = vz;
    out.stage[n] = flags.stage;
    n++;
    if (end !== -1) break;
    if (n >= MAX_SAMPLES) {
      end = End.Open;
      break;
    }

    let left = STEP;
    // A step is cut at every surface it hits, so a fast ball never tunnels through a wall.
    for (let guard = 0; guard < 6; guard++) {
      let ax = vx - windX;
      let ay = vy - windY;
      let d = drag * Math.sqrt(ax * ax + ay * ay + vz * vz);
      const h = left * 0.5;
      const mx = vx + h * (lift * (wy * vz - wz * vy) - d * ax);
      const my = vy + h * (lift * (wz * vx - wx * vz) - d * ay);
      const mz = vz + h * (lift * (wx * vy - wy * vx) - d * vz - GRAVITY);
      ax = mx - windX;
      ay = my - windY;
      d = drag * Math.sqrt(ax * ax + ay * ay + mz * mz);
      const nvx = vx + left * (lift * (wy * mz - wz * my) - d * ax);
      const nvy = vy + left * (lift * (wz * mx - wx * mz) - d * ay);
      const nvz = vz + left * (lift * (wx * my - wy * mx) - d * mz - GRAVITY);
      const nx = x + left * mx;
      const ny = y + left * my;
      const nz = z + left * mz;

      // The first surface along this step, and how far along the step it is.
      let f = 2;
      let hit: number = Hit.None;
      if (nz < BALL_RADIUS && z > nz) {
        f = Math.max(0, (z - BALL_RADIUS) / (z - nz));
        hit = Hit.Floor;
      }
      if (flags.outside) {
        // The fence from the other side, and the end of the free floor.
        const wide = x > 0 ? HALF_WIDTH : -HALF_WIDTH;
        if (nx > 0 !== x > 0 || Math.abs(nx) < HALF_WIDTH) {
          const g = (x - wide) / (x - nx);
          if (g < f) {
            f = g;
            hit = Hit.Side;
          }
        }
        if (Math.abs(nx) > OUTER_WIDTH || Math.abs(ny) > OUTER_LENGTH) {
          f = 0;
          hit = Hit.Far;
        }
      } else if (nx > WALL_X || nx < -WALL_X) {
        const g = nx === x ? 0 : Math.max(0, ((nx > 0 ? WALL_X : -WALL_X) - x) / (nx - x));
        if (g < f) {
          f = g;
          hit = Hit.Side;
        }
      }
      if (!flags.outside && (ny > WALL_Y || ny < -WALL_Y)) {
        const g = ny === y ? 0 : Math.max(0, ((ny > 0 ? WALL_Y : -WALL_Y) - y) / (ny - y));
        if (g < f) {
          f = g;
          hit = Hit.Back;
        }
      }
      if (y > 0 !== ny > 0) {
        const g = y / (y - ny);
        if (g < f) {
          f = g;
          hit = Hit.NetPlane;
        }
      }
      if (hit === Hit.None) {
        x = nx;
        y = ny;
        z = nz;
        vx = nvx;
        vy = nvy;
        vz = nvz;
        t += left;
        break;
      }

      t += left * f;
      left *= 1 - f;
      P[0] = x + (nx - x) * f;
      P[1] = y + (ny - y) * f;
      P[2] = z + (nz - z) * f;
      B[0] = vx + (nvx - vx) * f;
      B[1] = vy + (nvy - vy) * f;
      B[2] = vz + (nvz - vz) * f;
      B[3] = wx;
      B[4] = wy;
      B[5] = wz;
      end = touch(out, ph, hit, dir, t, rng, serve);
      x = P[0]!;
      y = P[1]!;
      z = P[2]!;
      vx = B[0]!;
      vy = B[1]!;
      vz = B[2]!;
      wx = B[3]!;
      wy = B[4]!;
      wz = B[5]!;
      if (end !== -1 || left < 1e-9) break;
    }
  }
  out.n = n;
  out.end = end;
  out.endT = t;
  return out;
}

/** Result of `freeFlight`. `netZ` is the height over the net, or -1 if the ball never gets there. `sideY` and `sideZ` are where it met the own side glass. */
export const free = { x: 0, y: 0, z: 0, netZ: 0, sideY: 0, sideZ: 0 };
/** Which of their own glass somebody hits it into first, if any. */
export type OwnGlass = 'back' | 'side' | null;

/**
 * Where a ball is after `time` seconds if it meets no floor or net. With `own` it bounces
 * off that glass of whoever hit it on the way. Used by the shot solver.
 */
export function freeFlight(ph: Physics, l: Launch, time: number, own: OwnGlass = null, step = 0.05): typeof free {
  let { x, y, z, vx, vy, vz, wx, wy, wz } = l;
  const { drag, lift, windX, windY } = ph;
  // The limit is far above any real flight: without it a broken number would keep the game busy for ever.
  const n = Math.min(1000, Math.max(4, Math.ceil(time / step)));
  const dt = time / n;
  const h = dt * 0.5;
  free.netZ = -1;
  let toSide = own === 'side';
  for (let i = 0; i < n; i++) {
    let ax = vx - windX;
    let ay = vy - windY;
    let d = drag * Math.sqrt(ax * ax + ay * ay + vz * vz);
    const mx = vx + h * (lift * (wy * vz - wz * vy) - d * ax);
    const my = vy + h * (lift * (wz * vx - wx * vz) - d * ay);
    const mz = vz + h * (lift * (wx * vy - wy * vx) - d * vz - GRAVITY);
    ax = mx - windX;
    ay = my - windY;
    d = drag * Math.sqrt(ax * ax + ay * ay + mz * mz);
    vx += dt * (lift * (wy * mz - wz * my) - d * ax);
    vy += dt * (lift * (wz * mx - wx * mz) - d * ay);
    vz += dt * (lift * (wx * my - wy * mx) - d * mz - GRAVITY);
    const ny = y + dt * my;
    const nz = z + dt * mz;
    if (y > 0 !== ny > 0) free.netZ = z + ((nz - z) * y) / (y - ny);
    x += dt * mx;
    y = ny;
    z = nz;
    if (own && (toSide ? Math.abs(x) > WALL_X && x * vx > 0 : own === 'back' && Math.abs(y) > WALL_Y && y * vy > 0)) {
      B[0] = vx;
      B[1] = vy;
      B[2] = vz;
      B[3] = wx;
      B[4] = wy;
      B[5] = wz;
      const into = Math.abs(vx);
      if (toSide) bounce(-Math.sign(x), 0, 0, plainGlass(ph, Math.abs(vx)), ph.glassGrip);
      else bounce(0, -Math.sign(y), 0, plainGlass(ph, Math.abs(vy)), ph.glassGrip);
      vx = B[0]!;
      vy = B[1]!;
      vz = B[2]!;
      wx = B[3]!;
      wy = B[4]!;
      wz = B[5]!;
      if (toSide) {
        // This close to the glass it matters how far past it the ball came in this step.
        x = Math.sign(x) * WALL_X + ((Math.abs(x) - WALL_X) / into) * vx;
        free.sideY = y;
        free.sideZ = z;
        toSide = false;
      } else y = Math.sign(y) * WALL_Y;
    }
  }
  free.x = x;
  free.y = y;
  free.z = z;
  return free;
}
