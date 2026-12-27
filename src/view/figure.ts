/**
 * Players: one of the two bodies of `bodies.ts` in the build of whoever it is, with what they wear, and a racket.
 * The rig is posed directly in world space (see motion.ts), so bones have no hierarchy.
 */
import * as THREE from 'three';
import type { Print } from '../data/outfits.ts';
import type { RacketKind } from '../data/rackets.ts';
import { hashText } from '../sim/rng.ts';
import { STUFF, bodies, type Baked } from './bodies.ts';
import { HEAD_MIDDLE, HOLE, headOutline } from './racket.ts';

/** In the order of the file with the bodies. The arms are cut in four, so that they twist like real ones. */
export const B = {
  pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, racket: 5,
  clavL: 6, armAL: 7, armBL: 8, foreAL: 9, foreBL: 10, handL: 11, thighL: 12, shinL: 13, footL: 14, toeL: 15,
  clavR: 16, armAR: 17, armBR: 18, foreAR: 19, foreBR: 20, handR: 21, thighR: 22, shinR: 23, footR: 24, toeR: 25,
} as const;
const BONES = 26;
/** From a bone on the left to the same one on the right, and back. */
export const other = (bone: number): number => (bone < 6 ? bone : bone < 16 ? bone + 10 : bone - 10);

export type Hair = 'crop' | 'ponytail' | 'bald' | 'curls' | 'bun';

export interface Look {
  name: string;
  height: number; girth: number; shoulders: number; belly: number;
  hair: Hair; hairColor: string; skin: string;
  /** Which of the two bodies. Without it the rest of the look decides. */
  woman?: boolean;
  beard?: boolean; headband?: string; cap?: string; skirt?: boolean;
  shirt: string; trim: string; shorts: string; socks: string; shoes: string; collar?: string;
  /** What is on the shirt. The name on it is `wearer`, or nothing. */
  print?: Print; wearer?: string;
  racket: string; racketFace: string; shape?: RacketKind;
  /** Standing habit: how upright, how wide. */
  stoop: number; stance: number;
}

/** What of it says how somebody's body is made. */
export type Build = Pick<Look, 'height' | 'girth' | 'shoulders' | 'belly' | 'hair' | 'hairColor' | 'skin' | 'woman' | 'beard' | 'skirt' | 'stance'>;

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
  dims: Dims;
  /** Everything but the hair in the first group, and the hair in the second. */
  geometry: THREE.BufferGeometry;
  /** The same body with few triangles, for mirrors and shadows. */
  few: THREE.BufferGeometry;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
}

export const isWoman = (l: Pick<Look, 'woman' | 'beard' | 'skirt' | 'hair' | 'shoulders'>): boolean =>
  l.woman ?? (!l.beard && (l.skirt === true || l.hair === 'ponytail' || l.hair === 'bun' || (l.hair === 'curls' && l.shoulders < 0.95)));

const clamp = THREE.MathUtils.clamp;

/** Colours that were picked for a cartoon, as a camera would see them. */
export const real = (hex: string, less: number): THREE.Color => {
  const c = new THREE.Color(hex);
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  return c.lerp(new THREE.Color(l * 1.06, l * 0.98, l * 0.86), less);
};

/** How much of every shape goes into somebody. Their face comes from the rest of their look, so it is always the same. */
function mixOf(l: Build, grip: 'gripL' | 'gripR' | null): Record<string, number> {
  const { h, s } = new THREE.Color(l.hairColor).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const grey = s < 0.06 || (h === 0 && s === 0);
  const tone = new THREE.Color(l.skin).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l;
  const seed = hashText([l.height, l.skin, l.hairColor, l.shoulders, l.stance].join());
  const chance = (k: number): number => (((seed >>> (k * 7)) & 127) / 127);
  const dark = clamp((0.52 - tone) / 0.14, 0, 1);
  const woman = isWoman(l);
  return {
    light: clamp((0.98 - l.girth) / 0.18, 0, 1) * 0.6,
    heavy: clamp((l.girth - 1) / 0.32, 0, 1) * 0.6,
    strong: clamp((l.girth - 1) / 0.16, 0, 1) * (1 - l.belly) * (woman ? 0.4 : 0.9),
    belly: l.belly * 0.85,
    old: grey ? 0.75 : 0,
    african: dark * 0.8,
    asian: dark > 0 ? 0 : chance(0) * 0.35,
    wide: clamp((l.shoulders - 1) / 0.18, -0.7, 1.2),
    jaw: woman ? -0.35 * chance(1) : chance(1) * 1.2 - 0.5,
    long: chance(2) * 1.3 - 0.5,
    nose: woman ? chance(3) * 0.6 - 0.4 : chance(3) * 1.2 - 0.4,
    soft: woman ? 0.3 + 0.5 * chance(2) : chance(1) < 0.4 ? chance(2) * 0.9 : -0.2,
    ...(grip && { [grip]: 1 }),
  };
}

/** Colours, places and bones of every corner of a player. */
class Builder {
  pos: number[] = [];
  col: number[] = [];
  /** How much light gets there, how rough it is, how far the hem is, and how much lighter than its picture. */
  stuff: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  idx: number[] = [];
  /** The same with few triangles, for mirrors and shadows: every other corner of only a few rows. */
  few: number[] = [];

  vert(x: number, y: number, z: number, c: THREE.Color, bone: number, rough: number): number {
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.stuff.push(1, rough, 0.5, 0.25);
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
    this.skin([ring(-0.092, 0.001, 0.001, grip), ring(-0.092, 0.019, 0.02, grip), ring(-0.082, 0.0165, 0.018, grip), ring(0.05, 0.0155, 0.0165, grip), ring(0.075, 0.017, 0.016, cf)]);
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
    const skull = points.filter((p) => p.y > eyeY - 0.03 && (p.y > eyeY + 0.055 || ((p.y > eyeY + 0.02 || Math.abs(p.x) < 0.07) && p.z < (p.y > eyeY + 0.03 ? 9 : 0.07))));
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

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** The plane of a headband or the edge of a cap: higher in front than at the back. */
const TILT = 0.13;

/** Puts a headband or a cap on a head. The result pushes hair under it. */
function headwear(b: Builder, head: Head, color: string, cap: boolean, eyeY: number): (p: THREE.Vector3) => void {
  const c = new THREE.Color(color);
  const m = head.middle;
  const n = 32;
  const base = eyeY - m.y + (cap ? 0.052 : 0.05);
  const plane = (d: THREE.Vector3): number => base + TILT * (d.z - 0.09);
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
    // Flat under the band, and thicker again the further it is from it.
    return (p) => {
      const d = p.clone().sub(m);
      const off = Math.abs(d.y - plane(d)) - w * 0.8;
      if (off > 0.05) return;
      const far = d.length();
      const most = head.far(d.clone().normalize()) + 0.0045 + Math.max(0, off) * 0.8;
      if (far > most) p.copy(m).addScaledVector(d, most / far);
    };
  }
  const rows: number[][] = [];
  const top = 9;
  for (let r = 0; r <= top; r++) {
    const e = (r / top) * (Math.PI / 2);
    rows.push(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const low = at(a, 0, 0).sub(m).normalize();
      const d = low.lerp(V(0, 1, -0.12).normalize(), Math.sin(e) ** 1.15).normalize();
      const p = d.clone().multiplyScalar(head.far(d) + 0.009 + 0.006 * Math.sin(2 * e)).add(m);
      return b.vert(p.x, p.y, p.z, c, B.head, 0.85);
    }));
  }
  b.skin(rows);
  // The brim: a curved plate in front, a top and an under side.
  for (const side of [1, -1]) {
    const brim: number[][] = [];
    for (let r = 0; r <= 4; r++) {
      brim.push(Array.from({ length: 13 }, (_, i) => {
        const q = (i / 12) * 2 - 1;
        const p = at(q * 0.88, 0.005, 0.0085);
        const out = (r / 4) * 0.075 * Math.sqrt(Math.max(0, 1 - Math.abs(q) ** 2.6));
        return b.vert(p.x * (1 + out * 0.6), p.y - out * 0.22 - Math.abs(q) ** 2 * out * 0.35 - (side < 0 ? 0.003 : 0), p.z + out, c, B.head, 0.85);
      }));
    }
    b.skin(side > 0 ? brim : brim.reverse(), false);
  }
  return (p) => {
    const d = p.clone().sub(m);
    const above = clamp((d.y - plane(d) + 0.012) / 0.02, 0, 1);
    if (above <= 0) return;
    const far = d.length();
    const most = head.far(d.clone().normalize()) + 0.002;
    if (far > most) p.copy(m).addScaledVector(d, (far + (most - far) * above) / far);
  };
}

/** Which parts somebody has on, from the skin outwards. */
function wears(l: Look): string[] {
  // Two ways to have it short.
  const hair = l.hair === 'bald' ? [] : [`hair-${l.hair === 'crop' && hashText(`${l.skin}${l.height}`) % 5 < 2 ? 'short' : l.hair}`];
  return ['head', 'arms', 'legs', 'eyes', 'shirt', ...(l.skirt ? ['under', 'skirt'] : ['shorts']), 'shoes', 'socks', ...hair];
}

const ROUGH: Record<number, number> = { [STUFF.skin]: 0.56, [STUFF.sock]: 0.95, [STUFF.shirt]: 0.86, [STUFF.shorts]: 0.8, [STUFF.shoe]: 0.6, [STUFF.eye]: 0.16, [STUFF.hair]: 0.78 };
/** The pictures of skin and hair are darker than what they show: see SKIN_IS and HAIR_IS in tools/bodies/pictures.py. */
export const SKIN = 0.5;
const GAIN: Record<number, number> = { [STUFF.skin]: 1 / SKIN, [STUFF.hair]: 0.85 / 0.3 };

/** Metres on the shirt from the middle to the edge of what is printed on it. */
const PRINT = 0.19;

/** Somebody's body in the build that they have, before it is bent. */
export interface Grown {
  from: Baked;
  rest: Joints;
  /** Where these corners of the body are, three numbers each. */
  corners(src: ArrayLike<number>): Float32Array;
}

/** `grip` is the hand that is closed around a racket. */
export function grow(look: Build, grip: 'gripL' | 'gripR' | null = null): Grown {
  const all = bodies();
  const from: Baked = isWoman(look) ? all.woman : all.man;
  const mix = mixOf(look, grip);
  const joint = (name: string): THREE.Vector3 => {
    const v = from.joints[name]!;
    const p = V(...v[0]!);
    from.shapes.forEach((s, i) => { const w = mix[s.name]; if (w) p.addScaledVector(V(...v[i + 1]!), w); });
    return p;
  };
  /** From decimetres to metres, and to the length they have. The people of this game are measured a little too tall. */
  const k = (look.height * 0.955) / joint('crown').y;
  const rest: Joints = {};
  for (const name of Object.keys(from.joints)) rest[name] = joint(name).multiplyScalar(k);
  return {
    from, rest,
    corners(src) {
      const p3 = new Float32Array(3 * src.length);
      for (let i = 0; i < src.length; i++) for (let c = 0; c < 3; c++) p3[3 * i + c] = (from.pos[3 * src[i]! + c]! * from.size * k) / 32767;
      for (const s of from.shapes) {
        const w = mix[s.name];
        if (!w) continue;
        const m = (w * s.size * k) / 127;
        for (let i = 0; i < src.length; i++) {
          const j = src[i]! - s.from;
          if (j < 0 || j >= s.n) continue;
          for (let c = 0; c < 3; c++) p3[3 * i + c] = p3[3 * i + c]! + s.at[3 * j + c]! * m;
        }
      }
      return p3;
    },
  };
}

export function buildFigure(look: Look, left = false): Figure {
  const { from, rest, corners } = grow(look, left ? 'gripL' : 'gripR');

  // The corners of what they wear, one part after the other.
  const names = wears(look);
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

  const eyes = points('eyes');
  const eyeY = eyes.reduce((y, p) => y + p.y, 0) / eyes.length;
  const extra = new Builder();
  extra.racket(RACKET, look.racket, look.racketFace, look.shape ?? 'allround');
  const hair = names.find((x) => x.startsWith('hair'));
  if (look.cap || look.headband) {
    const press = headwear(extra, new Head(points('head'), eyeY, rest.crown!.y), (look.cap ?? look.headband)!, look.cap !== undefined, eyeY);
    if (hair) {
      const [a, b] = range(hair);
      for (let i = a; i < b; i++) {
        const p = V(p3[3 * i], p3[3 * i + 1], p3[3 * i + 2]);
        press(p);
        p.toArray(p3, 3 * i);
      }
    }
  }
  // A wristband on the arm with the racket.
  const S = left ? 'L' : 'R';
  {
    const [wrist, elbow] = [rest[`wrist${S}`]!, rest[`elbow${S}`]!];
    const along = elbow.clone().sub(wrist).normalize();
    const x = V(0, 0, 1).cross(along).normalize();
    const z = x.clone().cross(along);
    const arm = points('arms').map((p) => p.sub(wrist)).filter((p) => Math.abs(p.dot(along) - 0.05) < 0.06);
    const c = new THREE.Color(look.trim);
    extra.skin([[0.022, 0.002], [0.024, 0.007], [0.045, 0.0085], [0.066, 0.007], [0.068, 0.002]].map(([up, more]) => Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      const d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a));
      const near = arm.filter((p) => Math.abs(p.dot(along) - up!) < 0.03);
      const far = Math.max(0.02, ...near.map((p) => p.dot(d)));
      const p = d.multiplyScalar(far + more!).addScaledVector(along, up!).add(wrist);
      return extra.vert(p.x, p.y, p.z, c, left ? B.foreBL : B.foreBR, 0.95);
    })));
  }

  // Everything together, with the hair last.
  const more = extra.pos.length / 3;
  const count = total + more;
  const pos = new Float32Array(3 * count);
  pos.set(p3);
  pos.set(extra.pos, 3 * total);
  const uv = new Float32Array(2 * count);
  const bump = new Float32Array(2 * count);
  const col = new Float32Array(3 * count);
  const stuff = new Uint8Array(4 * count);
  const print = new Float32Array(2 * count).fill(-1);
  const si = new Uint8Array(4 * count);
  const sw = new Uint8Array(4 * count);
  const colors: Record<number, THREE.Color> = {
    [STUFF.skin]: real(look.skin, 0.12).multiplyScalar(0.93), [STUFF.sock]: new THREE.Color(look.socks), [STUFF.shirt]: new THREE.Color(look.shirt), [STUFF.shorts]: new THREE.Color(look.shorts),
    [STUFF.shoe]: new THREE.Color(look.shoes), [STUFF.eye]: new THREE.Color('#ffffff'), [STUFF.hair]: real(look.hairColor, 0.42),
  };
  const collarY = rest.neck!.y - 0.055 * look.height / 1.8;
  const half = PRINT * (look.height / 1.8);
  for (const name of names) {
    const part = from.parts[name]!;
    const c = colors[part.stuff]!;
    const [a, b] = range(name);
    for (let i = a; i < b; i++) {
      const j = src[i]!;
      for (let q = 0; q < 2; q++) {
        uv[2 * i + q] = from.uv[2 * j + q]! / 65535;
        bump[2 * i + q] = from.bump[2 * j + q]! / 65535;
      }
      c.toArray(col, 3 * i);
      stuff[4 * i] = from.light[j]!;
      stuff[4 * i + 1] = Math.round(255 * ROUGH[part.stuff]!);
      stuff[4 * i + 2] = from.band[j]!;
      stuff[4 * i + 3] = Math.round((255 * (GAIN[part.stuff] ?? 1)) / 4);
      for (let q = 0; q < 4; q++) {
        si[4 * i + q] = from.bone[4 * j + q]!;
        sw[4 * i + q] = from.weight[4 * j + q]!;
      }
      // The front, the back and the sleeves of the shirt are three pieces next to each other on the picture of its folds.
      const face = part.stuff !== STUFF.shirt || bump[2 * i]! > 0.69 ? 0 : bump[2 * i]! < 0.365 ? 1 : -1;
      if (!face) continue;
      print[2 * i] = (face > 0 ? 0 : 1) + 0.5 + (face * p3[3 * i]!) / (2 * half);
      print[2 * i + 1] = (collarY - p3[3 * i + 1]!) / (2 * half);
    }
  }
  for (let i = 0; i < more; i++) {
    const o = total + i;
    uv.set(WHITE, 2 * o);
    bump.set(PLAIN, 2 * o);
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
  for (const name of names) if (name !== hair) take(name);
  for (const i of extra.idx) index.push(total + i);
  for (const i of extra.few) small.push(total + i);
  const solid = index.length;
  if (hair) take(hair);

  // Every corner looks away from the triangles around it, also over the seams of the pictures.
  const welds = new Uint32Array(count);
  for (let i = 0; i < total; i++) welds[i] = from.weld[src[i]!]!;
  for (let i = 0; i < more; i++) welds[total + i] = 65536 + i;
  const nor = normals(pos, index, welds);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.BufferAttribute(bump, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('stuff', new THREE.BufferAttribute(stuff, 4, true));
  g.setAttribute('print', new THREE.BufferAttribute(print, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(index);
  g.addGroup(0, solid, 0);
  g.addGroup(solid, index.length - solid, 1);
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
  return { look, dims, geometry: g, few, skeleton, bones };
}

/** How much larger than a real one the racket is, so that it shows from the other side of the court. */
const RACKET = 1.1;
/** A white spot on the picture with the skin, and one without folds on the picture with the folds: see tools/bodies/pictures.py. */
export const WHITE = [1698 / 2048, 1470 / 1536];
const PLAIN = [0.47, 0.985];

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
  return i.clone().add(p).multiplyScalar(0.5).addScaledVector(palm, 0.026).lerp(w, 0.06);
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
