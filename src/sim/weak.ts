import { Kind, type Contact } from './contact.ts';
import { netHeight } from './court.ts';
import type { Launch } from './physics.ts';
import type { Rng } from './rng.ts';
import { caught, flightTime, intoNet, type Stroke } from './shots.ts';
import type { Shot } from './types.ts';

/**
 * A ball that they would have missed often still comes back, only weakly (Jesse: "the return ball should just be a bit worse and not against the glass. Like the ball should just be a bit high over the net so it can easily be punished. Or it be a
 * short lob, and then a smash follows"). Somebody who is in trouble doesn't swing on and hit it out: they feel that it goes wrong, and only get it back over the net.
 *
 * `hard` is how often that works for a level 0 on a ball that is all of the trouble, and `plain` on an easy one, where a miss is a miss. A ball counts as trouble `from` so many times the spread that this stroke has on an easy ball, and in full at `to`.
 * `swings` is the share that is gone for a swing with everything in it: whoever goes for it that hard can't hold back any more. `green` is the share that a level 8 lacks.
 * In a dive that is all there is to it, with their belly nearly on the floor, so there it works only `dives` times as often.
 */
export const KEPT = { hard: 0.7, plain: 0.4, from: 1.1, to: 2.2, swings: 0.6, green: 0.45, dives: 0.4 };

/** The chance that somebody gets a ball back that goes wrong. `f` is the spread of this stroke on this ball (`spreadFactor`), `green` how far they still have to come. */
export function keptOf(c: Contact, s: Stroke, f: number, green: number): number {
  if (caught(c) || c.kind === Kind.Serve || c.kind === Kind.Outside || c.kind === Kind.Legs || c.kind === Kind.Front || intoNet(c, s.spec.name)) return 0;
  const hard = Math.max(0, Math.min(1, (f / s.spread - KEPT.from) / (KEPT.to - KEPT.from)));
  return (KEPT.plain + (KEPT.hard - KEPT.plain) * hard) * (1 - KEPT.swings * s.daring) * (1 - KEPT.green * green) * (c.dive > 0 ? KEPT.dives : 1);
}

/**
 * What it becomes then, seen from the net on the side of the others, in metres. `floats`: a ball that hangs `up` over the net, more or less, comes down `deep` and goes `pace` m/s. `lob`: a lob that falls short, `top` high. `short` is for whoever plays it off a glass of their own first.
 * From further than `from` behind their own net it is a lob `often`, and closer `seldom`.
 */
export const WEAK = {
  float: { up: [0.7, 1.5], deep: [4, 7], pace: [12, 15.5] },
  lob: { top: [3.7, 5], deep: [3.2, 5.8], from: 5, often: 0.28, seldom: 0.1 },
  high: { up: [0.45, 1.1], deep: [5, 7.6], pace: [11, 14] },
  short: { deep: [3.4, 5.6] },
  /** Nobody gets one back this far to the side, in metres from the middle. */
  aside: 3.7,
} as const;

/** A weak ball: what it looks like for whoever has to play it, where it comes down and how long that takes. */
export interface Weak {
  shot: Shot;
  tx: number;
  ty: number;
  time: number;
}
const weak: Weak = { shot: 'ground', tx: 0, ty: 0, time: 0 };
const G = 9.81;

/** The weak ball that comes of the stroke `s` at `c`, when the ball `l` would have been a miss. `dir` is the way to the net, and `tx` where it was meant to go. */
export function weakly(c: Contact, s: Stroke, l: Launch, tx: number, dir: number, rng: Rng): Weak {
  const between = ([low, high]: readonly [number, number]): number => low + (high - low) * rng.next();
  const name = s.spec.name;
  const own = Math.abs(c.y);
  weak.shot = name;
  if (name === 'boast' || name === 'sidewall') {
    weak.tx = tx * 0.7;
    weak.ty = dir * between(WEAK.short.deep);
    weak.time = flightTime(c, s, weak.tx, weak.ty);
    return weak;
  }
  const above = c.z > 1.7 && own < 7;
  const lob = s.apex > 0 || (!above && rng.next() < (own > WEAK.lob.from ? WEAK.lob.often : WEAK.lob.seldom));
  const how = lob ? WEAK.lob : above ? WEAK.high : WEAK.float;
  const deep = between(how.deep);
  // It goes the way that it was going, as far as that is still in the court.
  const x = c.x + (l.vx / Math.max(1, Math.abs(l.vy))) * (own + deep);
  weak.tx = Math.max(-WEAK.aside, Math.min(WEAK.aside, x));
  weak.ty = dir * deep;
  if (lob) {
    weak.shot = 'lob';
    const top = Math.max(c.z + 1, between(WEAK.lob.top));
    weak.time = Math.sqrt((2 * (top - c.z)) / G) + Math.sqrt((2 * top) / G);
    return weak;
  }
  const { up, pace } = above ? WEAK.high : WEAK.float;
  const share = own / (own + deep);
  const need = netHeight(c.x + (weak.tx - c.x) * share) + between(up) - c.z * (1 - share);
  weak.time = Math.max(Math.hypot(weak.tx - c.x, own + deep) / between(pace), need > 0 ? Math.sqrt((2 * need) / (G * share * (1 - share))) : 0);
  return weak;
}
