/** The four players on court: puts each body where the film says, with the right swing at the right time. */
import * as THREE from 'three';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { ballOn, place, strokeAt, type Film } from '../match/film.ts';
import { buildFigure, type Figure, type Look, type Proportions } from './figure.ts';
import type { Entry } from './hall.ts';
import { Puppet, poseFigure, stanceFor, swingOf, type Cue, type Swing } from './motion.ts';
import { clamp, smooth, toScene, type P2, type P3 } from './space.ts';

const PROPORTIONS: Proportions = { leg: 1.02, torso: 1, head: 1.14, limb: 1.1, shoulder: 1.05, hand: 1.15, foot: 1.12, racket: 1.22, sides: 8, faceted: true };

interface Actor {
  figure: Figure;
  puppet: Puppet;
  cue: Cue;
  entry: Entry;
  /** Where the film had this player at the last step, and how far they still are from where it has them now. */
  was: P2;
  shift: P2;
  /** The step they take towards a ball that comes by. */
  lunge: P2;
}

const spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** How quickly somebody ends up where the film has them, after it was changed while it ran: per second of film. */
const CATCH_UP = 7;

export class Troupe {
  readonly actors: Actor[] = [];
  /** Film the bodies were last posed for; another film means a cut. */
  private film: Film | null = null;
  private t = 0;

  cast(looks: readonly Look[], left: readonly boolean[], enter: (f: Figure) => Entry): void {
    for (const a of this.actors) a.entry.leave();
    this.actors.length = 0;
    looks.forEach((look, seat) => {
      const figure = buildFigure(look, PROPORTIONS, left[seat]);
      this.actors.push({
        figure,
        puppet: new Puppet(seat, left[seat] ?? false),
        cue: { t: 0, x: 0, z: 0, vx: 0, vz: 0, swings: [], splits: [], mood: 0, endAt: Infinity, ball: { x: 0, y: 1, z: 0 }, relaxed: false },
        entry: enter(figure),
        was: { x: 0, z: 0 }, shift: { x: 0, z: 0 }, lunge: { x: 0, z: 0 },
      });
    });
    this.film = null;
  }

  /** Height just above a player's head. */
  top(seat: number): number {
    const { dims } = this.actors[seat]!.figure;
    return dims.neckY + dims.headR * 2.7;
  }

  at(seat: number): THREE.Vector3 {
    const { cue } = this.actors[seat]!;
    return new THREE.Vector3(cue.x, 0, cue.z);
  }

  /** `real` is time on the clock, which goes on when the film stands still. */
  update(film: Film, t: number, real: number, ball: P3, hero: { seat: number; at: number } | null, land?: (x: number, y: number, speed: number, slow: boolean) => void): void {
    const before = this.t;
    const dt = t - before;
    const cut = this.film !== film || dt < 0 || dt > 0.25;
    if (cut) for (const a of this.actors) a.entry.group.visible = true;
    this.film = film;
    this.t = t;
    const near = strokesNear(film, t);
    const early = cut ? near : strokesNear(film, before);
    this.actors.forEach((a, seat) => {
      const c = a.cue;
      const { left } = a.puppet;
      const { was, shift } = a;
      const swings = swingsOf(near, seat);
      if (cut) shift.x = shift.z = a.lunge.x = a.lunge.z = 0;
      else {
        // While I run, the film may change for the moment we are in. Nobody jumps because of that.
        const now = standing(film, seat, left, swingsOf(early, seat), before);
        const still = Math.exp(-CATCH_UP * dt);
        shift.x = (shift.x + was.x - now.x) * still;
        shift.z = (shift.z + was.z - now.z) * still;
      }
      const p = standing(film, seat, left, swings, t);
      was.x = p.x;
      was.z = p.z;
      p.x += shift.x;
      p.z += shift.z;
      const by = passing(film, seat, t, p);
      const { lunge } = a;
      const step = by ? by.step / Math.max(0.01, Math.hypot(by.at.x - p.x, by.at.z - p.z)) : 0;
      const k = 1 - Math.exp(-(by ? 9 : 3.5) * (cut ? 0 : dt));
      lunge.x += ((by ? by.at.x - p.x : 0) * step - lunge.x) * k;
      lunge.z += ((by ? by.at.z - p.z : 0) * step - lunge.z) * k;
      p.x += lunge.x;
      p.z += lunge.z;
      const x = clamp(p.x, -4.75, 4.75);
      const z = Math.sign(p.z) * clamp(Math.abs(p.z), 0.35, 9.72);
      if (cut) {
        c.vx = 0;
        c.vz = 0;
        a.puppet.reset();
      } else if (dt > 1e-5) {
        const k = 1 - Math.exp(-28 * dt);
        c.vx += ((x - c.x) / dt - c.vx) * k;
        c.vz += ((z - c.z) / dt - c.vz) * k;
      }
      c.x = x;
      c.z = z;
      c.t = t;
      c.swings = swings;
      c.splits = near.filter((s) => teamOf(s.hitter) !== teamOf(seat)).map((s) => s.t);
      c.mood = film.over ? (film.over.winner === teamOf(seat) ? 1 : -1) : 0;
      c.endAt = film.over ? film.over.at + 0.35 : Infinity;
      c.ball = ball;
      c.grab = by;
      c.relaxed = false;
      c.around = hero !== null && hero.seat === seat && t > hero.at;
      const foot = Math.floor(a.puppet.phase * 2);
      a.puppet.advance(c, cut ? 0 : dt, real);
      // Each foot comes down once per stride. A walk makes no sound worth hearing.
      const speed = Math.hypot(c.vx, c.vz);
      if (!cut && speed > 1.8 && Math.floor(a.puppet.phase * 2) !== foot) land?.(x, -z, speed, dt < real * 0.7);
      poseFigure(a.figure, a.puppet, c);
    });
  }

  /** One pair at the net, facing the camera; the other pair is out of the picture. */
  parade(pair: 0 | 1, mood: number, clock: number, real: number, eye: P3, solo = false): void {
    this.film = null;
    this.actors.forEach((a, seat) => {
      a.entry.group.visible = teamOf(seat) === pair && !(solo && seat % 2);
      if (!a.entry.group.visible) return;
      const [x, z] = solo ? [0, 2.9] : seat % 2 ? [0.56, 2.45] : [-0.54, 2.7];
      const c = a.cue;
      Object.assign(c, { t: clock, x, z, vx: 0, vz: 0, splits: [], mood, endAt: 0.7 + (seat % 2) * 0.3, ball: eye, grab: null, relaxed: true, around: false, swings: [] });
      a.puppet.stretch = 0;
      // Now and then somebody loosens up with a practice swing.
      const k = Math.floor((clock - 2 - seat * 1.6) / 6.4);
      if (k >= 0 && !mood) {
        const kind = (['overhead', 'fh', 'vibora', 'bh'] as const)[seat]!;
        const m = a.puppet.left ? -1 : 1;
        const side = kind === 'bh' ? 0.62 : kind === 'fh' ? -0.72 : -0.3;
        c.swings = [{ t: 2 + seat * 1.6 + k * 6.4 + 1, kind, at: { x: x + side * m, y: kind === 'overhead' || kind === 'vibora' ? 2.4 : 0.95, z: z + 0.3 } }];
      }
      // Everybody faces the camera here.
      a.puppet.turn = seat < 2 ? Math.PI : 0;
      const turn = a.puppet.turn;
      a.puppet.advance(c, 0, real);
      a.puppet.turn = turn;
      poseFigure(a.figure, a.puppet, c);
    });
  }
}

interface Near extends Swing {
  hitter: number;
  serve: boolean;
}

const swingsOf = (near: readonly Near[], seat: number): Near[] => near.filter((s) => s.hitter === seat);

/** Metres from which somebody makes a try for a ball that comes by, and how long before it does, in seconds. */
const TRIES = 2.9;
const COMING = 0.35;
/** Seconds that everybody needs to see a ball at all. */
const SEEN = 0.15;

/**
 * A ball of the other pair that comes past somebody who is not the one to play it: where it is nearest, how much they try for it, and how
 * far they step out. A ball that nobody gets is worth a lunge. One for their partner only gets a hand out, and one that they let go
 * by themselves nothing at all.
 */
function passing(film: Film, seat: number, t: number, me: P2): { at: P3; much: number; step: number } | null {
  const i = strokeAt(film, t);
  const s = film.strokes[i];
  if (!s || teamOf(s.hitter) === teamOf(seat)) return null;
  const next = film.strokes[i + 1];
  const taker = next ? (next.shot === 'serve' ? -1 : next.hitter) : film.pending && film.pending.contact.kind !== Kind.Serve ? film.pending.hitter : -1;
  const age = t - s.at;
  if (taker === seat || age < SEEN) return null;
  const end = taker < 0 ? s.path.dead : next ? next.at - s.at : film.pending!.contact.t;
  let near = TRIES;
  let when = 0;
  let at: P3 | null = null;
  for (let u = 0; u <= COMING && age + u <= end; u += COMING / 7) {
    const [, x, y, z] = ballOn(s.path, age + u);
    const d = Math.hypot(x - me.x, -y - me.z);
    if (d >= near) continue;
    near = d;
    when = u;
    at = toScene(x, y, z);
  }
  if (!at) return null;
  const much = smooth((TRIES - near) / 0.9) * smooth(1.2 - when / COMING) * smooth((3.7 - at.y) / 0.5) * (taker < 0 ? 1 : 0.6);
  return { at, much, step: taker < 0 ? clamp(near - 0.8, 0, 0.7) * much : 0 };
}

/** Where somebody stands on the floor. The engine keeps the body near the ball; the swing decides on which side of it. */
function standing(film: Film, seat: number, left: boolean, swings: readonly Near[], t: number): P2 {
  place(film, seat, t, spot);
  const p = toScene(spot.x, spot.y);
  for (const s of swings) {
    const u = t - s.t;
    const w = s.serve && u < 0 ? 1 : u < 0 ? smooth((u + 0.6) / 0.52) : 1 - smooth(u / 0.7);
    if (w <= 0) continue;
    const to = stanceFor(seat, left, s);
    place(film, seat, s.t, spot);
    const dx = to.x - spot.x;
    const dz = to.z + spot.y;
    const k = w * Math.min(1, 0.95 / Math.max(0.01, Math.hypot(dx, dz)));
    p.x += dx * k;
    p.z += dz * k;
  }
  return p;
}

/** Strokes around this moment, including the one that is still to be decided. */
function strokesNear(film: Film, t: number): Near[] {
  const out: Near[] = [];
  const i = strokeAt(film, t);
  for (let k = Math.max(0, i - 2); k < film.strokes.length && film.strokes[k]!.at < t + 1.4; k++) {
    const s = film.strokes[k]!;
    if (t - s.at > 1.2) continue;
    const c = s.contact;
    const down = s.path.marks[0];
    out.push({
      hitter: s.hitter, t: s.at, kind: swingOf(s.shot, c, s.trick), at: toScene(c.x, c.y, c.z), serve: s.shot === 'serve',
      trick: s.trick, goes: down && down.x < c.x ? -1 : 1,
    });
  }
  const p = film.pending;
  if (p) {
    const c = p.contact;
    const last = film.strokes.at(-1);
    const serve = c.kind === Kind.Serve;
    const at = serve ? t + 9 : (last?.at ?? 0) + c.t;
    const kind = serve ? 'serve' : c.kind === Kind.Overhead || c.kind === Kind.High ? 'bandeja' : swingOf(c.kind === Kind.Volley ? 'volley' : 'ground', c);
    out.push({ hitter: p.hitter, t: at, kind, at: toScene(c.x, c.y, c.z), serve, trick: null, goes: 1 });
  }
  return out;
}
