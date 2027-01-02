import { HALF_LENGTH, HALF_WIDTH, facing } from './court.ts';
import { FOOTWORK, STRETCH, alongWith, bodyAt, isOutside, outerX, outerY, reachedAt, setOff, shortBy, throughGate, timeToReach, type Body, type Legs, type Spot } from './movement.ts';
import { Ev, STEP, type Flight } from './physics.ts';
import type { Flair } from './signature.ts';

/** The moments at which a player can take a ball. */
export const Kind = {
  /** Out of the air above the head. */
  Overhead: 0,
  /** Out of the air, in front of the body. */
  Volley: 1,
  /** After the bounce, before any glass. */
  Ground: 2,
  /** After the bounce and at least one wall. */
  Glass: 3,
  /** After the bounce, but still high enough to smash. */
  High: 4,
  Serve: 5,
  /** After the bounce, outside the court. */
  Outside: 6,
  /** After the bounce, by somebody who has been passed: the ball is behind them, on its way to their own back glass. */
  Behind: 7,
  /** The same ball a little later and lower, by somebody with flair who has caught up with it: between their legs. */
  Legs: 8,
  /** A smash that goes back over the net by itself, just before it gets there: out of a jump. */
  Leap: 9,
  /** The same ball a moment later: they reach over the net after it. */
  Over: 10,
  /** Out of the air, right behind the net: a weak ball that hangs above it, for whoever steps in before it drops. */
  Tap: 11,
  /** A low ball that comes at their feet, by somebody with flair: between the legs, with the face to the net. */
  Front: 12,
} as const;
export type ContactKind = (typeof Kind)[keyof typeof Kind];
/** One more than the highest of them, for lists that have a place for each. A rally never offers a serve together with anything else. */
export const KINDS = 13;

/** Balls above this height are played overhead. */
export const OVERHEAD_FROM = 2.05;
/** The highest and lowest ball a racket gets to. */
export const MAX_HEIGHT = 3;
const MIN_HEIGHT = 0.1;
/**
 * Where an overhead is hit. A ball that comes down is met with the arm stretched and the feet on the floor, between `from` and `best` metres high,
 * a little above where professionals meet theirs. Higher than that takes a jump: every metre costs `less` of the comfort, until only `least` is left,
 * and makes the stroke `wild` times wider. So nobody jumps for a ball that they can wait for, and whoever can't wait still gets it, up to `reach`.
 * Above `side` nobody hits it beside the shoulder any more, so there is no víbora. Who waits for a ball meets it further from the net, and
 * `back` metres of that don't count for how hard and how well they hit it.
 */
export const ARM = { from: 2.2, best: 2.45, less: 1.3, least: 0.1, wild: 0.6, reach: 2.85, side: 2.6, back: 0.5 };
/**
 * A kick smash that has been to the back glass (`Flight.kick`). Whoever stands at the back covers the stroke itself first: only `sees` seconds after the glass, or after the side when it goes on into
 * that, do they know where it goes. Until then nobody runs more than `ahead` metres forward for it, so nobody who still stood at the back when it was hit gets to it at the net. Whoever was already on
 * the way just runs on. Whoever is on their way to a place closer to the net than `near` metres waits for it there (`DASH`). One that comes off the glass faster than `fast` m/s is past everybody for the
 * first `turn` seconds: nobody hits it on the run with their back to it, so whoever ran in catches it at the net or not at all. And a ball that comes down for the second time more than `far` metres in
 * front of them they take for gone: every metre more keeps them `slower` seconds longer. That and the first rule also go for a hard flat smash (`Flight.smashed`).
 * One that goes out over the side is gone for everybody who is still `deep` metres or more from the net when it is hit, unless they were on their way to it already.
 */
export const FLIES = { sees: 0.2, ahead: 1.5, fast: 8.5, turn: 0.7, near: 2.2, far: 3, slower: 0.18, deep: 5.5 };
/** Whether somebody has gone to the net to wait for a smash, see `DASH`: they don't go along with it to the glass, but run out of the court from there when it goes out. */
export const awaits = (kick: boolean, b: Body): boolean => kick && Math.abs(b.ty) < FLIES.near;
/**
 * Whoever waits there goes along with it as soon as they see which way it goes (Jesse: "we can already see that the smash is going to the left, so we should immediately also walk left"): to where it would be back at the net,
 * `most` metres from the middle at the most, right in front of the gate, and `y` metres from the net. From there they catch it at the net, or they are outside with a few steps.
 */
export const FOLLOWS = { most: 4.2, y: 1.2, pace: 0.4, late: 0.4 };
/** Where that is, for a smash from `far` metres behind the net at `x` that goes `vx` to the side while it goes `vd` forward: straight on, and off the glass as in a mirror. */
export const followTo = (x: number, far: number, vx: number, vd: number): number => Math.max(-FOLLOWS.most, Math.min(FOLLOWS.most, x + (vx / vd) * (far + 2 * HALF_LENGTH - FOLLOWS.y)));
/** How long after its last wall somebody runs forward for a smash that comes down for the second time `lands` metres from the net. With `prompt` (`Rules.Prompt`) whoever is still at the back has to see it, also when they were on their way up. */
export const seesSmash = (b: Body, lands: number, prompt: boolean): number => FLIES.sees + FLIES.slower * Math.max(0, (prompt && Math.abs(b.y) >= FLIES.deep && !awaits(true, b) ? Math.abs(b.y) : Math.min(Math.abs(b.y), Math.abs(b.ty))) - lands - FLIES.far);
/**
 * Since `Rules.Eager` nobody waits for the glass with a smash (Jesse: "as soon as they see him actually smashing, their reaction should be faster"): `sees` seconds after the hit whoever is at the back runs forward for it, whether they get there or not.
 * What they get to is still decided by `FLIES`, because somebody who only sets off after the smash must never have it at the net. So they are on their way sooner and run less hard, or they are too late for it all the same.
 * More of them run in before it now (`SOONER`), so it takes the ones who do `late` seconds instead of `FOLLOWS.late` to turn for the gate: otherwise a smash over the side would be fetched more often than before.
 */
export const EAGER = { sees: 0.35, green: 0.4, late: 0.55 };
/** So many seconds after the hit somebody runs for a smash. Whoever hardly ever gets one back (`Legs.unsure`) takes longer to see what it does. */
export const sprints = (legs: Legs): number => EAGER.sees + EAGER.green * legs.unsure;
/** Whether somebody doesn't run out of the court any more for a kick that goes over the side: they were still at the back when it was hit. */
export const staysIn = (kick: boolean, b: Body): boolean => kick && !b.out && Math.abs(b.y) >= FLIES.deep && !awaits(kick, b);
/** The highest ball off the glass that somebody gets to, this far from the net: with the wall behind them there is no room to jump for it. */
export const heightOffGlass = (depth: number): number => MAX_HEIGHT - 0.55 * share((depth - 4) / 3);
/** Off the glass nobody times a ball that still goes up faster than this, in m/s: it is past the racket before they can swing. Only a kick smash climbs like that. */
export const SHOOTS_UP = 3;
/** The same off the turf, for a ball that was tapped down within `SPRINGS_BY` metres of the net: it shoots up right in front of them. */
export const SPRINGS_UP = 5;
const SPRINGS_BY = 2.5;
/**
 * A ball that comes down outside the court, right beside the gate. Everybody takes it at the hip there, but whoever is in time can also jump and smash it down through the gate while it still hangs above their head, no higher than `to`
 * metres, as Tapia does in the first point of the highlights that Jesse sent on 1 January. That only goes from `near` to `far` metres beside the fence and from `from` to `on` metres past the net, and for who is
 * there `spare` seconds early, and as much more as they are `Legs.unsure` of smashes. `best` is how high they like it: every metre more or less costs `less` of the comfort.
 */
export const SLAM = { to: 2.75, best: 2.3, less: 0.9, near: 0.35, far: 2.4, from: 0.05, on: 1.25, spare: 0.1 };
/** What makes somebody late for a hard ball, see `lateFor`: seconds, and the speeds in m/s at which it begins and counts in full. */
export const LATE = {
  over: { most: 0.35, from: 14, to: 19 },
  low: { most: 0.35, from: 12, to: 18 },
  /** Metres beside the body: up to `near` it is as good as at them, and from `far` on it counts in full. */
  wide: { most: 0.4, from: 16, to: 24, near: 0.2, far: 1.2 },
};
/**
 * A ball that has passed somebody can still be boasted: they run after it and hit it on, into their own back glass and back over the net.
 */
export const BEHIND = {
  /** Metres that they get further than for any other stroke, because they don't have to get around the ball: everything stretched, away from the net. */
  reach: 0.4,
  /** Metres that the ball is still behind them when they get to it. Whoever has the time to get around it has not been passed. */
  past: 0.6,
  /** Not when it is still this close to the net, or so close to the glass or the fence that no racket fits in between, or above the shoulders. */
  from: 5,
  glass: 0.25,
  high: 1.8,
  /** It is a rescue, so it counts for only this share of the comfort of any other ball. */
  worth: 0.5,
  /** And with another way that is more comfortable than this, before or after the glass, nobody thinks of it. */
  enough: 0.25,
  /** Their last long step (`Legs.lunge`) takes them this many times as far as for any other ball: they run on and only have to flick it back. */
  lunge: 1.2,
  /**
   * It is a ball that they ran after: they need `turns` seconds since they have read it to turn around and get there, and one that is faster than `fast` metres per second
   * at the racket is a smash or a hard volley on its way to the glass. That one is blocked before it (see `BRACE`), or left for after it.
   */
  turns: 0.8,
  fast: 11,
};
/** Whether there is a boast in this ball, for one that has come this fast and this long after they had read it. */
export const boastable = (speed: number, time: number): boolean => speed <= BEHIND.fast && time >= BEHIND.turns;
/**
 * A hard ball at whoever is at the back, `from` this many metres from the net. It is too fast for a stroke (see `lateFor`), but the racket is there in time, up to `high` metres: they put it in
 * front of the ball before that gets to the glass, and that is all. So it is a reflex, `reflex` of one at the least. It counts for `worth` of the comfort of any other ball,
 * and only when there is no way that is better than `LAST_DITCH.enough`: whoever can wait for it to come off the glass does that. A kick that is hard enough to fly home or out (`KICK`) bounces in front of them
 * and then goes up a little: right off the `turf` they get a racket on one that is higher than `low`, when they are there `spare` seconds before it.
 */
export const BRACE = { from: 5.5, high: 1.5, low: 0.4, turf: { low: 0.45, reflex: 1, spare: 0.22 }, worth: 0.1, reflex: 0.8 };
/**
 * And a smash that nobody of the pair can be at the net for (`Flight.alone`) is gone once it is past them, so whoever is at the back tries to stop it before the glass with whatever they have (Jesse, 1 January: "a last-ditch effort to
 * block the smash"): also one that is no higher than `low`, or `turf` right off the turf, without any time to spare, and with a last long step and everything stretched as in `LAST_DITCH`. Most of those go wrong.
 */
export const LAST_BLOCK = { low: 0.25, turf: 0.25, spare: 0 };
/**
 * A ball that is just out of reach: with a last long step and everything stretched they get a racket on it after all, `Legs.lunge` metres further than for a stroke. Only for a ball
 * that they can't get in any better way than `enough`, no higher than `high`, and the last bit of the way takes a second for every `speed` metres. It counts for `worth` of the comfort of any other
 * ball, and `less` of that is gone at the end of their reach. That step stops them: they only fall on with `falls` of their speed. What comes of the stroke is in `CRAFT.lunge`.
 */
export const LAST_DITCH = { enough: 0.15, boast: 0.02, high: 2.05, speed: 1.6, worth: 0.12, less: 0.7, falls: 0.15 };
/**
 * A ball that is too far for that as well: now and then somebody throws themselves at it (`Legs.dives`, and `Flight.dare` for this ball), `Legs.dive` metres further than their last long step. Only when there is no other way at all, for a ball between `low` and `high` metres up that is beside them or in front of them: no more than `back` of the way goes away from
 * the net. They see `sees` seconds after they have read it that it is too far, and after that the last metres take a second for every `speed`. On average nobody gets there faster than `runs` metres per second (`flightOf`), because from a stand that is a sprint already. Whoever dives needs room for it: `net`, `side` and `glass` are the metres between
 * the ball and those. They lie `gap` metres from where the ball was when they stop sliding. It counts for `worth` of the comfort of any other ball, and `less` of that is gone for the furthest one.
 */
export const DIVES = { low: 0.15, high: 1, back: 0.3, sees: 0.15, speed: 3.8, runs: 5.4, net: 1, side: 0.3, glass: 0.7, gap: 1.05, worth: 0.05, less: 0.5 };
/**
 * And whoever comes at it fast along the net or the glass doesn't always stay down where they land (`often` of the time, `Legs.rolls`, `Rules.Rolls`): they roll on over a shoulder, and stand up again `past` metres beyond the place of the ball, as soon as
 * anybody else. At least `speed` metres per second on average until they lie there (`flightOf`), no more than `across` of the way towards the net or away from it, because they come up with their back to where they were going, and `room`
 * metres beyond the ball to the net, the glass and the fence. And not when their partner is within `mate` metres of where they would come up.
 */
export const ROLLS = { often: 0.7, past: 0.7, speed: 3.2, across: 0.5, room: 1.5, mate: 2.6 };
/**
 * A ball that has passed somebody, between the legs: with the back to the net they run until they are over it, and hit it straight on over the
 * net. Only for whoever likes to show off (`Legs.showy`), and only when a boast is all that is left otherwise.
 */
export const LEGS = {
  /** Metres that the ball may still be away when they hit it: the last long step goes over it. */
  reach: 1,
  /** How low it has to be, or it does not fit, and how high for a racket to get under it. */
  high: 0.62,
  low: 0.18,
  /** Metres that it is behind where they stood when it was hit, and the room that the swing needs to the glass and to the fence. */
  past: 0.7,
  glass: 1,
  side: 0.4,
  /** Metres per second at the racket: what is faster comes at the feet right after a smash, and is no ball that somebody ran after. */
  fast: 12,
  /** The room to the glass and the speed until `Rules.Passed`. */
  before: { glass: 0.55, fast: Infinity },
};
/**
 * And between the legs with the face to the net, for whoever likes to show off (`Legs.fronts`): a ball that comes at their feet, out of the air or right off the turf, between `low` and `high` metres up. They stand over it, `reach` metres
 * from it at the most, and the racket comes from behind them. So there has to be room, `net`, `glass` and `side` metres of it, it may not come faster than `fast` metres per second, it is no more than `past` metres behind where they
 * stood when it was hit, they need `time` seconds after they have read it, and they are there `stands` seconds before the ball: both feet have to come down. Nobody does it with a ball that they can play at ease: with another way that is better than `enough` there is none.
 * Since `Rules.Astride` that is no longer what decides it: it is for a ball that comes straight at their legs, whatever else they could do with it. Its path is at most `aside` metres beside where they stood when it was hit, and beside where
 * they are when they have read it, so there is no step to the side in it, and it is no more than `steps` metres away from there. It comes at them, at `comes` metres per second or more across the floor and not steeper than it goes forward, and
 * after a bounce only while it still goes up.
 */
export const FRONT = {
  reach: 0.5, low: 0.2, high: 0.52, net: 1.5, glass: 1, side: 0.5, past: 0.5, fast: 14, time: 0.3, stands: 0.1, worth: 0.5, enough: 0.45,
  astride: { aside: 0.4, steps: 1, comes: 4 },
};
/** Whether the ball comes straight at the legs of somebody who stands there, at moment `i` of its flight. */
function atLegs(f: Flight, i: number, { x, y }: Spot): boolean {
  const { aside, steps, comes } = FRONT.astride;
  const [dx, dy, vx, vy, vz] = [f.x[i]! - x, f.y[i]! - y, f.vx[i]!, f.vy[i]!, f.vz[i]!];
  const along = Math.hypot(vx, vy);
  return along > comes && Math.abs(vz) < along && (f.stage[i] === 0 || vz > 0) && Math.hypot(dx, dy) < steps && Math.abs(dx * vy - dy * vx) < aside * along;
}
/**
 * A ball that comes off the wire goes its own way, and nobody knows which way until it does. What it is off by then an arm corrects without
 * thinking, up to `blink` metres. For more they first have to see it, and for what is further than the racket reaches from where it should have come (`arm`)
 * they have to move. That counts as if it met nothing else after the fence, so off the glass it could come right at somebody and still be out of reach. Since
 * `Rules.Astray` they also get whatever they can run to from where they are when they see it: whoever thought that it was theirs is on their way to where it
 * should have come by then, and anybody else to their own place, see `Rally.expect`.
 */
export const STRAY = { blink: 0.2, arm: 0.55, from: 2, to: 9, most: 0.4 };
/**
 * A ball that clips the tape (`Flight.clipT`) goes another way than everybody expected, and nobody knows that until it does. `offLine` says how far it is from where a racket waited for it, in metres. Up to `blink` the arm
 * corrects that without thinking. Up to `arm` they still get to it from where they stand, once `sees` of the time that they need to see something has gone by, but what is left of their time counts from there: it is a reflex, and
 * mostly a bad one. For anything further they first have to see where it goes, and they start from where they are by then, on their way to where it should have come. A ball that comes later than expected counts for `waits` metres
 * for every second. And while a ball hangs above the tape nobody knows on which side it comes down: that takes them up to `hangs` seconds longer, in full for one that has hardly any speed left, and nothing from `on` m/s over the net.
 * Since `Rules.Skips` they are also not set for it yet when they have only just seen where it goes: `settles` seconds later they are (`Contact.shaken`).
 */
export const CLIPPED = { blink: 0.12, arm: 0.5, sees: 0.55, waits: 1.2, hangs: 0.3, on: { from: 1, to: 4 }, settles: 0.9 };
/** Seconds that a ball which clipped the tape hangs above it, before anybody can say where it goes. */
export const hangsFor = (f: Flight): number => CLIPPED.hangs * (1 - share((Math.abs(f.clipOn) - CLIPPED.on.from) / (CLIPPED.on.to - CLIPPED.on.from)));
function offLine(f: Flight, i: number): number {
  const since = f.t[i]! - f.clipT;
  if (since <= 0) return 0;
  const most = since * f.clip;
  // Where it would have been at the same distance from the net. Once it would have bounced, or has, it is another ball altogether.
  const then = Math.abs(f.y[i]! / f.clipVy);
  const z = f.clipZ + f.clipVz * then - 4.9 * then * then;
  if (z < 0 || f.stage[i]! > 0) return most;
  return Math.min(most, Math.hypot(f.x[i]! - f.clipX - f.clipVx * then, f.z[i]! - z) + CLIPPED.waits * Math.abs(since - then));
}

/** Seconds to spare for a ball that came off the wire this long ago, for whoever caught up with it from where it should have come. Whoever is steered is where they are, and only has to see it. */
function strayedBy(f: Flight, since: number, legs: Legs, steered: boolean): number {
  const off = since * f.stray;
  if (off < STRAY.blink) return Infinity;
  return since - legs.reaction - (steered ? 0 : Math.max(0, off - STRAY.arm) / legs.topSpeed);
}
/** The chance, as somebody guesses it before the ball gets there, that one that goes into the wire this hard comes off it in a way that they can't do anything with. */
export const strayOf = (into: number): number => STRAY.most * share((into - STRAY.from) / (STRAY.to - STRAY.from));
/**
 * A smash that comes off the glass and flies back over the net to whoever hit it. The point is lost when nobody touches it, and it flies away from
 * them. Weak players hit it like any other ball off the glass, if they get there. Good ones (`Legs.leap`) know what to do with it: they jump and tap
 * it down right behind the net, so that it goes out over the side. That takes a ball that is well above the net for how far it still has to go:
 * `net` is the height at which it has to pass the net itself, and the line down from the ball to there has to be `steep` metres for every metre. A ball that
 * they barely get to, or that is too high or too flat for that, they can only touch.
 */
export const LEAP = {
  /** Metres from the net between which they take it, and the lowest one. Any lower and it is a ball for over the net. */
  from: 1.8,
  to: 0.2,
  low: 1.6,
  /** Metres higher than any other ball that a level 0 gets to, and how much of that is only a touch. */
  more: 0.4,
  tip: 0.15,
  /** Where they like it best, and what every metre from there costs. */
  best: 2.6,
  less: 0.6,
  /** Metres from the body at which they still get to it: most of the arm goes up. */
  reach: 1.25,
  /** Seconds to spare that a real swing takes. */
  time: 0.08,
  net: 1.15,
  steep: 1.2,
  /** What a touch counts for, as a share of a ball that they can hit. */
  touch: 0.3,
};
/** Metres past the net between which they can still reach over it for the same ball, and between which heights. */
export const HOOK = { from: 0.1, to: 0.38, low: 0.42, high: 0.95, best: 0.85, less: 0.5, aim: 0.75 };
/**
 * A weak ball that comes over the net high and slow, for two who are there (Jesse: "the defending team maybe barely gets it over the net, but the attacking team has stepped in and can do an easy tap out"). Whoever waits
 * for it to come to them volleys it from three metres back at the height of the shoulder. Good players step in, and meet it between `near` and `far` metres from the net, up to as high as they can jump for a smash: from there it
 * can go down so steeply (`steep` metres for every metre to the net, to clear that at `LEAP.net`) that it bounces out over the side fence. They see that after `sees` seconds, and whoever is not among the best up to `more` later.
 * It has to be a ball that they are there in time for, with `time` seconds to spare, no faster than `fast` metres per second, and their own feet were no further than `from` metres from the net when it was hit.
 *
 * On television the best do this a good deal more often than they did here, so since `Rules.Televised` they see it `sooner`, need `hasty` seconds less to spare and meet it as close as `nearest` to the net (`Legs.pounces`,
 * all of it at level 0 and nothing from level 2 down: `learns` of the way to level 8). It may also be a ball that hands are only just quick enough for, and that is less accurate (`scant`).
 * Against the people of the friendlies that made one point in six a tap out, twice as many as before, so since `Rules.Choosy` all of that counts for the share `choosy`.
 */
export const HANGS = { near: 0.35, far: 1.7, low: 1.7, steep: 1.2, sees: 0.25, more: 0.3, time: 0.08, fast: 15, from: 5, sooner: 0.2, scant: 0.6, nearest: 0.2, hasty: 0.03, learns: 0.25, choosy: 0.5 };
/** Seconds to spare that somebody needs at the least to step in for a ball that hangs above the net. */
export const spareFor = (legs: Pick<Legs, 'pounces'>): number => HANGS.time - HANGS.hasty * legs.pounces;
/** How steep a ball can go down from here and still clear the net: see `LEAP`. */
export const steepOf = (depth: number, z: number): number => (z - LEAP.net) / Math.max(0.1, depth);
/**
 * A ball that somebody hit from outside through the gate and into the net, for whoever waits there. They get it from as close to the net as `near`,
 * and anything within `foot` of it and lower than `high` can only go up and over: the net is in the way of the racket, which makes it up to `tight`
 * harder. Slower than `slow` across the floor, in m/s, it has come off the net.
 */
export const BY_NET = { near: 0.07, foot: 0.9, high: 0.8, tight: 1, slow: 5 };
/**
 * How long ago a ball was hit decides what somebody can do with it. Until they have read it (`Body.delay`) nothing happens, and then the racket still has to get
 * there: from in front of the body, `high` metres up, it takes a second for every `arm` metres further than `near`. What is left of the time after that is what they have to
 * get ready. With `none` seconds of it or less a ball out of the air or right off the turf is a reflex: they put the racket in front of it, and where it goes from there
 * is luck. From `all` on they have the time that a volley asks for. A ball that comes straight at the racket is touched a bit sooner than they know what they do: `blink` of
 * the time to read it is enough for that.
 */
export const REFLEX = { near: 0.4, high: 1.1, arm: 6.5, none: 0.1, all: 0.3, once: 0.36, blink: 0.55, run: 0.03 };
/** Seconds until these eyes and hands have read the ball. Whoever is still running is late with the legs (`CAUGHT` in `rally.ts`), but most of that, `run` seconds for every metre per second, is not true for the racket. */
export const readBy = (b: Body): number => Math.max(0, b.delay - REFLEX.run * Math.hypot(b.vx, b.vy) * (1 - FOOTWORK.less * (b.light ?? 0)));
/** Seconds that a racket takes to a ball this far from the body across the floor, and this high. */
export const armTime = (away: number, z: number): number => Math.max(0, Math.sqrt(away * away + (z - REFLEX.high) ** 2) - REFLEX.near) / REFLEX.arm;
/** How much of a reflex it is, 0 to 1, for whoever has had this many seconds since they had read the ball and got the racket there. */
export const reflexOf = (time: number, ready: boolean): number => 1 - share((time - REFLEX.none) / ((ready ? REFLEX.all : REFLEX.once) - REFLEX.none));
/**
 * An overhead asks for more: turn, get the racket up and get under it. Nobody hits one within `least` seconds after they have read the ball, `all` is what it takes to do
 * it well, and it has to come down, at `falls` metres per second at the least. Until then a ball above the head is a high volley, up to `high` metres. With less time than `calm`,
 * or while it hardly comes down (`drops`), there is only the smash: a bandeja, a víbora, a rulo and a kick are for a ball that they have waited for.
 */
export const PREPARED = { least: 0.4, calm: 0.55, all: 0.85, falls: 1, drops: 2, well: 3.2, high: 2.6 };
/**
 * And a bandeja, a víbora and a rulo ask for more than that: `time` seconds since they have read the ball, and out of the air a ball that comes down at `falls` metres per second or more.
 * That is one that drops from almost two metres above the racket. A lob that is hit fast stays lower than that, and it is past before anybody has turned and stepped under it.
 */
export const DROPS = { time: 1.1, falls: 6 };
/** How far somebody is from being ready for an overhead, from 0 to 1. `down` is how fast the ball falls. With `drops` that is measured against `DROPS`, or else against `PREPARED`. */
export const scantOf = (time: number, down: number, drops: boolean): number =>
  Math.max(
    1 - share((time - PREPARED.least) / ((drops ? DROPS.time : PREPARED.all) - PREPARED.least)),
    0.6 * (1 - share((down - PREPARED.falls) / ((drops ? DROPS.falls : PREPARED.well) - PREPARED.falls))),
  );
/**
 * How real a chance to score an overhead is, from 0 to 1, for somebody as `green` as this (0 for a level 0 and 1 for a level 8). It is how often a hard smash with topspin ends the point at once: in full up to `near` metres from the net and never from
 * `far` on, both closer for whoever is greener, and less for whoever isn't ready for it.
 */
export const CHANCE = { near: 3.5, far: 7.5, nearer: 4, less: 4.8, unready: 0.7 };
export const chanceOf = (c: Pick<Contact, 'y' | 'unready'>, green: number): number => {
  const [near, far] = [CHANCE.near - CHANCE.nearer * green, CHANCE.far - CHANCE.less * green];
  return (1 - CHANCE.unready * c.unready) * (1 - share((Math.abs(c.y) - near) / (far - near)));
};
/** Whether there is an overhead at all. */
export const ripe = (time: number, down: number): boolean => time >= PREPARED.least && down >= PREPARED.falls;

/** Whether this ball lies right in front of their own net, so that the only way is up. */
export const atFoot = (c: Pick<Contact, 'guarded' | 'kind' | 'x' | 'y' | 'z'>): boolean =>
  c.guarded && (c.kind === Kind.Ground || c.kind === Kind.Volley) && Math.abs(c.y) < BY_NET.foot && c.z < BY_NET.high;
const between = (v: number, { from, to }: { from: number; to: number }): number => share((v - from) / (to - from));

/**
 * Seconds somebody comes too late for a hard ball out of the air, this far from the net, this high and this far `beside` them. Over their
 * head it is gone before the racket is up. At the knees, far back, they wait for the glass with the racket low: right off the turf that is
 * twice as hard. And what comes past at arm's length is past: a hard ball is blocked close to the body or not at all, which is what `jamOf` is about.
 */
export function lateFor(depth: number, z: number, beside: number, speed: number): number {
  if (speed <= LATE.low.from) return 0;
  const { over, low, wide } = LATE;
  if (z > OVERHEAD_FROM) return over.most * between(speed, over);
  const past = wide.most * between(speed, wide) * share((beside - wide.near) / (wide.far - wide.near));
  const knees = depth <= 4.5 || z >= 1.2 ? 0 : low.most * share((depth - 4.5) / 2) * share((1.2 - z) / 0.5) * between(speed, low);
  return Math.max(past, knees);
}
/** Where a player likes to have the ball. */
const COMFORT_REACH = 0.7;

/** Somebody whose partner played the last ball of their pair, see `Contact.chased`. */
export const FRESH = -1;
export class Contact {
  ok = false;
  kind: ContactKind = Kind.Ground;
  /** Seconds after the opponents' hit. */
  t = 0;
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  wx = 0;
  wy = 0;
  wz = 0;
  /** Taken past the net: beside the opponents' half, or over it. */
  past = false;
  /** They only just get the racket on it, see `LEAP`. */
  barely = false;
  /** How much of their last long step they need to get to it, 0 to 1, or 0 for a ball that they can reach without: see `LAST_DITCH`. */
  lunge = 0;
  /** They throw themselves at it, and how much of what they can add that way they need, 0 to 1: see `DIVES`. Then `lunge` is 1. */
  dive = 0;
  /** And they roll on over a shoulder after it, see `ROLLS`. */
  rolls = false;
  /** Walls touched since the bounce. */
  walls = 0;
  /** It has bounced on their own side by then. */
  bounced = false;
  /** The last of those was at the side, glass or fence, and not the glass at the back. */
  aside = false;
  /** 1 is a half-volley right off the turf, 0 a ball that had time to come up. */
  halfVolley = 0;
  /** Time to spare on arrival, in seconds. */
  slack = 0;
  /** 0 is barely possible, 1 is a ball on a plate. */
  comfort = 0;
  forehand = true;
  /** How far beside the middle of the body it comes, in metres, before a step to the side. */
  beside = 1;
  /** Out of the air: how far the arm is stretched out to it, 0 to 1. See `STRETCHED_OUT`. */
  strained = 0;
  /** How much a hard ball gets stuck at the feet or against the body, 0 to about 1.5; filled in by `gauge`. */
  jam = 0;
  /** How much a ball that comes hard gets out of hand, and how much a low one does for whoever wants to lift it, both 0 to about 1; filled in by `gauge`. */
  hard = 0;
  low = 0;
  /** How much it has to be dug out right in front of the back glass, 0 to 1: see `CRAFT.pinned`; filled in by `gauge`. */
  pinned = 0;
  /** How much it keeps coming, low and fast, so that it is hard to lob or to play softly, 0 to 1: see `CRAFT.pressed`; filled in by `gauge`. Outside the court it is only for a lob, see `OUT_OF_BREATH`. */
  pressed = 0;
  /** How many such balls in a row, low and fast or at full stretch, they and their partner have just had to get back before this one: see `WORN`. */
  worn = 0;
  /** How many metres they had to run for it from where they were when it was hit, see `ranFor`. As long as nobody has worked that out it is neither a step nor a run. */
  ran = 1.4;
  /** How many balls in a row they have just had to run for before this one, or `FRESH` when their partner played the last one. */
  chased = FRESH;
  /** How much they are still on the run when they play it, 0 to about 1: see `MOVED` in `shots.ts`; filled in by `gauge`. */
  moved = 0;
  /** It is a serve: whoever returns that stands ready for it. */
  served = false;
  /** It is a smash, and a hard one. */
  smashed = false;
  /** What is left of those first two for a volley at the usual power, as a share, and what is left of `trouble` then; filled in by `gauge`. */
  kept = 1;
  eased = 1;
  /** How little they were ready for a smash, 0 to 1: see `READY` in `shots.ts`; filled in by `gauge`. */
  unready = 0;
  /** And how much more than usual the best get behind one that they are ready for, as a share: see `LOADED` in `shots.ts`; filled in by `gauge`. */
  loaded = 0;
  /** How little pace it brings that a stroke can use, 0 to 1, and how much weaker the side is that they hit it on, 0 on the forehand: see `UNAIDED` in `shots.ts`; filled in by `gauge`. */
  dead = 0;
  weak = 0;
  /** What goes off everything that they hit it harder than usual on the backhand, at the height of the hip: see `UNAIDED.backhand`. */
  limp = 0;
  /** The chance that this ball never came: it has been to the wire of the fence, and that could have held it. */
  gamble = 0;
  /** Outside the court: when they set off for it, in seconds after the hit, and where across the court they expected it off the glass until then. */
  off = 0;
  alongX = 0;
  /** When they see that the wire sent it another way, in seconds after the hit, and how far that is from where they expected it by now, along the two sides of the court. For a ball that comes to where they are it is how far they still have to go. */
  turnT = 0;
  turnX = 0;
  turnY = 0;
  /** Whether the net counts from behind, see `Physics.netCounts`. */
  netCounts = false;
  /** Whether a por tres also comes down well past the net, see `Physics.strewn`. */
  strewn = false;
  /** Outside the court, and still above their head: see `SLAM`. */
  slam = false;
  /** Whether the post of the net is in the way outside the court as well, see `Physics.posts`. */
  posts = false;
  /** See `Physics.tidy`. */
  tidy = false;
  /** See `Physics.arm`. */
  arm = false;
  /** See `Physics.skims`. */
  skims = false;
  /** See `Physics.angles`. */
  angles = false;
  /** See `Physics.braced`: the rules, for every ball. */
  braced = false;
  /** There is only a racket in front of it, see `BRACE`: a block and nothing else. Always false for points from before `Rules.Blunt`. */
  stops = false;
  /** And without `LAST_BLOCK` there would not even be that. */
  scarce = false;
  /** See `Flight.guarded`. */
  guarded = false;
  /** Topspin that a boast already has for whoever kicks it back, in rad/s: see `LENT` in `shots.ts`. Nothing for any other ball. */
  lent = 0;
  /** What makes this ball hard for this player; filled in by `gauge` in shots.ts. */
  trouble = 1;
  paceTrouble = 0;
  room = 1;
  /** 1 is no time to swing at all, 0 is all the time in the world. */
  rush = 0;
  /** How much harder than usual the spin of this ball makes it, as a share. */
  heavy = 0;
  /** How much they are still walking up to the net while they play it, from 0 to 1. */
  walk = 0;
  /** How much higher over the net than it was meant this ball may come up, in metres: see `CRAFT.rise`; filled in by `gauge`. */
  rise = 0;
  /** How much of a ball out of the air from halfway up the court it is, 0 to 1: see `midwayOf`. */
  midway = 0;
  /** Seconds that they had for it once they had read it. Endless for points from before `Rules.Reflex`. */
  time = Infinity;
  /** How much of a reflex it is, 0 to 1: see `REFLEX`. */
  reflex = 0;
  /** A ball above the head that comes too fast, or drops too little, to prepare more than a smash: see `DROPS`. */
  brisk = false;
  /** How far they are from being ready for an overhead, 0 to 1: see `PREPARED`. */
  scant = 0;
  /** How far this ball was from where their racket waited for it when it had clipped the tape, 0 to 1: see `CLIPPED`. */
  fooled = 0;
  /** How little time they had to set themselves again after they saw where a ball went that had clipped the tape, 0 to 1: see `CLIPPED`. */
  shaken = 0;
  /** How much it costs to send it another way than it came from, 0 to about 1: see `CRAFT.turn`; filled in by `gauge`. */
  stiff = 0;
  /** How much wider a volley with all the slice there is goes, as a share, because the ball comes hard: see `CRAFT.slice`; filled in by `gauge`. */
  hasty = 0;
  /** The spread that a reflex has whatever they do: see `CRAFT.reflex`; filled in by `gauge`. */
  loose = 0;
  /** How many metres higher over the net this one goes in any case, because they only get under it: see `CRAFT.lunge`; filled in by `gauge`. */
  floats = 0;
  /** How much of a difficult ball somebody keeps under control by giving it height instead, 0 to 1: see `CALM`; filled in by `gauge`. */
  calm = 0;
  /** No volley off this ball goes up higher than this, in metres: see `CALM`; filled in by `gauge`. */
  tops = Infinity;
  /** The signatures of whoever plays this ball; filled in by `gauge`. */
  flair: Flair | null = null;

  copy(o: Contact): void {
    this.ok = o.ok;
    this.kind = o.kind;
    this.t = o.t;
    this.x = o.x;
    this.y = o.y;
    this.z = o.z;
    this.vx = o.vx;
    this.vy = o.vy;
    this.vz = o.vz;
    this.wx = o.wx;
    this.wy = o.wy;
    this.wz = o.wz;
    this.past = o.past;
    this.barely = o.barely;
    this.lunge = o.lunge;
    this.dive = o.dive;
    this.rolls = o.rolls;
    this.walls = o.walls;
    this.bounced = o.bounced;
    this.aside = o.aside;
    this.halfVolley = o.halfVolley;
    this.slack = o.slack;
    this.comfort = o.comfort;
    this.forehand = o.forehand;
    this.beside = o.beside;
    this.strained = o.strained;
    this.jam = o.jam;
    this.hard = o.hard;
    this.low = o.low;
    this.pinned = o.pinned;
    this.pressed = o.pressed;
    this.worn = o.worn;
    this.ran = o.ran;
    this.chased = o.chased;
    this.moved = o.moved;
    this.served = o.served;
    this.smashed = o.smashed;
    this.kept = o.kept;
    this.eased = o.eased;
    this.unready = o.unready;
    this.loaded = o.loaded;
    this.dead = o.dead;
    this.weak = o.weak;
    this.limp = o.limp;
    this.gamble = o.gamble;
    this.off = o.off;
    this.alongX = o.alongX;
    this.turnT = o.turnT;
    this.turnX = o.turnX;
    this.turnY = o.turnY;
    this.netCounts = o.netCounts;
    this.strewn = o.strewn;
    this.slam = o.slam;
    this.posts = o.posts;
    this.tidy = o.tidy;
    this.arm = o.arm;
    this.skims = o.skims;
    this.angles = o.angles;
    this.braced = o.braced;
    this.stops = o.stops;
    this.scarce = o.scarce;
    this.guarded = o.guarded;
    this.lent = o.lent;
    this.trouble = o.trouble;
    this.paceTrouble = o.paceTrouble;
    this.room = o.room;
    this.rush = o.rush;
    this.heavy = o.heavy;
    this.walk = o.walk;
    this.rise = o.rise;
    this.midway = o.midway;
    this.time = o.time;
    this.reflex = o.reflex;
    this.scant = o.scant;
    this.fooled = o.fooled;
    this.shaken = o.shaken;
    this.brisk = o.brisk;
    this.stiff = o.stiff;
    this.loose = o.loose;
    this.hasty = o.hasty;
    this.floats = o.floats;
    this.calm = o.calm;
    this.tops = o.tops;
    this.flair = o.flair;
  }

  get speed(): number {
    return Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz);
  }
}

/**
 * How much time a player needs to feel comfortable, in seconds. A ball reached with this much to
 * spare is still a hurried one, so being in the right place early pays off in every shot.
 * A volley is a short punch and needs less than a full swing. That is what makes the net strong.
 */
const HURRY = 0.34;
const HURRY_VOLLEY = 0.2;

export const hurryOf = (kind: ContactKind): number => (kind === Kind.Volley || kind === Kind.Tap ? HURRY_VOLLEY : HURRY);
/** Share of a comfortable swing that is left: 0 is none. */
export const spare = (kind: ContactKind, slack: number): number => slack / (slack + hurryOf(kind));
/** 1 is no time to swing at all, 0 is all the time in the world. */
export const rushOf = (kind: ContactKind, slack: number): number => Math.exp(-slack / hurryOf(kind));

/** A ball at the feet, right after the bounce, is the worst one in padel. `since` is in seconds. */
export const halfVolleyOf = (since: number): number => (since >= 0.3 ? 0 : 1 - since / 0.3);

/** Metres that somebody gets out of the way for every second to spare, and beside the body from which the arm is free. */
const ASIDE = 1.6;
const FREE = 0.5;
/** A ball against the body is not quite as bad as one at the feet. */
const CHEST = 0.8;
const share = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * How awkward a hard ball is to block, from 0 to 1: at the feet, or straight at the body without the time to step aside. `least` is what
 * counts of it for a ball that comes just where they like it, when there is no time at all.
 */
export function jamOf(kind: ContactKind, speed: number, z: number, beside: number, slack: number, halfVolley: number, by: { from: number; to: number; least: number }): number {
  if (speed <= by.from || (kind !== Kind.Volley && (kind !== Kind.Ground || halfVolley === 0))) return 0;
  const hard = share((speed - by.from) / (by.to - by.from));
  if (kind === Kind.Ground) return hard * halfVolley;
  const spot = Math.max(share((0.95 - z) / 0.6), CHEST * share(1 - (beside + ASIDE * slack) / FREE));
  const least = by.least * rushOf(kind, slack);
  return hard * (least + (1 - least) * spot);
}

/**
 * How much of a hard ball a racket has to take, from 0 to 1. Off the glass nothing is left of that, which is why people leave it. Right
 * off the turf there is `TURF` of it, and overhead only what comes at somebody counts: a lob falls fast as well, but on a line that everybody can see.
 */
export function hardOf(kind: ContactKind, speed: number, flat: number, by: { from: number; to: number }): number {
  if (kind === Kind.Volley) return share((speed - by.from) / (by.to - by.from));
  if (kind === Kind.Ground) return TURF * share((speed - by.from) / (by.to - by.from));
  return kind === Kind.Overhead ? share((flat - by.from) / (by.to - by.from)) : 0;
}
const TURF = 0.7;
/**
 * How awkward a ball is to keep low over the net, from 0 to about 1: because it comes hard and not straight at the racket, at the feet, with a lot of
 * spin, or while they are still walking up. `plain` is what counts of a hard ball that comes straight at the racket. An easy ball is 0. A lob, an overhead and whatever is played from behind or outside go up anyway.
 */
export function awkwardOf(c: Contact, by: { from: number; to: number; feet: number; spin: number; walk: number }, plain: number): number {
  if (c.kind !== Kind.Volley && c.kind !== Kind.Ground && c.kind !== Kind.Glass) return 0;
  const hard = share((c.speed - by.from) / (by.to - by.from));
  // Off the turf or the glass every ball is lower than out of the air.
  const feet = Math.max(share(((c.kind === Kind.Volley ? 0.85 : 0.6) - c.z) / 0.5), c.halfVolley);
  const reach = c.beside - ASIDE * c.slack;
  const aside = Math.max(share(1 - (c.beside + ASIDE * c.slack) / FREE), share((reach - FAR) / FAR), rushOf(c.kind, c.slack));
  return hard * (plain + (1 - plain) * Math.max(feet, aside)) + by.feet * feet * (1 - hard) + by.spin * Math.max(0, c.heavy) + by.walk * c.walk * (0.4 + 0.6 * Math.max(hard, feet));
}
/** How much of a scramble this ball is, 0 to 1: low and fast, dug out in front of the glass, or at full stretch. */
export const scrambled = (c: Contact): number => (c.kind === Kind.Outside ? 0 : Math.max(c.pressed, c.pinned, c.lunge > 0 ? 1 : 0));
/** Metres beside the body from which somebody has to reach for a ball. */
const FAR = 0.8;

/** How much of a ball out of the air, or right off the turf, from halfway up the court it is, from 0 to 1: see `CRAFT.midway`. */
export function midwayOf(c: Contact, by: { from: number; to: number; high: number; low: number; slow: number; fast: number }): number {
  const air = c.kind === Kind.Volley ? 1 : c.kind === Kind.Ground ? c.halfVolley : 0;
  if (air === 0 || c.walls > 0) return 0;
  return air * share((Math.abs(c.y) - by.from) / (by.to - by.from)) * share((by.high - c.z) / (by.high - by.low)) * share((c.speed - by.slow) / (by.fast - by.slow));
}

/** How low a ball is that has bounced, from 0 to 1. */
export const lowOf = (kind: ContactKind, z: number, by: { from: number; to: number }): number =>
  kind === Kind.Ground || kind === Kind.Glass ? share((by.from - z) / (by.from - by.to)) : 0;

/** How much a ball that has bounced has to be dug out right in front of the back glass, from 0 to 1. */
export const pinnedOf = (kind: ContactKind, z: number, depth: number, by: { high: number; low: number; from: number; to: number }): number =>
  kind === Kind.Ground || kind === Kind.Glass ? share((by.high - z) / (by.high - by.low)) * share((depth - by.from) / (by.to - by.from)) : 0;

/** How much a ball that has bounced keeps coming, low and fast, from 0 to 1: see `CRAFT.pressed`. */
export const pressedOf = (kind: ContactKind, z: number, depth: number, speed: number, heavy: number, by: Pressed): number =>
  kind === Kind.Ground || kind === Kind.Glass
    ? share((by.high - z) / (by.high - by.low)) * share((depth - by.from) / (by.to - by.from)) * share((speed - by.slow) / (by.fast - by.slow)) * (by.plain + (1 - by.plain) * share(heavy / by.spin))
    : 0;
type Pressed = Record<'high' | 'low' | 'from' | 'to' | 'slow' | 'fast' | 'plain' | 'spin', number>;

/** Somebody who is steered needs this many seconds to get the racket to a ball that is already within reach. */
const SWING = 0.05;

/** How well a ball at this height can be hit, for each way of taking it. */
export function heightScore(kind: ContactKind, z: number, arm = true): number {
  switch (kind) {
    case Kind.Overhead:
    case Kind.High:
      if (arm) return z < ARM.from ? 1 - 0.8 * (ARM.from - z) : Math.max(ARM.least, 1 - ARM.less * Math.max(0, z - ARM.best));
      return z > 2.35 ? 1 : 0.75 + (0.25 * (z - OVERHEAD_FROM)) / 0.3;
    case Kind.Volley:
      return z >= 1 ? 1 - 0.18 * Math.max(0, z - 1.6) - 0.5 * Math.max(0, z - OVERHEAD_FROM) : 0.5 + 0.5 * z;
    default:
      return z >= 0.7 ? 1 - 0.22 * Math.max(0, z - 1.3) : 0.35 + 0.93 * z;
  }
}

/**
 * How much less somebody likes a moment for a volley because the ball has to go up. What counts is how steep it has to go to get over the net: whatever is
 * hit down or flat can be hit hard, and right behind the net a ball that has dropped 15 cm below the tape can only be lifted over it. `flat` and `steep` are metres up
 * for every metre to the net, and `least` is what is left of a moment at `steep`. So whoever has the time takes a ball that floats over the net before it has dropped.
 * All of that counts up to `near` metres from the net, and nothing of it from `far` on.
 */
export const ABOVE_NET = { flat: -0.05, steep: 0.2, least: 0.4, near: 2, far: 3.5 };
const aboveNet = (z: number, depth: number): number => {
  const { flat, steep, least, near, far } = ABOVE_NET;
  return 1 - (1 - least) * share((far - depth) / (far - near)) * share(((OVER_TAPE - z) / depth - flat) / (steep - flat));
};
/** Metres above the floor of a ball that just gets over the net. */
const OVER_TAPE = 0.97;

/** Balls that hug the glass leave no room to swing. */
export function roomScore(x: number, y: number): number {
  const back = (HALF_LENGTH - Math.abs(y)) / 0.75;
  const side = Math.abs(HALF_WIDTH - Math.abs(x)) / 0.45;
  const a = back < 1 && !isOutside(x) ? 0.25 + 0.75 * back : 1;
  const b = side < 1 ? 0.45 + 0.55 * side : 1;
  return a * b;
}

const bestIndex = new Int32Array(KINDS);
const bestScore = new Float64Array(KINDS);
const bestSlack = new Float64Array(KINDS);
/** The moment for a volley that they like the most so far, with how much the ball has to go up. */
const liked = { pick: 0, i: 0, score: 0, slack: 0 };
/** The same for a ball that they smash outside the court, see `SLAM`. */
const slam = { i: 0, score: 0, slack: 0 };
/** The same for what they only get to with a last long step, and how much of that they need. */
const farIndex = new Int32Array(KINDS);
const farScore = new Float64Array(KINDS);
const farthest = new Float64Array(KINDS);
/** And for a ball that they can only throw themselves at. There is no second one of those, so this is for one moment of all. */
const thrown = { kind: Kind.Volley as ContactKind, i: 0, score: 0, much: 0 };
/** And for a hard ball that they can only put the racket in front of, out of the air. */
const stopIndex = new Int32Array(KINDS);
const stopScore = new Float64Array(KINDS);
const stopSlack = new Float64Array(KINDS);
/** How much of their last long step they need for that. */
const stopLunge = new Float64Array(KINDS);
/** Whether `BRACE` gives them one. */
let braces = false;
const lured: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };
const waker: Body = { ...lured };
const seer: Body = { ...lured };
const planted: Body = { ...lured };
const fooled: Body = { ...lured };
const flinching: Body = { ...lured };

/**
 * Finds the best moment to take the ball in each possible way.
 * `hold` is extra hesitation in seconds, `fromStage` 1 forbids volleys (a serve has to bounce).
 * `trail` is for somebody who is steered: what they ran before `body`, see `reachedAt`. `own` is for them as well, before they
 * have run at all: they set off when they like, also out of the court.
 * Returns the best comfort found.
 */
export function findContacts(
  f: Flight,
  team: number,
  body: Body,
  legs: Legs,
  leftHanded: boolean,
  hold: number,
  fromStage: number,
  out: Contact[],
  trail: readonly Body[] | null = null,
  own = trail !== null,
): number {
  bestScore.fill(0);
  liked.pick = 0;
  // The best moment for a volley when the net doesn't count.
  let comfiest = 0;
  farScore.fill(0);
  stopScore.fill(0);
  braces = false;
  slam.score = 0;
  const lunges = legs.lunge > 0;
  thrown.score = 0;
  const dives = legs.dive > 0 && legs.dives > f.dare && fromStage === 0 && !body.out;
  const fronts = legs.fronts > 0 && fromStage === 0;
  // Where they stand when it is hit, and where that leaves them when they have read it.
  const stands = trail?.[0] ?? body;
  if (fronts && legs.astride) setOff(stands, legs, stands.since + stands.delay, planted);
  const desperate = f.alone && f.smashed && !body.out;
  // When and from where they would run out of the court.
  // Whoever is out there already, or on the way through the gate, has nothing to wait for.
  const doubts = f.leftT < Infinity && !own && !(f.ventures && (body.out || isOutside(body.tx)));
  const waited = awaits(f.kick, body);
  const inside = f.prompt && !own && !legs.bold && staysIn(f.kick, body);
  const wary = f.doubts * (1 - legs.eager);
  const off = !doubts ? 0 : f.lured ? Math.max(body.delay + hold, Math.min(f.wallT, f.leftT) + wary + (waited && f.follows ? (f.eager ? EAGER : FOLLOWS).late * (1 - legs.eager) : 0)) : body.delay + wary;
  const runner = doubts && f.lured ? setOff(waited ? body : alongWith(body, f.wallX, lured), legs, off, lured) : body;
  const back = -facing(team);
  const n = f.n;
  const highest = f.arm ? ARM.reach : MAX_HEIGHT;
  const nearest = f.guarded ? BY_NET.near : 0.25;
  const behind = f.rescues ? Math.max(BEHIND.from, body.y * back + BEHIND.past) : Infinity;
  const chase = f.chased ? LEGS : LEGS.before;
  const legged = legs.showy > 0 ? Math.max(BEHIND.from, body.y * back + LEGS.past) : Infinity;
  // From `goes` on it is a ball that goes back over the net. Nobody runs after that before they see it, and good players know what to do with it.
  const goes = f.backT < Infinity ? goesFrom(f, back) : n;
  const ready = body.delay + hold;
  // Whoever is steered runs where they are sent.
  const kick = f.smashed && !trail;
  const seenAt = kick && f.wallT < Infinity ? Math.max(ready, (f.secondT < Infinity ? f.secondT : f.wallT) + seesSmash(body, goes < n ? 0 : Math.max(0, f.y[n - 1]! * back), f.prompt)) : goes < n && !own ? Math.max(ready, f.bounceT + legs.wonder) : ready;
  /** Closer to the net than this nobody runs before they have seen it come off the glass. */
  const ahead = kick ? body.y * back - FLIES.ahead : -Infinity;
  const chaser = seenAt > ready ? setOff(body, legs, seenAt, waker) : body;
  const wait = seenAt > ready ? seenAt : hold;
  const sprung = f.steep && Math.abs(f.bounceY) < SPRINGS_BY;
  // When they have read it: what they do from then on is getting ready.
  let read = f.human ? readBy(trail?.[0] ?? body) + hold : -Infinity;
  // Where they are when they see what the tape did to it, and when that is. Until then they were on their way to where it should have come.
  const clipped = f.clipT < Infinity;
  const sees = f.clipT + legs.reaction + hangsFor(f);
  const soonest = trail ? 0 : body.since + body.delay + hold;
  const flinches = Math.max(soonest, f.clipT + CLIPPED.sees * legs.reaction);
  const again = Math.max(soonest, sees);
  if (clipped && !trail) {
    setOff(body, legs, again, fooled).since = 0;
    setOff(body, legs, flinches, flinching).since = 0;
  }
  const [stood, held, known] = [body, hold, read];
  // Where they are when they see that the fence threw it off.
  const strays = f.astray && f.rattles && f.stray > 0 && !trail;
  if (strays) setOff(body, legs, Math.max(body.since, f.wireT + legs.reaction), seer);
  if (goes < n && legs.leap > 0) takeBack(f, goes, back, chaser, legs, wait, trail);
  // Whoever is not that used to it, and doesn't get there in time for that, still hits it like any other ball if they can.
  const caught = bestScore[Kind.Leap]! > 0 || bestScore[Kind.Over]! > 0;
  const last = legs.leap > 0 && (caught || legs.unsure === 0) ? goes : n;
  if (legs.taps < Infinity && fromStage === 0 && !clipped) stepIn(f, back, body, legs, hold, read, trail);
  for (let i = 3; i < last; i += 2) {
    const z = f.z[i]!;
    if (z > highest || z < MIN_HEIGHT) continue;
    const y = f.y[i]!;
    const depth = y * back;
    const x = f.x[i]!;
    const beyond = isOutside(x);
    // Beside the court there is no net to stay behind.
    if (depth < nearest && !beyond) continue;
    const stage = f.stage[i]!;
    if (stage < fromStage) continue;
    // Out there is room for a full swing at the hip, and nobody smashes at a fence: only through the gate.
    const hung = beyond && z > OVERHEAD_FROM;
    if (beyond && (inside || stage === 0 || (hung && !(f.slams && z < SLAM.to && f.vz[i]! < 0 && depth > -SLAM.on && depth < -SLAM.from && Math.abs(x) > HALF_WIDTH + SLAM.near && Math.abs(x) < HALF_WIDTH + SLAM.far)))) continue;
    if (stage === 1 && sprung && !beyond && f.vz[i]! > SPRINGS_UP) continue;
    if (stage > 1 && !beyond && ((f.climbs && z > heightOffGlass(depth)) || (f.shoots && f.vz[i]! > SHOOTS_UP))) continue;
    if ((f.kick || f.driven) && stage > 1 && !beyond && f.t[i]! < f.wallT + FLIES.turn && -f.vy[i]! * back > FLIES.fast) continue;
    // What the tape did to it: whether they still get to it from where they stood ready for it, or have to start again.
    const strange = clipped ? offLine(f, i) : 0;
    const anew = strange > CLIPPED.arm;
    if (clipped) {
      const off = strange > CLIPPED.blink;
      body = !off || trail ? stood : anew ? fooled : flinching;
      hold = !off || trail ? held : anew ? again : flinches;
      read = off ? Math.max(known, anew ? again : flinches) : known;
    }
    const time = f.t[i]! - read;
    const over = z > OVERHEAD_FROM && stage < 2 && !beyond;
    // Above the head without the time for more, or while it still goes up: out of the air that is a high volley, and after the bounce they wait for it.
    const early = f.human && over && !ripe(time, stage ? Infinity : -f.vz[i]!);
    if (early && (stage > 0 || z > PREPARED.high)) continue;
    if (stage < 2 && time < 0.3 && time + (1 - REFLEX.blink) * (read - hold) < armTime(Math.min(legs.stretch, Math.hypot(x - body.x, y - body.y)), z)) continue;
    const kind: ContactKind = beyond
      ? Kind.Outside
      : stage === 0
        ? z > OVERHEAD_FROM && !early
          ? Kind.Overhead
          : Kind.Volley
        : z > OVERHEAD_FROM
          ? Kind.High
          : stage === 1
            ? Kind.Ground
            : Kind.Glass;
    let late = 0;
    // What has gone by has gone by.
    if (trail && f.t[i]! < body.since + SWING) continue;
    const after = i >= goes || (stage > 1 && !beyond && depth < ahead);
    let slack = f.t[i]! - (trail ? reachedAt(trail, body, legs, x, y) : timeToReach(beyond ? runner : after ? chaser : body, legs, x, y, legs.stretch)) - (after ? wait : hold);
    // Everybody waits for a ball that comes off the wire. When it drops instead, nobody knows until it does.
    const since = f.held || f.stray > 0 ? f.t[i]! - f.wireT : -1;
    let seen = since < 0 ? Infinity : f.rattles ? strayedBy(f, since, legs, trail !== null) : since - legs.reaction;
    if (strays && seen < slack && f.t[i]! > seer.since) seen = Math.max(seen, f.t[i]! - seer.since - timeToReach(seer, legs, x, y, legs.stretch));
    if (strange > CLIPPED.blink) seen = Math.min(seen, f.t[i]! - (anew ? sees : flinches));
    if (slack > seen) slack = seen;
    if (
      depth > behind && depth < HALF_LENGTH - BEHIND.glass && Math.abs(x) < HALF_WIDTH - BEHIND.glass && stage > 0 && z < BEHIND.high &&
      (!f.braced || boastable(Math.hypot(f.vx[i]!, f.vy[i]!, f.vz[i]!), time))
    ) {
      const deeper = depth - body.y * back;
      // How far away it still is when they get to it, and how much of that is behind them.
      const left = legs.stretch - Math.max(0, slack) * legs.topSpeed;
      if (left * deeper > BEHIND.past * Math.sqrt(deeper * deeper + (x - body.x) ** 2)) {
        const reach = legs.stretch + BEHIND.reach;
        const late = Math.min(seen, f.t[i]! - (trail ? reachedAt(trail, body, legs, x, y, reach) : timeToReach(body, legs, x, y, reach)) - hold);
        const score = late <= 0 ? 0 : BEHIND.worth * spare(Kind.Behind, late) * heightScore(Kind.Behind, z) * (1 - 0.45 * halfVolleyOf(f.t[i]! - f.bounceT));
        if (late <= 0 && lunges && seen > 0 && (!f.settled || f.t[i]! - body.since - hold > body.delay)) further(Kind.Behind, i, missing(f, body, legs, x, y, f.t[i]! - body.since - hold, reach), legs.lunge * BEHIND.lunge, heightScore(Kind.Behind, z) * (1 - 0.45 * halfVolleyOf(f.t[i]! - f.bounceT)));
        if (score > bestScore[Kind.Behind]!) {
          bestScore[Kind.Behind] = score;
          bestIndex[Kind.Behind] = i;
          bestSlack[Kind.Behind] = late;
        }
      }
    }
    if (
      depth > legged && depth < HALF_LENGTH - chase.glass && Math.abs(x) < HALF_WIDTH - LEGS.side && stage > 0 && z > LEGS.low && z < LEGS.high &&
      Math.hypot(f.vx[i]!, f.vy[i]!, f.vz[i]!) < chase.fast
    ) {
      const late = Math.min(seen, f.t[i]! - (trail ? reachedAt(trail, body, legs, x, y, LEGS.reach) : timeToReach(body, legs, x, y, LEGS.reach)) - hold);
      const score = late <= 0 ? 0 : BEHIND.worth * spare(Kind.Legs, late);
      if (score > bestScore[Kind.Legs]!) {
        bestScore[Kind.Legs] = score;
        bestIndex[Kind.Legs] = i;
        bestSlack[Kind.Legs] = late;
      }
    }
    if (
      fronts && stage < 2 && !beyond && !after && z > FRONT.low && z < FRONT.high && depth > FRONT.net && depth < HALF_LENGTH - FRONT.glass && Math.abs(x) < HALF_WIDTH - FRONT.side &&
      depth - body.y * back < FRONT.past && time > FRONT.time && Math.hypot(f.vx[i]!, f.vy[i]!, f.vz[i]!) < FRONT.fast &&
      (!legs.astride || (atLegs(f, i, stands) && atLegs(f, i, planted)))
    ) {
      const late = Math.min(seen, f.t[i]! - (trail ? reachedAt(trail, body, legs, x, y, FRONT.reach) : timeToReach(body, legs, x, y, FRONT.reach)) - hold);
      const score = late <= FRONT.stands ? 0 : FRONT.worth * spare(Kind.Front, late);
      if (score > bestScore[Kind.Front]!) {
        bestScore[Kind.Front] = score;
        bestIndex[Kind.Front] = i;
        bestSlack[Kind.Front] = late;
      }
    }
    if (beyond) {
      // Whatever kept them busy may be over by the time that they see it go.
      if (doubts) slack -= f.lured ? off - hold : wary;
    } else if (stage < 2 && f.shoots) {
      late = lateFor(depth, z, Math.abs(x - body.x), Math.sqrt(f.vx[i]! ** 2 + f.vy[i]! ** 2 + f.vz[i]! ** 2)) * (stage ? 2 * halfVolleyOf(f.t[i]! - f.bounceT) : 1);
      slack -= late;
    }
    if (slack <= 0) {
      if (hung) continue;
      // The legs are in time and the stroke is not: at the back they still get a racket in front of it.
      if (f.braced && late > 0 && slack + late > 0 && depth > BRACE.from && z < BRACE.high && (stage === 0 ? z > BRACE.low : f.kick && stage === 1 && z > BRACE.turf.low && slack + late > BRACE.turf.spare)) {
        const score = BRACE.worth * heightScore(Kind.Volley, z, f.arm);
        if (score > 0) braces = true;
        if (score > stopScore[Kind.Volley]!) {
          stopScore[Kind.Volley] = score;
          stopIndex[Kind.Volley] = i;
          stopSlack[Kind.Volley] = slack + late;
          stopLunge[Kind.Volley] = 0;
        }
        continue;
      }
      if (desperate && late > 0 && seen > 0 && stage < 2 && depth > BRACE.from && z < BRACE.high && z > (stage ? LAST_BLOCK.turf : LAST_BLOCK.low)) {
        const lunge = slack + late > LAST_BLOCK.spare ? 0 : stretchFor(f, i, body, legs, hold);
        const score = lunge < 0 ? 0 : BRACE.worth * (1 - LAST_DITCH.less * lunge) * heightScore(Kind.Volley, z, f.arm);
        if (score > stopScore[Kind.Volley]!) {
          stopScore[Kind.Volley] = score;
          stopIndex[Kind.Volley] = i;
          stopSlack[Kind.Volley] = Math.max(0, slack + late);
          stopLunge[Kind.Volley] = lunge;
        }
        if (score > 0) continue;
      }
      if (!lunges || beyond || after || seen <= 0 || z > LAST_DITCH.high) continue;
      const left = f.t[i]! - body.since - hold - late;
      const short = missing(f, body, legs, x, y, left, legs.stretch);
      if (dives && short > legs.lunge && left - body.delay > Math.max(DIVES.sees + short / DIVES.speed, flightOf(body, x, y) / DIVES.runs)) throwAt(kind, i, short, body, x, y, z, back, legs);
      // Whoever is too late for a ball beside them doesn't get to it by stretching out, and nobody throws themselves at a ball before they have read it.
      if (short <= 0 || left - body.delay < short / LAST_DITCH.speed) continue;
      // The racket has to get all the way out there as well.
      if (stage < 2 && time + (1 - REFLEX.blink) * (read - hold) < armTime(legs.stretch, z) + short / LAST_DITCH.speed) continue;
      further(kind, i, short, legs.lunge, heightScore(kind, z, f.arm) * (stage > 0 ? roomScore(x, y) * (1 - 0.45 * half(f, i)) : 1) * (1 - 0.022 * Math.max(0, depth)));
      continue;
    }
    if (hung) {
      const score = slack < SLAM.spare + legs.unsure ? 0 : spare(kind, slack) * (1 - SLAM.less * Math.abs(z - SLAM.best));
      if (score > slam.score) [slam.score, slam.i, slam.slack] = [score, i, slack];
      continue;
    }
    let score = spare(kind, slack) * heightScore(kind, z, f.arm);
    if (over && !early && f.human) score *= 1 - 0.5 * scantOf(time, stage ? Infinity : -f.vz[i]!, f.drops);
    if (stage > 0) score *= roomScore(x, y) * (1 - 0.45 * half(f, i));
    // Everybody prefers to take the ball a little earlier and further forward.
    score *= 1 - 0.022 * Math.max(0, depth);
    if (f.early && kind === Kind.Volley) {
      const pick = score * aboveNet(z, depth);
      // Nobody hurries forward for a ball that is still a reflex there.
      if (pick > liked.pick && reflexOf(f.t[i]! - read - armTime(Math.min(legs.stretch, Math.hypot(x - body.x, y - body.y)), z), f.ready) === 0) {
        liked.pick = pick;
        liked.i = i;
        liked.score = score;
        liked.slack = slack;
      }
      // And it only makes them take it earlier: nobody lets a ball drop because it has to go up anyway.
      if (score <= comfiest) continue;
      comfiest = score;
      const higher = liked.pick > pick;
      bestScore[kind] = higher ? liked.score : score;
      bestIndex[kind] = higher ? liked.i : i;
      bestSlack[kind] = higher ? liked.slack : slack;
    } else if (score > bestScore[kind]!) {
      bestScore[kind] = score;
      bestIndex[kind] = i;
      bestSlack[kind] = slack;
    }
  }

  if (slam.score > 0) {
    bestScore[Kind.Outside] = slam.score;
    bestIndex[Kind.Outside] = slam.i;
    bestSlack[Kind.Outside] = slam.slack;
  }
  const easy = bestScore.some((v, k) => k !== Kind.Behind && k !== Kind.Legs && v > LAST_DITCH.enough);
  // Nobody throws themselves at a ball that they can also just hit.
  if (lunges && !bestScore.some((v, k) => v > (k === Kind.Behind || k === Kind.Legs ? LAST_DITCH.boast : LAST_DITCH.enough)))
    for (let k = 0; k < KINDS; k++) {
      if (bestScore[k]! > 0) farScore[k] = 0;
      if (farScore[k] === 0) continue;
      bestScore[k] = farScore[k]!;
      bestIndex[k] = farIndex[k]!;
      bestSlack[k] = 0;
    }
  else farScore.fill(0);
  // And at one that they have no other way for at all they throw themselves like that.
  if (thrown.score > 0 && !bestScore.some((v) => v > 0) && !stopScore.some((v) => v > 0)) {
    bestScore[thrown.kind] = thrown.score;
    bestIndex[thrown.kind] = thrown.i;
    bestSlack[thrown.kind] = 0;
  } else thrown.score = 0;
  // Nor in front of one that comes back to them off the glass.
  if (easy) stopScore.fill(0);
  else
    for (let k = 0; k < KINDS; k++) {
      if (stopScore[k]! <= bestScore[k]!) stopScore[k] = 0;
      if (stopScore[k] === 0) continue;
      farScore[k] = 0;
      bestScore[k] = stopScore[k]!;
      bestIndex[k] = stopIndex[k]!;
      bestSlack[k] = stopSlack[k]!;
    }
  if (bestScore[Kind.Behind]! > 0 && bestScore.some((v, k) => k !== Kind.Behind && k !== Kind.Legs && v > BEHIND.enough)) bestScore[Kind.Behind] = 0;
  // Nobody shows off with a ball that they can play at ease.
  if (bestScore[Kind.Behind] === 0) bestScore[Kind.Legs] = 0;
  if (!legs.astride && bestScore[Kind.Front]! > 0 && bestScore.some((v, k) => k !== Kind.Front && v > FRONT.enough)) bestScore[Kind.Front] = 0;

  let best = 0;
  const right = facing(team) * (leftHanded ? -1 : 1);
  for (let k = 0; k < KINDS; k++) {
    const c = out[k]!;
    const score = bestScore[k]!;
    c.ok = score > 0;
    if (!c.ok) continue;
    const i = bestIndex[k]!;
    const strange = clipped ? offLine(f, i) : 0;
    const anew = strange > CLIPPED.arm;
    if (clipped) {
      body = strange <= CLIPPED.blink || trail ? stood : anew ? fooled : flinching;
      read = strange > CLIPPED.blink ? Math.max(known, anew ? again : flinches) : known;
    }
    c.gamble = !f.doubted || f.t[i]! <= f.wireT ? 0 : f.rattles ? f.hold + (1 - f.hold) * strayOf(f.into) : f.hold;
    // Whoever can take it before the fence goes for it, rather than wait and see whether it comes back.
    const sure = score * (1 - c.gamble);
    if (sure > best) best = sure;
    const stage = f.stage[i]!;
    c.kind = k as ContactKind;
    c.past = f.y[i]! * back < 0;
    c.barely = k === Kind.Leap && !cleanly(f, i, back, legs, bestSlack[k]!);
    c.off = k === Kind.Outside ? off : (i >= goes || (stage > 1 && f.y[i]! * back < ahead)) && seenAt > ready ? (kick && f.eager ? Math.min(seenAt, Math.max(ready, sprints(legs))) : seenAt) : 0;
    c.alongX = k !== Kind.Outside || waited ? NaN : f.lured ? f.wallX : body.x;
    const strayed = f.rattles && f.stray > 0 && f.t[i]! > f.wireT ? f.t[i]! - f.wireT : 0;
    c.turnT = strayed * f.stray < STRAY.blink ? 0 : f.wireT + legs.reaction;
    c.turnX = strayed * f.strayX;
    c.turnY = strayed * f.strayY;
    c.netCounts = f.netCounts;
    c.strewn = f.strewn;
    c.slam = k === Kind.Outside && f.z[i]! > OVERHEAD_FROM;
    c.posts = f.posts;
    c.tidy = f.tidy;
    c.arm = f.arm;
    c.skims = f.skims;
    c.angles = f.angles;
    c.braced = f.braced;
    c.stops = f.blunt && stopScore[k]! > 0;
    c.scarce = c.stops && !braces;
    c.guarded = f.guarded;
    c.t = f.t[i]!;
    c.x = f.x[i]!;
    // Right above the net is no side at all, and then nobody knows which way they are playing.
    c.y = f.y[i]! || (f.settled ? back * 1e-6 : f.y[i]!);
    c.z = f.z[i]!;
    c.vx = f.vx[i]!;
    c.vy = f.vy[i]!;
    c.vz = f.vz[i]!;
    c.wx = f.wx[stage]!;
    c.wy = f.wy[stage]!;
    c.wz = f.wz[stage]!;
    c.lent = f.boasted ? Math.max(0, c.wx * back) : 0;
    c.walls = stage > 1 ? stage - 1 : 0;
    c.bounced = stage > 0;
    c.served = fromStage > 0;
    c.smashed = f.smashed;
    c.aside = c.walls > 0 && f.tidy && offSide(f, c.t);
    c.halfVolley = stage > 0 ? half(f, i) : 0;
    c.slack = bestSlack[k]!;
    c.dive = thrown.score > 0 && k === thrown.kind ? thrown.much : 0;
    c.rolls = c.dive > 0 && f.dare < legs.rolls * legs.dives && rollsOn(body, c.x, c.y, c.t - read);
    c.lunge = c.dive > 0 ? 1 : farScore[k]! > 0 ? farthest[k]! : stopScore[k]! > 0 ? stopLunge[k]! : 0;
    c.comfort = score;
    c.time = c.t - read;
    c.fooled = strange > CLIPPED.blink && !anew ? strange / CLIPPED.arm : 0;
    c.shaken = anew && f.skips ? share(1 - (c.t - again) / CLIPPED.settles) : 0;
    c.reflex = f.human && (k === Kind.Volley || k === Kind.Ground) ? reflexOf(c.time - armTime(Math.min(legs.stretch, Math.hypot(c.x - body.x, c.y - body.y)), c.z) - (c.lunge * legs.lunge) / LAST_DITCH.speed, f.ready) : 0;
    if (stopScore[k]! > 0) c.reflex = Math.max(stage > 0 ? BRACE.turf.reflex : BRACE.reflex, c.reflex);
    c.scant = f.human && (k === Kind.Overhead || (k === Kind.High && c.walls === 0)) ? scantOf(c.time, k === Kind.High ? Infinity : -c.vz, f.drops) : 0;
    if (k === Kind.Tap && legs.pounces > 0) c.scant = HANGS.scant * reflexOf(c.time - armTime(Math.min(legs.stretch, Math.hypot(c.x - body.x, c.y - body.y)), c.z), f.ready);
    c.brisk = f.drops && ((k === Kind.Overhead && -c.vz < DROPS.falls) || ((k === Kind.Overhead || (k === Kind.High && c.walls === 0)) && c.time < DROPS.time));
    c.walk = walkingUp(trail?.[0] ?? body, trail ? body : null, legs, c.t, back);
    // With time to spare a player steps around the ball to use the forehand.
    const offset = (c.x - body.x - body.vx * body.delay) * right;
    const step = 0.15 + 0.7 * Math.min(1, c.slack / 0.7);
    c.beside = Math.abs(offset);
    c.ran = ranFor(c.x - (trail?.[0] ?? body).x, c.y - (trail?.[0] ?? body).y);
    if (strays && c.turnT > 0 && strayedBy(f, strayed, legs, false) < c.t - seer.since - timeToReach(seer, legs, c.x, c.y, legs.stretch)) {
      const [goalX, goalY] = placeFor(body, legs, c);
      c.turnX = goalX - seer.x;
      c.turnY = goalY - seer.y;
    } else if (strange > CLIPPED.blink && !trail && c.turnT === 0) {
      const [goalX, goalY] = placeFor(body, legs, c);
      c.turnT = anew ? again : flinches;
      c.turnX = goalX - body.x;
      c.turnY = goalY - body.y;
    }
    c.strained = f.early && k === Kind.Volley ? share((Math.min(Math.hypot(c.x - body.x, c.y - body.y), gapOf(c.slack, STRETCH)) - STRETCHED_OUT.from) / (STRETCHED_OUT.to - STRETCHED_OUT.from)) : 0;
    // Out of a jump, after a ball that flies away from them, it is always the back of the hand.
    c.forehand = k !== Kind.Leap && (offset > -step || k === Kind.Overhead || k === Kind.High || k === Kind.Legs || k === Kind.Front);
  }
  return best;
}

/** How many metres they still are from being within `reach` of a ball, `t` seconds after they last changed their mind. Whoever is outside has to come in through the gate first. */
const missing = (f: Flight, body: Body, legs: Legs, x: number, y: number, t: number, reach: number): number =>
  f.gated && body.out ? (timeToReach(body, legs, x, y, reach) - t) * legs.topSpeed : shortBy(body, legs, x, y, t) - reach;

/** How much of their last long step somebody needs to get a racket in front of a smash, 0 to 1, or below 0 when they don't get there at all. */
function stretchFor(f: Flight, i: number, body: Body, legs: Legs, hold: number): number {
  const left = f.t[i]! - body.since - hold;
  const short = missing(f, body, legs, f.x[i]!, f.y[i]!, left, legs.stretch);
  return legs.lunge <= 0 || short > legs.lunge || left - body.delay < short / LAST_DITCH.speed ? -1 : Math.max(0.01, short / legs.lunge);
}

/** Remembers the best ball that they still get to with a last long step: `short` metres out of reach of a stroke, of the `most` that they can add to it. */
function further(kind: ContactKind, i: number, short: number, most: number, good: number): void {
  if (short > most) return;
  const lunge = Math.max(0.01, short / most);
  const score = LAST_DITCH.worth * (1 - LAST_DITCH.less * lunge) * good;
  if (score <= farScore[kind]!) return;
  farScore[kind] = score;
  farIndex[kind] = i;
  farthest[kind] = lunge;
}

/** Metres to where somebody lies after a dive for a ball at this spot. Whoever is still running the other way while they read it also has to turn around (`TURNS` times what they ran by then). */
const TURNS = 1.4;
function flightOf(b: Body, x: number, y: number): number {
  const [dx, dy] = [x - b.x, y - b.y];
  const k = Math.max(0, 1 - DIVES.gap / Math.hypot(dx, dy));
  const ran = TURNS * b.delay;
  return Math.max(k * Math.hypot(dx, dy), Math.hypot(k * dx - b.vx * ran, k * dy - b.vy * ran));
}

/** Whether somebody who dives for a ball at this spot, `time` seconds after they read it, has the speed and the room to roll on: see `ROLLS`. */
function rollsOn(b: Body, x: number, y: number, time: number): boolean {
  const [dx, dy] = [x - b.x, y - b.y];
  const far = Math.hypot(dx, dy);
  if (Math.abs(dy) > ROLLS.across * far || flightOf(b, x, y) < ROLLS.speed * time) return false;
  const [endX, endY] = [x + (dx / far) * ROLLS.room, y + (dy / far) * ROLLS.room];
  return Math.abs(endX) < HALF_WIDTH && Math.abs(endY) < HALF_LENGTH && endY * b.y > 0;
}

/** Remembers the best ball to throw themselves at, `short` metres out of reach of a stroke: see `DIVES`. */
function throwAt(kind: ContactKind, i: number, short: number, body: Body, x: number, y: number, z: number, back: number, legs: Legs): void {
  const much = (short - legs.lunge) / legs.dive;
  const depth = y * back;
  if (much > 1 || z < DIVES.low || z > DIVES.high || depth < DIVES.net || depth > HALF_LENGTH - DIVES.glass || Math.abs(x) > HALF_WIDTH - DIVES.side) return;
  const away = depth - body.y * back;
  if (away > DIVES.back * Math.hypot(away, x - body.x)) return;
  const score = DIVES.worth * (1 - DIVES.less * much) * (0.5 + 0.5 * share(z / 0.4));
  if (score <= thrown.score) return;
  thrown.kind = kind;
  thrown.i = i;
  thrown.score = score;
  thrown.much = Math.max(0.01, much);
}

/** Metres per second towards the net that is no more than a step, and at which somebody is really running. */
const STEPS = 0.8;
const RUNS = 3;
/** Whoever was still walking up when it was hit has come to a stop again this many seconds later, and has not at all until the other. */
const STOPPED = 1.1;
const ROLLING = 0.55;
const last: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** How far they have to run for a ball so far `across` the court and so far up or down it. Of a step into the ball or back from it only this share counts: that is still a stroke with both feet behind it. */
const ALONG = 0.5;
export const ranFor = (across: number, along: number): number => Math.hypot(across, ALONG * along);
/**
 * How much somebody is still walking up to the net while they play a ball that takes `t` seconds, from 0 to 1. `at` is where they were when it was hit:
 * whoever stood still by then is ready for it. `now` is for somebody who is steered, who may just walk on until they have it.
 */
function walkingUp(at: Body, now: Body | null, legs: Legs, t: number, back: number): number {
  const pace = (vy: number): number => share((-vy * back - STEPS) / (RUNS - STEPS));
  const before = pace(at.vy) * share((STOPPED - t) / (STOPPED - ROLLING));
  return now ? Math.max(before, pace(bodyAt(now, legs, Math.max(now.since, t - SWING), last).vy)) : before;
}

/** How much of a half-volley it is. One that only drops down from the net is so slow that there is nothing hard about that. */
const half = (f: Flight, i: number): number => (f.guarded && Math.hypot(f.vx[i]!, f.vy[i]!) < BY_NET.slow ? 0 : halfVolleyOf(f.t[i]! - f.bounceT));

/** The first sample of a flight at which the ball is about to go back over the net. */
function goesFrom(f: Flight, back: number): number {
  let i = Math.min(f.n - 1, Math.floor(f.backT / STEP));
  while (i > 3 && f.stage[i - 1]! > 1 && f.y[i - 1]! * back < LEAP.from) i--;
  return i;
}

/** Whether they can hit that ball for real, or only touch it. */
const cleanly = (f: Flight, i: number, back: number, legs: Legs, slack: number): boolean =>
  slack >= LEAP.time && f.z[i]! <= ARM.reach + LEAP.more * legs.leap - LEAP.tip && steepOf(f.y[i]! * back, f.z[i]!) >= LEAP.steep;

/** The best moments to jump for a ball that goes back over the net, and to reach over the net after it. */
function takeBack(f: Flight, from: number, back: number, body: Body, legs: Legs, hold: number, trail: readonly Body[] | null): void {
  for (let i = from; i < f.n; i++) {
    const [x, y, z] = [f.x[i]!, f.y[i]!, f.z[i]!];
    const depth = y * back;
    if (depth < -HOOK.to || isOutside(x)) break;
    const over = depth < 0;
    if (over ? depth > -HOOK.from || z < HOOK.low || z > HOOK.high : depth < LEAP.to || z < LEAP.low || z > ARM.reach + LEAP.more * legs.leap) continue;
    if (trail && f.t[i]! < body.since + SWING) continue;
    const kind = over ? Kind.Over : Kind.Leap;
    const reach = over ? legs.stretch : LEAP.reach;
    const slack = f.t[i]! - (trail ? reachedAt(trail, body, legs, x, y, reach) : timeToReach(body, legs, x, y, reach)) - hold - legs.unsure;
    if (slack <= 0) continue;
    const at = over ? HOOK : LEAP;
    let score = spare(kind, slack) * (1 - at.less * Math.abs(z - at.best)) * (0.5 + 0.5 * legs.leap);
    if (!over && !cleanly(f, i, back, legs, slack)) score *= LEAP.touch;
    if (score <= bestScore[kind]!) continue;
    bestScore[kind] = score;
    bestIndex[kind] = i;
    bestSlack[kind] = slack;
  }
}

/** The best moment to step in for a ball that hangs above the net and to tap it down behind it, see `HANGS`: steep, and with time to spare. */
function stepIn(f: Flight, back: number, body: Body, legs: Legs, hold: number, read: number, trail: readonly Body[] | null): void {
  if ((trail?.[0] ?? body).y * back > HANGS.from) return;
  for (let i = 3; i < f.n && f.stage[i] === 0; i++) {
    const depth = f.y[i]! * back;
    if (depth < (legs.pounces > 0 ? HANGS.nearest : HANGS.near)) continue;
    if (depth > HANGS.far) break;
    const [x, z] = [f.x[i]!, f.z[i]!];
    const steep = steepOf(depth, z);
    if (z < HANGS.low || z > ARM.reach || steep < HANGS.steep || isOutside(x) || Math.hypot(f.vx[i]!, f.vy[i]!, f.vz[i]!) > HANGS.fast) continue;
    if (trail && f.t[i]! < body.since + SWING) continue;
    if (reflexOf(f.t[i]! - read - armTime(Math.min(legs.stretch, Math.hypot(x - body.x, f.y[i]! - body.y)), z), f.ready) > legs.pounces) continue;
    const slack = f.t[i]! - (trail ? reachedAt(trail, body, legs, x, f.y[i]!) : timeToReach(body, legs, x, f.y[i]!, legs.stretch)) - hold - legs.taps;
    if (slack < spareFor(legs)) continue;
    const score = spare(Kind.Tap, slack) * (0.6 + 0.4 * share((steep - HANGS.steep) / 0.6)) * Math.min(1, heightScore(Kind.Overhead, Math.max(ARM.from, z), f.arm));
    if (score <= bestScore[Kind.Tap]!) continue;
    bestScore[Kind.Tap] = score;
    bestIndex[Kind.Tap] = i;
    bestSlack[Kind.Tap] = slack;
  }
}

/** Whether the last wall that the ball touched before `t` was one at the side. */
function offSide(f: Flight, t: number): boolean {
  let side = false;
  for (let e = 0; e < f.events && f.evT[e]! <= t; e++) if (f.evKind[e] === Ev.Glass || f.evKind[e] === Ev.Mesh) side = Math.abs(f.evY[e]!) < HALF_LENGTH - 0.2;
  return side;
}

/** How late somebody is for a ball, from 0 to 1. Late means stretched. */
const lateness = (slack: number): number => (slack < 0.35 ? 1 - slack / 0.35 : 0);
/** Metres from the body to the ball for somebody who had to run for it, and who can reach `most`. */
const gapOf = (slack: number, most: number): number => COMFORT_REACH + (most - COMFORT_REACH) * lateness(slack);
/** Metres between the body and a ball out of the air from which an arm is so straight that it can't swing any more, and at which nothing is left of that. */
export const STRETCHED_OUT = { from: 0.9, to: 1.4 };

/** Puts the body where it stands when it plays this contact. */
export function standAt(body: Body, legs: Legs, c: Contact): void {
  const beyond = isOutside(c.x);
  const own = Math.sign(body.y);
  if (beyond !== (body.out ?? false)) throughGate(body, c.x, c.y);
  const dx = c.x - body.x;
  const dy = c.y - body.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  // Late means stretched, and stretched means still falling forward after the hit.
  const late = lateness(c.slack);
  const most = c.dive > 0 ? DIVES.gap : c.kind === Kind.Front ? FRONT.reach : c.kind === Kind.Legs ? LEGS.reach : STRETCH + (c.kind === Kind.Behind ? BEHIND.reach : 0) + c.lunge * legs.lunge * (c.kind === Kind.Behind ? BEHIND.lunge : 1);
  // Between the legs they stand over it.
  const least = c.kind === Kind.Legs || c.kind === Kind.Front ? 0 : COMFORT_REACH;
  const gap = least + (most - least) * late;
  if (dist > gap) {
    const k = (dist - gap) / dist;
    body.x += dx * k;
    body.y += dy * k;
    const v = (late * legs.topSpeed * (c.dive > 0 ? 0 : c.lunge > 0 ? LAST_DITCH.falls : 0.8)) / dist;
    body.vx = dx * v;
    body.vy = dy * v;
  } else {
    body.vx *= 0.2;
    body.vy *= 0.2;
  }
  if (beyond) {
    body.x = outerX(body.x);
    body.y = outerY(body.y);
    return;
  }
  body.x = Math.max(-HALF_WIDTH + 0.3, Math.min(HALF_WIDTH - 0.3, body.x));
  const m = HALF_LENGTH - 0.3;
  body.y = Math.max(-m, Math.min(m, body.y));
  if (c.kind !== Kind.Leap && c.kind !== Kind.Over && c.kind !== Kind.Tap) return;
  // The ball may go over the net, but nobody runs into it.
  body.y = own * Math.max(SHORT_OF_NET, body.y * own);
  body.vy = 0;
}
/** After the hit whoever rolls on ends up on the other side of the ball than where `standAt` had them. */
export function rollOn(body: Body, c: Contact): void {
  const [dx, dy] = [c.x - body.x, c.y - body.y];
  const k = ROLLS.past / Math.max(0.01, Math.hypot(dx, dy));
  body.x = c.x + dx * k;
  body.y = c.y + dy * k;
}
/** Whether their partner, as they stand at the hit, leaves them the room for that. */
export function roomToRoll(body: Body, c: Contact, mate: Body): boolean {
  const ends = { ...body };
  rollOn(ends, c);
  return Math.hypot(mate.x - ends.x, mate.y - ends.y) > ROLLS.mate;
}
/** Metres from the net to the middle of somebody who reaches over it. */
export const SHORT_OF_NET = 0.45;

/** The place where this body would stand to play this contact. */
export function placeFor(body: Body, legs: Legs, c: Contact): [number, number] {
  const b = { ...body };
  standAt(b, legs, c);
  return [b.x, b.y];
}
