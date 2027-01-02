/**
 * Balls that somebody only just doesn't get (Jesse, 31 December: "when a ball is barely out of reach, the player should still make a kind of movement to
 * attempt to play the ball"). The engine says who gets a ball, and this looks at the ones that go past somebody: when it is nearest, how much they
 * are short, and what they do about it. They throw themselves at it, they jump for it, or they do nothing, because it is too far away. All of it is only looks.
 */
import { HALF_LENGTH, HALF_WIDTH, netHeight } from '../sim/court.ts';
import { STRETCH, isOutside, type Spot } from '../sim/movement.ts';

/** A place on the court, `z` metres up. */
export interface Place { x: number; y: number; z: number }

/** A ball that somebody tries for and doesn't get. */
export interface Try {
  /** Seconds after the ball was hit at which it is nearest, and the racket as far as it gets. For a tap: when the racket hits the net. */
  u: number;
  /** `reach`: a last long step beside or in front of them. `jump`: straight up. `tap`: they let it go, and tap their racket into the net, once: that is how good players say "too good". */
  how: 'reach' | 'jump' | 'tap';
  /** Where the ball is then, and where the racket gets. */
  ball: Place;
  at: Place;
  /** How many metres they were short, or 0 when it died within their reach. */
  short: number;
  /** How much of their last long step they need, from 0 to 1. */
  much: number;
  /** It comes back over the net after a smash, so it comes from behind. */
  home: boolean;
  /** Seconds after the ball was hit from which they could know where it goes. */
  knows: number;
}

/** One ball on its way past one player. */
export interface Passing {
  ball: (u: number) => readonly [number, number, number, number];
  me: (u: number) => Spot;
  /** Seconds after the hit between which somebody may try for it, and when it bounces for the first time on their side. */
  from: number;
  until: number;
  bounce: number;
  /** From when on they can know where it goes: at once, or when the fence has thrown it somewhere else. */
  knows: number;
  /** Nobody gets it. Otherwise their partner does, at `until`. */
  last: boolean;
  /** It flies out. */
  flies: boolean;
  /** A smash that they can only stop on its way to the glass, because it goes home or out from there: when it gets there. Until then they also try for it in the air at the back, and only what they couldn't try for before the glass they try for after it. */
  stabs?: number;
  /** It dies where it touched the fence. Then nobody gets it, however near to it they stand: it drops before they have seen that. */
  drops: boolean;
  /** A smash that flies back over the net: when it is over it. Only for whoever is the nearest one to it. */
  home: number | null;
  /** 0 for a master and 1 for a level 8, and how much of a master they are at jumping for a ball like that. */
  green: number;
  leap: number;
  /** They play at level 0, and tap the net for a ball that is too good. */
  masters: boolean;
}

/** Up to so many metres short a ball is only just out of reach. */
export const BARELY = 0.65;
/** A ball that drops so many metres closer than that is at their feet, and nobody makes a long step for it. */
const AT_FEET = 0.3;
/** Metres between the middle of the racket and the ball, at least. */
const MISSES = 0.3;
/** The shoulder of the racket, and how much of the way down to a low ball somebody gets for nothing by bending over. */
const SHOULDER = 1.4;
const BENDS = 0.35;
/** Seconds that everybody needs to see where a ball goes and throw themselves at it, and how hard they push off, in metres per second per second. */
const SEES = 0.34;
const PUSHES = 9;
/** Metres that a last long step brings them at the most. */
const FURTHEST = 0.5;
/** Closer to the net than this somebody takes a ball out of the air. Whoever stands further back lets it bounce first. */
const VOLLEYS = 5;
/** Whoever still stands there after so many seconds, and goes slower than this, has seen that a ball flies out and lets it go. */
const LETS_GO = { after: 0.7, slow: 1 } as const;
/** Their partner has to have it so many seconds later: when it is there at the same time it is simply the partner's ball. */
const LATER = 0.4;
/** This high up a racket gets beside them, and in a jump for a ball that is more above them than beside them: for a master, and how much less at level 8. */
const BESIDE = 2;
const TOP = { best: 2.95, green: 0.35 } as const;
/** How far beside or in front of them the racket still gets in a jump. */
const ASIDE = 0.85;
/** How much higher good players get to a smash that comes back over the net than to any other ball: see `LEAP` in the engine. */
const LEAPS = 0.4;
/** Metres from the net and beside the ball in which somebody taps the net, and how fast they may still go shortly before it: nobody does that on the run. */
const TAPS = { deep: 1.9, wide: 2.5, fast: 1 } as const;
/**
 * How many seconds after the ball has flown over them they do that. For one that they only just can't get to they wait until it has. The further it is out of reach, the sooner they
 * know: this many metres short it is so obvious that they don't even wait for the ball (Jesse, 1 January). But they have to stand there by then, for so many
 * seconds, and who gets there so much later than the ball doesn't do it any more.
 */
const GIVES_IN = { doubts: 0.3, sure: -0.26, from: 0.75, to: 1.4, stands: 0.55, latest: 0.5 } as const;
/** Metres under the top of the net where the middle of the racket hits it: all of the head is under the tape. */
const IN_NET = 0.27;
/** And how much later or earlier, and higher or lower, one tap is than the other. */
const NOT_ALIKE = { late: 0.07, high: 0.02 } as const;
/** Metres before the net that they are under a ball which comes from behind when they can still see it. */
const UNDER = 0.3;

const EVERY = 0.02;
/** Every ball is another one, so how far they were `short` of it serves as the dice: from -1 to 1, another one for every `by`. */
export const dice = (short: number, by: number): number => ((short * by) % 1) * 2 - 1;
/** How far a ball in this place is out of reach. */
const shortOf = (me: Spot, x: number, y: number, z: number): number =>
  Math.hypot(Math.hypot(x - me.x, y - me.y), z > SHOULDER ? z - SHOULDER : BENDS * (SHOULDER - z)) - STRETCH;

/** What somebody does for a ball that goes past them, or null when they get it, when it is too far away or when there is no time. */
export function tryFor(p: Passing): Try | null {
  if (p.home !== null) return comesHome(p, p.home);
  let least = Infinity;
  let u = -1;
  for (let v = Math.max(p.knows + SEES, p.from); v <= p.until; v += EVERY) {
    if (p.stabs !== undefined && v > p.stabs && least <= BARELY) break;
    const [, x, y, z] = p.ball(v);
    const me = p.me(v);
    if (me.out || isOutside(x) || isOutside(me.x) || y * me.y <= 0) continue;
    // Nobody at the back takes it out of the air, and what bounces at their partner's feet is not theirs.
    if (v < p.bounce ? p.stabs === undefined && Math.abs(me.y) > VOLLEYS : !p.last) continue;
    const short = shortOf(me, x, y, z);
    if (short < least) [least, u] = [short, v];
  }
  if (least <= (p.drops || p.stabs !== undefined ? -AT_FEET : 0) || least > BARELY || (!p.last && p.until - u < LATER)) return null;
  const me = { ...p.me(u) };
  if (p.flies && u - p.knows > LETS_GO.after && Math.hypot(me.vx, me.vy) < LETS_GO.slow) return null;
  const [, x, y, z] = p.ball(u);
  const [dx, dy] = [x - me.x, y - me.y];
  const far = Math.max(0.01, Math.hypot(dx, dy));
  /** How far they get in that time. */
  const goes = Math.min(FURTHEST, 0.5 * PUSHES * Math.max(0, u - p.knows - 0.1) ** 2);
  const to = (d: number, z: number): Place => ({ x: inside(me.x + (dx / far) * d, HALF_WIDTH), y: inside(me.y + (dy / far) * d, HALF_LENGTH), z });
  const ball = { x, y, z };
  if (z - SHOULDER < far) {
    const d = Math.min(far - MISSES, STRETCH - 0.15 + goes);
    return { u, how: 'reach', ball, at: aside(p, u, to(d, Math.max(0.12, Math.min(z, BESIDE)))), short: Math.max(0, least), much: clamp((d - 1.2) / 0.6), home: false, knows: p.knows };
  }
  const d = Math.min(far, ASIDE + 0.6 * goes);
  // As close to it as the arm gets, and short of it in any case.
  const top = Math.min(z, TOP.best - TOP.green * p.green - 0.3 * (d / ASIDE) ** 2);
  const off = Math.hypot(far - d, z - top);
  return { u, how: 'jump', ball, at: to(d, off < MISSES ? top - (MISSES - off) : top), short: Math.max(0, least), much: 0, home: false, knows: p.knows };
}

/** The same for a smash that flies back over the net, over whoever ran in for it: they jump when that makes sense. When it doesn't, a master taps the net, and anybody else looks after it. */
function comesHome(p: Passing, over: number): Try | null {
  let u = over;
  while (u > SEES && Math.abs(p.ball(u)[2]) < Math.abs(p.me(u).y) - UNDER) u -= EVERY;
  const me = { ...p.me(u) };
  if (me.out || Math.abs(me.y) > VOLLEYS) return null;
  const [, x, y, z] = p.ball(u);
  const ball = { x, y, z };
  const [dx, dy] = [x - me.x, y - me.y];
  const short = Math.hypot(dx, Math.max(0, z - SHOULDER - LEAPS * p.leap)) - STRETCH;
  if (short <= BARELY) {
    const beside = Math.max(-ASIDE, Math.min(ASIDE, dx));
    const top = Math.min(z - MISSES, TOP.best - TOP.green * p.green);
    return { u, how: 'jump', ball, at: { x: inside(me.x + beside, HALF_WIDTH), y: me.y + dy, z: top }, short, much: 0, home: true, knows: 0 };
  }
  if (!p.masters || Math.abs(dx) > TAPS.wide) return null;
  const sure = clamp((short - GIVES_IN.from) / (GIVES_IN.to - GIVES_IN.from));
  let then = u + GIVES_IN.doubts + (GIVES_IN.sure - GIVES_IN.doubts) * sure + NOT_ALIKE.late * dice(short, 97);
  const goes = (v: number): boolean => Math.hypot(p.me(v).vx, p.me(v).vy) > TAPS.fast;
  // All that time, and not only at the start of it: who turns around to run after the ball stops for a moment as well.
  for (let v = then - GIVES_IN.stands; v < then; v += EVERY) {
    if (goes(v)) then = v + EVERY + GIVES_IN.stands;
    if (then > u + GIVES_IN.latest + EVERY) return null;
  }
  const stands = p.me(then);
  if (Math.abs(stands.y) > TAPS.deep) return null;
  return { u: then, how: 'tap', ball, at: { x: stands.x, y: 0, z: netHeight(stands.x) - IN_NET + NOT_ALIKE.high * dice(short, 61) }, short, much: 0, home: true, knows: 0 };
}

/** Seconds before and after that moment in which the ball doesn't go through the racket either. */
const PASSES = { from: -0.2, to: 0.45 } as const;
/** Whoever ran for it doesn't stand still at once, and the racket goes along with this share of what the body still does. */
const SLIDES = 0.45;
/** The same place, but beside the way of the ball when that comes straight at it: a ball that is dead rolls on. Or when the racket slides on into one that hardly moves any more. */
function aside(p: Passing, u: number, at: Place): Place {
  const out = { ...at };
  const from = { ...p.me(u) };
  /** Where the ball is then, for a racket that hasn't moved since. */
  const ballAt = (v: number): [number, number, number] => {
    const [, x, y, z] = p.ball(v);
    if (v <= u) return [x, y, z];
    const me = p.me(v);
    return [x - SLIDES * (me.x - from.x), y - SLIDES * (me.y - from.y), z];
  };
  for (let n = 0; n < 4; n++) {
    let [near, when] = [MISSES, -1];
    for (let v = u + PASSES.from; v <= u + PASSES.to; v += EVERY) {
      const [x, y, z] = ballAt(v);
      const far = Math.hypot(x - out.x, y - out.y, z - out.z);
      if (far < near - 1e-3) [near, when] = [far, v];
    }
    if (when < 0) return out;
    const [x1, y1] = ballAt(when + EVERY);
    const [x, y, z] = ballAt(when);
    const long = Math.max(1e-6, Math.hypot(x1 - x, y1 - y));
    // Square to where the ball goes, to the side where the racket is.
    let [sx, sy] = [-(y1 - y) / long, (x1 - x) / long];
    if ((out.x - x) * sx + (out.y - y) * sy < 0) [sx, sy] = [-sx, -sy];
    const [is, wants] = [(out.x - x) * sx + (out.y - y) * sy, Math.sqrt(Math.max(0, MISSES * MISSES - (z - out.z) ** 2))];
    out.x = inside(out.x + sx * Math.max(0.01, wants - is), HALF_WIDTH);
    out.y = inside(out.y + sy * Math.max(0.01, wants - is), HALF_LENGTH);
  }
  return out;
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** The racket stays off the glass and the fence: metres from its middle, with half a head and a bit more around it. */
const HEAD = 0.2;
const inside = (v: number, half: number): number => Math.max(HEAD - half, Math.min(half - HEAD, v));
