/**
 * Players: one of the two bodies of `bodies.ts` in the build of whoever it is, with what they wear, and a racket.
 * The rig is posed directly in world space (see motion.ts), so bones have no hierarchy.
 */
import * as THREE from 'three';
import type { Print } from '../data/outfits.ts';
import type { RacketKind } from '../data/rackets.ts';
import type { Sort } from './manner.ts';
import { hashText } from '../sim/rng.ts';
import { BARE, EYE, LOOSE, MOODS, MOUTH, STUFF, bodyWith, infoOf, type Baked } from './bodies.ts';
import { Drape, loosen, mend, tuck } from './drape.ts';
import { faceOf, skinOf } from './faces.ts';
import { Gait } from './gait.ts';
import { glassesOn, type Glasses } from './glasses.ts';
import { HEAD_MIDDLE, HOLE, headOutline } from './racket.ts';

/** In the order of the file with the bodies. The arms are cut in four, so that they twist like real ones. */
export const B = {
  pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, racket: 5,
  clavL: 6, armAL: 7, armBL: 8, foreAL: 9, foreBL: 10, handL: 11, thighL: 12, shinL: 13, footL: 14, toeL: 15,
  clavR: 16, armAR: 17, armBR: 18, foreAR: 19, foreBR: 20, handR: 21, thighR: 22, shinR: 23, footR: 24, toeR: 25,
  eyeL: 26, eyeR: 27, lids: 28, jaw: 29,
} as const;
const BONES = 30;
/** From a bone on the left to the same one on the right, and back. */
export const other = (bone: number): number => (bone < 6 || bone > B.eyeR ? bone : bone > B.toeR ? 2 * B.eyeL + 1 - bone : bone < 16 ? bone + 10 : bone - 10);

export type Hair = 'crop' | 'ponytail' | 'bald' | 'curls' | 'bun';
/** Facial hair that goes over any face: a moustache alone, that with a goatee, or a short beard. Faces that were photographed with a beard have `beard`. */
export const FACIAL = ['moustache', 'goatee', 'beard'] as const;
export type Facial = (typeof FACIAL)[number];

export interface Look {
  name: string;
  height: number; girth: number; shoulders: number; belly: number;
  /** Without a colour, hair and skin are as on the picture of the face. */
  hair: Hair; hairColor?: string | undefined; skin?: string | undefined;
  /** One of the faces in `bodies.ts`. Without it, or when it is taken, the rest of the look decides: see `faces.ts`. */
  face?: string | undefined;
  /** Which of the two bodies. Without it the rest of the look decides. */
  woman?: boolean | undefined;
  beard?: boolean; headband?: string | undefined; /** Worn with the peak to the back, by everybody. */ cap?: string | undefined; skirt?: boolean;
  /** Without a colour it is that of the hair. */
  facial?: Facial | undefined; facialColor?: string | undefined; glasses?: Glasses | undefined; /** One on each side of the neck, or all around it. */ tattoo?: 'neck' | 'whole neck' | undefined; /** The colour of a compression sleeve on the arm with the racket. */ sleeve?: string | undefined;
  shirt: string; trim: string; shorts: string; socks: string; shoes: string; collar?: string;
  /** What is on the shirt. The name on it is `wearer`, or nothing. */
  print?: Print; wearer?: string;
  racket: string; racketFace: string; shape?: RacketKind;
  /** Standing habit: how upright, how wide. */
  stoop: number; stance: number;
  /** How they wait, walk and pass the time between points. Without it that follows from the rest: see `manner.ts`. */
  manner?: Sort;
}

/** What of it says how somebody's body is made. */
export type Build = Pick<Look, 'height' | 'girth' | 'shoulders' | 'belly' | 'hair' | 'hairColor' | 'skin' | 'face' | 'woman' | 'beard' | 'facial' | 'skirt' | 'stance'>;

/** A number that goes with somebody's build, for everything about them that is left to chance. */
export const seedOf = (l: Pick<Look, 'height' | 'hairColor' | 'skin' | 'shoulders' | 'stance'>): number => hashText([l.height, l.skin, l.hairColor, l.shoulders, l.stance].join());

/** Where the joints are when somebody stands with the arms a little out, in metres. Left ones end in L, right ones in R. */
export type Joints = Record<string, THREE.Vector3>;

export interface Dims {
  /** How large they are next to somebody of 1.8 m. */
  s: number;
  hipX: number; hipY: number; waistY: number; shoulderX: number; shoulderY: number;
  /** Where the neck starts, the eyes and the top of the head. */
  neckY: number; eyeY: number; crownY: number;
  thigh: number; shin: number; ankle: number; upper: number; fore: number;
  /** From the wrist to the middle of a closed hand, and to the middle of an open palm. */
  fist: number; palm: number;
  /** From the hand to the middle of the racket. */
  sweet: number; stance: number; stoop: number;
  rest: Joints;
}

export interface Figure {
  look: Look;
  /** Which face, by name. */
  face: string;
  dims: Dims;
  /** Everything but the head in the first group, and the head with its hair in the second. */
  geometry: THREE.BufferGeometry;
  /** There is a third group: what they look through. */
  lenses: boolean;
  /** The same body with few triangles, for mirrors and shadows. */
  few: THREE.BufferGeometry;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
  /** What is on their face, from 0 to 1 for each of the `MOODS`, and last how far the hand without the racket is closed. And how many metres the furthest corner goes for each. */
  mood: THREE.Vector3; moves: THREE.Vector3;
  /** How they walk and run. */
  gait: Gait;
  /** What hangs loose on them. */
  drape: Drape;
}

export const isWoman = (l: Pick<Look, 'woman' | 'beard' | 'skirt' | 'hair' | 'shoulders'>): boolean =>
  l.woman ?? (!l.beard && (l.skirt === true || l.hair === 'ponytail' || l.hair === 'bun' || (l.hair === 'curls' && l.shoulders < 0.95)));

const clamp = THREE.MathUtils.clamp;
const smooth = (q: number): number => { const x = clamp(q, 0, 1); return x * x * (3 - 2 * x); };
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Colours that were picked for a cartoon, as a camera would see them. */
export const real = (hex: string, less: number): THREE.Color => {
  const c = new THREE.Color(hex);
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  return c.lerp(new THREE.Color(l * 1.06, l * 0.98, l * 0.86), less);
};

/** Moves a point of the body as it was made (in decimetres) to where it is on somebody of another build. `share` says how much of it goes with a bone. */
type Shaper = (p: THREE.Vector3, share: (bone: number) => number) => void;

/** Broad shoulders, a belly, strong arms: what makes one body different from another. The head changes a little too, so nobody is the twin of who has the same face. */
function shaper(l: Build, from: Baked): Shaper {
  const j = (name: string): THREE.Vector3 => new THREE.Vector3(...from.joints[name]!);
  const more = clamp((l.girth - 1) / 0.32, -0.7, 1.2);
  const wide = clamp(l.shoulders - 1, -0.18, 0.22);
  const belly = clamp(l.belly, 0, 1);
  // Whoever is broad but not round is strong.
  const strong = clamp((l.girth - 1) / 0.16, 0, 1) * (1 - belly) + 2 * Math.max(0, wide);
  const seed = seedOf(l);
  const chance = (k: number): number => (((seed >>> (k * 7)) & 127) / 127) * 2 - 1;
  const [hipY, chestY, neckY, headAt, eyeY] = [j('hipL').y, j('chest').y, j('neck').y, j('head'), j('eyeL').y];
  const reach = j('shoulderL').x;
  /** From one joint to the next, and how much thicker it is between them. */
  const limbs = (['L', 'R'] as const).flatMap((s) => {
    const o = s === 'L' ? 0 : 10;
    return ([
      ['shoulder', 'elbow', [B.armAL, B.armBL], 0.13 * more + 0.09 * strong], ['elbow', 'wrist', [B.foreAL, B.foreBL], 0.07 * more + 0.05 * strong],
      ['hip', 'knee', [B.thighL], 0.13 * more + 0.03 * strong], ['knee', 'ankle', [B.shinL], 0.07 * more + 0.02 * strong],
    ] as const).map(([a, b, bones, much]) => ({ at: j(a + s), way: j(b + s).sub(j(a + s)).normalize(), bones: bones.map((b) => b + o), much }));
  });
  const d = V();
  return (p, share) => {
    const sum = (...bones: readonly number[]): number => bones.reduce((n, b) => n + share(b), 0);
    const { x, y, z } = p;
    const trunk = sum(B.pelvis, B.spine, B.chest) + 0.6 * sum(B.thighL, B.thighR) * smooth((y - hipY + 1.6) / 1.4);
    const clav = sum(B.clavL, B.clavR);
    const arms = sum(B.armAL, B.armBL, B.foreAL, B.foreBL, B.handL, B.armAR, B.armBR, B.foreAR, B.foreBR, B.handR);
    for (const { at, way, bones, much } of limbs) {
      const w = sum(...bones);
      if (!w) continue;
      d.set(x, y, z).sub(at);
      d.addScaledVector(way, -d.dot(way));
      // Between the legs there is no room, so nothing goes over to the other side.
      if (bones[0] === B.thighL || bones[0] === B.thighR) d.x *= smooth(Math.abs(x) / 0.8);
      p.addScaledVector(d, w * much);
    }
    // Most around the waist, and less up to the shoulders.
    const low = 1 - 0.75 * smooth((y - chestY) / (neckY - 0.6 - chestY));
    p.x += x * (0.13 * more * low + 0.05 * belly * low) * trunk;
    p.z += z * (0.2 * more * low + 0.05 * belly * low) * trunk;
    const middle = (y - (hipY + 1.7)) / 1.9;
    p.z += belly * 0.95 * Math.exp(-middle * middle) * smooth((z + 0.4) / 1.4) * trunk * (1 - 0.5 * smooth((Math.abs(x) - 0.6) / 1.2));
    // The shoulders go outwards, and the ribs with them.
    p.x += Math.sign(x) * reach * wide * (arms + clav * smooth(Math.abs(x) / reach) + sum(B.chest, B.spine) * smooth(Math.abs(x) / reach) * smooth((y - chestY + 1) / 3));
    const neck = share(B.neck);
    p.x += x * (0.09 * more + 0.07 * strong) * neck;
    p.z += (z - headAt.z) * (0.07 * more + 0.05 * strong) * neck;
    const head = 1 - trunk - clav - arms - neck;
    if (y > headAt.y - 0.6 && head > 0.3) {
      const jaw = smooth((eyeY + 0.2 - y) / 0.9) * smooth((z - headAt.z + 0.2) / 0.8);
      p.x += x * (0.025 * chance(0) + (0.07 * more + 0.03 * chance(1)) * jaw);
      p.y += (y - eyeY) * 0.03 * chance(2) * (y < eyeY ? 1 : 0.4);
    }
  };
}

/** Colours, places and bones of every corner of a player. */
class Builder {
  pos: number[] = [];
  col: number[] = [];
  /** How much light gets there, how rough it is, what it is on a head (see `fade` in bodies.ts), and if it is skin. */
  stuff: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  idx: number[] = [];
  /** The same with few triangles, for mirrors and shadows: every other corner of only a few rows. */
  few: number[] = [];

  vert(x: number, y: number, z: number, c: THREE.Color, bone: number, rough: number): number {
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.stuff.push(1, rough, BARE / 255, 0);
    this.si.push(bone, 0, 0, 0);
    this.sw.push(1, 0, 0, 0);
    return this.pos.length / 3 - 1;
  }

  /** Joins rows with as many corners each, on the body with few triangles too. */
  skin(rows: readonly number[][], closed = true, few = true): void {
    const join = (to: number[], from: readonly number[][], step: number): void => {
      for (let k = 0; k + 1 < from.length; k++) {
        const [a, b] = [from[k]!, from[k + 1]!];
        for (let i = 0; i < a.length - (closed ? 0 : 1); i += step) {
          const j = (i + step) % a.length;
          to.push(a[i]!, a[j]!, b[i]!, a[j]!, b[j]!, b[i]!);
        }
      }
    };
    join(this.idx, rows, 1);
    const half = rows.length >> 1;
    if (few) join(this.few, rows.length < 4 ? rows : [rows[0]!, rows[half]!, rows.at(-1)!], 2);
  }

  /** Padel racket in its own space: grip at the origin, head along +y, face along z. */
  racket(k: number, frame: string, face: string, kind: RacketKind): void {
    const w = B.racket;
    const cf = new THREE.Color(frame);
    const cc = new THREE.Color(face);
    const dark = new THREE.Color('#0c0f16');
    const ring = (y: number, rx: number, rz: number, c: THREE.Color, x = 0): number[] =>
      Array.from({ length: 8 }, (_, i) => this.vert((x + Math.sin((i / 8) * Math.PI * 2) * rx) * k, y * k, Math.cos((i / 8) * Math.PI * 2) * rz * k, c, w, 0.8));
    const grip = new THREE.Color('#1b1d22');
    this.skin([ring(-0.092, 0.001, 0.001, grip), ring(-0.092, 0.019, 0.02, grip), ring(-0.082, 0.0148, 0.0158, grip), ring(0.05, 0.0138, 0.0148, grip), ring(0.075, 0.017, 0.016, cf)]);
    for (const side of [-1, 1]) this.skin([ring(0.055, 0.011, 0.014, cf, side * 0.008), ring(0.1, 0.0115, 0.015, cf, side * 0.032), ring(0.145, 0.012, 0.016, cf, side * 0.06)]);
    const n = 32;
    const half = 0.019 * k;
    const row = (s: number, z: number, c: THREE.Color, rough: number): number[] => headOutline(kind, n, s).map(([x, y]) => this.vert(x * k, y * k, z, c, w, rough));
    this.skin([row(0.965, half, cf, 0.35), row(0.992, half * 0.72, cf, 0.35), row(1, 0, cf, 0.35), row(0.992, -half * 0.72, cf, 0.35), row(0.965, -half, cf, 0.35)].reverse());
    // The face is lighter on top than near the hand, as if it had been painted.
    const low = cc.clone().lerp(cf, 0.55);
    for (const sign of [1, -1]) {
      const tone = (y: number): THREE.Color => low.clone().lerp(cc, clamp((y - 0.13) / 0.17, 0, 1));
      const edge = row(0.965, sign * half, cf, 0.35);
      const lip = row(0.87, sign * half, cf, 0.35);
      const flat = headOutline(kind, n, 0.87).map(([x, y]) => this.vert(x * k, y * k, sign * half, tone(y), w, 0.4));
      const inner = headOutline(kind, n, 0.45).map(([x, y]) => this.vert(x * k, y * k, sign * half, tone(y), w, 0.4));
      const mid = this.vert(0, HEAD_MIDDLE * k, sign * half, tone(HEAD_MIDDLE), w, 0.4);
      this.skin(sign > 0 ? [edge, lip] : [lip, edge]);
      this.skin(sign > 0 ? [flat, inner] : [inner, flat], true, false);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (sign > 0) this.idx.push(inner[i]!, inner[j]!, mid);
        else this.idx.push(inner[j]!, inner[i]!, mid);
        if (i % 2) continue;
        const next = (i + 2) % n;
        this.few.push(flat[sign > 0 ? i : next]!, flat[sign > 0 ? next : i]!, mid);
      }
      for (let hy = -4; hy <= 4; hy++) {
        for (let hx = -3; hx <= 3; hx++) {
          const [x, y] = [(hx + (hy % 2) / 2) * 0.0255, HOLE.middle + hy * 0.0225];
          if ((x / 0.083) ** 2 + ((y - HEAD_MIDDLE) / 0.098) ** 2 > 1) continue;
          const [cx, cy, r] = [x * k, y * k, 0.0062 * k];
          const at = Array.from({ length: 6 }, (_, i) => this.vert(cx + Math.cos((i * Math.PI) / 3) * r, cy + Math.sin((i * Math.PI) / 3) * r, sign * half * 1.03, dark, w, 0.9));
          for (let i = 1; i < 5; i++) this.idx.push(at[0]!, at[sign > 0 ? i : i + 1]!, at[sign > 0 ? i + 1 : i]!);
        }
      }
    }
  }
}

/** How far a head reaches in any direction from its middle. */
class Head {
  readonly middle: THREE.Vector3;
  /** Its corners as directions from the middle, and how far away they are. */
  private readonly out: { x: number; y: number; z: number; long: number }[];
  constructor(points: THREE.Vector3[], eyeY: number, crownY: number) {
    // Without the ears and the nose.
    const skull = points.filter((p) => p.y > eyeY + 0.055 || (p.y > eyeY + 0.02 && Math.abs(p.x) < 0.074));
    this.middle = new THREE.Vector3(0, (eyeY + crownY) / 2, 0);
    let [front, back] = [-9, 9];
    for (const p of skull) {
      if (Math.abs(p.y - this.middle.y) > 0.03) continue;
      front = Math.max(front, p.z);
      back = Math.min(back, p.z);
    }
    this.middle.z = (front + back) / 2;
    this.out = skull.map((p) => {
      const d = p.clone().sub(this.middle);
      const long = d.length();
      return { x: d.x / long, y: d.y / long, z: d.z / long, long };
    });
  }
  far(d: THREE.Vector3): number {
    // The nine corners that are nearest to this direction, the nearest first. Asked for every hair, so without sorting them all.
    const near: { c: number; long: number }[] = [];
    this.out.forEach(({ x, y, z, long }) => {
      const c = x * d.x + y * d.y + z * d.z;
      if (near.length === 9 && c <= near[8]!.c) return;
      let i = near.length;
      while (i > 0 && near[i - 1]!.c < c) i--;
      near.splice(i, 0, { c, long });
      if (near.length > 9) near.pop();
    });
    // The nearest of its corners count most, and the last one no more.
    const least = near.at(-1)!.c;
    const all = near.reduce((n, { c }) => n + c - least, 1e-9);
    return near.reduce((n, { c, long }) => n + ((c - least) / all) * long, 0);
  }
}


/** The plane of a headband: higher in front than at the back. */
const TILT = 0.13;

/** Puts a headband or a cap on a head. The result pushes hair under it. */
function headwear(b: Builder, head: Head, color: string, cap: boolean, eyeY: number): (p: THREE.Vector3, loose: boolean) => void {
  const c = new THREE.Color(color);
  const m = head.middle;
  const n = 32;
  const base = eyeY - m.y + (cap ? 0.052 : 0.06);
  const plane = (d: THREE.Vector3): number => (cap ? base - 0.004 + 0.24 * (d.z - 0.09) : base + TILT * (d.z - 0.09));
  const at = (a: number, up: number, more: number): THREE.Vector3 => {
    // From the middle of the head to a place `up` above the plane.
    const d = V(Math.sin(a), 0, Math.cos(a));
    const y = plane(d.clone().multiplyScalar(0.09)) + up;
    d.multiplyScalar(0.095).setY(y).normalize();
    return d.multiplyScalar(head.far(d) + more).add(m);
  };
  const ring = (up: number, more: number, rough = 0.9): number[] =>
    Array.from({ length: n }, (_, i) => { const p = at((i / n) * Math.PI * 2, up, more); return b.vert(p.x, p.y, p.z, c, B.head, rough); });
  if (!cap) {
    const w = 0.021;
    b.skin([ring(-w, 0.0005), ring(-w * 0.85, 0.008), ring(0, 0.0105), ring(w * 0.85, 0.008), ring(w, 0.0005)]);
    // Flat under the band, and thicker again the further it is from it. What hangs free of the head, such as a ponytail, hangs over it.
    return (p, loose) => {
      const d = p.clone().sub(m);
      const off = Math.abs(d.y - plane(d)) - w * 0.8;
      if (off > 0.05) return;
      const far = d.length();
      const most = head.far(d.clone().normalize()) + 0.0045 + Math.max(0, off) * 0.8;
      const free = loose && d.z < 0 ? THREE.MathUtils.smoothstep(far - most, 0.014, 0.03) : 0;
      if (far > most) p.copy(m).addScaledVector(d, THREE.MathUtils.lerp(most, Math.max(far, most + 0.008), free) / far);
    };
  }
  return backwards(b, head, c, at, plane);
}

/** Half of the opening above the strap of a cap, around the head and up. */
const GAP = { wide: 0.43, high: 0.5 };
/** The peak of a cap: half of how far it goes around the head, how long it is and how much it falls on its way out. */
const PEAK = { wide: 0.88, long: 0.072, falls: 0.62 };

/** A cap worn backwards: the strap over the forehead with an opening above it where hair comes out, and the brim in the neck. */
function backwards(b: Builder, head: Head, c: THREE.Color, at: (a: number, up: number, more: number) => THREE.Vector3, plane: (d: THREE.Vector3) => number): (p: THREE.Vector3, loose: boolean) => void {
  const m = head.middle;
  const n = 44, top = 9;
  const shell = (a: number, up: number, more: number): THREE.Vector3 => {
    const e = Math.max(0, up);
    const d = at(a, 0, 0).sub(m).normalize().lerp(V(0, 1, -0.12).normalize(), Math.sin(e) ** 1.15).normalize();
    return d.multiplyScalar(head.far(d) + more + 0.007 * Math.sin(2 * e)).add(m);
  };
  const arch = (a: number): number => GAP.high * Math.sqrt(Math.max(0, 1 - (a / GAP.wide) ** 2));
  const vert = (p: THREE.Vector3, shade = 1): number => b.vert(p.x, p.y, p.z, c.clone().multiplyScalar(shade), B.head, 0.85);
  // Around the opening the columns are closer together, and one is exactly on each side of it, so that it is round.
  const g = GAP.wide;
  const around = Array.from({ length: n }, (_, i) => (i < 17 ? g * Math.sin((i / 8 - 1) * (Math.PI / 2)) : g + ((i - 16) / (n - 16)) * 2 * (Math.PI - g)));
  const rows = Array.from({ length: top + 1 }, (_, r) => around.map((a) => { const from = arch(a); return vert(shell(a, from + (r / top) * (Math.PI / 2 - from), 0.0095)); }));
  b.skin(rows);
  // The edge of the opening is a little thicker, and so is the strap.
  const band = (points: ((k: number) => THREE.Vector3)[], count: number): void => {
    const lines = points.map((f) => Array.from({ length: count }, (_, i) => vert(f(i / (count - 1)), 0.96)));
    b.skin(lines, false);
  };
  const edge = (k: number, off: number, more: number): THREE.Vector3 => { const a = g * Math.sin((k - 0.5) * Math.PI); return shell(a, arch(a) + off, more); };
  band([(k) => edge(k, -0.012, 0.006), (k) => edge(k, 0, 0.0125), (k) => edge(k, 0.05, 0.0125), (k) => edge(k, 0.062, 0.008)], 17);
  const strap = (k: number, up: number, more: number): THREE.Vector3 => at((k * 2 - 1) * (g + 0.1), up, more);
  band([(k) => strap(k, -0.005, -0.004), (k) => strap(k, -0.004, 0.011), (k) => strap(k, 0.019, 0.012), (k) => strap(k, 0.02, 0.003)], 21);
  for (const side of [1, -1]) {
    const brim = Array.from({ length: 5 }, (_, r) => Array.from({ length: 13 }, (_, i) => {
      const q = (i / 12) * 2 - 1;
      const p = at(Math.PI + q * PEAK.wide, 0.004, 0.009);
      const out = (r / 4) * PEAK.long * Math.sqrt(Math.max(0, 1 - Math.abs(q) ** 2.6));
      return b.vert(p.x * (1 + out * 0.6), p.y - out * PEAK.falls - q * q * out * 0.35 - (side < 0 ? 0.003 : 0), p.z - out, c, B.head, 0.85);
    }));
    b.skin(side > 0 ? brim : brim.reverse(), false);
  }
  return (p, loose) => {
    const d = p.clone().sub(m);
    const a = Math.atan2(d.x, d.z), far = d.length(), skull = head.far(d.clone().normalize());
    const off = d.y - plane(d);
    // Hair in the opening comes out a little, least at its edge; loose hair that would hang from under the cap is up in it.
    const open = 1 - (a / GAP.wide) ** 2 - (Math.max(0, off - 0.012) / 0.07) ** 2;
    const most = skull + (off > 0.008 && open > 0 ? 0.002 + 0.016 * Math.min(1, 2 * open) : loose && off <= 0.006 ? -0.014 : 0.002);
    const much = loose ? 1 : clamp((off + 0.03) / 0.024, 0, 1);
    if (far > most && much > 0) p.copy(m).addScaledVector(d, (far + (most - far) * much) / far);
    // A ponytail or thick hair goes down under the peak instead of through it: nothing above it sticks out further, and nothing is between the peak and the cap.
    const q = (Math.abs(a) - Math.PI) / PEAK.wide, side = Math.sign(a) || 1;
    if (q < -1.05) return;
    const rim = at(side * (Math.PI + Math.max(-1, q) * PEAK.wide), 0.004, 0.009);
    const across = Math.hypot(p.x - m.x, p.z - m.z), start = Math.hypot(rim.x - m.x, rim.z - m.z);
    const long = PEAK.long * Math.sqrt(Math.max(0, 1 - Math.abs(q) ** 2.6));
    const under = (out: number): number => rim.y - out * PEAK.falls - q * q * out * 0.35 - 0.012;
    const edge = under(long);
    let out = across - start;
    if (out <= 0) {
      // What stuck out from under the cap starts below the peak too, or the hair in between would cross it.
      if (far > skull + 0.012 && p.y > rim.y - 0.014) p.y = rim.y - 0.014;
      return;
    }
    const room = long * 0.65 + Math.max(0, edge - p.y) * 0.8;
    if (out > room) {
      const k = (start + room) / across;
      p.x = m.x + (p.x - m.x) * k;
      p.z = m.z + (p.z - m.z) * k;
      out = room;
    }
    p.y = Math.min(p.y, under(Math.min(out, long)));
  };
}

/** Which parts somebody has on, from the skin outwards. The head is the last. */
const wears = (l: Look, face: string): string[] =>
  [...(isWoman(l) ? ['bust'] : []), 'arms', 'legs', 'shirt', ...(l.skirt ? ['under', 'skirt'] : ['shorts']), 'shoes', 'socks', `head-${face}`];

const ROUGH: Record<number, number> = { [STUFF.skin]: 0.55, [STUFF.sock]: 0.95, [STUFF.shirt]: 0.84, [STUFF.shorts]: 0.78, [STUFF.shoe]: 0.55, [STUFF.head]: 0.52 };

/** What the first number of `print` is on an arm with a sleeve, where the second is how far along it is. And from where to where the sleeve goes. */
export const ON_ARM = -3;
export const SLEEVE = [0.05, 1.56] as const;

/** Metres on the shirt from the middle to the edge of what is printed on it. */
const PRINT = 0.19;

/** Somebody's body in the build that they have, before it is bent. */
export interface Grown {
  from: Baked;
  /** Which face, by name. */
  face: string;
  rest: Joints;
  /** Where these corners of the body are, three numbers each. */
  corners(src: ArrayLike<number>): Float32Array;
  /** The head without hair. */
  skull(): THREE.Vector3[];
}

/** `grip` is the hand that is closed around a racket. */
export function grow(look: Build, grip: 'L' | 'R' | null = null): Grown {
  const woman = isWoman(look);
  const face = faceOf(look, woman);
  const from: Baked = bodyWith(face, woman);
  const shape = shaper(look, from);
  // From decimetres to metres, and to the length they have. The people of this game are measured a little too tall.
  const k = (look.height * 0.955) / from.joints.crown![1];
  const rest: Joints = {};
  for (const [name, at] of Object.entries(from.joints)) {
    const p = V(...at);
    const bone = BONE_AT[name] ?? BONE_AT[name.slice(0, -1)]! + (name.endsWith('R') ? 10 : 0);
    if (name !== 'crown') shape(p, (b) => (b === bone ? 1 : 0));
    rest[name] = p.multiplyScalar(k);
  }
  const p = V();
  return {
    from, face, rest,
    corners(src) {
      const p3 = new Float32Array(3 * src.length);
      const hand = grip && from.grips[grip];
      let at = 0;
      const share = (bone: number): number => {
        let n = 0;
        for (let q = 4 * at; q < 4 * at + 4; q++) if (from.bone[q] === bone) n += from.weight[q]!;
        return n / 255;
      };
      for (let i = 0; i < src.length; i++) {
        at = src[i]!;
        p.set(from.pos[3 * at]!, from.pos[3 * at + 1]!, from.pos[3 * at + 2]!).multiplyScalar(from.size / 32767);
        const g = hand ? at - hand.from : -1;
        const closed = hand && g >= 0 && g < hand.n ? hand : null;
        shape(p, share);
        if (closed) for (let c = 0; c < 3; c++) p.setComponent(c, p.getComponent(c) + (closed.at[3 * g + c]! * closed.size) / 127);
        p.multiplyScalar(k).toArray(p3, 3 * i);
      }
      return p3;
    },
    skull() {
      const out: THREE.Vector3[] = [];
      for (let i = 0; i < from.skull.length; i += 3) {
        const p = V(from.skull[i], from.skull[i + 1], from.skull[i + 2]);
        shape(p, (b) => (b === B.head ? 1 : 0));
        out.push(p.multiplyScalar(k));
      }
      return out;
    },
  };
}
/** The bone that a joint goes along with when somebody gets broader. */
const BONE_AT: Record<string, number> = {
  pelvis: B.pelvis, spine: B.spine, chest: B.chest, neck: B.neck, head: B.head, crown: B.head, eyeL: B.eyeL, eyeR: B.eyeR, jaw: B.jaw,
  clav: B.clavL, shoulder: B.armAL, elbow: B.foreAL, wrist: B.handL, index: B.handL, middle: B.handL, pinky: B.handL, hip: B.pelvis, knee: B.shinL, ankle: B.footL, ball: B.toeL,
};

export function buildFigure(look: Look, left = false): Figure {
  const { from, face, rest, corners, skull } = grow(look, left ? 'L' : 'R');

  // The corners of what they wear, one part after the other.
  const names = wears(look, face);
  const total = names.reduce((n, p) => n + from.parts[p]!.n, 0);
  const at = new Map<string, number>();
  const src = new Uint32Array(total);
  let n = 0;
  for (const name of names) {
    const part = from.parts[name]!;
    at.set(name, n);
    for (let i = 0; i < part.n; i++) src[n++] = part.at + i;
  }
  const p3 = corners(src);
  const range = (name: string): [number, number] => [at.get(name)!, at.get(name)! + from.parts[name]!.n];
  const points = (name: string): THREE.Vector3[] => { const [a, b] = range(name); return Array.from({ length: b - a }, (_, i) => V(p3[3 * (a + i)], p3[3 * (a + i) + 1], p3[3 * (a + i) + 2])); };

  const eyeY = rest.eyeL!.y;
  const extra = new Builder();
  extra.racket(RACKET, look.racket, look.racketFace, look.shape ?? 'allround');
  const head = names.at(-1)!;
  if (look.cap || look.headband) {
    const press = headwear(extra, new Head(skull(), eyeY, rest.crown!.y), (look.cap ?? look.headband)!, look.cap !== undefined, eyeY);
    const [a, b] = range(head);
    for (let i = a; i < b; i++) {
      if (from.fade[src[i]!] === EYE) continue;
      const p = V(p3[3 * i], p3[3 * i + 1], p3[3 * i + 2]);
      press(p, from.fade[src[i]!] === LOOSE);
      p.toArray(p3, 3 * i);
    }
  }
  const glass = new Builder();
  if (look.glasses) {
    const [a, b] = range(head);
    const face: THREE.Vector3[] = [];
    for (let i = a; i < b; i++) if (from.fade[src[i]!]! < MOUTH) face.push(V(p3[3 * i], p3[3 * i + 1], p3[3 * i + 2]));
    glassesOn(look.glasses, face, skull(), rest.eyeL!, rest.head!.z, look.height / 1.8, {
      frame: (rows, color, closed) => extra.skin(rows.map((row) => row.map((p) => extra.vert(p.x, p.y, p.z, color, B.head, 0.35))), closed, false),
      lens: (rows) => glass.skin(rows.map((row) => row.map((p) => glass.vert(p.x, p.y, p.z, WHITE, B.head, 0.05))), false, false),
    });
  }
  // A wristband on the arm with the racket, when there is no sleeve.
  const S = left ? 'L' : 'R';
  if (!look.sleeve) {
    const [wrist, elbow] = [rest[`wrist${S}`]!, rest[`elbow${S}`]!];
    const along = elbow.clone().sub(wrist).normalize();
    const x = V(0, 0, 1).cross(along).normalize();
    const z = x.clone().cross(along);
    const arm = points('arms').map((p) => p.sub(wrist)).filter((p) => Math.abs(p.dot(along) - 0.05) < 0.06 && p.length() < 0.2);
    const c = new THREE.Color(look.trim);
    extra.skin([[0.022, 0.002], [0.024, 0.006], [0.045, 0.0072], [0.066, 0.006], [0.068, 0.002]].map(([up, more]) => Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      const d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a));
      const near = arm.filter((p) => Math.abs(p.dot(along) - up!) < 0.03);
      const far = Math.max(0.02, ...near.map((p) => p.dot(d)));
      const p = d.multiplyScalar(far + more!).addScaledVector(along, up!).add(wrist);
      return extra.vert(p.x, p.y, p.z, c, left ? B.foreBL : B.foreBR, 0.95);
    })));
  }

  // Everything together, with the head last.
  const framed = extra.pos.length / 3;
  for (const key of ['pos', 'col', 'stuff', 'si', 'sw'] as const) for (const x of glass[key]) extra[key].push(x);
  const more = extra.pos.length / 3;
  const count = total + more;
  const pos = new Float32Array(3 * count);
  pos.set(p3);
  pos.set(extra.pos, 3 * total);
  const uv = new Float32Array(2 * count);
  const col = new Float32Array(3 * count);
  const stuff = new Uint8Array(4 * count);
  const print = new Float32Array(2 * count).fill(-1);
  const si = new Uint8Array(4 * count);
  const sw = new Uint8Array(4 * count);
  const skin = skinOf(infoOf(face)!, look.skin);
  const colors: Record<number, THREE.Color> = {
    [STUFF.skin]: skin, [STUFF.head]: skin, [STUFF.sock]: new THREE.Color(look.socks), [STUFF.shirt]: new THREE.Color(look.shirt), [STUFF.shorts]: new THREE.Color(look.shorts), [STUFF.shoe]: new THREE.Color(look.shoes),
  };
  const collarY = rest.neck!.y - 0.035 * look.height / 1.8;
  const half = PRINT * (look.height / 1.8);
  for (const name of names) {
    const part = from.parts[name]!;
    const c = colors[part.stuff]!;
    const [a, b] = range(name);
    for (let i = a; i < b; i++) {
      const j = src[i]!;
      for (let q = 0; q < 2; q++) uv[2 * i + q] = from.uv[2 * j + q]! / 65535;
      c.toArray(col, 3 * i);
      const fade = from.fade[j]!;
      stuff[4 * i] = from.light[j]!;
      stuff[4 * i + 1] = Math.round(255 * (fade === LOOSE ? 0.7 : fade === EYE ? 0.1 : ROUGH[part.stuff]!));
      stuff[4 * i + 2] = part.stuff === STUFF.head ? fade : BARE;
      stuff[4 * i + 3] = part.stuff === STUFF.skin || part.stuff === STUFF.head ? 255 : 0;
      for (let q = 0; q < 4; q++) {
        si[4 * i + q] = from.bone[4 * j + q]!;
        sw[4 * i + q] = from.weight[4 * j + q]!;
      }
    }
  }
  for (let i = 0; i < more; i++) {
    const o = total + i;
    uv.set(PLAIN, 2 * o);
    col.set(extra.col.slice(3 * i, 3 * i + 3), 3 * o);
    for (let q = 0; q < 4; q++) {
      stuff[4 * o + q] = Math.round(255 * extra.stuff[4 * i + q]!);
      si[4 * o + q] = extra.si[4 * i + q]!;
      sw[4 * o + q] = 255 * extra.sw[4 * i + q]!;
    }
  }

  const index: number[] = [];
  const small: number[] = [];
  const take = (name: string): void => {
    const part = from.parts[name]!;
    const shift = at.get(name)! - part.at;
    for (let i = 0; i < part.tri[1]; i++) index.push(from.tri[part.tri[0] + i]! + shift);
    for (let i = 0; i < part.few[1]; i++) small.push(from.few[part.few[0] + i]! + shift);
  };
  for (const name of names) if (name !== head) take(name);
  for (const i of extra.idx) index.push(total + i);
  for (const i of extra.few) small.push(total + i);
  const solid = index.length;
  take(head);

  // Every corner looks away from the triangles around it, also over the seams of the pictures.
  const welds = new Uint32Array(count);
  for (let i = 0; i < total; i++) welds[i] = from.weld[src[i]!]!;
  for (let i = 0; i < more; i++) welds[total + i] = 65536 + i;
  const faded = (i: number): number => from.fade[src[i]!]!;
  mend(pos, si, sw, faded, index.slice(solid), rest);
  // What they look through comes after everything else, and nothing below may take it for a part of the head.
  const lens = glass.idx.map((i) => total + framed + i);
  const nor = normals(pos, [...index, ...lens], welds);
  const parts = names.map((name) => { const [a, b] = range(name); return { name, stuff: from.parts[name]!.stuff, from: a, to: b }; });
  const gone = tuck(pos, parts, rest);
  // A shirt that is tucked in stays with the hips, and doesn't go up with a thigh. So does the band that it goes into and what is under that, or one could look in between them as soon as a knee goes up.
  if (look.skirt) {
    const [from, to] = range('skirt');
    let band = -Infinity;
    for (let i = from; i < to; i++) band = Math.max(band, pos[3 * i + 1]!);
    /** What one of these bones has of a corner goes to the hips, so `much` of it. */
    const stays = (i: number, much: number, ...bones: number[]): void => {
      const its = [4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3];
      const hips = its.find((q) => si[q] === B.pelvis && sw[q]! > 0);
      for (const q of its) {
        if (!bones.includes(si[q]!)) continue;
        if (much === 1 || (hips === undefined && much > 0.5)) si[q] = B.pelvis;
        else if (hips !== undefined) {
          const goes = Math.round(much * sw[q]!);
          sw[hips]! += goes;
          sw[q]! -= goes;
        }
      }
    };
    for (let [i, b] = range('shirt'); i < b; i++) {
      stays(i, 1, B.thighL, B.thighR);
      stays(i, smooth((band - pos[3 * i + 1]!) / BAND.shirt + 1.2), B.spine);
    }
    for (const name of ['skirt', 'under']) if (names.includes(name)) for (let [i, b] = range(name); i < b; i++) stays(i, smooth((pos[3 * i + 1]! - band + BAND.legs) / (BAND.legs - BAND.hips)), B.thighL, B.thighR, B.spine);
  }
  {
    // Loose hair looks away from the middle of the head, like the rest of the hair, and never down: long hair hangs.
    const [a, b] = range(head);
    const middle = V(0, (rest.head!.y + rest.crown!.y) / 2, rest.head!.z);
    const p = V();
    for (let i = a; i < b; i++) if (from.fade[src[i]!] === LOOSE) p.fromArray(pos, 3 * i).sub(middle).setY(Math.max(0, pos[3 * i + 1]! - middle.y)).normalize().toArray(nor, 3 * i);
  }
  {
    // The print lies flat on the front and on the back, and stops where the shirt turns to the side.
    const [a, b] = range('shirt');
    const sleeve = rest.shoulderL!.x * 1.04;
    for (let i = a; i < b; i++) {
      const [x, y] = [pos[3 * i]!, pos[3 * i + 1]!];
      if (Math.abs(x) > sleeve) continue;
      const side = nor[3 * i + 2]! > 0 ? 1 : -1;
      // The inside of the collar looks the other way.
      if (Math.abs(x) < half / 2 && side * (pos[3 * i + 2]! - rest.shoulderL!.z) < 0) continue;
      print[2 * i] = (side > 0 ? 0 : 1) + 0.5 + (side * x) / (2 * half);
      print[2 * i + 1] = (collarY - y) / (2 * half);
    }
  }

  if (look.sleeve) {
    // How far along the arm: 0 at the wrist, 1 at the elbow and 2 at the shoulder. The edges are drawn by `skin.ts`, so that they are sharp between two corners as well.
    const [a, b] = range('arms');
    const [wrist, elbow, shoulder] = [rest[`wrist${S}`]!, rest[`elbow${S}`]!, rest[`shoulder${S}`]!];
    const [low, high] = [elbow.clone().sub(wrist), shoulder.clone().sub(elbow)];
    const c = new THREE.Color(look.sleeve);
    const p = V();
    for (let i = a; i < b; i++) {
      p.fromArray(pos, 3 * i);
      if (p.x * elbow.x < 0) continue;
      const up = clamp(p.clone().sub(wrist).dot(low) / low.lengthSq(), -1, 1) + Math.max(0, p.sub(elbow).dot(high) / high.lengthSq());
      print[2 * i] = ON_ARM;
      print[2 * i + 1] = up;
      if (up < SLEEVE[0] || up > SLEEVE[1]) continue;
      c.toArray(col, 3 * i);
      stuff[4 * i + 3] = 0;
      for (let k = 0; k < 3; k++) pos[3 * i + k]! += 0.0015 * nor[3 * i + k]!;
    }
  }

  const g = new THREE.BufferGeometry();
  // For each mood where the corners of the face go, and how much further they look another way then.
  const moves = new THREE.Vector3();
  {
    const [a, b] = range(head);
    const tris = index.slice(solid);
    const now = normals(pos, tris, welds);
    const there = new Float32Array(pos.length);
    // It gets light in a mouth that opens, and on the edge of the lips. That looks to the front, or an upper lip would be as blue below as the floor.
    const inside = new Set<number>();
    for (let i = a; i < b; i++) if (from.fade[src[i]!] === MOUTH) inside.add(welds[i]!);
    const n = V();
    for (let i = a; i < b; i++) if (inside.has(welds[i]!) && from.fade[src[i]!] !== MOUTH) n.fromArray(nor, 3 * i).multiplyScalar(0.3).add(FRONT).normalize().toArray(nor, 3 * i);
    MOODS.forEach((mood, m) => {
      const way = from.moods[mood];
      const size = way.size * (look.height * 0.955) / from.joints.crown![1];
      moves.setComponent(m, size);
      const [go, turn] = [new Int8Array(4 * count), new Int8Array(4 * count)];
      there.set(pos);
      for (let i = a; i < b; i++) {
        if (inside.has(welds[i]!)) go[4 * i + 3] = 127;
        for (let c = 0; c < 3; c++) {
          go[4 * i + c] = way.at[3 * (src[i]! - way.from) + c]!;
          there[3 * i + c]! += (go[4 * i + c]! / 127) * size;
        }
      }
      const then = normals(there, tris, welds);
      for (let i = a; i < b; i++) for (let c = 0; c < 3; c++) turn[4 * i + c] = Math.round(63.5 * (then[3 * i + c]! - now[3 * i + c]!));
      g.setAttribute(`${mood}Go`, new THREE.BufferAttribute(go, 4, true));
      g.setAttribute(`${mood}Turn`, new THREE.BufferAttribute(turn, 4, true));
    });
  }
  {
    // The hand without the racket closes into a fist.
    const way = from.fists[left ? 'R' : 'L'];
    const size = way.size * (look.height * 0.955) / from.joints.crown![1];
    moves.z = size;
    const [go, turn] = [new Int8Array(4 * count), new Int8Array(4 * count)];
    const hand: number[] = [];
    for (let i = 0; i < src.length; i++) if (src[i]! >= way.from && src[i]! < way.from + way.n) hand.push(i);
    const its = new Set(hand);
    const tris: number[] = [];
    for (let i = 0; i < solid; i += 3) if (its.has(index[i]!) || its.has(index[i + 1]!) || its.has(index[i + 2]!)) tris.push(index[i]!, index[i + 1]!, index[i + 2]!);
    const there = pos.slice();
    for (const i of hand) for (let c = 0; c < 3; c++) {
      go[4 * i + c] = way.at[3 * (src[i]! - way.from) + c]!;
      there[3 * i + c]! += (go[4 * i + c]! / 127) * size;
    }
    const [now, then] = [normals(pos, tris, welds), normals(there, tris, welds)];
    for (const i of hand) for (let c = 0; c < 3; c++) turn[4 * i + c] = Math.round(63.5 * (then[3 * i + c]! - now[3 * i + c]!));
    g.setAttribute('fistGo', new THREE.BufferAttribute(go, 4, true));
    g.setAttribute('fistTurn', new THREE.BufferAttribute(turn, 4, true));
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('stuff', new THREE.BufferAttribute(stuff, 4, true));
  g.setAttribute('print', new THREE.BufferAttribute(print, 2));
  const loose = loosen(pos, si, sw, faded, parts, rest, index.slice(solid));
  g.setAttribute('drape', new THREE.BufferAttribute(loose.at, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  const seen = (tris: readonly number[]): number[] => tris.filter((_, t) => { const a = t - (t % 3); return !gone.has(tris[a]!) && !gone.has(tris[a + 1]!) && !gone.has(tris[a + 2]!); });
  const body = seen(index.slice(0, solid));
  g.setIndex([...body, ...index.slice(solid), ...lens]);
  g.addGroup(0, body.length, 0);
  g.addGroup(body.length, index.length - solid, 1);
  if (lens.length) g.addGroup(body.length + index.length - solid, lens.length, 2);
  const few = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) few.setAttribute(name, g.getAttribute(name));
  few.setIndex(small);

  const s = look.height / 1.8;
  const r = rest;
  const hips = (r.hipL!.y + r.hipR!.y) / 2;
  const grip = holds(r, left ? 'L' : 'R');
  const dims: Dims = {
    s, hipX: r.hipL!.x, hipY: hips, waistY: r.spine!.y, shoulderX: r.shoulderL!.x, shoulderY: r.shoulderL!.y, neckY: r.neck!.y, eyeY, crownY: r.crown!.y,
    thigh: r.hipL!.distanceTo(r.kneeL!), shin: r.kneeL!.distanceTo(r.ankleL!), ankle: r.ankleL!.y, upper: r.shoulderL!.distanceTo(r.elbowL!), fore: r.elbowL!.distanceTo(r.wristL!),
    fist: grip.distanceTo(r[`wrist${S}`]!), palm: r.middleL!.distanceTo(r.wristL!) * 0.75,
    sweet: HEAD_MIDDLE * RACKET, stance: look.stance, stoop: look.stoop, rest,
  };
  const bones = Array.from({ length: BONES }, () => {
    const bone = new THREE.Bone();
    bone.matrixAutoUpdate = false;
    bone.matrixWorldAutoUpdate = false;
    return bone;
  });
  const skeleton = new THREE.Skeleton(bones, restFrames(rest, left).map((m) => m.invert()));
  return { look, face, dims, geometry: g, lenses: lens.length > 0, few, skeleton, bones, mood: new THREE.Vector3(), moves, gait: new Gait(isWoman(look)), drape: new Drape(loose, skeleton.boneInverses) };
}

const FRONT = V(0, 0.15, 1);
/** Metres under the top of a skirt down to where it stays with the hips, and to where it goes along with the legs as it was made. And how far above it a shirt goes along with the back. */
const BAND = { hips: 0.05, legs: 0.11, shirt: 0.08 } as const;
const WHITE = new THREE.Color('#ffffff');

/** How much larger than a real one the racket is, so that it shows from the other side of the court. */
const RACKET = 1.1;
/** A place on the picture of the bodies without anything on it: see tools/bodies/pictures.py. */
const PLAIN = [1900 / 2048, 780 / 1024];

export function normals(pos: Float32Array, index: readonly number[], weld: Uint32Array): Float32Array {
  const sum = new Map<number, THREE.Vector3>();
  const [a, b, c] = [V(), V(), V()];
  for (let t = 0; t < index.length; t += 3) {
    const three = [index[t]!, index[t + 1]!, index[t + 2]!] as const;
    a.fromArray(pos, 3 * three[0]);
    b.fromArray(pos, 3 * three[1]).sub(a);
    c.fromArray(pos, 3 * three[2]).sub(a);
    b.cross(c);
    for (const i of three) {
      const key = weld[i]!;
      const had = sum.get(key);
      if (had) had.add(b);
      else sum.set(key, b.clone());
    }
  }
  const out = new Float32Array(pos.length);
  for (let i = 0; i < weld.length; i++) (sum.get(weld[i]!) ?? a.set(0, 1, 0)).clone().normalize().toArray(out, 3 * i);
  return out;
}

/** The middle of a closed hand: a little into the palm from the knuckles. */
export function holds(r: Joints, side: 'L' | 'R'): THREE.Vector3 {
  const [w, i, p] = [r[`wrist${side}`]!, r[`index${side}`]!, r[`pinky${side}`]!];
  const palm = i.clone().sub(w).cross(p.clone().sub(w)).normalize().multiplyScalar(side === 'L' ? -1 : 1);
  return i.clone().add(p).multiplyScalar(0.5).addScaledVector(palm, 0.025).lerp(w, -0.03);
}

const axes = { x: V(), y: V(), z: V() };
/** A bone that points away from `up`, with its z axis as much to the front as that allows. */
export function orient(m: THREE.Matrix4, origin: THREE.Vector3, up: THREE.Vector3, front: THREE.Vector3): THREE.Matrix4 {
  const { x, y, z } = axes;
  y.copy(up).normalize();
  x.crossVectors(y, front);
  if (x.lengthSq() < 1e-6) x.crossVectors(y, z.set(0.3, 0.1, 1));
  x.normalize();
  z.crossVectors(x, y);
  return m.makeBasis(x, y, z).setPosition(origin);
}

/** The inside of an elbow: away from where it sticks out. */
export function inside(shoulder: THREE.Vector3, elbow: THREE.Vector3, wrist: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const { x, y } = axes;
  x.subVectors(wrist, shoulder);
  y.subVectors(elbow, shoulder);
  return out.copy(x).multiplyScalar(y.dot(x) / x.lengthSq()).sub(y);
}

/** Where every bone is in the body as it was made. The same rules put them in place on court. */
export function restFrames(r: Joints, left: boolean): THREE.Matrix4[] {
  const m = Array.from({ length: BONES }, () => new THREE.Matrix4());
  m[B.pelvis]!.setPosition(r.pelvis!);
  m[B.spine]!.setPosition(r.spine!);
  m[B.chest]!.setPosition(r.chest!);
  m[B.neck]!.setPosition(r.neck!);
  m[B.head]!.setPosition(r.head!);
  m[B.eyeL]!.setPosition(r.eyeL!);
  m[B.eyeR]!.setPosition(r.eyeR!);
  m[B.lids]!.setPosition(r.eyeL!);
  m[B.jaw]!.setPosition(r.jaw!);
  const [up, front] = [V(), V()];
  for (const [side, o] of [['L', 0], ['R', 10]] as const) {
    const j = (name: string): THREE.Vector3 => r[name + side]!;
    m[B.clavL + o]!.setPosition(j('clav'));
    inside(j('shoulder'), j('elbow'), j('wrist'), front);
    orient(m[B.armAL + o]!, j('shoulder'), up.subVectors(j('shoulder'), j('elbow')), front);
    m[B.armBL + o]!.copy(m[B.armAL + o]!);
    orient(m[B.foreAL + o]!, j('elbow'), up.subVectors(j('elbow'), j('wrist')), front);
    m[B.foreBL + o]!.copy(m[B.foreAL + o]!);
    // The hand with the racket goes by the handle in it, the free one by its knuckles.
    const free = (side === 'L') === !left;
    up.subVectors(j('wrist'), free ? j('middle') : holds(r, side));
    orient(m[B.handL + o]!, j('wrist'), up, front.subVectors(j('index'), j('pinky')));
    front.set(0, 0, 1);
    orient(m[B.thighL + o]!, j('hip'), up.subVectors(j('hip'), j('knee')), front);
    orient(m[B.shinL + o]!, j('knee'), up.subVectors(j('knee'), j('ankle')), front);
    front.subVectors(j('ball'), j('ankle')).setY(0);
    orient(m[B.footL + o]!, j('ankle'), up.set(0, 1, 0), front);
    orient(m[B.toeL + o]!, j('ball'), up.set(0, 1, 0), front);
  }
  return m;
}

export function figureMesh(f: Figure, material: THREE.Material | THREE.Material[], geometry = f.geometry): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(f.skeleton, new THREE.Matrix4());
  return mesh;
}
