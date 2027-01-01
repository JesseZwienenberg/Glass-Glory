/** Camera positions, fitted to the screen and to what the interface leaves free. */
import * as THREE from 'three';
import { HALF_WIDTH } from '../sim/court.ts';
import type { View } from './director.ts';
import { clamp, smooth } from './space.ts';

/** How far the ordinary cameras look, in metres. */
export const FAR = 160;

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number }
/** One that was fitted to a piece of court, and the share of the width that this takes. */
export interface Fitted extends Shot { across: number }
/** `x` metres to either side of the middle, unless one of the sides has a place of its own. */
interface Box { x: number; left?: number; right?: number; z0: number; z1: number; top?: number }
/** Parts of the screen that are covered, as a share of its height or width. */
interface Free { top: number; bottom: number; side: number }

const newShot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 });

/** How far the camera can be turned to either side, in degrees: around the court, over it, and my own head. */
const AROUND = 24;
const OVER = 24;
const HEAD_TURN = 22;
const rad = THREE.MathUtils.degToRad;

const cornersOf = (box: Box): THREE.Vector3[] =>
  [box.left ?? -box.x, box.right ?? box.x].flatMap((x) => [new THREE.Vector3(x, 0, box.z0), new THREE.Vector3(x, 0, box.z1), new THREE.Vector3(x, box.top ?? 0, box.z0)]);

/** How much of the picture these places take, from -1 to 1: half their width, the middle of it, and the lowest and the highest one. */
function extentOf(cam: THREE.PerspectiveCamera, places: readonly THREE.Vector3[]): { w: number; x: number; lo: number; hi: number } {
  const p = new THREE.Vector3();
  let left = 9;
  let most = -9;
  let lo = 9;
  let hi = -9;
  for (const c of places) {
    p.copy(c).project(cam);
    left = Math.min(left, p.x);
    most = Math.max(most, p.x);
    lo = Math.min(lo, p.y);
    hi = Math.max(hi, p.y);
  }
  return { w: (most - left) / 2, x: (most + left) / 2, lo, hi };
}

/** Finds the camera that fits a piece of court into the free part of the screen, seen a little from the side. */
function fit(aspect: number, elevation: number, fov: number, box: Box, free: Free, turn = 0): Fitted & { wide: boolean } {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 500);
  const e = rad(elevation);
  const steep = elevation > 80;
  const dir = new THREE.Vector3(0, Math.sin(e), Math.cos(e));
  // From above it leans over the side line, from behind it walks around the court.
  if (steep) dir.applyAxisAngle(new THREE.Vector3(0, 0, 1), rad(-turn * OVER));
  else dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), rad(turn * AROUND));
  const ahead = steep ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-dir.x, 0, -dir.z).normalize();
  const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const look = new THREE.Vector3(0, 0, (box.z0 + box.z1) / 2);
  const corners = cornersOf(box);
  let dist = 30;
  const place = (): ReturnType<typeof extentOf> => {
    cam.position.copy(look).addScaledVector(dir, dist);
    cam.up.set(0, steep ? 0 : 1, steep ? -1 : 0);
    cam.lookAt(look);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    return extentOf(cam, corners);
  };
  const top = 1 - 2 * free.top;
  const bottom = -1 + 2 * free.bottom;
  for (let i = 0; i < 60; i++) {
    const m = place();
    const need = Math.max(m.w / (1 - 2 * free.side), (m.hi - m.lo) / (top - bottom));
    dist *= 1 + (need - 1) * 0.6;
    const now = place();
    const off = (now.hi + now.lo) / 2 - (top + bottom) / 2;
    const half = dist * Math.tan(rad(fov / 2));
    look.addScaledVector(ahead, off * half * (0.6 / Math.max(0.35, Math.sin(e))));
    look.addScaledVector(right, now.x * half * aspect * 0.6);
  }
  const m = place();
  return { pos: cam.position.clone(), look: look.clone(), fov, across: m.w, wide: m.w / (1 - 2 * free.side) >= ((m.hi - m.lo) / (top - bottom)) * 0.98 };
}

/**
 * Where the main camera of a padel broadcast stands: how high, and how far from the net. Worked out from the lines of the court in
 * pictures of two tournaments (Jesse, 1 January), which agree within two metres.
 */
export const TV = { high: 8, back: 27 };

/** The camera of a broadcast stays where it is: it only turns, tilts and zooms until a piece of court fits into the free part of the screen. */
function zoom(aspect: number, box: Box, free: Free, turn: number): Fitted {
  const cam = new THREE.PerspectiveCamera(30, aspect, 0.1, 500);
  const around = rad(turn * AROUND);
  cam.position.set(Math.sin(around) * TV.back, TV.high, Math.cos(around) * TV.back);
  cam.rotation.order = 'YXZ';
  const corners = cornersOf(box);
  const top = 1 - 2 * free.top;
  const bottom = -1 + 2 * free.bottom;
  let half = Math.tan(rad(15));
  let yaw = around;
  let pitch = -Math.atan(TV.high / TV.back);
  let across = 0;
  for (let i = 0; i < 40; i++) {
    cam.rotation.set(pitch, yaw, 0);
    cam.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(half));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const m = extentOf(cam, corners);
    const need = Math.max(m.w / (1 - 2 * free.side), (m.hi - m.lo) / (top - bottom));
    across = m.w;
    yaw -= m.x * half * aspect * 0.7;
    pitch += ((m.hi + m.lo) / 2 - (top + bottom) / 2) * half * 0.7;
    half *= 1 + (need - 1) * 0.7;
  }
  const look = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).multiplyScalar(TV.back).add(cam.position);
  return { pos: cam.position.clone(), look, fov: 2 * THREE.MathUtils.radToDeg(Math.atan(half)), across };
}

/** The camera of a broadcast: while I play, while I only watch, and while time stands still. */
export interface Broadcast {
  live: Fitted;
  watch: Fitted;
  decide: Fitted;
}

export interface Shots {
  live: Fitted;
  decide: Fitted;
  top: Fitted;
  flat: Fitted;
}

export interface Rig {
  /**
   * The ordinary cameras, turned from -1 (all the way to the left) to 1. `out` is how much floor beside the court has to be in the
   * picture, in metres: more than 0 is on the right, and less on the left.
   */
  at: (turn: number, out?: number) => Shots;
  /** And the camera of a broadcast, which goes along with nothing: not with a ball, and not with anybody beside the court. */
  tv: (turn: number) => Broadcast;
  /** For the view through my own eyes: width by height, and the middle of the free part from -1 to 1. */
  aspect: number;
  middle: number;
  /** The lowest and the highest place that the interface leaves free while I aim, from -1 to 1. */
  low: number;
  high: number;
  /** Pixels that the picture has to move to the right while I aim, so that nothing of the court is behind the interface. `across`: see `Fitted`. Without it: as far as the middle of what is free. */
  aside: (across?: number) => number;
}

/** A wide window: `column` pixels on the left are a menu, and while I aim the interface takes `left` of them, and `right` on the other side. */
export interface Wide { column: number; left: number; right?: number }

/** While the rally runs a thumb rests at the bottom of the screen, as a share of its height. Nobody should have to run underneath it. */
const THUMB = 0.3;

/** How much of a metre the camera gives up on one side for every metre it goes along on the other, while the rally runs. */
const LETS_GO = 0.55;

/** Pixels between the court and the interface beside it. */
const EDGE = 16;

/** From steep to low: a short, wide screen gets a lower camera, so the court still fills it. */
const STEEP = 54;
const LOW = 40;

function widest(aspect: number, box: Box, free: Free): number {
  for (let e = STEEP; ; e -= 2) if (e <= LOW || fit(aspect, e, 38, box, free).wide) return e;
}

/** `head` and `foot` are the pixels the interface needs during a decision, and `wide` is for a wide window. */
export function rigFor(w: number, h: number, head: number, foot: number, wide: Wide | null = null): Rig {
  const aspect = w / h;
  const left = Math.max(wide?.left ?? 0, wide?.column ?? 0);
  const right = wide?.right ?? 0;
  // The picture moves aside by half of what is taken, so either side gives up as much.
  const menu = (wide?.column ?? 0) / 2 / w;
  const panel = (left + right) / 2 / w;
  // Who plays with a mouse has no thumb on the court.
  const thumb = wide ? 0.06 : THUMB;
  const free = { top: (head + 16) / h, bottom: (foot + 6) / h };
  const whole = { x: 5.15, z0: -10, z1: 9.9, top: 1.8 };
  const side = { ...free, side: 0.025 + panel };
  const e = widest(aspect, whole, side);
  const flat = { x: 5.2, z0: -10, z1: 10 };
  // While the rally runs the camera goes along to that side, and lets go of part of the other one.
  const wider = (box: Box, out: number, lets = 0): Box => ({ ...box, left: -box.x + out * (out < 0 ? 1 : lets), right: box.x + out * (out > 0 ? 1 : lets) });
  const make = (turn: number, out: number): Shots => ({
    live: fit(aspect, 42, 38, wider({ x: 4.6, z0: -10, z1: wide ? 9.8 : 8.6, top: 2.5 }, out, LETS_GO), { top: wide ? 0.07 : 0.12, bottom: thumb, side: menu }, turn),
    // From the side the court needs more room: its corners may just touch the edge.
    decide: fit(aspect, e, 38, wider(whole, out), { ...side, side: 0.025 * (1 - 2 * Math.abs(turn)) + panel }, turn),
    top: fit(aspect, 89.4, 14, wider(flat, out), { ...free, side: 0.03 + panel }, turn),
    // On a small phone the score takes more of it, and at their glass they would stand behind that.
    flat: fit(aspect, 89.4, 14, wider(flat, out, LETS_GO), { top: Math.max(wide ? 0 : 0.12, (head + 6) / h), bottom: wide ? 0.04 : THUMB - 0.05, side: 0.03 + menu }, turn),
  });
  let last = { turn: 0, out: 0, shots: make(0, 0) };
  const all = { x: 5.05, z0: -10, z1: 10, top: 3 };
  const broadcast = (turn: number): Broadcast => ({
    live: zoom(aspect, { ...all, z1: 9.5 }, { top: 0.08, bottom: thumb, side: 0.01 + menu }, turn),
    // Nobody has a thumb on the court, so this is the picture as it is on television.
    watch: zoom(aspect, all, { top: 0.09, bottom: wide ? 0.07 : 0.11, side: 0.015 + menu }, turn),
    decide: zoom(aspect, { ...all, top: 1.8 }, { ...side, side: 0.015 + panel }, turn),
  });
  // Only for who uses it.
  let onTv: { turn: number; shots: Broadcast } | null = null;
  return {
    at: (turn, out = 0) => {
      if (turn !== last.turn || out !== last.out) last = { turn, out, shots: make(turn, out) };
      return last.shots;
    },
    tv: (turn) => {
      if (!onTv || turn !== onTv.turn) onTv = { turn, shots: broadcast(turn) };
      return onTv.shots;
    },
    aspect: (w - left - right) / h,
    middle: free.bottom - free.top,
    low: 2 * free.bottom - 1,
    high: 1 - 2 * free.top,
    // With something on either side it goes right in between.
    aside: (across) => (right ? Math.max(0, (left - right) / 2) : clamp(across === undefined ? left : left + EDGE - (w * (1 - across)) / 2, 0, left / 2)),
  };
}

/** A little above my real eyes, or the floor on their side would be a thin line. */
const EYE = 1.95;
/** Behind the head: how high, how far back and how far to the side. */
const HEAD = 2.45;
const BACK = 2.1;
const ASIDE = 0.42;

/** In a rally the middle of their half is a little above the middle of the screen. */
const RALLY = 0.1;

/** Through my own eyes, from where I am or at the ball I am about to play: `x` and `z` on the floor of the scene. `taken`: the interface needs its room. */
export function eyesAt(rig: Rig, x: number, z: number, taken: boolean, turn: number): Shot {
  const pos = new THREE.Vector3(Math.abs(x) > HALF_WIDTH ? x : x * 0.94, EYE, Math.min(9.5, z + 0.6));
  return turned(towards(rig, pos, new THREE.Vector3(x * 0.12, 0, -5), taken ? rig.middle : RALLY), pos.x, pos.z, turn);
}

/** Tilts a low camera up for a ball that would leave the picture at the top, but keeps the floor in it from `down` degrees below the horizon. */
export function lookUp(shot: Shot, ball: { x: number; y: number; z: number }, down: number): void {
  const { pos, look, fov } = shot;
  const half = rad(fov / 2);
  const flat = Math.hypot(look.x - pos.x, look.z - pos.z);
  const now = Math.atan2(look.y - pos.y, flat);
  const up = Math.atan2(ball.y - pos.y, Math.max(1, Math.hypot(ball.x - pos.x, ball.z - pos.z)));
  const want = Math.max(now, Math.min(up - half * 0.75, half - rad(down)));
  look.y = pos.y + Math.tan(want) * flat;
}

/** Whether a place on the floor is between the left and the right side of the picture, and not right on the edge. */
export function inSight(rig: Rig, { pos, look, fov }: Shot, p: { x: number; z: number }): boolean {
  const ahead = look.clone().sub(pos).normalize();
  const to = new THREE.Vector3(p.x, 0, p.z).sub(pos);
  const deep = to.dot(ahead);
  const aside = Math.abs(to.z * ahead.x - to.x * ahead.z) / Math.hypot(ahead.x, ahead.z);
  return deep > 0 && aside < deep * Math.tan(rad(fov / 2)) * rig.aspect * 0.95;
}

/** Turns a low camera towards a ball that would leave the picture at the side, by `most` degrees at most, and as long as `me` stays in it. */
export function lookAside(rig: Rig, shot: Shot, ball: { x: number; z: number }, most: number, me: { x: number; z: number } | null = null): void {
  const { pos, look, fov } = shot;
  const dx = look.x - pos.x;
  const dz = look.z - pos.z;
  const angle = (p: { x: number; z: number }, near: number): number =>
    Math.atan2((p.z - pos.z) * dx - (p.x - pos.x) * dz, Math.max((p.x - pos.x) * dx + (p.z - pos.z) * dz, near));
  const off = angle(ball, Math.hypot(dx, dz));
  const room = Math.atan(Math.tan(rad(fov / 2)) * rig.aspect) * 0.8;
  let by = Math.sign(off) * Math.min(rad(most), Math.max(0, Math.abs(off) - room));
  if (me) {
    const mine = angle(me, 0.1);
    by = THREE.MathUtils.clamp(by, Math.min(0, mine - room), Math.max(0, mine + room));
  }
  const [sin, cos] = [Math.sin(by), Math.cos(by)];
  look.x = pos.x + dx * cos - dz * sin;
  look.z = pos.z + dz * cos + dx * sin;
}

/** The most that a low camera turns after a ball that goes past me into the side fence, in degrees. */
const AFTER = 100;

/** How far a low camera has to swing before a place beside me is in the picture, in degrees: see `swing`. `edge`: how far from the middle that may be, 1 is the side of the picture. */
export function swingTo(rig: Rig, shot: Shot, to: { x: number; z: number }, me: { x: number; z: number } | null = null, edge = 0.65): number {
  const room = THREE.MathUtils.radToDeg(Math.atan(Math.tan(rad(shot.fov / 2)) * rig.aspect)) * edge;
  let by = 0;
  // Swinging around me moves the camera too, so what is left to turn has to be looked at again.
  for (let k = 0; k < (me ? 6 : 1); k++) {
    const { pos, look } = swing({ pos: shot.pos.clone(), look: shot.look.clone(), fov: shot.fov }, by, me);
    const [ax, az, bx, bz] = [look.x - pos.x, look.z - pos.z, to.x - pos.x, to.z - pos.z];
    const off = THREE.MathUtils.radToDeg(Math.atan2(bx * az - bz * ax, bx * ax + bz * az));
    by = THREE.MathUtils.clamp(by + Math.sign(off) * Math.max(0, Math.abs(off) - room), -AFTER, AFTER);
    if (me) by = beforeFence(shot.pos, me.x, me.z, by);
  }
  return by;
}

/** Swings a low camera: through my own eyes it turns where it stands, and from behind my head it goes around `me`, so that I stay in the picture. */
export const swing = (shot: Shot, by: number, me: { x: number; z: number } | null): Shot => turned(shot, me ? me.x : shot.pos.x, me ? me.z : shot.pos.z, by / HEAD_TURN);

/** Keeps a low camera on the side of the fence where somebody at `me` is. */
const sameSide = (x: number, me: number): number => (Math.abs(me) > HALF_WIDTH ? Math.sign(me) * Math.max(5.3, x * Math.sign(me)) : clamp(x, -4.7, 4.7));

/**
 * How far a camera at `pos` can go around somebody outside the court before it meets the fence, out of `by` degrees. Pushed aside by the
 * fence instead, it would come so close that they leave the picture.
 */
function beforeFence(pos: { x: number; z: number }, x: number, z: number, by: number): number {
  const out = Math.sign(x);
  const [dx, dz] = [(pos.x - x) * out, (pos.z - z) * out];
  // My own eyes turn where they are.
  if (Math.abs(x) <= HALF_WIDTH || (dx === 0 && dz === 0)) return by;
  const least = Math.min(5.3 - x * out, dx);
  // The way out at an angle `a` is dx cos a + dz sin a: as a cosine, that has one stretch of angles where it is far enough.
  const [away, top] = [Math.hypot(dx, dz), Math.atan2(dz, dx)];
  const half = Math.acos(clamp(least / away, -1, 1));
  return THREE.MathUtils.radToDeg(clamp(rad(by), top - half, top + half));
}

/** Turns around somebody at `x` and `z`, and stays between the side walls. */
function turned(shot: Shot, x: number, z: number, turn: number): Shot {
  if (turn === 0) return shot;
  turn = beforeFence(shot.pos, x, z, turn * HEAD_TURN) / HEAD_TURN;
  const [sin, cos] = [Math.sin(rad(turn * HEAD_TURN)), Math.cos(rad(turn * HEAD_TURN))];
  const around = (v: THREE.Vector3): void => {
    const [dx, dz] = [v.x - x, v.z - z];
    v.x = x + dx * cos + dz * sin;
    v.z = z + dz * cos - dx * sin;
  };
  around(shot.pos);
  around(shot.look);
  const over = shot.pos.x - sameSide(shot.pos.x, x);
  shot.pos.x -= over;
  shot.look.x -= over;
  return shot;
}

/**
 * How far the stick turns each view, in degrees: sideways, up and down. Around me, except through my own eyes: then I turn my
 * head. Not much: it is there to see some depth, and the ball stays in the picture.
 */
const LOOK: Record<View, { side: number; up: number; down: number }> = {
  behind: { side: 16, up: 8, down: 7 },
  tv: { side: 16, up: 8, down: 5 },
  head: { side: 26, up: 9, down: 8 },
  above: { side: 12, up: 22, down: 0 },
  eyes: { side: 32, up: 11, down: 10 },
};
/** Which way is to the right on the floor for somebody who looks at it like this. From above that is always the same. */
export function acrossOf({ pos, look }: Shot, view: View, out: THREE.Vector3): THREE.Vector3 {
  if (view === 'above') return out.set(1, 0, 0);
  return out.set(pos.z - look.z, 0, look.x - pos.x).normalize();
}

/** Nobody films from below the floor. */
const LOWEST = 0.7;

/**
 * Looks around with the stick, `side` and `up` from -1 to 1: to the right is to see more of what is on the right, and up is to see
 * more of the sky. The whole camera swings around me, so I stay in the same place on the screen.
 */
export function lookRound(shot: Shot, view: View, me: { x: number; z: number }, side: number, up: number): void {
  const { pos, look } = shot;
  const most = LOOK[view];
  const c = view === 'eyes' ? pos.clone() : new THREE.Vector3(me.x, view === 'head' ? 1.4 : 0.8, me.z);
  const tilt = rad(up > 0 ? up * most.up : up * most.down);
  const q = new THREE.Quaternion();
  const apply = (axis: THREE.Vector3, angle: number): void => {
    q.setFromAxisAngle(axis, angle);
    for (const v of [pos, look]) v.sub(c).applyQuaternion(q).add(c);
  };
  if (view === 'above') {
    apply(new THREE.Vector3(1, 0, 0), tilt);
    apply(new THREE.Vector3(0, 0, 1), rad(side * most.side));
    return;
  }
  apply(acrossOf(shot, view, new THREE.Vector3()), tilt);
  apply(new THREE.Vector3(0, 1, 0), rad(-side * most.side));
  if (view !== 'head') return;
  // It stays between the walls, and keeps looking the same way.
  const by = new THREE.Vector3(sameSide(pos.x, me.x) - pos.x, Math.max(pos.y, LOWEST) - pos.y, 0);
  pos.add(by);
  look.add(by);
}

/** From low above our floor to the middle of their half, which ends up at `middle` of the screen. */
function towards(rig: Rig, pos: THREE.Vector3, to: THREE.Vector3, middle: number): Shot {
  const away = Math.hypot(to.x - pos.x, to.z - pos.z);
  // Wide enough to see both of them, and the glass on either side.
  const half = Math.atan(5.4 / away);
  const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) / rig.aspect)), 56, 92);
  const shift = Math.atan(middle * Math.tan(rad(fov / 2)));
  const down = Math.atan(pos.y / away) + shift;
  const look = new THREE.Vector3(to.x - pos.x, 0, to.z - pos.z).normalize().multiplyScalar(4);
  look.y = -Math.tan(down) * 4;
  return { pos, look: look.add(pos), fov };
}

/** Just behind the head of somebody at `x` and `z`, on the side that leaves the middle in view. */
export function headAt(rig: Rig, x: number, z: number, taken: boolean, turn: number): Shot {
  const to = new THREE.Vector3(x * 0.2, 0, -5);
  const ahead = new THREE.Vector3(to.x - x, 0, to.z - z).normalize();
  const side = x > 0 ? -1 : 1;
  const pos = new THREE.Vector3(x - ahead.x * BACK - ahead.z * side * ASIDE, HEAD, z - ahead.z * BACK + ahead.x * side * ASIDE);
  return turned(towards(rig, pos, to, taken ? rig.middle : RALLY), x, z, turn);
}

/** Straight behind two people who stand next to each other around `x` and `z`. */
export function pairAt(rig: Rig, x: number, z: number, turn: number): Shot {
  const pos = new THREE.Vector3(x, HEAD, z + BACK + 0.7);
  return turned(towards(rig, pos, new THREE.Vector3(x * 0.6, 0, -5), RALLY), x, z, turn);
}

/** Behind a place to run back to for a lob: how high, and how far back. */
const LOB = 3.5;
const LOB_BACK = 3.7;

/**
 * When a lob goes over my head, both low views step back until the place to hit it from lies between me and the camera. The view from
 * behind my head also does that for a place outside the court, on my side of the fence: it sees me go through the gate, and the ball
 * come down.
 */
export function lobAt(rig: Rig, me: { x: number; z: number }, stand: { x: number; z: number }, turn: number): Shot {
  // Far apart, both of them get half of the picture.
  const apart = Math.abs(stand.x - me.x);
  const mine = 0.2 + 0.3 * smooth((apart - 1) / 1.5);
  const out = Math.abs(stand.x) > HALF_WIDTH;
  const x = out ? sameSide(stand.x * (1 - mine) + me.x * mine, me.x) : stand.x * (1 - mine) + me.x * mine;
  const z = (out ? Math.max(stand.z, me.z) : stand.z) + LOB_BACK + Math.max(0, apart - 2);
  const pos = new THREE.Vector3(x, LOB, out ? Math.min(z, INSIDE) : z);
  const mid = out ? me : stand;
  const shot = turned(towards(rig, pos, new THREE.Vector3(x * (out ? 0.6 : 0.3), 0, -4), RALLY), mid.x, mid.z, turn);
  shot.fov = Math.min(92, shot.fov + 10);
  return out ? holding(rig, shot, me, stand) : shot;
}

/** Turns a camera where it stands, no further than it takes to have both `a` and `b` in the picture. */
function holding(rig: Rig, shot: Shot, a: { x: number; z: number }, b: { x: number; z: number }): Shot {
  const { pos, look } = shot;
  const bearing = (p: { x: number; z: number }): number => Math.atan2(p.x - pos.x, pos.z - p.z);
  const room = Math.atan(Math.tan(rad(shot.fov / 2)) * rig.aspect) * 0.8;
  const [ahead, one, two] = [bearing(look), bearing(a), bearing(b)];
  const [least, most] = [Math.max(one, two) - room, Math.min(one, two) + room];
  const to = least < most ? clamp(ahead, least, most) : (one + two) / 2;
  const far = Math.hypot(look.x - pos.x, look.z - pos.z);
  look.x = pos.x + Math.sin(to) * far;
  look.z = pos.z - Math.cos(to) * far;
  return shot;
}

/** Nobody stands further back than this. */
const INSIDE = 9.8;

/** The part of the width that counts as well in the picture, and how far behind the net a low camera may go, in metres. */
const WELL_IN = 0.88;
const FURTHEST = 13.6;

interface Place { x: number; y: number; z: number }
/** What a low camera does to get something in the picture: degrees to the right, degrees down, and metres back. */
export interface Room { turn: number; tilt: number; back: number }
/** What a degree aside and a degree down cost, in metres back. */
const TURNS = 0.05;
const TILTS = 0.06;
const MOST_TURN = 44;
const MOST_TILT = 14;

/**
 * How a low camera makes room for all of these places in the free part of the picture: it steps back, and turns as long as that saves
 * steps. When they are all in it already it does nothing.
 */
export function roomFor(rig: Rig, { pos, look, fov }: Shot, places: readonly Place[]): Room {
  const tall = Math.tan(rad(fov / 2));
  const wide = tall * rig.aspect * WELL_IN;
  const yaw = Math.atan2(look.x - pos.x, pos.z - look.z);
  const pitch = Math.atan2(look.y - pos.y, Math.hypot(look.x - pos.x, look.z - pos.z));
  const furthest = Math.max(0, FURTHEST - pos.z);
  /** Metres back when it is turned like this. */
  const steps = (turn: number, tilt: number): number => {
    const [sy, cy] = [Math.sin(yaw + rad(turn)), Math.cos(yaw + rad(turn))];
    const [sp, cp] = [Math.sin(pitch - rad(tilt)), Math.cos(pitch - rad(tilt))];
    let most = 0;
    // `lean` is how much further a place is on the wrong side of an edge of the picture, for every metre back: less than 0 is into it.
    const edge = (over: number, lean: number): void => {
      if (over > 0) most = lean < 0 ? Math.max(most, over / -lean) : Infinity;
    };
    for (const p of places) {
      const [x, y, z] = [p.x - pos.x, p.y - pos.y, p.z - pos.z];
      const deep = x * sy * cp + y * sp - z * cy * cp;
      const right = x * cy + z * sy;
      const up = -x * sy * sp + y * cp + z * cy * sp;
      // A metre back is `cy * cp` deeper, `-sy` to the right and `-cy * sp` up.
      edge(right - wide * deep, -sy - wide * cy * cp);
      edge(-right - wide * deep, sy - wide * cy * cp);
      edge(up - tall * rig.high * deep, -cy * sp - tall * rig.high * cy * cp);
      edge(tall * rig.low * deep - up, cy * sp + tall * rig.low * cy * cp);
    }
    return most;
  };
  const best: Room = { turn: 0, tilt: 0, back: Math.min(furthest, steps(0, 0)) };
  let least = steps(0, 0);
  for (let tilt = 0; tilt <= MOST_TILT && least > 0; tilt++) for (let turn = -MOST_TURN; turn <= MOST_TURN; turn++) {
    const back = steps(turn, tilt);
    // Further than it can go is worse than any turn.
    const cost = back + 4 * Math.max(0, back - furthest) + TURNS * Math.abs(turn) + TILTS * tilt;
    if (cost < least) [least, best.turn, best.tilt, best.back] = [cost, turn, tilt, Math.min(furthest, back)];
  }
  return best;
}

/** Turns a low camera where it stands, and takes it back. */
export function makeRoom(shot: Shot, { turn, tilt, back }: Room): Shot {
  const { pos, look } = shot;
  const away = Math.hypot(look.x - pos.x, look.y - pos.y, look.z - pos.z);
  const yaw = Math.atan2(look.x - pos.x, pos.z - look.z) + rad(turn);
  const pitch = Math.asin((look.y - pos.y) / away) - rad(tilt);
  pos.z += back;
  look.set(pos.x + away * Math.sin(yaw) * Math.cos(pitch), pos.y + away * Math.sin(pitch), pos.z - away * Math.cos(yaw) * Math.cos(pitch));
  return shot;
}

/**
 * Where a low camera that made room waits after "Play". The interface at the bottom is gone, and a camera behind our own glass would
 * show the dark in front of it there: so it looks up just far enough for the foot of that glass to be the edge of the picture.
 */
export function waiting(shot: Shot): Shot {
  const { pos, look, fov } = shot;
  const out = pos.z - INSIDE;
  const pitch = Math.atan2(look.y - pos.y, Math.hypot(look.x - pos.x, look.z - pos.z));
  const up = out > 0 ? Math.max(0, rad(fov / 2) - Math.atan2(pos.y, out + 0.3) - pitch) : 0;
  return makeRoom({ pos: pos.clone(), look: look.clone(), fov }, { turn: 0, tilt: -THREE.MathUtils.radToDeg(up), back: 0 });
}

/** The camera that chases a goal, with a little shake on hard balls. */
export class Chaser {
  readonly now = newShot();
  readonly goal = newShot();
  shake = 0;
  /** The horizon stays level, however steep it looks down. */
  level = false;
  private clock = 0;

  /** `k` is how eagerly it follows; `cut` jumps. */
  update(camera: THREE.PerspectiveCamera, dt: number, k: number, cut: boolean, still: boolean): void {
    const { now, goal } = this;
    const s = cut ? 1 : 1 - Math.exp(-k * dt);
    now.pos.lerp(goal.pos, s);
    now.look.lerp(goal.look, s);
    now.fov += (goal.fov - now.fov) * s;
    this.clock += dt;
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const sh = still ? 0 : this.shake * this.shake * 0.1;
    camera.position.copy(now.pos);
    camera.position.x += Math.sin(this.clock * 71) * sh;
    camera.position.y += Math.sin(this.clock * 83 + 1) * sh;
    // Looking straight down needs another "up"; blend it by how steep we look.
    // Leaning over the side line doesn't count: the far end stays at the top.
    const from = now.pos.clone().sub(now.look);
    const away = from.length();
    // Nor does a low camera that looks straight at the side fence, because that isn't looking down at all.
    const steep = this.level ? 0 : clamp((from.y / Math.hypot(from.y, from.z) - 0.94) / 0.055, 0, 1) * smooth((from.y / away - 0.5) / 0.2);
    camera.up.set(0, 1 - steep, -steep).normalize();
    camera.lookAt(now.look);
    camera.fov = now.fov;
    // From straight above, the roof and its lights are in the way: cut them off.
    // The same goes for the posts of our own back glass when a low camera stands just outside it.
    const out = now.pos.z - INSIDE;
    camera.near = steep > 0.5 ? Math.max(0.3, away - 5.5) : out > 0 && out < 4 && !this.level ? 0.3 + out * (Math.hypot(from.x, from.z) / away) : 0.3;
    // On a small screen it hangs hundreds of metres up, and still has to see the floor.
    camera.far = steep > 0.5 ? away + 12 : FAR;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
