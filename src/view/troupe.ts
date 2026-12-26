/** The four players on court: puts each body where the film says, with the right swing at the right time. */
import * as THREE from 'three';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { place, strokeAt, type Film } from '../match/film.ts';
import type { Trick } from '../match/tricks.ts';
import { buildFigure, type Figure, type Look, type Proportions } from './figure.ts';
import type { Entry } from './hall.ts';
import { Puppet, poseFigure, stanceFor, swingOf, type Cue, type Swing } from './motion.ts';
import { clamp, smooth, toScene, type P3 } from './space.ts';

const PROPORTIONS: Proportions = { leg: 1.02, torso: 1, head: 1.14, limb: 1.1, shoulder: 1.05, hand: 1.15, foot: 1.12, racket: 1.22, sides: 8, faceted: true };

interface Actor {
  figure: Figure;
  puppet: Puppet;
  cue: Cue;
  entry: Entry;
  /** Where the film had this player at the last step, and how far they still are from where it has them now. */
  was: { x: number; y: number };
  shift: { x: number; y: number };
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
        was: { x: 0, y: 0 }, shift: { x: 0, y: 0 },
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
    this.actors.forEach((a, seat) => {
      const c = a.cue;
      const { left } = a.puppet;
      const { was, shift } = a;
      if (cut) shift.x = shift.y = 0;
      else {
        // While I run, the others may decide something else for the moment we are in. Nobody jumps because of that.
        const now = place(film, seat, before, spot);
        const still = Math.exp(-CATCH_UP * dt);
        shift.x = (shift.x + was.x - now.x) * still;
        shift.y = (shift.y + was.y - now.y) * still;
      }
      place(film, seat, t, spot);
      was.x = spot.x;
      was.y = spot.y;
      const p = toScene(spot.x + shift.x, spot.y + shift.y);
      const swings: Swing[] = [];
      for (const s of near) {
        if (s.hitter !== seat) continue;
        const swing: Swing = { t: s.at, kind: s.kind, at: s.ball, trick: s.trick, goes: s.goes };
        swings.push(swing);
        // The engine keeps the body near the ball; the swing decides on which side of it.
        const u = t - s.at;
        const w = s.serve && u < 0 ? 1 : u < 0 ? smooth((u + 0.6) / 0.52) : 1 - smooth(u / 0.7);
        if (w <= 0) continue;
        const to = stanceFor(seat, left, swing);
        place(film, seat, s.at, spot);
        const dx = to.x - spot.x - shift.x;
        const dz = to.z + spot.y + shift.y;
        const k = w * Math.min(1, 0.95 / Math.max(0.01, Math.hypot(dx, dz)));
        p.x += dx * k;
        p.z += dz * k;
      }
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
      c.splits = near.filter((s) => teamOf(s.hitter) !== teamOf(seat)).map((s) => s.at);
      c.mood = film.over ? (film.over.winner === teamOf(seat) ? 1 : -1) : 0;
      c.endAt = film.over ? film.over.at + 0.35 : Infinity;
      c.ball = ball;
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
      Object.assign(c, { t: clock, x, z, vx: 0, vz: 0, splits: [], mood, endAt: 0.7 + (seat % 2) * 0.3, ball: eye, relaxed: true, around: false, swings: [] });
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

interface Near {
  hitter: number;
  at: number;
  kind: Swing['kind'];
  ball: P3;
  serve: boolean;
  trick: Trick | null;
  goes: number;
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
      hitter: s.hitter, at: s.at, kind: swingOf(s.shot, c, s.trick), ball: toScene(c.x, c.y, c.z), serve: s.shot === 'serve',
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
    out.push({ hitter: p.hitter, at, kind, ball: toScene(c.x, c.y, c.z), serve, trick: null, goes: 1 });
  }
  return out;
}
