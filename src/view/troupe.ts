/** The four players on court: puts each body where the film says, with the right swing at the right time. */
import * as THREE from 'three';
import { Kind, type Contact, type ContactKind } from '../sim/contact.ts';
import { HALF_LENGTH, HALF_WIDTH, teamOf } from '../sim/court.ts';
import { isOutside, type Spot } from '../sim/movement.ts';
import type { Shot } from '../sim/types.ts';
import { facesFor } from '../match/falls.ts';
import { REGROUP, ballAt, ballOn, downAfter, duckOf, overFor, place, shuffles, standsAgain, strokeAt, tryOf, type Film, type Path, type Stroke } from '../match/film.ts';
import { dice, type Try } from '../match/tries.ts';
import { B, buildFigure, type Figure, type Look } from './figure.ts';
import type { Entry } from './hall.ts';
import { pauseAfter, type Step, type Walk } from './between.ts';
import { falls, hasIt, lies, through as flies, type Bring } from './bring.ts';
import { RISE, fiveOf, meet, walked } from './five.ts';
import { beside, clear, giveRoom, towards, type Room } from './gate.ts';
import { handling, type Handling } from './handing.ts';
import type { Technique } from './pickup.ts';
import { TAPS_FROM, dash, dashesOf, type Dash } from './dash.ts';
import { asideAt, asidesFor, standsFor, type Aside, type Stands } from './dodge.ts';
import { Course, rounds, settle } from './heft.ts';
import { DIVE_LASTS, LOOKS_BACK, divesFrom, plunge, type Dive, type Going } from './dive.ts';
import { swingsOut } from './landing.ts';
import { lungeYaw, lungesFrom, type Lunge } from './lunge.ts';
import { KINDS, mannersOf } from './manner.ts';
import { ABOVE, AWAY, Puppet, TAP_LASTS, aheadIn, stanceFor, swingOf, waitsFor, yawFor, type Cue, type Incoming, type Swing } from './motion.ts';
import { LEG, poseFigure } from './pose.ts';
import { cutFor, paceFor } from './punch.ts';
import { techniqueOf } from './strokes.ts';
import { TUMBLE_LASTS, type Tumble } from './tumble.ts';
import { BOTH } from './strokes.ts';
import { EARLIER, LATER, momentOf, rootOf, swingsLeg, takeFor } from './take.ts';
import { TAKES } from './takes.ts';
import { baseYaw, clamp, looks, mix, smooth, toScene, wrap, type P2, type P3 } from './space.ts';

interface Actor {
  figure: Figure;
  puppet: Puppet;
  cue: Cue;
  entry: Entry;
  /** Their way through the film, and where it had them at the last step. When it changes they are not on it at once: how far they still are from it. */
  course: Course | null;
  was: Step;
  shift: Step;
  /** The step they take towards a ball that comes by. */
  lunge: Step;
  /** Where they would be if nothing was in the way. */
  wish: P2;
  /** Where they may be, how many metres per second that moved in the last picture, and how far the body still is from there, on its way around a corner. */
  goal: P2;
  pace: number;
  corner: Step;
  /** How much room their arms and legs need beside the fence, the glass and the net. */
  room: Room;
  /** The body is outside the fence. The engine may have somebody on the other side a moment earlier. */
  out: boolean;
  /** How far they are bent down to a ball and how they pick it up, and how much their free hand is taken up by one, from 0 to 1. */
  stoop: number;
  way: Technique;
  full: number;
  /** How far they are down on their heels for a ball of their partner, from 0 to 1. */
  ducks: number;
  tall: number;
  /** The tap in the net that they turned to, how far they are turned for it, where along the net it is, and since when they know that. */
  taps: { t: number; yaw: number; x: number; since: number } | null;
}

/** How much of a professional there is in the strokes of somebody. */
export const skillIn = (film: Film, seat: number): number => techniqueOf(film.green[seat] ?? 1);

const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** Seconds before a serve from which the ball is with the server, at which it is dropped, and in which it comes down: see `serving` in `film.ts`. */
const HOLDS = 0.95;
const DROPS = 0.66;
const LANDS = 0.44;
/** Film time by which everybody has to stand where a point starts: the server bounces the ball by then. */
const IN_PLACE = { server: 0.35, others: 1.15 } as const;
/** Film time at which the server can still catch the ball for the serve, at which nobody minds any more how it got there, and the seconds in which it is in a hand all the way. */
const HANDED = 0;
const FORGOTTEN = 0.7;
const CLOSES = 0.09;
/** So much faster than this, in parts a second, nobody bends down for a ball. */
const BENDS = 3.6;
const onWay: Step = { x: 0, z: 0, vx: 0, vz: 0 };
const ahead: Step = { x: 0, z: 0, vx: 0, vz: 0 };

/** The places of the parts of a body that stick out. */
const LIMBS = [B.head, B.foreAL, B.foreAR, B.handL, B.handR, B.shinL, B.shinR, B.footL, B.footR, B.toeL, B.toeR] as const;
const limbs = (f: Figure): [number, number, number][] => LIMBS.map((k) => {
  const e = f.bones[k]!.matrixWorld.elements;
  return [e[12]!, e[13]!, e[14]!];
});

const STILL: Step = { x: 0, z: 0, vx: 0, vz: 0 };

/** Lets something with weight go to a place, never harder than legs can push. */
function spring(s: Step, x: number, z: number, quick: number, dt: number): void {
  const ax = (x - s.x) * quick * quick - s.vx * 2 * quick;
  const az = (z - s.z) * quick * quick - s.vz * 2 * quick;
  const much = Math.min(1, LEGS / Math.max(0.01, Math.hypot(ax, az)));
  s.vx += ax * much * dt;
  s.vz += az * much * dt;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
}
/** Metres per second per second. */
const LEGS = 10;
/** So much faster than this, in parts a second, a racket never goes from ready to beside the leg or back. */
const LOWERS = 3;
/** Seconds in which the speed of a way is measured. */
const JUST = 0.02;

/** How a pair stands when nothing is played: see `parade`. */
export interface Posing { solo?: boolean; near?: boolean; all?: boolean; row?: readonly (number | null)[] | null; /** Metres between two of a row. */ apart?: number }
/** Where all four stand together: the second pair behind the first, and a little further apart, so that everybody can be seen. */
const ALL: readonly P2[] = [{ x: -0.42, z: 2.95 }, { x: 0.44, z: 2.85 }, { x: -0.66, z: 0.95 }, { x: 0.7, z: 0.85 }];
/** Whoever is not in the middle of a row stands further back. */
const inRow = (at: number, apart: number): P2 => ({ x: at * apart, z: 2.9 - Math.min(1, Math.abs(at)) * 0.95 });

export class Troupe {
  readonly actors: Actor[] = [];
  /** Film the bodies were last posed for; another film means a cut. */
  private film: Film | null = null;
  private t = 0;
  /** Whether clothes and long hair swing. */
  loose = true;
  /** The walk that leads into a film. */
  private coming: { film: Film; walk: Walk; bring: Bring | null; pocket: boolean } | null = null;

  cast(looks: readonly Look[], left: readonly boolean[], enter: (f: Figure) => Entry): void {
    for (const a of this.actors) a.entry.leave();
    const manners = mannersOf(looks);
    this.actors.length = 0;
    looks.forEach((look, seat) => this.actors.push(this.made(seat, look, left[seat] ?? false, manners[seat]!, enter)));
    this.film = null;
  }

  /** Somebody else in this seat. */
  replace(seat: number, look: Look, left: boolean, enter: (f: Figure) => Entry): void {
    this.actors[seat]?.entry.leave();
    this.actors[seat] = this.made(seat, look, left, mannersOf([look])[0]!, enter);
  }

  private made(seat: number, look: Look, left: boolean, manner: ReturnType<typeof mannersOf>[number], enter: (f: Figure) => Entry): Actor {
    const figure = buildFigure(look, left);
    const puppet = new Puppet(seat, left);
    puppet.manner = KINDS[manner];
    return {
      figure,
      puppet,
      cue: { t: 0, x: 0, z: 0, vx: 0, vz: 0, swings: [], splits: [], mood: 0, endAt: Infinity, ball: { x: 0, y: 1, z: 0 }, keen: false, them: { x: 0, z: 0 }, relaxed: false, skill: 0 },
      entry: enter(figure),
      was: { ...STILL }, course: null, shift: { ...STILL }, lunge: { ...STILL }, wish: { x: 0, z: 0 }, goal: { x: 0, z: 0 }, pace: 0, corner: { ...STILL }, room: { side: 0, net: 0, back: 0 }, out: false, stoop: 0, way: 'hand', full: 0, ducks: 0, tall: 0, taps: null,
    };
  }

  /** Height just above a player's head. */
  top(seat: number): number {
    return this.actors[seat]!.figure.dims.crownY + 0.06;
  }

  at(seat: number): THREE.Vector3 {
    const { cue } = this.actors[seat]!;
    return new THREE.Vector3(cue.x, 0, cue.z);
  }

  /** The racket that somebody taps into the net in this film, where they really do that. */
  tapped(film: Film): Tapped | null {
    const tap = tapOf(film);
    const taps = tap && this.actors[tap.seat]!.taps;
    return taps?.t === tap?.t && taps ? { ...tap!, at: { ...tap!.at, x: taps.x } } : tap;
  }

  /** Where everybody stands when this film starts, seat by seat. The server stands where the ball is going to be hit. */
  places(film: Film): P2[] {
    return this.actors.map((a, seat) => standing(film, seat, a.puppet.left, 0));
  }

  /** Where everybody is now, and how fast they move. */
  steps(): Step[] {
    return this.actors.map(({ cue: { x, z, vx, vz } }) => ({ x, z, vx, vz }));
  }

  /**
   * Everybody walks to their places in this film. `on`: from where they are now, so nothing in the picture jumps when it starts at `t`. `bring` is what happens to
   * the ball of the point before it. Without that the server has another one in a pocket, or in the hand when nobody saw where the last one went.
   */
  enter(film: Film, walk: Walk, t: number, on: boolean, bring: Bring | null = null): void {
    this.coming = { film, walk, bring, pocket: on && !bring };
    // A ball that is in the air already goes on as it went.
    if (bring?.flight && bring.flight.goes <= t && this.lets) this.lets = { ...this.lets, flight: bring.flight };
    if (!on) return;
    this.film = film;
    this.t = t;
    this.actors.forEach((a, seat) => {
      Object.assign(a.shift, STILL);
      Object.assign(a.lunge, STILL);
      const { x, z } = standing(film, seat, a.puppet.left, t);
      Object.assign(a.was, { x, z, vx: 0, vz: 0 });
      a.course = courseOf(film, seat, a.puppet.left);
    });
  }

  /** Seconds that this walk has to start before the film does, and that the ball needs to get to the server. */
  needs(film: Film, walk: Walk, bring: Bring | null = null): number {
    const server = serverOf(film);
    return Math.max(...walk.takes.map((s, seat) => s - (seat === server ? 0 : IN_PLACE.others)), bring ? hasIt(bring) - HANDED : 0);
  }

  /** What happens to the ball between two points, at this moment: on the way out of a film, or into it. */
  bringing(film: Film, t: number): Bring | null {
    if (film.over && t > film.over.at) return pauseAfter(film)?.bring ?? null;
    return this.coming?.film === film && t < FORGOTTEN ? this.coming.bring : null;
  }

  /** Where the free hand of somebody has a ball. */
  private palm(seat: number): P3 {
    const { figure, puppet } = this.actors[seat]!;
    const e = figure.bones[puppet.left ? B.handR : B.handL]!.matrixWorld.elements;
    const k = figure.dims.palm / (Math.hypot(e[4]!, e[5]!, e[6]!) || 1);
    return { x: e[12]! - e[4]! * k, y: e[13]! - e[5]! * k, z: e[14]! - e[6]! * k };
  }

  /** Where the ball is while it is brought to the server, or null when that is not going on. `posed`: the bodies are where they are at this moment, and not in the picture before it. */
  brought(film: Film, t: number, posed = true): P3 | null {
    const b = this.bringing(film, t);
    // From then on it goes with the serve: see `held`.
    if (!b || (!film.over && t > IN_PLACE.server)) return null;
    const { flight } = b;
    if (t < b.takes) return lies(b, t);
    /** At `is`, and bit by bit as much further as the hand is from where it would be. */
    const into = (seat: number, is: P3, meant: P3, k: number): P3 => {
      const to = this.palm(seat);
      return { x: is.x + (to.x - meant.x) * k, y: is.y + (to.y - meant.y) * k, z: is.z + (to.z - meant.z) * k };
    };
    if (!flight || t < flight.goes) {
      const from = lies(b, b.takes);
      const at = into(b.seat, from, from, smooth((t - b.takes) / CLOSES));
      if (flight && posed) this.lets = { flight, at };
      return at;
    }
    // From where the hand really was.
    const from = this.lets?.flight === flight ? this.lets.at : flight.from;
    if (t < flight.hit) return falls(flight, from, t);
    return into(flight.to, flies(flight, flight.how === 'send' ? flight.from : from, t), flight.at, smooth((t - flight.there + CLOSES) / CLOSES));
  }
  private lets: { flight: NonNullable<Bring['flight']>; at: P3 } | null = null;

  /** From 1 to 0: the server is on the way, with the ball in a pocket, until just before it is bounced. For a second serve another ball comes out of it, and nobody looks at the first one any more. */
  pocketed(film: Film, t: number): number {
    if (this.coming?.film === film && t < 0) return this.coming.pocket ? 1 - smooth((t + 0.15) / 0.15) : 0;
    const i = strokeAt(film, t);
    const next = film.strokes[i + 1];
    const last = film.strokes[i];
    if (!last || (next ? next.shot !== 'serve' : film.pending?.contact.kind !== Kind.Serve)) return 0;
    const from = next ? next.at - HOLDS : last.at + REGROUP - 1;
    return 1 - smooth((Math.abs(t - from) - 0.03) / 0.2);
  }

  /** Where the ball really is, when it was `at` in the film: before a serve it lies in the free hand, until it is dropped. */
  held(film: Film, t: number, at: P3): P3 {
    const i = strokeAt(film, t);
    const next = film.strokes[i + 1];
    const { pending } = film;
    const last = film.strokes[i];
    let before = Infinity;
    let seat = -1;
    if (next?.shot === 'serve') [seat, before] = [next.hitter, next.at - t];
    else if (!next && pending?.contact.kind === Kind.Serve) seat = pending.hitter;
    if (seat < 0 || (last && (next ? before >= HOLDS : t - last.at <= REGROUP - 1))) {
      this.hand = null;
      return at;
    }
    if (before > DROPS) {
      const { x, y, z } = this.palm(seat);
      this.hand = { x: x - at.x, y: y - at.y, z: z - at.z };
    }
    const k = clamp(1 - (DROPS - before) / LANDS, 0, 1);
    return this.hand && k > 0 ? { x: at.x + this.hand.x * Math.min(1, k), y: at.y + this.hand.y * k, z: at.z + this.hand.z * k } : at;
  }
  private hand: P3 | null = null;

  /** `real` is time on the clock, which goes on when the film stands still. */
  update(film: Film, t: number, real: number, ball: P3, land?: (x: number, y: number, speed: number, slow: boolean) => void): void {
    const before = this.t;
    const dt = t - before;
    const cut = this.film !== film || dt < 0 || dt > 0.25;
    if (cut) for (const a of this.actors) a.entry.group.visible = true;
    this.film = film;
    this.t = t;
    const near = strokesNear(film, t);
    const five = fiveOf(film);
    const after = pauseAfter(film)?.walk ?? null;
    const bring = this.bringing(film, t);
    /** Where the ball really is while somebody brings it. */
    const loose = this.brought(film, t, false) ?? ball;
    const come = this.coming?.film === film ? this.coming.walk : null;
    this.actors.forEach((a, seat) => {
      const c = a.cue;
      const { left } = a.puppet;
      const { was, shift } = a;
      const swings = swingsOf(near, seat);
      if (cut) {
        Object.assign(shift, STILL);
        Object.assign(a.lunge, STILL);
        a.taps = null;
      } else {
        // While I run, the film may change for the moment we are in. Nobody jumps because of that, and nobody turns on the spot.
        const course = courseOf(film, seat, left);
        if (course !== a.course) {
          const [soon, now] = [standing(film, seat, left, before + JUST), standing(film, seat, left, before)];
          shift.x += was.x - now.x;
          shift.z += was.z - now.z;
          shift.vx += was.vx - (soon.x - now.x) / JUST;
          shift.vz += was.vz - (soon.z - now.z) / JUST;
        }
        settle(shift, swings.reduce((k, s) => (s.t > t ? Math.min(k, s.t - t) : k), Infinity), dt);
      }
      const taps = swings.find((s) => s.kind === 'tap');
      const p = standing(film, seat, left, t);
      const here = { ...p };
      for (const s of swings) {
        s.calmly = wayOf(film, seat, left).dashes.some((d) => d.gate !== null && (d.out ? Math.abs(d.to - s.t) < 0.1 : d.gate < s.t && d.gate > s.t - COMES_IN));
        if (runsPast(film, seat, left, s)) s.since = Math.min(s.since ?? 9, TURNS.late);
        if (Math.abs(s.t - t) < CLOSE_TO) s.stands = standing(film, seat, left, s.t);
        // Nobody jumps higher than they can for a ball that they don't get anyway.
        if (s.missed) s.at.y = Math.min(s.at.y, a.figure.dims.shoulderY + ARM_UP * a.figure.dims.s + JUMPS);
      }
      const inPlay = whereIs(film, seat, left, t);
      let out = beside(inPlay);
      const soon = standing(film, seat, left, t + JUST);
      Object.assign(was, { ...here, vx: (soon.x - p.x) / JUST, vz: (soon.z - p.z) / JUST });
      a.course = courseOf(film, seat, left);
      p.x += shift.x;
      p.z += shift.z;
      const by = passing(film, seat, t, p);
      const { lunge } = a;
      // Whoever is on a run of their own to the ball or through the gate goes on with it.
      const step = by && !dashAt(film, seat, left, t) ? by.step / Math.max(0.01, Math.hypot(by.at.x - p.x, by.at.z - p.z)) : 0;
      if (!cut) spring(lunge, by ? (by.at.x - p.x) * step : 0, by ? (by.at.z - p.z) * step : 0, by ? 10 : 4, dt);
      p.x += lunge.x;
      p.z += lunge.z;
      // Whoever goes down for a ball of their partner keeps their eyes on the other pair.
      const ducks = ducksAt(film, seat, t);
      c.keen = ducks < 0.1 && keen(film, seat, t);
      c.small = shuffles(film, seat, t);
      c.runs = 1 - beforeOrAfter(film, seat, left, t, 0.3);
      c.comes = comingTo(film, seat, left, t);
      const under = asidesAt(film, seat, left, t).find((a) => a.legs);
      c.past = pastFor(film, seat, t);
      c.astride = under ? { legs: under.legs!, u: t - under.t } : null;
      const mine = five && film.over!.winner === teamOf(seat) ? five.pair[seat % 2]! : null;
      const { home } = wayOf(film, seat, left);
      if (five && mine) {
        // Whoever was outside at the end comes in through the gate, also when the engine has them inside a moment later.
        if (home) {
          if (t > home.from) {
            Object.assign(p, home.at(t));
            out = t < (home.gate ?? 0);
          }
        } else {
          Object.assign(p, walked(five, mine, t, p));
          out &&= isOutside(p.x);
        }
      }
      let { x, z } = clear(p, out, -looks(seat));
      // Between two points they walk, and nothing else counts.
      const until = seat === serverOf(film) ? IN_PLACE.server : IN_PLACE.others;
      const walk = after && t > after.begins(seat) ? after : come && t < until ? come : null;
      if (walk) {
        let k = smooth((until - t) / 0.4);
        if (walk === after) {
          // Whoever is still a bit behind the engine by then takes longer to get to where that has them.
          const begins = after.begins(seat);
          const [is, its] = [mine ?? standing(film, seat, left, begins), walk.at(seat, begins, onWay)];
          k = smooth((t - begins) / joins(film, seat, begins, Math.hypot(its.x - is.x, its.z - is.z)));
        }
        walk.at(seat, t, onWay);
        x = mix(x, onWay.x, k);
        z = mix(z, onWay.z, k);
        // Whoever brushes along the fence on a walk is still on the same side of it.
        out = Math.abs(x) > HALF_WIDTH + (a.out ? -BRUSHES : BRUSHES) * smooth((Math.abs(z) - 0.8) / 0.3);
      }
      const late = lateAt(film, seat, left, t);
      if (late.x || late.z) ({ x, z } = clear({ x: x + late.x, z: z + late.z }, out, -looks(seat)));
      a.puppet.size = a.figure.dims.hipY / LEG;
      const goes = (u: number): P2 => {
        if (walk) {
          walk.at(seat, t + u, ahead);
          return { x: ahead.x - onWay.x, z: ahead.z - onWay.z };
        }
        if (home && t + u > home.from) {
          const [a, b] = [t > home.from ? home.at(t) : here, home.at(t + u)];
          return { x: b.x - a.x, z: b.z - a.z };
        }
        const to = standing(film, seat, left, t + u);
        if (five && mine && !home) {
          const [a, b] = [walked(five, mine, t, here), walked(five, mine, t + u, to)];
          return { x: b.x - a.x, z: b.z - a.z };
        }
        return { x: to.x - here.x, z: to.z - here.z };
      };
      c.path = (u) => {
        const [by, to] = [goes(u), lateAt(film, seat, left, t + u)];
        return { x: by.x + to.x - late.x, z: by.z + to.z - late.z };
      };
      c.strolls = walk !== null && walk.turned(seat, t);
      // Until they have the ball they look out for it.
      c.starts = seat === serverOf(film) && t < (film.strokes[0]?.at ?? Infinity) && !(bring?.flight?.to === seat && t < bring.flight.there);
      c.shoulder = (film.over ? film.next?.server : serverOf(film)) === seat ? shoulderOf(seat, left, bring) : 0;
      const strolling = walk === null ? 0 : walk === after ? smooth((t - after.begins(seat)) / 0.6) : 1 - smooth((t - walk.ends(seat) + 0.7) / 0.7);
      // For a high five the racket hangs down as well, and it stays down when the next film takes over.
      // And so it does for whoever has given up a ball: they stand there as they do between two points, and look after it.
      const gives = taps && t < taps.t + 0.3 ? smooth((t - Math.max(taps.t - GIVES_UP.before, taps.from!)) / GIVES_UP.time) * (1 - smooth((Math.hypot(c.vx, c.vz) - GIVES_UP.stands) / GIVES_UP.stands)) : 0;
      // And they turn beside the net on the side where they were looking already.
      if (taps && a.taps?.t !== taps.t && (gives > 0.5 || t > taps.t - TURNED_BY)) {
        const side = !cut && Math.abs(a.puppet.wound) > SURELY ? a.puppet.wound : !cut && t < taps.t - TURNED_BY ? (c.ball.x - c.x) * looks(seat) : taps.yaw!;
        a.taps = { t: taps.t, since: cut ? -Infinity : t, ...besideNet(seat, left, side > 0 ? 1 : -1, taps.taps!) };
      }
      if (taps && a.taps?.t === taps.t) {
        taps.yaw = a.taps.yaw;
        taps.at.x = a.taps.x;
        // The arm doesn't begin before they know on which side it is going to be.
        taps.from = Math.max(taps.from!, a.taps.since);
        // After it they rather turn away from the net than past it.
        c.shoulder = Math.sign(a.taps.yaw);
      } else if (taps) taps.from = Infinity;
      const carry = Math.max(strolling, five && mine ? smooth((t - five.glad) / 0.5) : 0, gives);
      // Whoever had only just set off when the next film took over goes on from there.
      c.carry = cut ? carry : clamp(carry, (c.carry ?? 0) - LOWERS * dt, (c.carry ?? 0) + LOWERS * dt);
      if (cut) {
        a.out = isOutside(x);
        Object.assign(a.wish, { x, z });
        a.pace = 0;
        Object.assign(a.room, { side: 0, net: 0, back: 0 });
        ({ x, z } = clear({ x, z }, a.out, -looks(seat)));
        c.vx = walk ? onWay.vx : 0;
        c.vz = walk ? onWay.vz : 0;
        Object.assign(a.goal, { x, z });
        Object.assign(a.corner, { x: 0, z: 0, vx: c.vx, vz: c.vz });
        a.puppet.reset();
      } else if (dt > 1e-5) {
        // As fast as their place moves, and a little faster while they are behind.
        const free = Math.min(AT_MOST, Math.hypot(x - a.wish.x, z - a.wish.z) / dt + CATCHES * Math.hypot(x - a.goal.x, z - a.goal.z));
        // Right behind the gate their stroke wants them a metre further at once. There they set off like people do.
        const calm = atGate(a.goal);
        // And nobody flies back in to be where the engine has them, unless they have a ball to hit there.
        const hit = swings.reduce((k, s) => Math.min(k, Math.abs(s.t - t)), Infinity);
        const fastest = mix(AT_MOST, RUNS, Math.max(calm, runsBackIn(film, seat, left, t) * smooth((hit - HURRIES.from) / (HURRIES.to - HURRIES.from))));
        const most = Math.min(free, fastest, calm > 0 ? Math.max(a.pace, SETS_OFF) + GAINS * dt : Infinity);
        Object.assign(a.wish, { x, z });
        const was = a.out;
        ({ x, z, out: a.out } = towards(a.goal, was, { x, z }, out, -looks(seat), most * dt, a.room));
        if (a.out !== was) a.room.side = 0;
        const step = { x: x - a.goal.x, z: z - a.goal.z };
        a.pace = Math.hypot(step.x, step.z) / dt;
        Object.assign(a.goal, { x, z });
        rounds(a.corner, step, hit, fastest, dt);
        x += a.corner.x;
        z += a.corner.z;
        const k = 1 - Math.exp(-28 * dt);
        c.vx += ((x - c.x) / dt - c.vx) * k;
        c.vz += ((z - c.z) / dt - c.vz) * k;
      } else ({ x, z } = c);
      c.x = x;
      c.z = z;
      c.out = a.out;
      c.t = t;
      c.swings = swings;
      c.skill = skillIn(film, seat);
      c.splits = near.filter((s) => !s.missed && teamOf(s.hitter) !== teamOf(seat)).map((s) => s.t);
      // Whoever lost the point has forgotten it when they walk.
      c.mood = film.over && !mine ? (after ? smooth((t - after.begins(seat)) / 0.9) : 0) - 1 : 0;
      c.endAt = film.over ? film.over.at + 0.35 : Infinity;
      c.ball = loose;
      const does = bring && handling(bring, seat, t, c, { s: a.puppet.size, left, ball: loose, turn: a.puppet.wound });
      a.stoop = cut ? (does?.stoop ?? 0) : a.stoop + clamp((does?.stoop ?? 0) - a.stoop, -BENDS * dt, BENDS * dt);
      a.way = does?.way ?? a.way;
      a.full = cut ? (does?.full ?? 0) : a.full + clamp((does?.full ?? 0) - a.full, -BENDS * dt, BENDS * dt);
      c.does = does || a.stoop > 0 || a.full > 0 ? { grips: [], way: a.way, ...does, stoop: a.stoop, full: a.full } satisfies Handling : null;
      if (does?.swing) c.swings = [...swings, does.swing];
      if (does?.front !== undefined) c.strolls = false;
      c.grab = by;
      // And nobody is right down on their heels on a run.
      const deep = ducks * (1 - 0.6 * smooth((Math.hypot(c.vx, c.vz) - 1.8) / 1.8));
      c.ducks = a.ducks = cut ? deep : a.ducks + clamp(deep - a.ducks, -BENDS * dt, BENDS * dt);
      const tall = cut || deep > 0 ? 0 : tallAt(film, seat, t);
      c.tall = a.tall = cut ? tall : a.tall + clamp(tall - a.tall, -RISES * dt, RISES * dt);
      c.relaxed = false;
      c.fatigue = film.tired?.[seat] ?? 0;
      c.idle = walk !== null && c.carry > 0.97 && !c.does;
      c.front = taps && gives > 0.5 ? taps.yaw : undefined;
      c.acts = null;
      // Nobody beams about a ball that the tape won for them.
      c.joy = five?.sorry && mine && t > five.glad && t < five.at ? SHEEPISH : undefined;
      c.them = between(film, seat, t);
      c.five = five && mine && { glad: five.glad, fist: five.fists[seat % 2]!, sorry: five.sorry?.seat === seat ? five.sorry : null, from: five.from, at: five.at, turn: mine.turn, first: five.first === seat, ...this.partners(seat, five.hands, five.rise) };
      const flew = a.puppet.feet?.map((f) => f.k >= 0);
      a.puppet.advance(c, cut ? 0 : dt, real);
      poseFigure(a.figure, a.puppet, c);
      this.drape(a.figure, cut ? 0 : dt, cut, loose);
      // A foot that comes down can be heard, but not on a walk.
      const speed = Math.hypot(c.vx, c.vz);
      if (!cut && speed > 1.8 && flew?.some((up, i) => up && a.puppet.feet![i]!.k < 0)) land?.(x, -z, speed, dt < real * 0.7);
      if (!cut && dt > 1e-5) giveRoom(a.room, limbs(a.figure), a.out, -looks(seat), dt);
    });
  }

  /** Where the hands of somebody and their partner meet, `rise` above their shoulders and a little more for the smaller one of the two, whether it is the same hand of both, and where the eyes of that partner are. */
  private partners(seat: number, { x, z }: P2, rise: number): { hands: P3; same: boolean; mate: P3 } {
    const { figure: { dims }, cue, puppet } = this.actors[seat ^ 1]!;
    const mine = this.actors[seat]!;
    const [low, high] = [mine.figure.dims.shoulderY, dims.shoulderY].sort((a, b) => a - b) as [number, number];
    const same = mine.puppet.left === puppet.left;
    // A left and a right hand can only meet with both palms to the front, and nobody does that at the height of the chest.
    return { hands: { x, y: mix(low, high, RISE.tall) + (same ? rise : Math.max(rise, RISE.mixed)), z }, same, mate: { x: cue.x, y: dims.eyeY, z: cue.z } };
  }

  /** One of them does something outside any film: what is not in `does` is as for somebody who stands there and waits. `starts`: they weren't there a moment ago. */
  act(seat: number, does: Partial<Cue>, clock: number, real: number, starts: boolean): void {
    this.film = null;
    this.t = clock;
    const { figure, puppet, cue } = this.actors[seat]!;
    perform(figure, puppet, cue, does, clock, real, starts);
    this.drape(figure, real, starts);
  }

  /**
   * One pair at the net, facing the camera; the other pair is out of the picture. A pair that is glad about it gives a high five now and then. `all`: the other pair stands behind them.
   * `row`: a row of people of whom one is looked at, with for every seat the place in it. 0 is the middle, and null is nobody.
   */
  parade(pair: 0 | 1, mood: number, clock: number, real: number, eye: P3, { solo = false, near = false, all = false, row = null, apart = 0.43 }: Posing = {}): void {
    const starts = this.t > clock || this.film !== null;
    this.film = null;
    this.t = clock;
    const stands: readonly P2[] = row ? row.map((at) => inRow(at ?? 0, apart)) : all ? ALL : solo ? [{ x: 0, z: 2.9 }] : [{ x: -0.6, z: 2.7 }, { x: 0.62, z: 2.45 }];
    const glad = mood > 0 && !solo;
    const five = glad ? meet(pair * 2, stands[0]!, stands[1]!, this.actors.map((a) => a.puppet.left)) : null;
    const at = 1.7 + Math.max(0, Math.floor((clock - 3) / 9)) * 9;
    this.actors.forEach((a, seat) => {
      a.entry.group.visible = row ? row[seat] != null : all || (teamOf(seat) === pair && !(solo && seat % 2));
      if (!a.entry.group.visible) return;
      const stop = five?.pair[seat % 2];
      const stand = stands[row || all ? seat : seat % 2]!;
      const met = stop ? walked({ from: at - 0.7, at }, stop, clock, stand) : stand;
      const k = smooth((clock - at - 0.9) / 0.7);
      const x = mix(met.x, stand.x, k);
      const z = mix(met.z, stand.z, k);
      const c = a.cue;
      // In a row they don't walk: the row itself goes by.
      const moving = !starts && real > 0 && !row;
      Object.assign(c, {
        t: clock, x, z, vx: moving ? (x - c.x) / real : 0, vz: moving ? (z - c.z) / real : 0, splits: [], mood: glad ? 0 : mood, endAt: 0.7,
        ball: eye, keen: true, grab: null, does: null, strolls: false, small: 0, carry: 0, relaxed: true, skill: 0, fatigue: 0, acts: null, joy: undefined, out: false, idle: !near && !row && !five && clock > 1, front: seat < 2 ? Math.PI : 0, path: undefined, swings: [],
        five: five && stop ? { from: at - 0.7, at, turn: stop.turn, first: seat % 2 === 0, ...this.partners(seat, five.hands, RISE.won) } : null,
      });
      if (starts) a.puppet.reset();
      // Now and then somebody loosens up with a practice swing, but not in front of a camera that is there for the face.
      const n = Math.floor((clock - 2 - seat * 1.6) / 6.4);
      if (n >= 0 && !mood && !near && !all && !row) {
        const kind = (['overhead', 'fh', 'vibora', 'bh'] as const)[seat]!;
        const m = a.puppet.left ? -1 : 1;
        const side = kind === 'bh' ? 0.62 : kind === 'fh' ? -0.72 : -0.3;
        c.swings = [{ t: 2 + seat * 1.6 + n * 6.4 + 1, kind, at: { x: x + side * m, y: kind === 'overhead' || kind === 'vibora' ? 2.4 : 0.95, z: z + 0.3 } }];
      }
      // Everybody faces the camera here, also for that swing.
      const { turn } = a.puppet;
      a.puppet.advance(c, real, real);
      if (c.swings.length) a.puppet.turn = turn;
      poseFigure(a.figure, a.puppet, c);
      this.drape(a.figure, real, starts);
    });
  }

  /** Clothes and hair go along with the body, unless the phone has no time for that. */
  private drape({ drape, bones }: Figure, dt: number, cut: boolean, ball?: P3): void {
    if (!this.loose) return drape.rest();
    if (cut) drape.reset();
    drape.step(bones, dt, ball);
  }
}

/** Poses a body that no film says anything about. */
export function perform(figure: Figure, puppet: Puppet, cue: Cue, does: Partial<Cue>, clock: number, real: number, starts: boolean): void {
  Object.assign(cue, {
    t: clock, vx: 0, vz: 0, splits: [], mood: 0, endAt: Infinity, keen: true, grab: null, does: null, strolls: false, small: 0, runs: 0, carry: 0, relaxed: true, skill: 0, fatigue: 0,
    idle: false, front: undefined, path: undefined, swings: [], five: null, out: false, acts: null, joy: undefined, comes: null, astride: null, past: null, ...does,
  } satisfies Partial<Cue>);
  if (starts) puppet.reset();
  const { turn } = puppet;
  puppet.advance(cue, real, real);
  // Whoever faces a camera also does that during a swing.
  if (cue.swings.length && cue.front !== undefined) puppet.turn = turn;
  poseFigure(figure, puppet, cue);
}

/** How many seconds before a stroke a body knows about it. */
const AHEAD = 1.4;

interface Near extends Swing {
  hitter: number;
  serve: boolean;
  /** A second serve in the same film. */
  again?: boolean;
  /** Somebody steers them to this ball. */
  steered?: boolean;
  /** From when on somebody steers them after it. */
  off?: number | undefined;
  /** They don't get this one: see `tries.ts`. */
  missed?: boolean;
  /** Where along the net somebody stands who taps it, and how many metres short of the ball they were. */
  taps?: { x: number; short: number };
}

/**
 * Over which shoulder the next server would rather turn around: where the ball comes from when somebody gives it to them, and otherwise the one of the racket. Then they turn
 * back to the net the other way, and the wind-up of the serve doesn't go on in the same direction.
 */
function shoulderOf(seat: number, left: boolean, bring: Bring | null): number {
  const from = bring?.flight?.to === seat ? wrap(bring.flight.yaw + Math.PI - baseYaw(seat)) : 0;
  return Math.abs(from) > FROM_SIDE ? Math.sign(from) : left ? 1 : -1;
}
/** From this many radians on a ball comes from the side, and nobody can catch it turned to the other one. */
const FROM_SIDE = 0.9;
/** Who serves in the first point of a film. */
const serverOf = (film: Film): number => film.strokes[0]?.hitter ?? film.pending?.hitter ?? -1;

const swingsOf = (near: readonly Near[], seat: number): Near[] => near.filter((s) => s.hitter === seat);

/** How far somebody is down on their heels at the net because their partner hits an overhead over them: see `duckOf`. */
function ducksAt(film: Film, seat: number, t: number): number {
  const i = strokeAt(film, t);
  for (const k of [i + 1, i]) {
    const s = film.strokes[k];
    if (!s || s.hitter !== (seat ^ 1)) continue;
    const duck = duckOf(film, k);
    if (!duck || t < duck.from || t > duck.stands) continue;
    return duck.deep * smooth((t - duck.from) / (duck.down - duck.from)) * (1 - smooth((t - duck.up) / (duck.stands - duck.up)));
  }
  return 0;
}

/**
 * Whoever sees their partner go for an overhead has nothing to do for a moment, and stands up: on television their legs are straight and their feet closer together from before that hit until the
 * ball is on its way, and then they go down for what comes back (Jesse's video, 27 overheads). `from`: so many seconds before the hit, or so long after the hit before that when that is later, and in
 * `takes` seconds. They go down again from `holds` seconds after it on, and are down `ready` seconds before somebody hits it back. `high`: the same for a ball from this high, in metres.
 */
const TALL = { from: 0.95, since: 0.25, takes: 0.4, holds: 0.3, ends: 0.4, ready: 0.35, high: 1.9 } as const;
/** And no faster than all of it in so many parts of a second. */
const RISES = 3;
function tallAt(film: Film, seat: number, t: number): number {
  const i = strokeAt(film, t);
  const [s, last] = [film.strokes[i], film.strokes[i + 1]];
  const high = (c: Contact): boolean => c.kind === Kind.Overhead || c.z > TALL.high;
  const coming = last ?? film.pending;
  if (!s) return 0;
  const at = last ? last.at : film.pending ? s.at + film.pending.contact.t : Infinity;
  if (coming && coming.hitter === (seat ^ 1) && coming.contact.kind !== Kind.Serve && high(coming.contact)) return smooth((t - Math.max(at - TALL.from, s.at + TALL.since)) / TALL.takes);
  if (i === 0 || s.hitter !== (seat ^ 1) || !high(s.contact)) return 0;
  const down = Math.min(s.at + TALL.holds + TALL.ends, at - TALL.ready);
  return 1 - smooth((t - (down - TALL.ends)) / TALL.ends);
}

/** How often it is looked up where a ball is on its way to somebody, in seconds, and from which distance it has a direction, in metres. */
const LOOKS = 1 / 60;
const BESIDE = 1;
/** How far from the front a ball is right behind them. */
const BEHIND = 2.5;
const coming = new WeakMap<Film, (Incoming & { of: string })[]>();
/** The ball that is on its way to somebody who is going to hit it, or tries to. */
function comingTo(film: Film, seat: number, left: boolean, t: number): Incoming | null {
  const i = strokeAt(film, t);
  if (i < 0) return null;
  const from = film.strokes[i]!.at;
  const next = film.strokes[i + 1];
  const mine = takerOf(film, i) === seat;
  const tried = mine ? null : tryOf(film, i, seat);
  if (!mine && !tried) return null;
  const contact = tried ? { ...tried.ball, forehand: onRacketSide(film, seat, left, from + tried.u, tried.ball.x) } : (next?.contact ?? film.pending!.contact);
  const hit = tried ? from + tried.u : (next?.at ?? from + film.pending!.contact.t);
  let all = coming.get(film);
  if (!all) coming.set(film, (all = []));
  const kind = tried ? null : next ? swingOf(next.shot, next.contact, next.trick, left) : awaits(film.pending!.contact, left);
  const high = kind !== null && !(next ?? film.pending!).contact.walls && ABOVE.has(kind);
  const of = [hit, contact.x, contact.y, high, kind].join();
  const had = all[seat];
  if (had?.of === of) return had;
  const angles: number[] = [];
  /** One that went between their legs came from the front, whatever side it comes back on. */
  const under = asidesOf(film, seat, left, i).find((a) => a.legs)?.t ?? -Infinity;
  /** Where it was when it still had a direction. */
  let seen: number | null = null;
  // Backwards from the hit, when it is in front of them.
  for (let u = 0; u < hit - from; u += LOOKS) {
    const [, x, y] = ballAt(film, hit - u);
    const me = wayAt(film, seat, left, hit - u);
    const is = Math.atan2(x - me.x, -y - me.z) - baseYaw(seat);
    const last = hit - u > under || hit - u + LOOKS < under ? (angles.at(-1) ?? 0) : 0;
    angles.push(last + wrap(is - last));
    if (Math.hypot(x - me.x, -y - me.z) > BESIDE) seen ??= angles.at(-1)!;
  }
  // One that comes straight over their head has no side. They turn the way their stroke does. And right above them a ball has no direction: what counts is where it was before that.
  // Outside the court they turn to the fence that it comes over.
  const turns = Math.sign(yawFor(null, seat, toScene(contact.x, contact.y))) || (contact.forehand === left ? 1 : -1);
  if (seen !== null) {
    const off = (Math.abs(wrap(seen)) > BEHIND ? Math.PI * turns + wrap(seen - Math.PI) : wrap(seen)) - seen;
    if (Math.abs(off) > 0.01) angles.forEach((a, i) => (angles[i] = a + off));
  }
  const wall = film.strokes[i]!.path.marks.find((m) => (m.on === 'glass' || m.on === 'mesh') && m.t < hit - from);
  const found = { of, t: hit, from, high, waits: kind && waitsFor(kind), y: contact.z, wall: wall ? from + wall.t : hit, around: (at: number) => angles[clamp(Math.round((hit - at) / LOOKS), 0, angles.length - 1)] ?? 0 };
  all[seat] = found;
  return found;
}

/** Whether something at `x` is on the side of the racket for this player at that moment. */
function onRacketSide(film: Film, seat: number, left: boolean, t: number, x: number): boolean {
  place(film, seat, t, spot);
  return (x - spot.x) * looks(seat) * (left ? -1 : 1) <= 0;
}

/** Metres from which a hand goes out to a ball that comes by, and how long before it does, in seconds. */
const GOES_OUT = 2.2;
const COMING = 0.35;
/** From this high on, in metres, no arm goes up for it. */
const PASSES = 3.5;
/** So many metres over the net, on its way to the other pair, a ball is gone: no arm goes after it any more. */
const GONE = 0.9;
/** And so many metres before the side glass the arm begins to stay back. */
const AT_FENCE = 0.25;
/** Metres from them and from the floor in which a ball is at their feet, and over how many more. */
const AT_FEET = { near: 0.8, high: 0.6, fades: 0.4 } as const;
/** Seconds that everybody needs to see a ball at all. */
const SEEN = 0.15;

/** The ball in the air, for whoever didn't hit it themselves: until somebody hits it, or for a while after the point is over. */
function pastFor(film: Film, seat: number, t: number): ((u: number) => P3 | null) | null {
  const i = strokeAt(film, t);
  const s = film.strokes[i];
  const next = film.strokes[i + 1];
  const late = !next && film.over;
  // The last one can come back to whoever hit it.
  if (!s || (s.hitter === seat && (!late || t < s.at + LEAVES))) return null;
  const ends = next ? next.at : film.pending ? s.at + film.pending.contact.t : late ? comesBy(film, seat) : s.at + s.path.dead;
  if (t > ends) return null;
  // These hands are for the partner.
  const five = late && late.winner === teamOf(seat) ? fiveOf(film) : null;
  if (five && t > five.at - HANDS.from && t < five.at + HANDS.to) return null;
  return (u) => {
    if (t + u > ends || t + u < s.at) return null;
    const [, x, y, z] = ballOn(s.path, t + u - s.at);
    return toScene(x, y, z);
  };
}

/** How much of a smile there is after a point that was luck, from 0 to 1. */
const SHEEPISH = 0.45;
/** Seconds before and after a high five in which no hand goes aside for a ball. */
const HANDS = { from: 0.6, to: 0.4 } as const;

/** Who is going to play the ball after stroke `i`, or -1. */
function takerOf(film: Film, i: number): number {
  const next = film.strokes[i + 1];
  if (next) return next.shot === 'serve' ? -1 : next.hitter;
  return film.pending && film.pending.contact.kind !== Kind.Serve ? film.pending.hitter : -1;
}

/** Metres from which somebody could still get to a ball that comes by, and how high it may be, in metres. */
const REACH = 2.3;
const HIGH = 3.3;
/** Seconds before and after it comes by in which they turn to it. */
const EARLY = 0.5;
const LATE = 0.3;

/** Whether somebody may well hit the ball that is in the air: it is theirs, or it comes by within reach. Not a ball that their own pair has just hit. */
function keen(film: Film, seat: number, t: number): boolean {
  const i = strokeAt(film, t);
  const s = film.strokes[i];
  if (!s || teamOf(s.hitter) === teamOf(seat)) return false;
  const taker = takerOf(film, i);
  if (taker === seat || (taker < 0 && film.over?.chaser === seat)) return true;
  const tried = tryOf(film, i, seat);
  if (tried && t - s.at < tried.u + LATE) return true;
  // When nobody gets it, they look after it until it is dead.
  const age = Math.min(t - s.at, s.path.dead);
  const end = Math.min(age + EARLY, s.path.dead, taker < 0 ? Infinity : (film.strokes[i + 1]?.at ?? s.at + film.pending!.contact.t) - s.at);
  for (let u = taker < 0 ? 0 : Math.max(0, age - LATE); u <= end; u += 0.05) {
    const [, x, y, z] = ballOn(s.path, u);
    place(film, seat, s.at + u, spot);
    if (z < HIGH && Math.hypot(x - spot.x, y - spot.y) < REACH) return true;
  }
  return false;
}

/** The middle of the other pair. */
function between(film: Film, seat: number, t: number): P2 {
  const [a, b] = teamOf(seat) === 0 ? [2, 3] : [0, 1];
  place(film, a!, t, spot);
  const { x, y } = spot;
  place(film, b!, t, spot);
  return { x: (x + spot.x) / 2, z: -(y + spot.y) / 2 };
}

/**
 * A ball of the other pair that comes past within reach of somebody who is not the one to play it: where it is nearest, how far their hand goes out to it, and
 * how far they step out. One that they only just don't get is a swing of its own (`missedBy`), and for one that is further away they do nothing.
 */
export function passing(film: Film, seat: number, t: number, me: P2): { at: P3; much: number; step: number } | null {
  const i = strokeAt(film, t);
  const s = film.strokes[i];
  if (!s || teamOf(s.hitter) === teamOf(seat)) return null;
  const next = film.strokes[i + 1];
  const taker = takerOf(film, i);
  const age = t - s.at;
  // Nobody goes for it while they get up from the floor.
  const stands = smooth((t - standsAgain(film, seat, t, true)) / 0.3);
  // A ball that everybody can see is going out goes past them, and that is all.
  if (taker === seat || stands <= 0 || age < SEEN || t > overFor(film, seat) || tryOf(film, i, seat) || (taker === (seat ^ 1) && duckOf(film, i + 1))) return null;
  const end = taker < 0 ? s.path.dead : next ? next.at - s.at : film.pending!.contact.t;
  const last = Math.min(COMING, end - age);
  const far = (u: number): number => {
    const [, x, y] = ballOn(s.path, age + u);
    return Math.hypot(x - me.x, -y - me.z);
  };
  let near = GOES_OUT;
  let when = -1;
  for (let u = 0; u <= last; u += COMING / 7) {
    const d = far(u);
    if (d < near) [near, when] = [d, u];
  }
  if (when < 0) return null;
  // The looks ahead lie somewhere else in every picture. The nearest place itself does not, and an arm that goes to the looks trembles.
  let [from, to] = [Math.max(0, when - COMING / 7), Math.min(last, when + COMING / 7)];
  while (to - from > 0.002) {
    const third = (to - from) / 3;
    if (far(from + third) <= far(to - third)) to -= third;
    else from += third;
  }
  const best = far(from);
  if (best < near) [near, when] = [best, from];
  const [, x, y, z] = ballOn(s.path, age + when);
  const at = toScene(x, y, z);
  /** Nobody gets an arm around their own legs for a ball that comes down at their feet. */
  const feet = smooth((AT_FEET.near - near) / AT_FEET.fades) * smooth((AT_FEET.high - at.y) / AT_FEET.fades);
  const gone = smooth((y * (teamOf(seat) === 0 ? 1 : -1)) / GONE);
  const high = smooth((PASSES - at.y) / 0.4);
  /** And nobody inside the court reaches through the glass for one that is over the fence by then. */
  const here = isOutside(me.x) ? 1 : smooth((HALF_WIDTH - Math.abs(x)) / AT_FENCE);
  const much = stands * (1 - gone) * smooth((GOES_OUT - near) / 0.5) * smooth(1.2 - when / COMING) * high * (taker < 0 ? 1 : 0.6) * (1 - feet) * here;
  return { at, much, step: taker < 0 ? clamp(near - 0.8, 0, 0.7) * much : 0 };
}

/** Beside the court they stand on the other side of the ball than in the engine, facing it: how far that is at the most, in metres, and from how long before the hit they go there, in seconds. And how far from the middle of the court they stand at the most: the wall of a court next door can be at 7.5. For a ball that is there too they have to go `past` it. */
const OUTSIDE = { most: 1.8, sets: 1, ends: 7.15, past: 0.6 } as const;
/** Where somebody stands on the floor. The engine keeps the body near the ball; the swing decides on which side of it. */
function wanted(film: Film, seat: number, left: boolean, swings: readonly Near[], t: number): P2 {
  place(film, seat, t, spot);
  const p = toScene(spot.x, spot.y);
  for (const s of swings) {
    // Where that one has them is in `dashes`.
    if (s.dive) continue;
    const u = t - s.t;
    // For a serve they are already in their place; for a second one they step back into it.
    // Nobody sets off for a ball that they don't get before they have seen where it goes.
    const beside = Math.abs(s.at.x) > HALF_WIDTH;
    const sets = s.from === undefined ? (beside ? OUTSIDE.sets : 0.6) : Math.min(0.6, s.t - s.from);
    const w = s.serve && u < 0 ? (s.again ? smooth((u + AHEAD) / 0.7) : 1) : u < 0 ? smooth((u + sets) / (s.from === undefined ? sets - 0.08 : sets)) : 1 - smooth(u / 0.7);
    if (w <= 0) continue;
    const to = stanceFor(seat, left, s, skillIn(film, seat));
    place(film, seat, s.t, spot);
    const ends = Math.max(OUTSIDE.ends, Math.abs(s.at.x) + OUTSIDE.past);
    const dx = (beside ? clamp(to.x, -ends, ends) : to.x) - spot.x;
    const dz = to.z + spot.y;
    const k = w * Math.min(1, (beside ? OUTSIDE.most : 0.95) / Math.max(0.01, Math.hypot(dx, dz)));
    p.x += dx * k;
    p.z += dz * k;
  }
  return p;
}

/** The same, and around a hit somebody who plays well goes the way of the take: through the ball, and not from a place where they stand and wait. */
function led(film: Film, seat: number, left: boolean, swings: readonly Near[], t: number): P2 {
  const out = wanted(film, seat, left, swings, t);
  const skill = skillIn(film, seat);
  if (skill <= 0) return out;
  const is = { ...out };
  for (const s of swings) {
    // Whoever is steered away after a hit breaks off the way of the stroke.
    const off = Math.min(s.off ?? Infinity, t);
    if (t - off > BREAKS_OFF) continue;
    const u = off - s.t;
    // A server waits where the stroke starts, however long that takes.
    const waits = s.serve && !s.again && u < 0;
    if (s.take === undefined || (u < -INTO.from && !waits) || u > OUT.to) continue;
    const others = swings.reduce((k, o) => (o === s ? k : k * smooth((Math.abs(off - o.t) - 0.1) / 0.5)), 1);
    // Whoever is steered goes where the thumb says, until the ball is hit. And whoever runs out through the gate has no room for more.
    if ((s.steered && u < 0 && !s.serve) || isOutside(s.at.x)) continue;
    const k = skill * others * (waits ? 1 : smooth((u + INTO.from) / (INTO.from - INTO.to))) * (1 - smooth((u - OUT.from) / (OUT.to - OUT.from))) * (1 - smooth((t - off) / BREAKS_OFF));
    if (k <= 0) continue;
    const on = off < t ? wanted(film, seat, left, swings, off) : is;
    const root = rootOf(TAKES[s.take]!, u);
    const at = wanted(film, seat, left, swings, s.t);
    const dir = aheadIn(seat, s.kind) * STEPS;
    const x = dir * (left ? -1 : 1) * root.x - (on.x - at.x);
    const z = dir * root.z - (on.z - at.z);
    const far = Math.hypot(x, z);
    const aside = ASIDE * (s.serve ? 2 : 1);
    const much = far > 0.01 ? (k * aside * Math.tanh(far / aside)) / far : 0;
    out.x += x * much;
    out.z += z * much;
  }
  return out;
}

/** Seconds before a hit in which somebody came back in through the gate who begins the stroke more slowly. */
const COMES_IN = 1;

/** What the way of somebody through a film depends on, for as far as it can change while the film runs. */
function stateOf(film: Film, seat: number, left: boolean): unknown[] {
  const { strokes, pending: p, over } = film;
  const s = strokes.at(-1);
  const b = s?.turns.findLast((q) => q.seat === seat)?.body ?? s?.after[seat];
  return [left, film.green[seat], strokes.length, s, s?.thaw, s?.turns.length, b, b?.x, b?.y, b?.tx, b?.ty, b?.delay, b?.since, b?.over, b?.bow, b?.keeps, b?.out, p, p?.steered, p?.thaw, p?.contact.t, over?.chaser, over?.at, over?.early, film.next, pauseAfter(film), s && tryOf(film, strokes.length - 1, seat)];
}

/** Moments at which a body is exactly where its run through the gate has it: any other way would lead through the post or the wire. */
const turnsOf = ({ from, to, gate }: Dash): number[] => (gate === null ? [] : HELD.map((u) => gate + u).filter((t) => t > from + 0.1 && t < to - 0.1));
const HELD = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36] as const;
interface Way { state: unknown[]; course: Course; dashes: Dash[]; /** The run back in to the high five, for whoever was outside at the end. */ home: Dash | null; /** Where they step aside for a ball that they let go by, stroke by stroke. */ asides: (Aside[] | undefined)[]; /** And for the last one when they already know that the point is over. */ lates: Aside[] | null }
const courses = new WeakMap<Film, Way[]>();
/**
 * The way of a body through a film. The engine lets somebody go from standing to running at once, but a body has weight: see `heft.ts`. At a hit it
 * stands where that stroke wants it.
 */
const courseOf = (film: Film, seat: number, left: boolean): Course => wayOf(film, seat, left).course;
/** The runs in it that are made in one piece: see `dash.ts`. */
const dashAt = (film: Film, seat: number, left: boolean, t: number): Dash | undefined => wayOf(film, seat, left).dashes.find((d) => t > d.from && t < d.to);
/** 0 during such a run, and 1 from so many seconds before and after it. */
const beforeOrAfter = (film: Film, seat: number, left: boolean, t: number, seconds: number): number =>
  wayOf(film, seat, left).dashes.reduce((k, d) => k * smooth(Math.max(d.from - t, t - d.to) / seconds), 1);
/** Where the engine has somebody, and on which side of the fence. In a run of `dash.ts` they are where that has them. */
function whereIs(film: Film, seat: number, left: boolean, t: number): Spot {
  const is = { ...place(film, seat, t, spot) };
  const d = dashAt(film, seat, left, t);
  if (!d) return is;
  const { x, z } = d.at(t);
  return { ...is, x, y: -z, out: d.gate !== null && t < d.gate ? !d.out : d.out };
}
function wayOf(film: Film, seat: number, left: boolean): Way {
  let all = courses.get(film);
  if (!all) courses.set(film, (all = []));
  const state = stateOf(film, seat, left);
  const had = all[seat];
  if (had?.state.every((v, i) => v === state[i])) return had;
  // Whoever runs up to the glass or the net knows that it is there, and is slowing down when they reach it.
  const free = (p: P2, t: number): P2 => {
    const is = place(film, seat, t, spot);
    return clear(p, beside(is), -looks(seat));
  };
  const p = film.pending;
  const hits = film.strokes.filter((s) => s.hitter === seat).map((s) => s.at);
  if (p && p.hitter === seat && p.contact.kind !== Kind.Serve) hits.push((film.strokes.at(-1)?.at ?? 0) + p.contact.t);
  film.strokes.forEach((s, i) => {
    const tried = tryOf(film, i, seat);
    if (!tried) return;
    hits.push(s.at + tried.u);
    // Whoever taps the net stands there by then.
    if (tried.how === 'tap') hits.push(s.at + tried.u - TAPS_FROM);
  });
  hits.sort((a, b) => a - b);
  const stands = (t: number): P2 => free(led(film, seat, left, strokesNear(film, t, seat), t), t);
  const dives = divesOf(film, seat);
  const dashes = [...dashesOf(film, seat, stands, hits, pauseAfter(film)?.walk.begins(seat)).filter((d) => !dives.some((q) => d.from < q.to && d.to > q.from)), ...dives].sort((a, b) => a.from - b.from);
  const course = new Course((t) => dashes.find((d) => t > d.from && t < d.to)?.at(t) ?? stands(t), hits, free, dashes.flatMap(turnsOf));
  return (all[seat] = { state, course, dashes, home: homeward(film, seat, course, dashes), asides: [], lates: null });
}
/** Everywhere that somebody throws themselves at a ball: from when on, and the way of their hips there and until they stand again. */
function divesOf(film: Film, seat: number): Dash[] {
  const { strokes, pending: p } = film;
  return [...strokes.map((s) => ({ c: s.contact, hitter: s.hitter, hit: s.at })), ...(p ? [{ c: p.contact, hitter: p.hitter, hit: (strokes.at(-1)?.at ?? 0) + p.contact.t }] : [])].flatMap(({ c, hitter, hit }) => {
    if (hitter !== seat || !(c.dive > 0)) return [];
    const at = toScene(c.x, c.y, c.z);
    const dive = diveOf(film, c, seat, at, hit)!;
    const is = (t: number): Going => { const q = place(film, seat, t, spot); return { x: q.x, z: -q.y, vx: q.vx, vz: -q.vy }; };
    // As late as leaves them time to get up to speed for it.
    const first = divesFrom(dive, at);
    let u = THROWS.latest;
    while (u < THROWS.soonest && hit - u > (strokes.findLast((s) => s.at < hit - 0.01)?.at ?? 0) && apart(is(hit - u), first) < THROWS.pace * u) u += 0.05;
    return [{ ...plunge(dive, at, hit, is(hit - u), hit - u), gate: null, out: false }];
  });
}
const apart = (a: P2, b: P2): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Seconds before the hit at which the run to a dive begins at the latest and at the soonest, and how fast it goes on the way at the least, in metres per second. */
const THROWS = { latest: 0.4, soonest: 1.1, pace: 2.2 } as const;
/** Every time that the ball of stroke `i` comes too close to somebody who lets it go by, in film time. It isn't worked out before somebody asks for it. */
function asidesOf(film: Film, seat: number, left: boolean, i: number): readonly Aside[] {
  const s = film.strokes[i];
  if (!s || s.hitter === seat) return NOBODY;
  const { course, dashes, asides } = wayOf(film, seat, left);
  const had = asides[i];
  if (had) return had;
  const next = film.strokes[i + 1];
  const { pending: p } = film;
  const ends = next ? next.at - s.at : p && p.contact.kind !== Kind.Serve ? p.contact.t : s.path.dead;
  const mine = takerOf(film, i) === seat;
  const tried = mine ? null : tryOf(film, i, seat);
  // What they do for a ball that they are about to hit is up to that stroke.
  const own = film.strokes.find((q) => q.at > s.at && q.hitter === seat);
  const hit = Math.min(own ? own.at - s.at : Infinity, mine ? ends : Infinity, tried ? tried.u : Infinity);
  const walls = mine && (next?.contact ?? p!.contact).walls > 0;
  const found = asidesFor({
    ball: (u) => { const [, x, y, z] = ballOn(s.path, u); return toScene(x, y, z); }, body: (u) => course.at(s.at + u),
    end: Math.min(ends, s.path.dead, hit - LETS), hit, may: walls && SOMETIMES > chance(s.at * 41.3 + s.path.keys[1]! * 17.9 + seat),
  }).map((a): Aside => ({ ...a, t: a.t + s.at, from: a.from + s.at, to: a.to + s.at }));
  return (asides[i] = found.filter((a) => a.t < overFor(film, seat) && !narrow(a, dashes)));
}
/** In the gate there is no room to step aside. */
const narrow = (a: Aside, runs: readonly Dash[]): boolean => runs.some((d) => d.gate !== null && a.to > d.gate - NARROW && a.from < d.gate + NARROW);
const NOBODY: readonly Aside[] = [];
/** So many seconds before and after somebody is in the gate they step aside for no ball. */
const NARROW = 0.5;
/** So many seconds before their own hit nobody lets a ball go by any more. */
const LETS = 0.3;
/** How often somebody lets a ball go between the legs that can go there. */
const SOMETIMES = 0.8;
/** Any number from 0 to 1 that stays the same for the same number. */
const chance = (seed: number): number => { const x = Math.sin(seed) * 43758.5453; return x - Math.floor(x); };
/**
 * The same for the last ball once they know that the point is over: a smash that flies back over the net to whoever hit it, or a ball that bounces on. By
 * then they walk to their partner or back to their place, so these steps come on top of that.
 */
function latesOf(film: Film, seat: number, left: boolean): readonly Aside[] {
  const way = wayOf(film, seat, left);
  if (way.lates) return way.lates;
  const s = film.strokes.at(-1);
  if (!s || !film.over) return NOBODY;
  const [knows, five, tried] = [overFor(film, seat), fiveOf(film), tryOf(film, film.strokes.length - 1, seat)];
  const meets = five && film.over.winner === teamOf(seat) ? five.at : -Infinity;
  const from = Math.max(knows, s.hitter === seat ? s.at + LEAVES : 0, tried ? s.at + tried.u + LEAVES : 0);
  const ball = (u: number): P3 => { const [, x, y, z] = ballOn(s.path, u); return toScene(x, y, z); };
  const ends = comesBy(film, seat);
  const found = asidesFor({ ball, body: (u) => goesAfter(film, seat, left, s.at + u), end: ends - s.at, hit: Infinity, may: false }).filter((a) => {
    const [b, c] = [ball(a.t - 0.02), ball(a.t + 0.02)];
    return Math.hypot(c.x - b.x, c.z - b.z) > ROLLING * 0.04;
  });
  return (way.lates = found.map((a): Aside => {
    // At a high five they are where their partner expects them. With less time for it they don't get as far.
    const t = a.t + s.at;
    const [first, last] = [Math.max(a.from + s.at, t > meets ? meets + 0.05 : 0), Math.min(a.to + s.at, t < meets ? meets - 0.05 : Infinity, fetches(film, seat) ? ends : Infinity)];
    const k = Math.min(1, Math.max(0, t - first) / (a.t - a.from), Math.max(0, last - t) / (a.to - a.t)) ** 2;
    return { ...a, t, from: first, to: last, x: a.x * k, z: a.z * k };
  }).filter((a) => a.t >= from && a.t > a.from && a.to > a.t && !narrow(a, way.home ? [...way.dashes, way.home] : way.dashes)));
}
/** So many seconds after somebody hit or missed a ball it can come by them again. */
const LEAVES = 0.5;
/** So many seconds after the point is over they still look out for the ball, unless it goes slower than this, in m/s: then it just rolls against a shoe. */
const AFTER = 4;
const ROLLING = 1.5;
/** So many seconds before somebody stops the ball to pick it up they no longer step out of its way. */
const STOPS = 0.4;
const fetches = (film: Film, seat: number): boolean => pauseAfter(film)?.bring?.seat === seat;
/** Until when they look out for the ball of a point that is over. Once somebody has it, it comes by nobody any more. */
function comesBy(film: Film, seat: number): number {
  const rests = pauseAfter(film)?.bring?.rests ?? Infinity;
  return Math.min(film.over!.at + AFTER, rests - (fetches(film, seat) ? STOPS : 0));
}
/** How far aside they are for such a ball. */
function lateAt(film: Film, seat: number, left: boolean, t: number): P2 {
  const out = { x: 0, z: 0 };
  if (t < overFor(film, seat) - 1 || t > (film.over?.at ?? -Infinity) + AFTER + 1) return out;
  for (const a of latesOf(film, seat, left)) {
    if (t <= a.from || t >= a.to) continue;
    const k = asideAt(a, t);
    out.x += a.x * k;
    out.z += a.z * k;
  }
  return out;
}
/** Where somebody is after a point: on their way to the high five, or back to their place. */
function goesAfter(film: Film, seat: number, left: boolean, t: number): P2 {
  const { course, home } = wayOf(film, seat, left);
  const five = fiveOf(film);
  const mine = five && film.over!.winner === teamOf(seat) ? five.pair[seat % 2]! : null;
  const met = (t: number): P2 => {
    const p = course.at(t);
    return !mine ? p : home ? (t > home.from ? home.at(t) : p) : walked(five!, mine, t, p);
  };
  const p = met(t);
  const walk = pauseAfter(film)?.walk;
  const begins = walk?.begins(seat) ?? Infinity;
  if (!walk || t <= begins) return p;
  const its = { ...walk.at(seat, begins, along) };
  const is = mine ?? met(begins);
  const k = smooth((t - begins) / joins(film, seat, begins, Math.hypot(its.x - is.x, its.z - is.z)));
  walk.at(seat, t, along);
  return { x: mix(p.x, along.x, k), z: mix(p.z, along.z, k) };
}
const along: Step = { x: 0, z: 0, vx: 0, vz: 0 };

/** How long (s) somebody that far (m) from their walk takes to get to it. Whoever has to be at the ball is there in time. */
function joins(film: Film, seat: number, begins: number, far: number): number {
  const b = pauseAfter(film)?.bring;
  const long = 0.35 + 0.8 * far;
  return b?.seat === seat ? Math.min(long, Math.max(0.35, b.touches - 0.1 - begins)) : long;
}

/** Everything of that at this moment. */
const asidesAt = (film: Film, seat: number, left: boolean, t: number): Aside[] => {
  const i = strokeAt(film, t);
  return [i - 1, i].flatMap((k) => asidesOf(film, seat, left, k).filter((a) => t > a.from && t < a.to));
};

/** From where the body is by then: it can be behind the engine. */
function homeward(film: Film, seat: number, course: Course, dashes: readonly Dash[]): Dash | null {
  const five = fiveOf(film);
  if (!five || film.over!.winner !== teamOf(seat) || !place(film, seat, five.from, spot).out) return null;
  const mine = five.pair[seat % 2]!;
  const [a, b] = [course.at(five.from), course.at(five.from + JUST)];
  const run = dashes.find((d) => five.from > d.from && five.from < d.to);
  const out = !run || (run.gate !== null && five.from < run.gate ? !run.out : run.out);
  return dash({ ...a, vx: (b.x - a.x) / JUST, vz: (b.z - a.z) / JUST }, five.from, { x: mine.x, z: mine.z, vx: 0, vz: 0 }, five.at - 0.06, -looks(seat), out ? Math.sign(a.x) : 0, false);
}

/** The way of a body, with the steps aside for balls that go by. */
function wayAt(film: Film, seat: number, left: boolean, t: number): P2 {
  const out = courseOf(film, seat, left).at(t);
  for (const a of asidesAt(film, seat, left, t)) {
    const k = asideAt(a, t);
    out.x += a.x * k;
    out.z += a.z * k;
  }
  return out;
}

function standing(film: Film, seat: number, left: boolean, t: number): P2 {
  const out = wayAt(film, seat, left, t);
  const skill = skillIn(film, seat);
  if (skill <= 0) return out;
  // Whoever waits for the ball is never quite still.
  const first = film.strokes[0]?.at ?? Infinity;
  const plays = skill * smooth((t - first) / 0.8) * (1 - smooth((t - overFor(film, seat)) / 0.8));
  if (plays > 0) {
    const calm = strokesNear(film, t, seat).reduce((k, s) => k * smooth((Math.abs(t - s.t) - SETTLED) / 0.6), plays) * beforeOrAfter(film, seat, left, t, 0.6);
    for (const [way, by] of [['x', 0], ['z', 2.4]] as const) out[way] += calm * ROAMS * (0.6 * Math.sin(t * 2.1 + seat * 2.3 + by) + 0.4 * Math.sin(t * 1.2 + seat * 1.1 - by));
  }
  return out;
}
/** How far somebody roams around their place while they wait for a ball, in metres. */
const ROAMS = 0.15;
/** Where somebody is going to stand at a moment of a film, for a camera that has to know it beforehand. */
export function standsAt(film: Film, seat: number, t: number): P2 {
  const p = standing(film, seat, film.left[seat] ?? false, t);
  const at = whereIs(film, seat, film.left[seat] ?? false, t);
  return clear(p, beside(at), -looks(seat));
}
/** Nobody moves faster than this in the picture, in m/s: where two rules about the fence meet, a body catches up instead of jumping. */
const AT_MOST = 10.5;
/** And for every metre that they are behind, this many metres per second faster than their place. */
const CATCHES = 9;
/** In the gate and right beside it nobody gets faster by more than this many m/s every second, from a walk of so many m/s on. */
const GAINS = 22;
const SETS_OFF = 3;
/** And nobody goes faster there than this. */
const RUNS = 7;
/** 1 there and 0 a few steps further. */
const atGate = (p: P2): number => 1 - smooth((Math.max(Math.abs(Math.abs(p.x) - HALF_WIDTH), Math.abs(p.z) - 1) - 1) / 1.5);
/** 1 while somebody comes back in through the gate and right after that, and 0 the rest of the time. */
const runsBackIn = (film: Film, seat: number, left: boolean, t: number): number =>
  wayOf(film, seat, left).dashes.reduce((k, d) => (d.gate === null || d.out ? k : Math.max(k, smooth((t - d.from) / 0.2) * (1 - smooth((t - d.to - CATCHES_UP) / 0.4)))), 0);
/** Seconds after that run in which they still catch up, and seconds from their own stroke in which they may do so as fast as it takes. */
const CATCHES_UP = 0.5;
const HURRIES = { from: 0.5, to: 1 } as const;
/** Metres past the line of the fence, where there is one, from which a walk leads to the other side of it. */
const BRUSHES = 0.3;
/** Seconds before a hit in which a body starts to go the way of the take, and does so; and seconds after it in which that ends. */
const INTO = { from: 1.35, to: 0.75 } as const;
const OUT = { from: 0.4, to: 0.95 } as const;
/** Seconds in which somebody who is steered loses what is left of it. */
const BREAKS_OFF = 0.35;
/** How far somebody is at most from where the engine has them because of that, in metres. */
const ASIDE = 0.6;
/** Metres for every metre of somebody of 1.8 m, whose legs were measured a little longer than those of the people in the game. */
const STEPS = 0.92 / LEG;
/** Seconds before and after a hit from which on somebody knows where they are going to stand for it. */
const CLOSE_TO = 0.4;
/** Seconds before and after a hit in which a body gets to exactly that place, and leaves it. */
const SETTLED = 0.4;

const taken = new WeakMap<object, number | undefined>();
/** What was chosen for the ball that is still on its way, film by film. */
const guessed = new WeakMap<Film, { seat: number; kind: Swing['kind']; t: number; take: number | undefined; steered: boolean; stands?: Stands }>();
/** Strokes of somebody who was steered to the ball. */
const steered = new WeakSet<object>();
/** Whoever sprints faster than `pace`, in metres per second, and more than `off` away from where the stroke turns the hips, can't get ready for it on the way: they run on until they are this `late`, in seconds before the hit. */
const TURNS = { pace: 3.5, off: 1.6, late: 0.5 } as const;
/** Whether they do: for a ball deep beside the court. Otherwise they would run the last second of a sprint backwards. */
function runsPast(film: Film, seat: number, left: boolean, s: Swing): boolean {
  if (s.take === undefined) return false;
  const [a, b] = [standing(film, seat, left, s.t - TURNS.late - 0.15), standing(film, seat, left, s.t - TURNS.late)];
  const [x, z] = [b.x - a.x, b.z - a.z];
  const hips = (left ? -1 : 1) * momentOf(TAKES[s.take]!, -TURNS.late).yaw + (AWAY.has(s.kind) ? Math.PI : 0);
  return Math.abs(standing(film, seat, left, s.t).x) > HALF_WIDTH && Math.hypot(x, z) > TURNS.pace * 0.15 && Math.abs(wrap(Math.atan2(x, z) - baseYaw(seat) - (s.yaw ?? 0) - hips)) > TURNS.off;
}

/** Which take goes with a stroke. It stays the same, also when the film changes on the way there. */
function takeOf(film: Film, of: object, seat: number, kind: Swing['kind'], at: P3, t: number, since: number, both: boolean, pace?: number): number | undefined {
  if (taken.has(of)) return taken.get(of);
  const guess = guessed.get(film);
  const was = guess && of !== film.pending && guess.seat === seat && (kind === 'serve' || Math.abs(guess.t - t) < 0.15) ? guess : null;
  if (was?.steered) steered.add(of);
  if (was?.kind === kind) {
    taken.set(of, was.take);
    return was.take;
  }
  const dir = aheadIn(seat, kind);
  const side = dir * (film.left[seat] ? -1 : 1);
  place(film, seat, t, spot);
  const { x, y } = spot;
  const by = (u: number): P2 => {
    place(film, seat, t + u, spot);
    return { x: side * (spot.x - x), z: -dir * (spot.y - y) };
  };
  const luck = Math.abs(Math.sin(at.x * 12.9 + at.z * 78.2 + t * 37.7));
  const ball = Math.abs(at.x) > HALF_WIDTH ? undefined : { x: side * (at.x - x), z: dir * (at.z + y) };
  const take = both ? undefined : takeFor({ kind, y: at.y, net: Math.abs(at.z), from: by(-Math.min(EARLIER, since)), to: by(LATER), luck, was: was?.take, pace, ball });
  taken.set(of, take);
  if (of === film.pending) guessed.set(film, { seat, kind, t, take, steered: film.pending.steered ?? false });
  return take;
}

const stood = new WeakMap<object, Stands>();
/**
 * How somebody stands for a ball that comes back from the glass, so that it doesn't go through them on its way to the racket. `s` is that stroke, and `path` the way
 * of the ball that it meets, from `since` seconds before it. It stays the same, as the take does.
 */
function standsAside(film: Film, of: object, s: Near, path: Path, since: number): Stands {
  const had = stood.get(of);
  if (had) return had;
  const { hitter: seat } = s;
  const guess = guessed.get(film);
  const was = guess && of !== film.pending && guess.seat === seat && Math.abs(guess.t - s.t) < 0.15 ? guess : null;
  const left = film.left[seat] ?? false;
  const now = was?.kind === s.kind && was.stands ? was.stands : standsFor(
    (u) => { const [, x, y, z] = ballOn(path, since - u); return toScene(x, y, z); },
    (stands, u) => led(film, seat, left, [{ ...s, ...stands }], s.t - u), since, was?.stands,
  );
  stood.set(of, now);
  if (of === film.pending && guess) guess.stands = now;
  return now;
}
/** Only a ball from the glass comes from behind. For the others, and for strokes that are about something else, they stand as always. */
const comesBack = (c: Contact, s: Near): boolean => c.walls > 0 && !s.lunge && !s.dive && !s.trick && !s.yaw && !AWAY.has(s.kind);

/** When somebody starts to steer whoever played this stroke, if they do. */
function steeredFrom(s: Stroke): number | undefined {
  const first = s.turns.find((q) => q.seat === s.hitter && q.body.steered);
  return first && s.at + first.body.since;
}

/** How high the leg on the side of the racket goes after a smash. Not next to the glass or the fence on that side, where there is no room for it. */
function swingFor(film: Film, s: Stroke, at: P3): number {
  if ((s.shot !== 'smash' && s.shot !== 'kick') || s.contact.lunge > 0 || Math.abs(at.x) > HALF_WIDTH) return 0;
  const side = -looks(s.hitter) * (film.left[s.hitter] ? -1 : 1);
  return swingsOut(s.speed, skillIn(film, s.hitter), chance(s.at * 23.7 + at.x * 31.1 + s.hitter)) * smooth((HALF_WIDTH - at.x * side - LEG_ROOM) / 0.4);
}
/** Metres from the ball to the side of the court that the leg needs at the least. */
const LEG_ROOM = 0.95;

/** The last long step that somebody needs to get to a ball, from where the engine has them. */
function lungeOf(film: Film, c: Contact, seat: number, at: P3, t: number): Lunge | undefined {
  if (!(c.lunge > 0) || c.dive > 0) return undefined;
  place(film, seat, t, spot);
  const [x, z] = [at.x - spot.x, at.z + spot.y];
  const far = Math.max(0.01, Math.hypot(x, z));
  return { much: c.lunge, to: { x: x / far, z: z / far } };
}
/** How they go down after it, if they do. */
function tumbleOf(film: Film, s: Stroke, lunge: Lunge, at: P3): Tumble | undefined {
  const how = downAfter(film, s);
  if (!how) return undefined;
  const base = baseYaw(s.hitter);
  const aside = wrap(Math.atan2(lunge.to.x, lunge.to.z) - base);
  const yaw = base + (how === 'sits' ? facesFor(aside) : aside);
  return { how, way: { x: Math.sin(yaw), z: Math.cos(yaw) }, from: lungesFrom(lunge, at), net: aside * (film.left[s.hitter] ? 1 : -1) };
}
/** And which way they throw themselves at it, when even that is not enough. */
export function diveOf(film: Film, c: Contact, seat: number, at: P3, t: number): Dive | undefined {
  if (!(c.dive > 0)) return undefined;
  // Whoever rolls on is already past it right after the hit.
  place(film, seat, c.rolls ? t - 1e-3 : t, spot);
  const [x, z] = [at.x - spot.x, at.z + spot.y];
  const far = Math.max(0.01, Math.hypot(x, z));
  const to = { x: x / far, z: z / far };
  /** How far it is that way to something at `at` metres from the middle. */
  const until = (is: number, goes: number, ...at: number[]): number => Math.min(...at.map((p) => (goes * (p - is) > 0 ? (p - is) / goes : Infinity)));
  return { to, rolls: c.rolls, hand: film.left[seat] ? -1 : 1, room: Math.min(until(at.x, to.x, -HALF_WIDTH, HALF_WIDTH), until(at.z, to.z, -HALF_LENGTH, 0, HALF_LENGTH)) };
}
/** By then they have rolled over, and look back to where they came from: see `roll.ts`. */
const rolledBy = (c: Contact, u: number): boolean => c.rolls && u > LOOKS_BACK;
/** How far they turn for it: whoever has their back to the net is turned already. */
const facing = ({ x, z }: P2, seat: number): number => wrap(Math.atan2(x, z) - baseYaw(seat));
const turnedTo = ({ x, z }: P2, seat: number, kind?: Swing['kind']): number => (kind && AWAY.has(kind) ? 0 : lungeYaw(wrap(Math.atan2(x, z) - baseYaw(seat))));

/**
 * Whoever smashes a ball outside the court jumps into it on the run, and takes it so much further from the body (`SLAM` in the engine). `low` metres for a ball at the height
 * `from`, as much more as the ball is higher, and `most`: out of a higher jump they would hit it beside the head, with a bent arm.
 */
const FLIES_OUT = { from: 2.3, low: 0.12, most: 0.34, far: 0.12 } as const;

/** What somebody gets ready for while the stroke is not known yet. */
const LIKELY: Readonly<Partial<Record<ContactKind, Shot>>> = { [Kind.Volley]: 'volley', [Kind.Behind]: 'boast', [Kind.Legs]: 'tweener', [Kind.Front]: 'front', [Kind.Leap]: 'tapout', [Kind.Over]: 'hook', [Kind.Tap]: 'tapout' };

/** And which swing that is, for a ball that they get. */
const awaits = (c: Contact, left?: boolean): Swing['kind'] => (c.kind === Kind.Overhead || (c.kind === Kind.High && !c.walls) ? 'bandeja' : swingOf(c.barely ? 'touch' : LIKELY[c.kind] ?? 'ground', c, null, left));

/** Whether this stroke is one that they play with both hands. */
const withBoth = (film: Film, seat: number, kind: Swing['kind']): boolean => (film.both?.[seat] ?? false) && BOTH[kind] !== undefined;

/** Strokes around this moment, including the one that is still to be decided: of everybody, or only of one `seat`. */
function strokesNear(film: Film, t: number, seat = -1): Near[] {
  const out: Near[] = [];
  const i = strokeAt(film, t);
  for (let k = Math.max(0, i - 2); k < film.strokes.length && film.strokes[k]!.at < t + AHEAD; k++) {
    const s = film.strokes[k]!;
    if (t - s.at > (s.contact.dive > 0 ? DIVE_LASTS : downAfter(film, s) ? TUMBLE_LASTS : 1.2) || (seat >= 0 && s.hitter !== seat)) continue;
    const c = s.contact;
    const down = s.path.marks[0];
    const kind = swingOf(s.shot, c, s.trick, film.left[s.hitter], s.path.keys[5]! - s.path.keys[1]!);
    const at = toScene(c.x, c.y, c.z);
    const since = k > 0 && s.shot !== 'serve' ? s.at - film.strokes[k - 1]!.at : 9;
    const lunge = lungeOf(film, c, s.hitter, at, s.at);
    const dive = diveOf(film, c, s.hitter, at, s.at);
    const both = withBoth(film, s.hitter, kind) && !lunge && !dive && !s.trick;
    out.push({
      hitter: s.hitter, t: s.at, kind, at, serve: s.shot === 'serve', again: k > 0,
      trick: s.trick, goes: down && down.x < c.x ? -1 : 1, yaw: lunge ? turnedTo(lunge.to, s.hitter, kind) : dive ? facing(rolledBy(c, t - s.at) ? { x: -dive.to.x, z: -dive.to.z } : dive.to, s.hitter) : yawFor(s.shot, s.hitter, at), since, lunge, dive, take: lunge || dive ? undefined : takeOf(film, s, s.hitter, kind, at, s.at, since, both, paceFor(s)), both,
      pace: paceFor(s), cut: s.shot === 'block' ? 0 : cutFor(s), to: { x: s.path.keys[5]! - s.path.keys[1]!, z: s.path.keys[2]! - s.path.keys[6]! }, steered: steered.has(s), off: steeredFrom(s), swings: swingFor(film, s, at), falls: lunge && tumbleOf(film, s, lunge, at),
    });
    const near = out.at(-1)!;
    if (near.take !== undefined && swingsLeg(TAKES[near.take]!)) near.swings = 0;
    if (c.slam && s.shot === 'ground') Object.assign(near, { flies: clamp(FLIES_OUT.low + at.y - FLIES_OUT.from, FLIES_OUT.low, FLIES_OUT.most), far: FLIES_OUT.far });
    if (k > 0 && comesBack(c, near)) Object.assign(near, standsAside(film, s, near, film.strokes[k - 1]!.path, since));
  }
  const p = film.pending;
  let tries = false;
  for (let k = Math.max(0, i - 2); k < film.strokes.length && film.strokes[k]!.at < t + AHEAD; k++) {
    for (let who = 0; who < 4; who++) {
      const tried = seat < 0 || seat === who ? tryOf(film, k, who) : null;
      if (!tried || t - film.strokes[k]!.at - tried.u > (tried.how === 'tap' ? TAP_LASTS : 1.2)) continue;
      out.push(missedBy(film, film.strokes[k]!, who, tried));
      tries = true;
    }
  }
  if (p && (seat < 0 || p.hitter === seat)) {
    const c = p.contact;
    const last = film.strokes.at(-1);
    const serve = c.kind === Kind.Serve;
    const at = serve ? t + 9 : (last?.at ?? 0) + c.t;
    const kind = serve ? 'serve' : awaits(c, film.left[p.hitter]);
    const spot3 = toScene(c.x, c.y, c.z);
    const lunge = lungeOf(film, c, p.hitter, spot3, at);
    const dive = diveOf(film, c, p.hitter, spot3, at);
    const both = withBoth(film, p.hitter, kind) && !lunge && !dive;
    out.push({
      hitter: p.hitter, t: at, kind, at: spot3, serve, trick: null, goes: 1, since: serve ? 9 : c.t, lunge, dive, yaw: lunge ? turnedTo(lunge.to, p.hitter, kind) : dive ? facing(dive.to, p.hitter) : serve ? 0 : yawFor(null, p.hitter, spot3),
      take: lunge || dive ? undefined : takeOf(film, p, p.hitter, kind, spot3, serve ? 0 : at, serve ? 9 : c.t, both), both, steered: p.steered ?? false,
    });
    const near = out.at(-1)!;
    if (last && comesBack(c, near)) Object.assign(near, standsAside(film, p, near, last.path, c.t));
  }
  return tries ? out.sort((a, b) => a.t - b.t) : out;
}

/** Seconds after a ball was hit, or was thrown off by the fence, in which nobody has seen yet where it goes. */
const SURPRISED = 0.1;
/** Metres from the shoulder to the middle of a racket that somebody of 1.8 m holds straight up on their toes, and how much further it gets in a jump at the most. */
const ARM_UP = 0.98;
const JUMPS = 0.5;
/** Metres before the net that the middle of a racket is when it begins to touch it. */
const AT_NET = 0.08;
/** Seconds in which somebody gets all the way down for a last long step. */
const GETS_DOWN = 0.6;
/** Metres from the glass or the fence in which there is no room to swing a racket back up. */
const TIGHT = 0.8;
/** Metres beside them in which a ball is right over their head, and the arm goes straight up. */
const OVERHEAD = 0.35;
/** The racket that somebody taps into the net for a ball that was too good: when, on which side of the net, and where. That last one can still be a little further along the net: `Troupe.tapped`. */
export interface Tapped { t: number; seat: number; at: P3 }
export function tapOf(film: Film): Tapped | null {
  const k = film.strokes.length - 1;
  for (let seat = 0; film.over && seat < 4; seat++) {
    const tried = tryOf(film, k, seat);
    if (tried?.how !== 'tap') continue;
    const { t, at } = missedBy(film, film.strokes[k]!, seat, tried);
    return { t, seat, at };
  }
  return null;
}

/**
 * How far from the net somebody is turned who taps it, and where along it they do that. Nobody faces it for that: they have looked back at the ball that comes off the glass behind
 * them, over the shoulder on one `side` or the other, and that is how they still stand, one further around than the other. With the net beside the racket that is further than with
 * the racket in front of them.
 */
function besideNet(seat: number, left: boolean, side: 1 | -1, { x, short }: { x: number; short: number }): { yaw: number; x: number } {
  const { least, most } = BESIDE_NET[(side > 0) !== left ? 'open' : 'across'];
  const yaw = side * mix(least, most, (1 + dice(short, 43)) / 2);
  return { yaw, x: x - stanceFor(seat, left, { t: 0, kind: 'tap', at: { x: 0, y: 1, z: 0 }, yaw }, 0).x };
}
/** From so many seconds before it they stand like that, when they go no faster than this by then, in metres per second. */
const GIVES_UP = { before: 1.3, time: 0.4, stands: 1.6 } as const;
/** When they did that, in seconds before the tap, and how far they are turned at least when they surely did. At the last moment they stay as they are. */
const LOOKED_BACK = 0.7;
const SURELY = 0.5;
const TURNED_BY = 0.5;
/** How far they are turned then, in radians. */
const BESIDE_NET = { open: { least: 1, most: 1.7 }, across: { least: 0.9, most: 1.35 } } as const;

/** What somebody does for a ball that they only just don't get, as a swing at the place where the racket gets. */
function missedBy(film: Film, s: Stroke, seat: number, { how, u, at, much, ball, knows, short }: Try): Near {
  const left = film.left[seat] ?? false;
  const t = s.at + u;
  const usual = { hitter: seat, t, serve: false, missed: true, trick: null, since: u, from: s.at + knows + SURPRISED };
  if (how === 'tap') {
    const [, x] = ballOn(s.path, u - LOOKED_BACK);
    const side = (x - place(film, seat, t - LOOKED_BACK, spot).x) * looks(seat) > 0 ? 1 : -1;
    // They know it when it comes off the glass.
    const glass = s.path.marks.find((m) => m.on === 'glass' || m.on === 'mesh')?.t ?? 0;
    const taps = { x: at.x, short };
    const beside = besideNet(seat, left, side, taps);
    return { ...usual, from: s.at + glass + SURPRISED, kind: 'tap', at: { x: beside.x, y: at.z, z: AT_NET * looks(seat) * -1 }, yaw: beside.yaw, taps };
  }
  const racket = onRacketSide(film, seat, left, t, ball.x);
  const [x, z] = [at.x - spot.x, spot.y - at.y];
  const far = Math.max(0.01, Math.hypot(x, z));
  if (how === 'jump') {
    const over = far < OVERHEAD;
    return { ...usual, kind: racket || over ? 'block' : 'bhblock', at: toScene(at.x, at.y, at.z), yaw: over ? 0 : turnedTo({ x: x / far, z: z / far }, seat) };
  }
  const lunge = { much, to: { x: x / far, z: z / far }, missed: true, ready: smooth((u - knows - SURPRISED) / GETS_DOWN), tight: smooth((Math.max(Math.abs(at.x) - HALF_WIDTH, Math.abs(at.y) - HALF_LENGTH) + TIGHT) / (TIGHT / 2)), soon: s === film.strokes.at(-1) && film.over ? 0 : 1 };
  return { ...usual, kind: 'touch', at: toScene(at.x, at.y, at.z), lunge, yaw: turnedTo(lunge.to, seat) };
}
