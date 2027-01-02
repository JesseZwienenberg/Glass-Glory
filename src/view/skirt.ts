/**
 * A skirt is a piece of cloth of its own, and no part of the legs: a net of points that hang on the waist, as far from each other as the cloth is long and
 * wide. It falls, lies on the thighs, goes up as far as it has to when those are wide apart, and a racket pushes it aside. `skirted` in here puts the corners of
 * the skirt between those points on the graphics card.
 */
import * as THREE from 'three';
import { clamp, mix, smooth } from './space.ts';

/** Points around the waist, and rows of them below each other. Those of the waist itself don't count. */
export const COLS = 16;
export const ROWS = 3;
/** Metres per second squared, how fast it wants back to the way it was made, how soon it goes along with the hips (both per second), and how much faster than the hips it ever goes. */
const FALLS = 9.8;
const STIFF = 5;
const CALMS = 7;
const FAST = 5;
/** Nothing of it goes under the floor. */
const FLOOR = 0.02;
/** How much cloth gives, also across, and how near to each other two points next to each other may come. */
const GIVES = 1.3;
const ACROSS = 1.25;
const FOLDS = 0.45;
const STRETCHES = 1.06;
/** How near to each other two points with one in between may come down the cloth, as a part of how long it is there. */
const BENDS = 0.8;
/** Seconds at a time, and how often everything is made right in such a moment. */
const STEP = 1 / 120;
const MOST = 8;
const SETTLES = 50;
const ROUNDS = 4;
/** Metres that it stays off a leg. */
const OFF = 0.012;
/** Where a point can go, seen from the hips: this much to the sides for every metre away from the middle, and not nearer to that than this part of the waist. Or a skirt that flew up in a dive would stay there, in a knot. */
const KEEPS = { aside: 0.45, near: 0.6 } as const;
/** How far it stands off at the most, in radians from straight down along the body, beyond the thigh that is up the furthest. A skirt whose legs are straight doesn't open like an umbrella, also not in a dive. */
const OPENS = 0.55;
/** And no further up than its own waist, or than what is on top of the thighs: how thick those are, how steep at the most, and how much is left. */
const OVER = { thick: 0.1, steep: 0.35, free: 0.04 } as const;
/** How much rather a thigh pushes cloth to the side where that belongs than straight away from itself: or it slides off to the inside of a leg that is far in front, and that leg is bare. */
const OWN_SIDE = 0.8;
/** Arm or racket less than this many metres above the hem go under it, and lift it. */
const LIFTS = 0.1;
/** From how many metres under its top it is free, and over how many metres it gets that. */
export const FREE = [0.005, 0.06] as const;
/** A racket: half as thick as it is with some room, how far its middle is from the hand, half as wide and half as long, where the handle ends, and how far it takes the cloth along at most. */
const RACKET = { thick: 0.04, middle: 0.3, wide: 0.14, long: 0.155, handle: 0.16, pushes: 0.12 };

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** How somebody's skirt was made: in the body as it was made, from the front around over their left side. */
export interface Cut {
  /** Where the middle is between its front and its back, how high it starts and how high it ends. */
  middle: number; top: number; hem: number;
  /** The points, and the same number on the waist before those. */
  points: THREE.Vector3[];
  /** How far from the middle the body under it is, for every column, as low as the hips. */
  body: number[]; hips: number;
}

/** Measures it, from the corners of the skirt and of what is under it. */
export function cutOf(pos: ArrayLike<number>, skirt: { from: number; to: number }, under: { from: number; to: number } | undefined, hips: number): Cut {
  let [top, hem, front, back] = [-Infinity, Infinity, -Infinity, Infinity];
  for (let i = skirt.from; i < skirt.to; i++) [top, hem] = [Math.max(top, pos[3 * i + 1]!), Math.min(hem, pos[3 * i + 1]!)];
  for (let i = skirt.from; i < skirt.to; i++) if (pos[3 * i + 1]! < hem + 0.03) [front, back] = [Math.max(front, pos[3 * i + 2]!), Math.min(back, pos[3 * i + 2]!)];
  const middle = (front + back) / 2;
  const points: THREE.Vector3[] = [];
  for (let row = 0; row <= ROWS; row++) for (let col = 0; col < COLS; col++) {
    const y = mix(top, hem, row / ROWS);
    const angle = (2 * Math.PI * col) / COLS;
    let [sum, all] = [0, 0];
    for (let i = skirt.from; i < skirt.to; i++) {
      const [x, z] = [pos[3 * i]!, pos[3 * i + 2]! - middle];
      const turn = Math.atan2(x, z) - angle;
      const w = Math.exp(-((Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.2) ** 2) - ((pos[3 * i + 1]! - y) / 0.04) ** 2);
      sum += w * Math.hypot(x, z);
      all += w;
    }
    const r = sum / Math.max(1e-9, all);
    points.push(V(Math.sin(angle) * r, y, middle + Math.cos(angle) * r));
  }
  const body = Array.from({ length: COLS }, () => 0);
  if (under) for (let i = under.from; i < under.to; i++) {
    if (pos[3 * i + 1]! < hips - 0.1) continue;
    const [x, z] = [pos[3 * i]!, pos[3 * i + 2]! - middle];
    const col = (Math.round((Math.atan2(x, z) / (2 * Math.PI)) * COLS) + COLS) % COLS;
    body[col] = Math.max(body[col]!, Math.hypot(x, z));
  }
  return { middle, top, hem, points, body, hips };
}

/** A leg, or a part of one: from here to there, and how thick it is at both ends. An arm pushes a skirt to the body, and doesn't pick it up unless it comes from under it. A ball flies up in front of it, so that makes it swing back. */
export interface Limb { from: THREE.Vector3; to: THREE.Vector3; thick: number; thin: number; arm?: boolean; ball?: boolean; thigh?: boolean }
/** A racket: where the hand has it, which way it points and which way it looks. */
export interface Paddle { at: THREE.Vector3; dir: THREE.Vector3; face: THREE.Vector3 }

interface Joined { a: number; b: number; long: number; least: number }
const index = (row: number, col: number): number => row * COLS + ((col + COLS) % COLS);

const paddle = (): Paddle => ({ at: V(), dir: V(), face: V() });
const set = (to: Paddle, a: Paddle, b: Paddle, u: number): Paddle => {
  to.at.lerpVectors(a.at, b.at, u);
  to.dir.lerpVectors(a.dir, b.dir, u).normalize();
  to.face.lerpVectors(a.face, b.face, u).normalize();
  return to;
};

export class Skirt {
  /** For the graphics card: how far every point is from where the hips alone would have it. */
  readonly off = Array.from({ length: COLS * ROWS }, () => V());
  readonly cut: Cut;
  /** Where the points are and how fast they go, and where the hips alone would have them, now and in the picture before. */
  private readonly p: THREE.Vector3[];
  private readonly v: THREE.Vector3[];
  private readonly rigid: THREE.Vector3[];
  private readonly was: THREE.Vector3[];
  private readonly joined: Joined[] = [];
  /** Which way every column is from the middle, and how wide the waist is there. */
  private readonly ways: { sin: number; cos: number; wide: number }[];
  /** How far every point is from the one above it in the cloth. */
  private readonly long: number[];
  /** And how far down the cloth from the waist. */
  private readonly down: number[];
  /** For every thigh, which way the cloth of every column lies on it: as around a leg that hangs straight down, turned along with that leg. */
  private readonly sides: THREE.Vector3[][] = [];
  /** Which way is out for every column: away from the body, and on a thigh that is up away from that. */
  private readonly outs = Array.from({ length: COLS }, () => V());
  /** Radians from straight down that every column may stand off now. */
  private readonly open = Array.from({ length: COLS }, () => 0);
  /** Both thighs, seen from the hips. */
  private readonly thighs: { from: THREE.Vector3; to: THREE.Vector3 }[] = [];
  private readonly limbs: Limb[] = [];
  private readonly had: Limb[] = [];
  /** The racket in the picture before, a moment ago and now. */
  private readonly rackets = [paddle(), paddle(), paddle()] as const;

  constructor(cut: Cut) {
    this.cut = cut;
    const { points } = cut;
    const copies = (): THREE.Vector3[] => points.map((q) => q.clone());
    [this.p, this.v, this.rigid, this.was] = [copies(), copies(), copies(), copies()];
    this.long = points.map((q, i) => (i < COLS ? 0 : q.distanceTo(points[i - COLS]!)));
    this.down = points.map((_, i) => this.long.reduce((sum, far, k) => (k <= i && k % COLS === i % COLS ? sum + far : sum), 0));
    this.ways = points.slice(0, COLS).map(({ x, z }) => {
      const wide = Math.hypot(x, z - cut.middle);
      return { sin: x / wide, cos: (z - cut.middle) / wide, wide };
    });
    const join = (a: number, b: number, gives: number, folds: number): void => {
      const long = points[a]!.distanceTo(points[b]!);
      this.joined.push({ a, b, long: long * gives, least: long * folds });
    };
    for (let row = 1; row <= ROWS; row++) for (let col = 0; col < COLS; col++) {
      join(index(row - 1, col), index(row, col), 1, 0.8);
      join(index(row, col), index(row, col + 1), GIVES, FOLDS);
      // It bends, but it doesn't fold up over itself.
      if (row > 1) join(index(row - 2, col), index(row, col), 1, BENDS);
      // Across it gives a little more, or it would be a box.
      for (const side of [-1, 1]) join(index(row - 1, col), index(row, col + side), ACROSS, FOLDS);
    }
  }

  /** Every point on court, row by row from the waist down. */
  get places(): readonly THREE.Vector3[] {
    return this.p;
  }

  /** `hips` takes a place in the body as it was made to where it is now. `fresh` is for somebody who is suddenly here. */
  step(hips: THREE.Matrix4, limbs: readonly Limb[], racket: Paddle, dt: number, fresh: boolean): void {
    const { p, v, rigid, was, cut, had, rackets: [before, last, now] } = this;
    if (dt <= 0 && !fresh) return;
    inverse.copy(hipsNow.copy(hips)).invert();
    cut.points.forEach((q, i) => {
      was[i]!.copy(rigid[i]!);
      rigid[i]!.copy(q).applyMatrix4(hips);
      if (!fresh) return;
      was[i]!.copy(rigid[i]!);
      p[i]!.copy(rigid[i]!);
      v[i]!.set(0, 0, 0);
    });
    this.open.fill(OPENS);
    this.ways.forEach(({ sin, cos }, col) => this.outs[col]!.set(sin, 0, cos).transformDirection(hipsNow));
    straight.set(0, -1, 0).transformDirection(hipsNow);
    this.thighs.length = 0;
    limbs.forEach((l, i) => {
      if (!l.thigh) return;
      this.thighs.push({ from: l.from.clone().applyMatrix4(inverse), to: l.to.clone().applyMatrix4(inverse) });
      axis.subVectors(l.to, l.from).normalize();
      const up = axis.angleTo(straight);
      goes.copy(axis).transformDirection(inverse).setY(0).normalize();
      turns.setFromUnitVectors(straight, axis);
      const own = (this.sides[i] ??= this.ways.map(() => V()));
      this.ways.forEach(({ sin, cos }, col) => {
        own[col]!.set(sin, 0, cos).transformDirection(hipsNow).applyQuaternion(turns);
        // Only on the side where that thigh is.
        const much = smooth((sin * goes.x + cos * goes.z + 0.3) / 0.8);
        if (OPENS + up * much <= this.open[col]!) return;
        this.open[col] = Math.min(Math.PI, OPENS + up * much);
        this.outs[col]!.set(sin, 0, cos).transformDirection(hipsNow).lerp(own[col]!, much).normalize();
      });
    });
    limbs.forEach((l, i) => {
      if (fresh || !had[i]) had[i] = { ...l, from: l.from.clone(), to: l.to.clone() };
      this.limbs[i] ??= { ...l, from: l.from.clone(), to: l.to.clone() };
    });
    if (fresh) set(before, racket, racket, 1);
    set(last, before, before, 1);
    // They have worn it for a while already.
    const n = fresh ? SETTLES : clamp(Math.ceil(dt / STEP), 1, MOST);
    const h = fresh ? STEP : Math.min(dt, MOST * STEP) / n;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      limbs.forEach((l, i) => {
        this.limbs[i]!.from.lerpVectors(had[i]!.from, l.from, u);
        this.limbs[i]!.to.lerpVectors(had[i]!.to, l.to, u);
      });
      set(now, before, racket, u);
      this.moment(h, u, n * h);
      set(last, now, now, 1);
    }
    limbs.forEach((l, i) => { had[i]!.from.copy(l.from); had[i]!.to.copy(l.to); });
    set(before, racket, racket, 1);
    this.off.forEach((o, i) => o.subVectors(p[i + COLS]!, rigid[i + COLS]!));
  }

  /** `h` seconds further, when `u` from 0 to 1 of a picture of `all` seconds is over. */
  private moment(h: number, u: number, all: number): void {
    const { p, v, rigid, was, joined } = this;
    const calm = 1 - Math.exp(-CALMS * h);
    for (let i = 0; i < p.length; i++) {
      there.lerpVectors(was[i]!, rigid[i]!, u);
      start[i]!.copy(p[i]!);
      if (i < COLS) {
        p[i]!.copy(there);
        continue;
      }
      const fast = v[i]!;
      fast.lerp(goes.subVectors(rigid[i]!, was[i]!).divideScalar(all), calm);
      fast.y -= FALLS * h;
      fast.addScaledVector(push.subVectors(there, p[i]!), STIFF * STIFF * h);
      p[i]!.addScaledVector(fast, h);
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (const { a, b, long, least } of joined) {
        push.subVectors(p[b]!, p[a]!);
        const far = Math.max(1e-5, push.length());
        const wrong = far > long ? far - long : far < least ? far - least : 0;
        if (!wrong) continue;
        push.multiplyScalar(wrong / far);
        // What hangs on the waist can't pull that along.
        p[b]!.addScaledVector(push, a < COLS ? -1 : -0.5);
        if (a >= COLS) p[a]!.addScaledVector(push, 0.5);
      }
      for (let i = COLS; i < p.length; i++) this.out(p[i]!, start[i]!, i);
    }
    // Whatever pulls at it: it is never much longer than it is.
    for (let i = COLS; i < p.length; i++) {
      push.subVectors(p[i]!, p[i - COLS]!);
      const [far, most] = [push.length(), STRETCHES * this.long[i]!];
      if (far > most) p[i]!.addScaledVector(push, most / far - 1);
    }
    for (let i = COLS; i < p.length; i++) {
      goes.subVectors(rigid[i]!, was[i]!).divideScalar(all);
      const fast = v[i]!.subVectors(p[i]!, start[i]!).divideScalar(h).sub(goes);
      fast.multiplyScalar(Math.min(1, FAST / Math.max(1e-4, fast.length()))).add(goes);
    }
  }

  /** Takes a point out of whatever it is in, on the side of the body where it belongs. `from` is where it was a moment ago. */
  private out(q: THREE.Vector3, from: THREE.Vector3, i: number): void {
    const own = i % COLS;
    const { cut, limbs, rackets: [, last, now] } = this;
    near.copy(q).applyMatrix4(inverse);
    const { sin, cos, wide } = this.ways[own]!;
    const away = Math.max(KEEPS.near * wide, near.x * sin + (near.z - cut.middle) * cos);
    const aside = clamp(near.x * cos - (near.z - cut.middle) * sin, -KEEPS.aside * away, KEEPS.aside * away);
    const [x, z] = [away * sin + aside * cos, cut.middle + away * cos - aside * sin];
    near.set(x, Math.min(near.y, this.highest(x, z), cut.top - Math.cos(this.open[own]!) * this.down[i]!), z);
    q.copy(near).applyMatrix4(hipsNow);
    // The body itself, around the hips.
    const low = smooth((near.y - cut.hips + 0.12) / 0.06);
    if (low > 0) {
      const [x, z] = [near.x, near.z - cut.middle];
      const far = Math.hypot(x, z);
      const turn = ((Math.atan2(x, z) / (2 * Math.PI)) * COLS + COLS) % COLS;
      const col = Math.floor(turn) % COLS;
      const more = mix(cut.body[col]!, cut.body[(col + 1) % COLS]!, turn - Math.floor(turn)) + OFF - far;
      if (more > 0 && far > 1e-4) q.addScaledVector(push.set(x, 0, z).transformDirection(hipsNow), more * low);
    }
    for (const [k, l] of limbs.entries()) {
      axis.subVectors(l.to, l.from);
      const all = axis.lengthSq();
      near.subVectors(q, l.from);
      // Most of them are nowhere near.
      if (near.lengthSq() > (Math.sqrt(all) + l.thick + OFF) ** 2) continue;
      const down = clamp(near.dot(axis) / all, 0, 1);
      near.addScaledVector(axis, -down);
      const far = Math.max(1e-5, near.length());
      const thick = mix(l.thick, l.thin, down) + OFF;
      if (far >= thick) continue;
      if (l.ball) {
        outward.set(sin, 0, cos).transformDirection(hipsNow);
        q.addScaledVector(outward, Math.min(0, -near.dot(outward) - thick));
      } else if (l.arm && nearby.copy(axis).multiplyScalar(down).add(l.from).applyMatrix4(inverse).y > cut.hem + LIFTS) q.addScaledVector(this.outs[own]!, far - thick);
      else if (l.thigh) {
        outward.copy(near).divideScalar(thick).addScaledVector(this.sides[k]![own]!, OWN_SIDE).normalize();
        const along = near.dot(outward);
        q.addScaledVector(outward, -along + Math.sqrt(along * along - far * far + thick * thick));
      } else q.addScaledVector(near, (thick - far) / far);
    }
    if (near.subVectors(q, now.at).lengthSq() > 0.25) return this.floor(q);
    const [along, off] = [near.dot(now.dir), near.dot(now.face)];
    const over = near.addScaledVector(now.dir, -along).addScaledVector(now.face, -off).length();
    if (along < RACKET.handle ? along > -0.05 && over < 0.03 : Math.hypot(over / RACKET.wide, (along - RACKET.middle) / RACKET.long) < 1) {
      // It stays on the side of the racket where it was, and doesn't lie on it.
      const sign = near.subVectors(from, last.at).dot(last.face) < 0 ? -1 : 1;
      const more = RACKET.thick - sign * off;
      if (more > 0 && more < RACKET.pushes && (sign * now.face.y < 0.5 || nearby.copy(now.at).addScaledVector(now.dir, clamp(along, 0, RACKET.middle)).applyMatrix4(inverse).y < cut.hem + LIFTS)) q.addScaledVector(now.face, sign * more);
    }
    this.floor(q);
  }

  /** How high a place may be that is so far to the side and to the front of the hips: on the thighs, and in between from one to the other. */
  private highest(x: number, z: number): number {
    let [sum, all] = [0, 0];
    for (const { from, to } of this.thighs) {
      const [dx, dz] = [to.x - from.x, to.z - from.z];
      const wide = dx * dx + dz * dz;
      const u = clamp(((x - from.x) * dx + (z - from.z) * dz) / Math.max(0.01, wide), 0, 1);
      // The nearest one counts most. Straight above the middle of a steep one it is further to the top of it.
      const w = 1 / (0.002 + (x - from.x - u * dx) ** 2 + (z - from.z - u * dz) ** 2);
      sum += w * (mix(from.y, to.y, u) + OVER.thick / Math.max(OVER.steep, Math.sqrt(wide) / from.distanceTo(to)) + OVER.free);
      all += w;
    }
    return all ? Math.max(this.cut.top, sum / all) : Infinity;
  }

  private floor(q: THREE.Vector3): void {
    if (q.y < FLOOR) q.y = FLOOR;
  }

  /** Where the graphics card puts a corner of it: see `skirted`. */
  place(x: number, y: number, z: number, hips: THREE.Matrix4, out: THREE.Vector3): THREE.Vector3 {
    const { cut, off } = this;
    const col = ((Math.atan2(x, z - cut.middle) / (2 * Math.PI)) * COLS + COLS) % COLS;
    const row = clamp((cut.top - y) / (cut.top - cut.hem), 0, 1) * ROWS;
    const [c, r] = [Math.floor(col), Math.min(ROWS - 1, Math.floor(row))];
    const [wc, wr] = [weights(col - c), weights(row - r)];
    out.set(x, y, z).applyMatrix4(hips);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
      const at = r + k - 1;
      // Above the waist it goes on the other way, and under the hem as it did before it.
      const share = wc[i]! * wr[k]!;
      const add = (row: number, much: number): void => { if (row > 0) out.addScaledVector(off[(row - 1) * COLS + ((c + i - 1 + COLS) % COLS)]!, much); };
      if (at < 0) add(1, -share);
      else if (at > ROWS) { add(ROWS, 2 * share); add(ROWS - 1, -share); }
      else add(at, share);
    }
    return out;
  }
}
/** A line through four points that goes exactly through the two in the middle. */
const weights = (u: number): [number, number, number, number] => [0.5 * (-u + 2 * u * u - u ** 3), 0.5 * (2 - 5 * u * u + 3 * u ** 3), 0.5 * (u + 4 * u * u - 3 * u ** 3), 0.5 * (-u * u + u ** 3)];

/** The same on the graphics card: `skirted(corner, normal, skin of the hips)` gives how far a corner is from there, and turns the way that it looks. */
export const SKIRTED = /* glsl */ `
  uniform vec3 uSkirt[${COLS * ROWS}];
  uniform vec4 uCut;
  vec3 skirtAt(int row, int col) { return row > 0 ? uSkirt[(row - 1) * ${COLS} + (col + ${COLS}) % ${COLS}] : vec3(0.0); }
  vec3 skirtRow(int row, int col) { return row < 0 ? -skirtAt(1, col) : row > ${ROWS} ? 2.0 * skirtAt(${ROWS}, col) - skirtAt(${ROWS - 1}, col) : skirtAt(row, col); }
  vec4 through4(float u) { return 0.5 * vec4(-u + 2.0 * u * u - u * u * u, 2.0 - 5.0 * u * u + 3.0 * u * u * u, u + 4.0 * u * u - 3.0 * u * u * u, -u * u + u * u * u); }
  vec4 slope4(float u) { return 0.5 * vec4(-1.0 + 4.0 * u - 3.0 * u * u, -10.0 * u + 9.0 * u * u, 1.0 + 8.0 * u - 9.0 * u * u, -2.0 * u + 3.0 * u * u); }
  vec3 skirted(vec3 p, mat3 hips, inout vec3 normal_) {
    vec2 flat_ = vec2(p.x, p.z - uCut.x);
    float angle = atan(flat_.x, flat_.y);
    float col = mod(angle * ${(COLS / (2 * Math.PI)).toFixed(6)} + ${COLS}.0, ${COLS}.0);
    float row = clamp((uCut.y - p.y) / (uCut.y - uCut.z), 0.0, 1.0) * ${ROWS}.0;
    int c = int(floor(col));
    int r = min(${ROWS - 1}, int(floor(row)));
    vec4 wc = through4(col - float(c)); vec4 wr = through4(row - float(r));
    vec4 sc = slope4(col - float(c)); vec4 sr = slope4(row - float(r));
    vec3 off = vec3(0.0); vec3 around = vec3(0.0); vec3 down = vec3(0.0);
    for (int i = 0; i < 4; i++) for (int k = 0; k < 4; k++) {
      vec3 d = skirtRow(r + k - 1, c + i - 1);
      off += d * wc[i] * wr[k]; around += d * sc[i] * wr[k]; down += d * wc[i] * sr[k];
    }
    // The cloth looks another way where it was pulled out of its shape.
    float wide = length(flat_);
    vec3 a = hips * vec3(cos(angle), 0.0, -sin(angle)) * wide * ${((2 * Math.PI) / COLS).toFixed(6)};
    vec3 b = hips * vec3(sin(angle) * uCut.w, -1.0, cos(angle) * uCut.w) * (uCut.y - uCut.z) / ${ROWS}.0;
    vec3 now = cross(b + down, a + around);
    vec3 was = cross(b, a);
    vec3 looks = normal_ + now / max(length(now), 1e-6) - was / max(length(was), 1e-6);
    // Nothing has the direction of nothing: on a phone that is a black or a glaring spot.
    if (length(looks) > 0.01) normal_ = normalize(looks);
    return off;
  }`;
/** How much of it is cloth of its own at this height. At the waist it goes along with the shirt that is tucked into it. */
export const freeAt = (y: number, { top }: Cut): number => smooth((top - FREE[0] - y) / FREE[1]);
/** What of it the graphics card has to know: where the middle is, how high it starts and ends, and how much wider it gets for every metre down. */
export const shapeOf = ({ middle, top, hem, points }: Cut): THREE.Vector4 => {
  const wide = (row: number): number => points.slice(row * COLS, (row + 1) * COLS).reduce((sum, q) => sum + Math.hypot(q.x, q.z - middle) / COLS, 0);
  return new THREE.Vector4(middle, top, hem, (wide(ROWS) - wide(0)) / (top - hem));
};

const [there, goes, push, near, axis, outward, nearby] = Array.from({ length: 7 }, () => V()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const start = Array.from({ length: COLS * (ROWS + 1) }, () => V());
const straight = V();
const turns = new THREE.Quaternion();
const [inverse, hipsNow] = [new THREE.Matrix4(), new THREE.Matrix4()];
