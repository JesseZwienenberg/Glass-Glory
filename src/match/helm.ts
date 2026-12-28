/** Turns what a finger says into places to run to, no more often than needed: every one of them is kept with the match. */
import { HALF_WIDTH, facing, teamOf } from '../sim/court.ts';
import { isOutside, type Spot } from '../sim/movement.ts';
import { clampSpot } from './options.ts';

/**
 * Run in a direction on court for as long as it lasts (`push`), stand still while it is held (`stay`), or run to a place (`to`).
 * `off` when the finger has been lifted. `pace` is the share of my speed: a stick that is pushed a little is for a small step.
 */
export type Steering = { kind: 'push'; x: number; y: number; pace?: number } | { kind: 'to'; x: number; y: number } | { kind: 'stay' | 'off' };

/** The share of my speed at which I go my own way while nobody touches the stick. My own ball may ask for more: see `Session.way`. */
export const WALK = 0.55;

/** Metres that a goal has to move, and seconds that have to go by, before it is worth telling. */
const WORTH = 0.25;
const PATIENCE = 0.05;
/** The same for the share of my speed: a thumb that trembles is not in more of a hurry. */
const FASTER = 0.1;
/** How far somebody still gets while they stop, in seconds of the speed they have. */
const BRAKE = 0.12;
/** Nobody can go on this close to where they may not go, so they go along it. */
const AGAINST = 0.12;
/** This much of a push doesn't count: about one degree. */
const HAIR = 0.02;
/** The share of my speed from which somebody who stands still at an edge sets off along it: a bit more than it takes to go on, for a thumb that trembles. */
const STARTS_AT = 0.3;
/** How much of a push has to go along that edge before it is a wish to go along it. Nobody holds a thumb straight to the degree. */
const STRAIGHT = 0.34;

/** A place to go to, and the share of my speed for it. */
export type Way = readonly [x: number, y: number, pace: number];

/** I may leave the court on this side, -1 or 1, and this is the place to be there. */
export interface Exit {
  side: 1 | -1;
  x: number;
  y: number;
}
/** How much of a push has to go to that side, or to the gate, before it is a wish to go out. */
const LEANS = 0.55;
const TO_GATE = 0.8;

/**
 * Where a push takes me when the ball has gone out over the side. Whoever pushes that way, or to the gate, goes out through it without
 * having to steer around the corner, and to the ball as long as they don't push away from it. Null when it is a push like any other.
 */
function abroad(team: number, me: { x: number; y: number }, x: number, y: number, exit: Exit): [number, number] | null {
  const { side } = exit;
  const own = -facing(team);
  const long = Math.hypot(x, y);
  const along = (tx: number, ty: number): number => ((tx - me.x) * x + (ty - me.y) * y) / (long * Math.max(0.01, Math.hypot(tx - me.x, ty - me.y)));
  if (!isOutside(me.x)) return x * side > LEANS * long || along(side * HALF_WIDTH, own * 0.5) > TO_GATE ? [exit.x, exit.y] : null;
  if (Math.hypot(exit.x - me.x, exit.y - me.y) > 0.3 && along(exit.x, exit.y) > 0) return [exit.x, exit.y];
  // Back in, to a place on that side of the court.
  if (x * side < -LEANS * long) return clampSpot(team, side * 3 + (x / long) * 2, own * 2.5 + (y / long) * 6);
  return clampSpot(team, me.x + x * 4, me.y + y * 4, side);
}

/**
 * The furthest place in this direction, and the share of the push that takes me there. Against the edge of my half I go along it, only as
 * fast as the push goes that way: whoever pushes on at the net wants to stay at the net, and not to run along it.
 */
export function wayOut(seat: number, me: { x: number; y: number }, x: number, y: number, exit: Exit | null = null): Way {
  const team = teamOf(seat);
  const out = exit && abroad(team, me, x, y, exit);
  if (out) return [...out, 1];
  // A push along the edge that points at it for a hair is along it: over that hair there is nowhere to go.
  const long = Math.hypot(x, y);
  if (Math.abs(x) < HAIR * long) x = 0;
  if (Math.abs(y) < HAIR * long) y = 0;
  const far = (dx: number, dy: number): [number, number] => {
    const [lx, ly] = clampSpot(team, me.x + dx * 30, me.y + dy * 30);
    const share = Math.min(dx === 0 ? 1 : (lx - me.x) / (dx * 30), dy === 0 ? 1 : (ly - me.y) / (dy * 30));
    return [me.x + dx * 30 * Math.max(0, share), me.y + dy * 30 * Math.max(0, share)];
  };
  const [bx, by] = clampSpot(team, me.x + x, me.y + y);
  const blockedX = x !== 0 && Math.abs(bx - me.x) < AGAINST * Math.abs(x);
  const blockedY = y !== 0 && Math.abs(by - me.y) < AGAINST * Math.abs(y);
  if (!blockedX && !blockedY) return [...far(x, y), 1];
  const along = (blockedX ? 0 : Math.abs(x)) + (blockedY ? 0 : Math.abs(y));
  const share = (along / long - STRAIGHT) / (1 - STRAIGHT);
  return share < FASTER ? [me.x, me.y, 0] : [...far(blockedX ? 0 : x, blockedY ? 0 : y), share];
}

/** A place where I can take the ball that comes to me, where the ball is then, and how comfortable that is from 0 to 1. */
export interface Take {
  x: number;
  y: number;
  ballX: number;
  ballY: number;
  comfort: number;
}

/** Seconds after their hit in which a thumb cannot be about that ball yet: nobody sees it and moves sooner. */
const REACTS = 0.22;
/** From this turn of the thumb on it says something new (the cosine of 35 degrees). */
const TURNS = 0.82;
/** A push that is at most this far off the way to a place for my ball is a push to that place (the cosine of 60 degrees). */
const MEANS = 0.5;
/** Metres. A place that is closer than this lies in no direction. */
const HERE = 0.3;

/** A place that my thumb already pointed at before their hit may be this much less comfortable than the first one. */
const NO_WORSE = 0.15;
/** Metres. A tap this close to such a place, or to the ball, means that place. */
const CLOSE_BY = 1;

/** How much two directions agree, from -1 to 1. No direction at all agrees with nothing. */
const agree = (ax: number, ay: number, bx: number, by: number, least = 0): number => {
  const [a, b] = [Math.hypot(ax, ay), Math.hypot(bx, by)];
  return a <= least || b === 0 ? -1 : (ax * bx + ay * by) / (a * b);
};

/** The place that is closest to where it was: they move a little with every step I make. */
const near = (takes: readonly Take[], to: Take): Take => takes.reduce((a, b) => (Math.hypot(b.x - to.x, b.y - to.y) < Math.hypot(a.x - to.x, a.y - to.y) ? b : a));

type Push = Extract<Steering, { kind: 'push' }>;

export class Helm {
  /** Null while I go where I go by myself. */
  wish: Steering | null = null;
  private ball = NaN;
  /** Nobody has heard of this wish yet. */
  private fresh = false;
  private told: { t: number; x: number; y: number; pace: number; still?: boolean } | null = null;
  /**
   * What my thumb has said about the ball that is in the air: `was` is the push that it had before anybody could see that ball, `new`
   * that it has said something since, `from` where I was when it was hit, and `to` the place it sent me to, with the push for that.
   */
  private about: { hit: number; was: Push | null; new: boolean; from: { x: number; y: number }; to: { take: Take; push: Push } | null } | null = null;
  private readonly seat: number;

  constructor(seat: number) {
    this.seat = seat;
  }

  set(how: Steering): void {
    // A tap that was only a way to let go changes nothing.
    if (how.kind === 'off' && !this.wish) return;
    if (how.kind !== this.wish?.kind || how.kind === 'to') this.told = null;
    this.wish = how;
    this.fresh = true;
  }

  /** A new point: every point has its own clock, so a ball of the last one can be as old as this one. */
  begin(): void {
    this.ball = NaN;
    this.about = null;
  }

  /** The place I was sent to with a tap, as long as it lasts. */
  get goal(): { x: number; y: number } | null {
    return this.wish?.kind === 'to' && this.told ? this.told : null;
  }

  /** Nobody touches the stick. */
  get idle(): boolean {
    return !this.wish || this.wish.kind === 'off';
  }

  /** The place where I am going to take the ball that is in the air, or null when my thumb sends me somewhere else. */
  get fetches(): { x: number; y: number } | null {
    return this.fetching ? this.told : null;
  }
  private fetching = false;

  /**
   * What my thumb says about my own ball: to go my own way (`own`), a place to take it, or null when it sends me somewhere else.
   *
   * At the net there is less than half a second between their hit and mine, and no thumb is that quick. So what it pushed before says
   * nothing about this ball, and I set off for it by myself, unless it already points to a place that is as good: whoever hangs back
   * wants to wait for the glass. As soon as the thumb says something new it counts again: a push towards a place where I can take the
   * ball goes to that place and waits there, any other push is a run like any other, and stopping after that is standing still.
   */
  private hear(t: number, hit: number, me: Spot, takes: readonly Take[]): 'own' | Take | null {
    const { wish } = this;
    const about = this.about!;
    if (wish?.kind === 'to') {
      about.new = true;
      return takes.find((a) => Math.min(Math.hypot(a.x - wish.x, a.y - wish.y), Math.hypot(a.ballX - wish.x, a.ballY - wish.y)) < CLOSE_BY) ?? null;
    }
    const { to, from } = about;
    const push = wish?.kind === 'push' ? wish : null;
    const old = t - hit < REACTS;
    if (old) about.was = push;
    else if (!push) {
      // Whoever chose where to take it and lets go still means that.
      if (to) return near(takes, to.take);
      if (about.new && wish?.kind === 'stay') return null;
      about.was = null;
      about.new = false;
    } else if (!about.was || agree(about.was.x, about.was.y, push.x, push.y) <= TURNS) about.new = true;
    if (!push) return 'own';
    // Once it has sent me to a place I stay there, until the thumb turns.
    if (to && agree(to.push.x, to.push.y, push.x, push.y) > TURNS) return (to.take = near(takes, to.take));
    about.to = null;
    if (!about.new && !old) return 'own';
    let best = MEANS;
    for (const take of about.new ? takes : takes.filter((a) => a.comfort >= takes[0]!.comfort - NO_WORSE)) {
      // I may be there already by the time that the thumb comes, so it also counts where I came from. And people push to the ball itself.
      const how = Math.max(...(about.new ? [from, me] : [from]).flatMap((a) => [[take.x, take.y], [take.ballX, take.ballY]].map(([x, y]) => agree(x! - a.x, y! - a.y, push.x, push.y, HERE))));
      if (how <= best) continue;
      best = how;
      about.to = { take, push };
    }
    return (about.to as { take: Take } | null)?.take ?? (about.new ? null : 'own');
  }

  /**
   * Whoever doesn't touch the stick goes their own way, which is asked for once for every ball and every time that the stick is let go:
   * see `Session.way`. `takes` are the places for a ball of my own, and then the thumb only counts when it says something new. `known` is
   * the last moment at which my own way changed.
   */
  stroll(t: number, hit: number, me: Spot, own: (slow: number) => Way, exit: Exit | null = null, takes: readonly Take[] = [], known = hit): Way | null {
    if (!this.idle && !takes.length) return this.next(t, hit, me, exit);
    if (takes.length && this.about?.hit !== hit) {
      this.about = { hit, was: null, new: false, from: { x: me.x, y: me.y }, to: null };
      // A tap from before this ball is over.
      if (this.wish?.kind === 'to' && !this.fresh) this.wish = null;
    }
    const heard = takes.length && (!this.idle || this.about!.to) ? this.hear(t, hit, me, takes) : 'own';
    if (heard === null) return this.next(t, hit, me, exit);
    this.fetching = takes.length > 0;
    this.fresh = false;
    if (this.told && hit === this.ball && (heard === 'own' ? this.told.t >= known : Math.hypot(heard.x - this.told.x, heard.y - this.told.y) < WORTH)) return null;
    this.ball = hit;
    // With a thumb on the stick I am in a hurry for my own ball.
    const [wx, wy, pace] = heard === 'own' ? own(this.idle ? WALK : 1) : [heard.x, heard.y, 1];
    const [x, y] = clampSpot(teamOf(this.seat), wx, wy, Math.sign(wx));
    this.told = { t, x, y, pace };
    return [x, y, pace];
  }

  /**
   * Where I am sent at this moment, or null when nothing changes. `hit` says which ball is in the air: the next one ends everything
   * but a finger that is still there. `exit` when I may leave the court. A ball that is mine goes through `stroll`.
   */
  next(t: number, hit: number, me: Spot, exit: Exit | null = null): Way | null {
    this.fetching = false;
    if (hit !== this.ball) {
      this.ball = hit;
      this.told = null;
      if (!this.fresh && (this.wish?.kind === 'to' || this.wish?.kind === 'off')) this.wish = null;
    }
    this.fresh = false;
    const { wish, told } = this;
    if (!wish || (told && (wish.kind !== 'push' || t - told.t < PATIENCE))) return null;
    const team = teamOf(this.seat);
    const push = wish.kind === 'push' ? wish : null;
    const way = push && wayOut(this.seat, me, push.x, push.y, exit);
    const goes = way !== null && way[2] > 0;
    // Stopping is said once: asked again, the place where I come to a stop would run ahead of me. And a thumb that trembles between
    // staying and going along the edge stays.
    if (push && told?.still && way![2] < STARTS_AT) return null;
    const pace = goes ? Math.round(way[2] * (push!.pace ?? 1) * 100) / 100 : 1;
    const [x, y] = goes ? way
      : wish.kind === 'to' ? clampSpot(team, wish.x, wish.y, exit?.side)
        // Whoever stands outside stays there.
        : clampSpot(team, me.x + me.vx * BRAKE, me.y + me.vy * BRAKE, isOutside(me.x) ? Math.sign(me.x) : 0);
    if (told && Math.abs(pace - told.pace) < FASTER && Math.hypot(x - told.x, y - told.y) < WORTH) return null;
    this.told = { t, x, y, pace, still: !goes && wish.kind !== 'to' };
    return [x, y, pace];
  }
}
