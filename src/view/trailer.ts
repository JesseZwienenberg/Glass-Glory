/**
 * The cameras behind the front page: one cool moment of a point, filmed as in the trailer of an action movie. They stand low and close, the horizon tilts,
 * time nearly stops when the ball is hit, and the background is out of focus. Nobody ever has to play with these, so they only have to look good.
 */
import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { ballAt, type Film, type Stroke } from '../match/film.ts';
import type { Feat } from '../match/reel.ts';
import type { Shot } from './camera.ts';
import type { Scene } from './cinema.ts';
import { clamp, looks, mix, smooth, toScene, type P2, type P3 } from './space.ts';
import { diveOf, standsAt } from './troupe.ts';

/** How the picture is made at one moment: degrees that the horizon is tilted, metres to what is sharp, and how quickly the rest is out of focus (`Lens` in `post.ts`). */
export interface Style { roll: number; focus: number; aperture: number }

export interface Take extends Scene {
  /** How fast the film runs at this moment. */
  pace: (t: number) => number;
  style: (t: number) => Style;
}

/** Seconds around the hit in which time nearly stops, and how fast it still goes. */
type Slow = readonly [from: number, to: number, pace: number];
/** Seconds in which it gets there, and back. */
const EASE = 0.14;
const paceAt = ([from, to, pace]: Slow, off: number): number => pace + (1 - pace) * smooth(Math.max(0, from - off, off - to) / EASE);

interface Picture { eye: P3; look: P3; fov: number; roll: number; aperture: number; focus?: number }
/** A camera: where it is at `t` after the hit, with `k` from 0 to 1 over the time that somebody watches, also when that goes slowly. */
type Camera = (k: number, t: number) => Picture;

/** So close to the walls of the court a camera may come, and the top of the net with a hand to spare. */
const WALL = 0.3;
const NET = 1.02;
/** How broad and how tall somebody is who stands in the way. */
const BROAD = 0.5;
const TALL = 1.95;
/** No camera looks up at a skirt, and even less at somebody who jumps in one. */
const DECENT = 1.1;
const JUMPS = 1.75;
/** Seconds between two places of the one who is filmed. */
const STEP = 1 / 30;
const SAMPLES = 9;

const rad = THREE.MathUtils.degToRad;

/** How a camera stands around somebody, from the start to the end: degrees around them (0 is from the net, 180 from behind, and more is to the side of the free hand), metres away, how high, and how high it looks. */
interface Walk {
  from: number; to: number; slow: Slow;
  around: readonly [number, number]; away: readonly [number, number]; high: readonly [number, number]; look: readonly [number, number];
  fov: number; roll: readonly [number, number]; aperture: number;
}
const WALKS: Record<Exclude<Feat, 'dive'>, Walk> = {
  // Right in front of whoever smashes, from the floor, with the ball coming down between the camera and the lamps.
  smash: { from: -0.6, to: 0.2, slow: [-0.16, 0.1, 0.16], around: [30, 23], away: [2.35, 1.95], high: [0.28, 0.28], look: [1.25, 1.75], fov: 54, roll: [4, 11], aperture: 1.6 },
  // Beside them along the net, where the ball hangs above it.
  tap: { from: -0.6, to: 0.24, slow: [-0.18, 0.12, 0.18], around: [98, 72], away: [3.3, 2.9], high: [0.6, 0.55], look: [1.65, 1.75], fov: 56, roll: [-6, 5], aperture: 2 },
  drop: { from: -0.75, to: 0.22, slow: [-0.2, 0.14, 0.22], around: [58, 30], away: [2.9, 2.5], high: [0.55, 0.6], look: [1, 0.95], fov: 46, roll: [5, -3], aperture: 2.4 },
  // They come running, so there is more of it before the hit.
  outside: { from: -1.1, to: 0.45, slow: [-0.2, 0.16, 0.24], around: [48, 12], away: [3.7, 3], high: [0.5, 0.6], look: [1.05, 1.05], fov: 50, roll: [-6, 4], aperture: 1.8 },
  back: { from: -0.55, to: 0.5, slow: [-0.22, 0.25, 0.22], around: [-37, 20], away: [2.7, 2.7], high: [0.5, 0.9], look: [1.05, 1.05], fov: 46, roll: [-7, 3], aperture: 2.4 },
  tweener: { from: -0.6, to: 0.4, slow: [-0.2, 0.2, 0.22], around: [153, 190], away: [3.4, 3.1], high: [0.45, 0.45], look: [0.95, 0.95], fov: 46, roll: [6, -5], aperture: 2.2 },
  under: { from: -0.65, to: 0.4, slow: [-0.2, 0.2, 0.2], around: [147, 165], away: [3.4, 3], high: [0.42, 0.42], look: [0.98, 0.98], fov: 46, roll: [-9, -3], aperture: 2.4 },
  front: { from: -0.6, to: 0.4, slow: [-0.2, 0.2, 0.22], around: [40, -5], away: [3.1, 2.8], high: [0.5, 0.6], look: [0.95, 0.95], fov: 46, roll: [-6, 4], aperture: 2.2 },
};
/** A dive is filmed from beside it, and a little ahead: seconds, metres beside and ahead. */
const DIVE = { from: -0.5, to: 0.42, slow: [-0.2, 0.18, 0.2] as Slow, beside: [3.3, 2.7], ahead: [1.7, 1.2], high: 0.24, skirt: 0.5, look: 0.62, fov: 42, roll: [4, -4], aperture: 2.4 } as const;
/** And the smash again when it leaves the court, from where it goes: seconds before and after that, seconds after it at which the ball gets to the camera, and metres from there. */
const GONE = { from: -0.56, to: 0.37, slow: [-0.06, 0.27, 0.3] as Slow, meets: 0.42, out: 0.5, along: 0.55, over: [0.25, 0.05], fov: 56, roll: [-9, -3], aperture: 1.1 } as const;
/** And where a drop shot dies, seen from the court behind it, with the net and whoever played it in the background: seconds before its first bounce and after its second, metres beside and behind where it bounces that second time, how high, and how far towards the edge whoever played it may get. */
const DIES = { before: 0.34, after: 0.3, slow: 0.45, beside: 1.3, behind: 1.9, high: [0.3, 0.38], look: 0.5, fov: 50, roll: [5, -3], aperture: 1.4, edge: 0.75 } as const;
/** On a wide screen there is more to see beside them, so the camera zooms in by so much. */
const zoomFor = (aspect: number): number => 1 - 0.22 * clamp((aspect - 1.2) / 0.8, 0, 1);

/** Seconds that a take is on the screen up to every moment, so that a camera goes on evenly while time nearly stops. */
function progress(from: number, to: number, slow: Slow): (off: number) => number {
  const n = 120;
  const sums = [0];
  for (let i = 0; i < n; i++) sums.push(sums[i]! + 1 / paceAt(slow, mix(from, to, (i + 0.5) / n)));
  return (off) => {
    const u = clamp((off - from) / (to - from), 0, 1) * n;
    const i = Math.min(n - 1, Math.floor(u));
    return mix(sums[i]!, sums[i + 1]!, u - i) / sums[n]!;
  };
}

/** Where somebody is during a take, without the jerks of a last small step. */
function pathOf(film: Film, seat: number, from: number, to: number): (t: number) => P2 {
  const n = Math.ceil((to - from) / STEP);
  const raw = Array.from({ length: n + 7 }, (_, i) => standsAt(film, seat, from + (i - 3) * STEP));
  const soft = Array.from({ length: n + 1 }, (_, i) => raw.slice(i, i + 7).reduce((sum, p) => ({ x: sum.x + p.x / 7, z: sum.z + p.z / 7 }), { x: 0, z: 0 }));
  return (t) => {
    const u = clamp((t - from) / STEP, 0, n);
    const [a, b] = [soft[Math.floor(u)]!, soft[Math.min(n, Math.floor(u) + 1)]!];
    return { x: mix(a.x, b.x, u % 1), z: mix(a.z, b.z, u % 1) };
  };
}

const ballIn = (film: Film, t: number): P3 => {
  const [, x, y, z] = ballAt(film, t);
  return toScene(x, y, z);
};

/** Keeps a camera on the court, unless somebody is filmed beside it. */
function within(eye: P3, them: P2): P3 {
  const out = Math.abs(them.x) > HALF_WIDTH;
  const x = out ? Math.sign(them.x) * clamp(eye.x * Math.sign(them.x), HALF_WIDTH + WALL, HALF_WIDTH + 4) : clamp(eye.x, WALL - HALF_WIDTH, HALF_WIDTH - WALL);
  return { x, y: eye.y, z: clamp(eye.z, WALL - HALF_LENGTH, HALF_LENGTH - WALL) };
}

/** How much is wrong with a camera: somebody else or the net in the way, and too little room for it. */
function wrong(film: Film, seat: number, at: number, from: number, to: number, camera: Camera, them: (t: number) => P2, k: (off: number) => number): number {
  let bad = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const off = mix(from, to, i / (SAMPLES - 1));
    const { eye, look } = camera(k(off), off);
    const here = them(at + off);
    const at2 = within(eye, here);
    bad += Math.hypot(at2.x - eye.x, at2.z - eye.z) * 0.8 + Math.max(0, 1.7 - Math.hypot(at2.x - here.x, at2.z - here.z)) * 4;
    const [dx, dz] = [look.x - at2.x, look.z - at2.z];
    const long = Math.hypot(dx, dz) || 1;
    for (const other of [0, 1, 2, 3]) {
      if (other === seat) continue;
      const o = standsAt(film, other, at + off);
      const ahead = ((o.x - at2.x) * dx + (o.z - at2.z) * dz) / long;
      const aside = Math.abs((o.x - at2.x) * dz - (o.z - at2.z) * dx) / long;
      if (ahead > -0.4 && ahead < long + 0.3 && aside < BROAD + Math.max(0, ahead) * 0.25 && at2.y + ((look.y - at2.y) * ahead) / long < TALL) bad += 2;
    }
    if (at2.z * here.z < 0 && mix(at2.y, 0.5, at2.z / (at2.z - here.z)) < NET) bad += 1.5;
  }
  return bad / SAMPLES;
}

/** Other places for the same camera: so many degrees further around, and what it costs to stand there instead. */
const TURNS = [0, 25, -25, 50, -50, 80, -80, 115, -115, 150, -150, 180];

/** Everything about a take, once its camera has been chosen. */
function takeOf(s: Stroke, stroke: number, from: number, to: number, slow: Slow, origin: number, camera: Camera, them: ((t: number) => P2) | null, k: (off: number) => number, aspect: number, still: boolean): Take {
  const zoom = zoomFor(aspect);
  const at = (t: number): Picture => {
    const off = clamp(t - origin, from, to);
    // For whoever wants less movement the camera stands still.
    const q = camera(still ? 0.6 : k(off), off);
    return them ? { ...q, eye: within(q.eye, them(t)) } : q;
  };
  return {
    moment: { stroke, outside: false }, from: origin + from, to: origin + to, at: s.at, side: 0,
    pace: (t) => paceAt(slow, t - origin),
    shoot: (t, out: Shot) => {
      const { eye, look, fov } = at(t);
      out.pos.set(eye.x, eye.y, eye.z);
      out.look.set(look.x, look.y, look.z);
      out.fov = fov * zoom;
    },
    style: (t) => {
      const { eye, look, roll, aperture, focus } = at(t);
      return { roll: still ? 0 : roll, aperture, focus: focus ?? Math.hypot(eye.x - look.x, eye.y - look.y, eye.z - look.z) };
    },
  };
}

/** A walk around whoever does it. */
function around(film: Film, s: Stroke, stroke: number, feat: Exclude<Feat, 'dive'>, skirt: boolean, aspect: number, still: boolean): Take {
  const w = WALKS[feat];
  const before = film.strokes[stroke - 1]?.at ?? 0;
  const from = Math.max(w.from, before + 0.05 - s.at);
  const k = progress(from, w.to, w.slow);
  const them = pathOf(film, s.hitter, s.at + from, s.at + w.to);
  const there = them(s.at);
  const turned = looks(s.hitter) > 0 ? 0 : Math.PI;
  const hand = film.left[s.hitter] ? -1 : 1;
  const up = !skirt ? 0 : feat === 'tap' ? JUMPS : DECENT;
  const stand = (more: number, side: number): Camera => (k, off) => {
    const angle = rad(mix(...w.around, k) * hand * side + more) + turned;
    const away = mix(...w.away, k);
    const now = them(s.at + off);
    // Half along with them: then they move through the picture as well.
    const mid = feat === 'smash' ? there : { x: (now.x + there.x) / 2, z: (now.z + there.z) / 2 };
    const eye = { x: mid.x + Math.sin(angle) * away, y: Math.max(up, mix(...w.high, k)), z: mid.z + Math.cos(angle) * away };
    let look: P3 = { x: now.x, y: mix(...w.look, k), z: now.z };
    if (feat === 'smash') {
      look = { x: mix(there.x, s.contact.x, 0.5), y: mix(w.look[0], skirt ? w.look[1] - 0.15 : w.look[1], smooth(k * 1.4)), z: there.z };
      // The hit itself is felt in the picture.
      const shock = still || off < 0 ? 0 : Math.max(0, 1 - off / 0.2) * 0.035;
      eye.x += Math.sin(off * 520) * shock;
      eye.y += Math.sin(off * 410 + 1) * shock;
    }
    return { eye, look, fov: w.fov, roll: mix(...w.roll, k) * side * hand, aperture: w.aperture };
  };
  let best = stand(0, 1);
  let least = Infinity;
  for (const side of [1, -1]) for (const more of feat === 'smash' ? TURNS.slice(0, 5) : TURNS) {
    const camera = stand(more, side);
    const bad = wrong(film, s.hitter, s.at, from, w.to, camera, them, k) + Math.abs(more) / 90 + (side < 0 ? 0.15 : 0);
    if (bad < least) [least, best] = [bad, camera];
  }
  return takeOf(s, stroke, from, w.to, w.slow, s.at, best, them, k, aspect, still);
}

/** Beside somebody who throws themselves at a ball, and never behind their feet. */
function dive(film: Film, s: Stroke, stroke: number, skirt: boolean, aspect: number, still: boolean): Take {
  const from = Math.max(DIVE.from, (film.strokes[stroke - 1]?.at ?? 0) + 0.05 - s.at);
  const k = progress(from, DIVE.to, DIVE.slow);
  const them = pathOf(film, s.hitter, s.at + from, s.at + DIVE.to);
  const { to } = diveOf(film, s.contact, s.hitter, toScene(s.contact.x, s.contact.y, s.contact.z), s.at) ?? { to: { x: 0, z: 1 } };
  const stand = (side: number, more: number): Camera => (k, off) => {
    const p = them(s.at + off);
    const [ahead, beside] = [mix(...DIVE.ahead, k) + more, mix(...DIVE.beside, k) * side];
    return {
      eye: { x: p.x + to.x * ahead + to.z * beside, y: skirt ? DIVE.skirt : DIVE.high, z: p.z + to.z * ahead - to.x * beside },
      look: { x: p.x + to.x * 0.45, y: DIVE.look, z: p.z + to.z * 0.45 }, fov: DIVE.fov, roll: mix(...DIVE.roll, k) * side, aperture: DIVE.aperture,
    };
  };
  let best = stand(1, 0);
  let least = Infinity;
  for (const side of [1, -1]) for (const more of [0, 0.8, 1.6]) {
    const camera = stand(side, more);
    const bad = wrong(film, s.hitter, s.at, from, DIVE.to, camera, them, k) + more / 4;
    if (bad < least) [least, best] = [bad, camera];
  }
  return takeOf(s, stroke, from, DIVE.to, DIVE.slow, s.at, best, them, k, aspect, still);
}

/** The ball comes out of the court, straight at the camera, which doesn't zoom in because there is a lot of sky to follow it in. Null when it meets something there first. */
function gone(film: Film, s: Stroke, stroke: number, after: number, still: boolean): Take | null {
  const { out, then, dead } = s.path;
  if (!out || Math.min(dead, then?.t ?? Infinity) < out.t + GONE.meets) return null;
  const leaves = s.at + out.t;
  const from = Math.max(GONE.from, after - leaves);
  const k = progress(from, GONE.to, GONE.slow);
  const meets = ballIn(film, leaves + GONE.meets);
  const side = Math.sign(out.x);
  // From the side of the net, so that the court is behind the ball.
  const along = meets.z > 0 ? -GONE.along : GONE.along;
  const camera: Camera = (k, off) => {
    const ball = ballIn(film, leaves + off);
    const eye = { x: meets.x + side * GONE.out, y: meets.y + mix(...GONE.over, k), z: meets.z + along };
    return {
      eye, look: { x: ball.x - side * 0.6, y: ball.y - mix(0.9, 0.25, smooth(k)), z: ball.z }, fov: GONE.fov, roll: mix(...GONE.roll, k), aperture: GONE.aperture,
      focus: Math.max(0.8, Math.hypot(ball.x - eye.x, ball.y - eye.y, ball.z - eye.z)),
    };
  };
  return takeOf(s, stroke, from, GONE.to, GONE.slow, leaves, camera, null, k, 1, still);
}

/** The ball drops dead on their side, and whoever runs for it is too late. */
function dies(film: Film, s: Stroke, stroke: number, after: number, aspect: number, still: boolean): Take | null {
  const first = s.path.marks.find((m) => m.on === 'turf');
  if (!first) return null;
  const at = s.at + first.t;
  const from = Math.max(-DIES.before, after - at);
  const to = s.path.dead - first.t + DIES.after;
  const slow: Slow = [-0.1, to - 0.2, DIES.slow];
  const k = progress(from, to, slow);
  const lands = ballIn(film, at);
  const far = Math.sign(lands.z);
  const ends = ballIn(film, s.at + s.path.dead);
  const thrower = standsAt(film, s.hitter, at);
  // From the side on which whoever played it can be seen past the ball.
  const side = thrower.x > lands.x ? -1 : 1;
  const eye = { x: clamp(ends.x + side * DIES.beside, WALL - HALF_WIDTH, HALF_WIDTH - WALL), z: ends.z + far * DIES.behind };
  const half = Math.atan(Math.tan(((DIES.fov / 2) * Math.PI) / 180) * aspect);
  const camera: Camera = (k, off) => {
    const ball = ballIn(film, at + Math.min(off, s.path.dead - first.t));
    const look = { x: mix(lands.x, ball.x, 0.85), y: DIES.look + 0.5 * ball.y * (1 - smooth(k * 2)), z: mix(lands.z, ball.z, 0.85) };
    const here = { ...eye, y: mix(...DIES.high, k) };
    // A narrow picture turns away from the ball a little when whoever played it would fall out of it.
    const p = standsAt(film, s.hitter, at + off);
    const way = Math.atan2(look.x - eye.x, look.z - eye.z);
    const other = Math.atan2(p.x - eye.x, p.z - eye.z) - way;
    const past = Math.atan2(Math.sin(other), Math.cos(other));
    const turn = Math.sign(past) * clamp(Math.abs(past) - DIES.edge * half, 0, 0.6 * half);
    const reach = Math.hypot(look.x - eye.x, look.z - eye.z);
    look.x = eye.x + Math.sin(way + turn) * reach;
    look.z = eye.z + Math.cos(way + turn) * reach;
    return { eye: here, look, fov: DIES.fov, roll: mix(...DIES.roll, k) * side, aperture: DIES.aperture, focus: Math.max(0.8, Math.hypot(ball.x - eye.x, ball.y - here.y, ball.z - eye.z)) };
  };
  return takeOf(s, stroke, from, to, slow, at, camera, null, k, 1, still);
}

/**
 * How stroke number `stroke` of a film is shown on the front page. `aspect` is width by height of the picture, `skirt` is for whoever wears one, and `still` for
 * whoever wants less movement.
 */
export function takesOf(film: Film, stroke: number, feat: Feat, aspect: number, skirt: boolean, still = false): Take[] {
  const s = film.strokes[stroke]!;
  const first = feat === 'dive' ? dive(film, s, stroke, skirt, aspect, still) : around(film, s, stroke, feat, skirt, aspect, still);
  const second = feat === 'smash' || feat === 'tap' ? gone(film, s, stroke, first.to, still) : feat === 'drop' ? dies(film, s, stroke, first.to, aspect, still) : null;
  return second ? [first, second] : [first];
}
