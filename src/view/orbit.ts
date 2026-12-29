/** The camera that somebody turns around the court with a finger, in a replay. It looks at where the ball is about, and never leaves the room around the court. */
import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { ballAt, type Film } from '../match/film.ts';
import type { Shot } from './camera.ts';
import { follow } from './follow.ts';
import { clamp, mix, smooth, type P3 } from './space.ts';

const rad = THREE.MathUtils.degToRad;

/** Half of what it sees from top to bottom for every metre away. Where a wall stops it, it sees wider instead: up to this many degrees. */
const HALF = Math.tan(rad(25));
const WIDEST = 86;
/** Radians that a pixel turns it: from one side of a phone to the other is about half a turn. */
const PACE = 0.0075;
/** How low and how high it goes, in radians above the floor. Straight down there is no left or right any more. */
const TILT = [rad(2), rad(84)] as const;
/** How close it comes to what it looks at and how far away it goes, in metres. */
const AWAY = [4, 28] as const;
/** Metres from the middle of the court: how far aside there is floor to stand on, how far aside when it hangs in the air, and how far behind the glass. */
const ASIDE = [10.4, 12.6] as const;
const BEHIND = 23;
/** When it takes over from another camera: how quickly the place that it looks at comes along, and how far back it goes at least to see what is going on, in metres. */
const SETTLES = 1.5;
const ROOM = 12;
/** How far from the middle of the picture the ball may be when it is at the end of the court: 1 is the edge. */
const EDGE = 0.7;
/** Where it is when nobody has turned it yet: seen from the right, in radians, and metres. */
const START = { yaw: 0.5, tilt: 0.45, away: 20 } as const;
/** Metres away: from closer than the first it looks at the ball itself, and from further than the second at where that goes to. When the film stands still it is always the ball. */
const CLOSE = [5, 17] as const;
/** How quickly that changes. */
const FOCUS = 5;
/** Seconds before and after now that count for how high the ball is, and from close by for where it is: at every stroke it turns around, and the picture should not. */
const HIGH = 0.75;
const ROUND = 0.15;
const EASES = 0.3;
/** How much of a metre it looks up for every metre that the ball is higher. */
const UP = 0.5;

/** What there is to see now. */
export interface Scenery { film: Film; t: number }

/** What there is to see at this time of the film: the closer the camera is (`near`, from 0 to 1), the more that is the ball itself. `runs` is 0 when the film stands still. */
function around({ film, t }: Scenery, near: number, runs: number): P3 {
  const out = { x: 0, y: 0, z: 0 };
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const s = (2 * i) / n - 1;
    out.y += ballAt(film, Math.max(0, t + HIGH * runs * s))[3] / (n + 1);
    const [, x, y] = ballAt(film, Math.max(0, t + ROUND * runs * s));
    out.x += clamp(x, -9, 9) / (n + 1);
    out.z -= clamp(y, -HALF_LENGTH, HALF_LENGTH) / (n + 1);
  }
  const far = follow(film, t, EASES);
  out.x = mix(far.x, out.x, near);
  out.z = mix(far.z, out.z, near);
  return out;
}

export class Orbit {
  /** Radians around the court: 0 is from behind us, and more is from the right. */
  yaw = 0;
  /** Radians above the floor. */
  tilt = 0;
  /** Metres. */
  away = 0;
  /** Metres that it is still on its way back. */
  private back = 0;
  /** See `around`. */
  private near = 0;
  private runs = 1;
  /** From where it looks to where it was looking when it took over. */
  private readonly slip = new THREE.Vector3();

  constructor() {
    this.reset();
  }

  reset(): void {
    Object.assign(this, START);
    this.settle();
  }

  /** Goes on from where another camera is, `right` being the way that is to the right in its picture. */
  take({ pos, look }: Shot, right: THREE.Vector3, now: Scenery, aspect: number): void {
    const about = around(now, this.near, this.runs);
    const back = pos.clone().sub(look).normalize();
    // From straight above, only the picture itself tells which way is up.
    this.yaw = Math.atan2(-right.z, right.x);
    this.tilt = clamp(Math.asin(back.y), ...TILT);
    const away = clamp(pos.clone().sub(new THREE.Vector3(about.x, 1, about.z)).dot(back), ...AWAY);
    this.away = Math.max(ROOM, away);
    this.back = this.away - away;
    this.slip.copy(pos).addScaledVector(back, -away).sub(this.middle(about, aspect));
  }

  /** As it was left the last time. */
  settle(): void {
    this.slip.set(0, 0, 0);
    this.back = 0;
  }

  /** A finger went this many pixels to the right and down: what it is on comes along. */
  turn(dx: number, dy: number): void {
    this.yaw -= dx * PACE;
    this.tilt = clamp(this.tilt + dy * PACE * 0.7, ...TILT);
  }

  /** Two fingers are this many times as far apart. */
  zoom(k: number): void {
    this.away = clamp(this.away / k, ...AWAY);
  }

  /** What it looks at: as far along with the ball as it takes to keep that in the picture. From behind that is hardly at all, and from the side or from close by a lot. */
  private middle(about: P3, aspect: number): THREE.Vector3 {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const near = about.x * sin + about.z * cos;
    const along = near * clamp(1 - (this.away - AWAY[0]) / 14, 0.15, 1);
    // What is closer to the camera takes more of the picture, so less of it fits.
    const seen = Math.max(2, this.away - (near - along) * Math.cos(this.tilt)) * HALF * aspect;
    const across = clamp(1 - (EDGE * seen) / (HALF_WIDTH * Math.abs(cos) + HALF_LENGTH * Math.abs(sin)), 0, 1);
    const right = (about.x * cos - about.z * sin) * across;
    return new THREE.Vector3(right * cos + along * sin, 1 + UP * Math.max(0, about.y - 1), along * cos - right * sin);
  }

  /** Where the camera is, `dt` seconds after the last time. `stopped`: the film stands still. */
  shoot(now: Scenery, stopped: boolean, aspect: number, dt: number, out: Shot): void {
    const turns = 1 - Math.exp(-FOCUS * dt);
    this.near += ((stopped ? 1 : 1 - smooth((this.away - CLOSE[0]) / (CLOSE[1] - CLOSE[0]))) - this.near) * turns;
    this.runs += ((stopped ? 0 : 1) - this.runs) * turns;
    const about = around(now, this.near, this.runs);
    const k = Math.exp(-SETTLES * dt);
    this.slip.multiplyScalar(k);
    this.back *= k;
    out.look.copy(this.middle(about, aspect)).add(this.slip);
    const flat = Math.cos(this.tilt);
    const back = new THREE.Vector3(Math.sin(this.yaw) * flat, Math.sin(this.tilt), Math.cos(this.yaw) * flat);
    const away = this.away - this.back;
    const real = this.reach(out.look, back, away);
    out.pos.copy(out.look).addScaledVector(back, real);
    out.fov = Math.min(WIDEST, THREE.MathUtils.radToDeg(2 * Math.atan((HALF * away) / real)));
  }

  /** How far it can go this way before it meets a wall, or the people who sit beside the court. */
  private reach(from: THREE.Vector3, back: THREE.Vector3, away: number): number {
    const free = (away: number): boolean => {
      const y = from.y + back.y * away;
      return Math.abs(from.x + back.x * away) <= mix(...ASIDE, smooth((y - 2.5) / 2.5)) && Math.abs(from.z + back.z * away) <= BEHIND;
    };
    while (away > 1 && !free(away)) away -= 0.1;
    return away;
  }
}
