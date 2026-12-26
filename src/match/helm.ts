/** Turns what a finger says into places to run to, no more often than needed: every one of them is kept with the match. */
import { teamOf } from '../sim/court.ts';
import type { Spot } from '../sim/movement.ts';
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
/** How far somebody still gets while they stop, in seconds of the speed they have. */
const BRAKE = 0.12;
/** Nobody can go on this close to where they may not go, so they go along it. */
const AGAINST = 0.12;

/** A place to go to, and the share of my speed for it. */
export type Way = readonly [x: number, y: number, pace: number];

/** The furthest place in this direction, along the edge of my half when I stand against it. */
export function wayOut(seat: number, me: { x: number; y: number }, x: number, y: number): [number, number] {
  const team = teamOf(seat);
  const far = (dx: number, dy: number): [number, number] => {
    const [lx, ly] = clampSpot(team, me.x + dx * 30, me.y + dy * 30);
    const share = Math.min(dx === 0 ? 1 : (lx - me.x) / (dx * 30), dy === 0 ? 1 : (ly - me.y) / (dy * 30));
    return [me.x + dx * 30 * Math.max(0, share), me.y + dy * 30 * Math.max(0, share)];
  };
  const [bx, by] = clampSpot(team, me.x + x, me.y + y);
  const blockedX = Math.abs(x) > 0.02 && Math.abs(bx - me.x) < AGAINST * Math.abs(x);
  const blockedY = Math.abs(y) > 0.02 && Math.abs(by - me.y) < AGAINST * Math.abs(y);
  return far(blockedX ? 0 : x, blockedY ? 0 : y);
}

export class Helm {
  /** Null while I go where I go by myself. */
  wish: Steering | null = null;
  private ball = NaN;
  /** Nobody has heard of this wish yet. */
  private fresh = false;
  private told: { t: number; x: number; y: number; pace: number } | null = null;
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
  }

  /** The place I was sent to with a tap, as long as it lasts. */
  get goal(): { x: number; y: number } | null {
    return this.wish?.kind === 'to' && this.told ? this.told : null;
  }

  /** Nobody touches the stick. */
  get idle(): boolean {
    return !this.wish || this.wish.kind === 'off';
  }

  /**
   * With a stick on the screen: whoever doesn't touch it goes their own way, which is asked for once for every ball and every time that
   * the stick is let go. See `Session.way`.
   */
  stroll(t: number, hit: number, me: Spot, own: () => Way): Way | null {
    if (!this.idle) return this.next(t, hit, me);
    if (this.told && hit === this.ball) return null;
    this.ball = hit;
    const [wx, wy, pace] = own();
    const [x, y] = clampSpot(teamOf(this.seat), wx, wy);
    this.told = { t, x, y, pace };
    return [x, y, pace];
  }

  /**
   * Where I am sent at this moment, or null when nothing changes. `hit` says which ball is in the air: the next one ends everything
   * but a finger that is still there. `ball` is where I have to be for it, if it is mine: whoever lets go still goes to get that one.
   */
  next(t: number, hit: number, me: Spot, ball: readonly [number, number] | null = null): Way | null {
    if (hit !== this.ball) {
      this.ball = hit;
      this.told = null;
      if (!this.fresh && (this.wish?.kind === 'to' || this.wish?.kind === 'off')) this.wish = null;
    }
    this.fresh = false;
    const { wish, told } = this;
    if (!wish || (told && (wish.kind !== 'push' || t - told.t < PATIENCE))) return null;
    const pace = wish.kind === 'push' ? (wish.pace ?? 1) : 1;
    const [x, y] = wish.kind === 'off' && ball ? clampSpot(teamOf(this.seat), ball[0], ball[1])
      : wish.kind === 'push' ? wayOut(this.seat, me, wish.x, wish.y)
      : wish.kind === 'to' ? clampSpot(teamOf(this.seat), wish.x, wish.y)
        : clampSpot(teamOf(this.seat), me.x + me.vx * BRAKE, me.y + me.vy * BRAKE);
    if (told && pace === told.pace && Math.hypot(x - told.x, y - told.y) < WORTH) return null;
    this.told = { t, x, y, pace };
    return [x, y, pace];
  }
}
