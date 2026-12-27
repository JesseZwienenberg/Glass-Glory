/**
 * Low-poly players, built in code: one skinned mesh per player with vertex colours.
 * The rig is posed directly in world space (see motion.ts), so bones have no hierarchy.
 */
import * as THREE from 'three';
import type { Print } from '../data/outfits.ts';
import type { RacketKind } from '../data/rackets.ts';
import { HEAD_MIDDLE, HOLE, HOLES, headOutline } from './racket.ts';

export const B = {
  pelvis: 0, chest: 1, head: 2,
  armL: 3, foreL: 4, armR: 5, foreR: 6, racket: 7,
  thighL: 8, shinL: 9, footL: 10, thighR: 11, shinR: 12, footR: 13,
} as const;
const BONES = 14;

/** What a visual style does to the human body. */
export interface Proportions {
  leg: number; torso: number; head: number; limb: number; shoulder: number;
  hand: number; foot: number; racket: number; sides: number; faceted: boolean;
}

export type Hair = 'crop' | 'ponytail' | 'bald' | 'curls' | 'bun';

export interface Look {
  name: string;
  height: number; girth: number; shoulders: number; belly: number;
  hair: Hair; hairColor: string; skin: string;
  beard?: boolean; headband?: string; cap?: string; skirt?: boolean;
  shirt: string; trim: string; shorts: string; socks: string; shoes: string; collar?: string;
  /** What is on the shirt. The name on it is `wearer`, or nothing. */
  print?: Print; wearer?: string;
  racket: string; racketFace: string; shape?: RacketKind;
  /** Standing habit: how upright, how wide. */
  stoop: number; stance: number;
}

export interface Dims {
  s: number;
  hipX: number; hipY: number; waistY: number; shoulderX: number; shoulderY: number; neckY: number;
  thigh: number; shin: number; ankle: number; upper: number; fore: number;
  sweet: number; headR: number; stance: number; stoop: number;
}

type W = [bone: number, weight: number, bone2?: number];
interface Ring { y: number; x?: number; z?: number; rx: number; rz: number; w: W; c?: string; split?: number }

const lin = (hex: string): THREE.Color => new THREE.Color(hex);

class Builder {
  pos: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  idx: number[] = [];
  readonly sides: number;
  constructor(sides: number) { this.sides = sides; }

  vert(x: number, y: number, z: number, c: THREE.Color, w: W): number {
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.si.push(w[0], w[2] ?? 0, 0, 0);
    this.sw.push(w[2] === undefined ? 1 : w[1], w[2] === undefined ? 0 : 1 - w[1], 0, 0);
    return this.pos.length / 3 - 1;
  }

  /** A stack of ellipses, bottom to top, closed at both ends. */
  loft(rings: Ring[], color: string, sides = this.sides, turn = 0): void {
    const base = lin(color);
    const rows = rings.map((r) => {
      const c = r.c ? lin(r.c) : base;
      return Array.from({ length: sides }, (_, i) => {
        const a = turn + (i / sides) * Math.PI * 2;
        const x = Math.cos(a) * r.rx;
        // A skirt hem follows the leg on its own side.
        const w: W = r.split ? [x > 0 ? B.thighL : B.thighR, r.split * Math.min(1, Math.abs(x) / (r.rx * 0.5)), r.w[0]] : r.w;
        return this.vert((r.x ?? 0) + x, r.y, (r.z ?? 0) + Math.sin(a) * r.rz, c, w);
      });
    });
    for (let k = 0; k + 1 < rows.length; k++) {
      const a = rows[k]!;
      const b = rows[k + 1]!;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.idx.push(a[i]!, b[i]!, a[j]!, a[j]!, b[i]!, b[j]!);
      }
    }
    const cap = (row: number[], r: Ring, up: boolean): void => {
      const m = this.vert(r.x ?? 0, r.y, r.z ?? 0, r.c ? lin(r.c) : base, r.w);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (up) this.idx.push(row[i]!, m, row[j]!);
        else this.idx.push(row[j]!, m, row[i]!);
      }
    };
    cap(rows[0]!, rings[0]!, false);
    cap(rows.at(-1)!, rings.at(-1)!, true);
  }

  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string, bone: number, rows = 5, sides = this.sides): void {
    const rings: Ring[] = [];
    for (let i = 0; i <= rows; i++) {
      const a = -Math.PI / 2 + ((i + 0.35) / (rows + 0.7)) * Math.PI;
      rings.push({ y: y + Math.sin(a) * ry, x, z, rx: Math.cos(a) * rx, rz: Math.cos(a) * rz, w: [bone, 1] });
    }
    this.loft(rings, color, sides);
  }

  /** Padel racket in its own space: grip at the origin, head along +y, face along z. */
  racket(k: number, frame: string, face: string, grip: string, kind: RacketKind): void {
    const w: W = [B.racket, 1];
    this.loft([
      { y: -0.07 * k, rx: 0.019 * k, rz: 0.019 * k, w },
      { y: 0.07 * k, rx: 0.017 * k, rz: 0.017 * k, w },
    ], grip, 6);
    const n = 20;
    const half = 0.021 * k;
    const outline = (s: number): [number, number][] => headOutline(kind, n, s).map(([x, y]) => [x * k, y * k]);
    // Two struts of the throat.
    for (const side of [-1, 1]) {
      this.loft([
        { y: 0.05 * k, x: side * 0.012 * k, rx: 0.012 * k, rz: 0.014 * k, w },
        { y: 0.13 * k, x: side * 0.05 * k, rx: 0.013 * k, rz: 0.014 * k, w },
      ], frame, 6);
    }
    const cf = lin(frame);
    const cc = lin(face);
    const dark = lin('#0c0f16');
    const outer = outline(1);
    const inner = outline(0.86);
    const row = (pts: [number, number][], z: number, c: THREE.Color): number[] => pts.map(([x, y]) => this.vert(x, y, z, c, w));
    const rimF = row(outer, half * 0.7, cf);
    const rimB = row(outer, -half * 0.7, cf);
    for (const sign of [1, -1]) {
      const edge = row(outer, sign * half * 0.7, cf);
      const lip = row(inner, sign * half, cf);
      const flat = row(inner, sign * half, cc);
      const mid = this.vert(0, HEAD_MIDDLE * k, sign * half, cc, w);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const tri = (a: number, b: number, c: number): void => { if (sign > 0) this.idx.push(a, b, c); else this.idx.push(a, c, b); };
        tri(edge[i]!, edge[j]!, lip[i]!);
        tri(edge[j]!, lip[j]!, lip[i]!);
        tri(flat[i]!, flat[j]!, mid);
      }
      // The holes.
      for (const [hx, hy] of HOLES) {
        const cx = hx * HOLE.gap * k;
        const cy = (HOLE.middle + hy * HOLE.gap) * k;
        const m = this.vert(cx, cy, sign * half * 1.06, dark, w);
        const ring = Array.from({ length: 6 }, (_, i) => this.vert(cx + Math.cos((i * Math.PI) / 3) * HOLE.radius * k, cy + Math.sin((i * Math.PI) / 3) * HOLE.radius * k, sign * half * 1.06, dark, w));
        for (let i = 0; i < 6; i++) {
          if (sign > 0) this.idx.push(m, ring[i]!, ring[(i + 1) % 6]!);
          else this.idx.push(m, ring[(i + 1) % 6]!, ring[i]!);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.idx.push(rimF[i]!, rimB[i]!, rimF[j]!, rimF[j]!, rimB[i]!, rimB[j]!);
    }
  }

  geometry(faceted: boolean): THREE.BufferGeometry {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    if (faceted) g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }
}

export interface Figure {
  look: Look;
  dims: Dims;
  geometry: THREE.BufferGeometry;
  /** The part of the shirt with something on it, with a place on the print for every corner. */
  printed: THREE.BufferGeometry | null;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
}

/**
 * The front and the back of a shirt between these rings, as wide as `half` to both sides of the middle. The print has
 * the front on its left half and the back on its right, each seen by whoever stands in front of it.
 */
function printOn(rings: readonly Ring[], sides: number, half: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const si: number[] = [];
  const sw: number[] = [];
  const top = rings.at(-1)!.y;
  const corner = (r: Ring, i: number, face: 1 | -1): void => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const x = Math.cos(a) * r.rx;
    pos.push(x, r.y, (r.z ?? 0) + Math.sin(a) * r.rz);
    // Nothing is printed near the edge, so what lies beyond it takes the colour of the edge.
    const across = Math.min(1, Math.max(0, 0.5 + (face * x) / (2 * half)));
    uv.push((face > 0 ? 0 : 0.5) + 0.5 * Math.min(0.995, Math.max(0.005, across)), Math.max(0.005, 1 - (top - r.y) / (2 * half)));
    si.push(r.w[0], r.w[2] ?? 0, 0, 0);
    sw.push(r.w[2] === undefined ? 1 : r.w[1], r.w[2] === undefined ? 0 : 1 - r.w[1], 0, 0);
  };
  for (let k = 0; k + 1 < rings.length; k++) {
    const a = rings[k]!;
    const b = rings[k + 1]!;
    for (let i = 0; i < sides; i++) {
      // The two panels at the sides belong to neither.
      const z = Math.sin(((i + 1) / sides) * Math.PI * 2);
      if (Math.abs(z) < 0.1) continue;
      const face = z > 0 ? 1 : -1;
      corner(a, i, face); corner(b, i, face); corner(a, i + 1, face);
      corner(a, i + 1, face); corner(b, i, face); corner(b, i + 1, face);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.computeVertexNormals();
  return g;
}

export function buildFigure(look: Look, p: Proportions, left = false): Figure {
  const s = look.height / 1.8;
  const m = p.limb;
  const g = look.girth;
  const ankle = 0.085 * s;
  const legLen = 0.86 * s * p.leg;
  const thigh = (legLen - ankle) * 0.51;
  const shin = (legLen - ankle) * 0.49;
  const hipY = legLen;
  const torso = 0.56 * s * p.torso;
  const waistY = hipY + torso * 0.3;
  const shoulderY = hipY + torso * 0.9;
  const neckY = hipY + torso * 1.0;
  const hipX = 0.1 * s * (0.5 + 0.5 * g) * (0.6 + 0.4 * m);
  const shoulderX = 0.2 * s * look.shoulders * p.shoulder;
  const upper = 0.29 * s;
  const fore = 0.27 * s;
  const headR = 0.108 * p.head * (0.7 + 0.3 * s);
  const racketScale = p.racket;
  const dims: Dims = {
    s, hipX, hipY, waistY, shoulderX, shoulderY, neckY, thigh, shin, ankle, upper, fore,
    sweet: 0.25 * racketScale, headR, stance: look.stance, stoop: look.stoop,
  };

  const b = new Builder(p.sides);
  const kneeY = ankle + shin;
  const elbowY = shoulderY - upper;
  const wristY = elbowY - fore;
  const L = (v: number): number => v * s * m;

  // Legs, socks, shoes, shorts.
  for (const side of [1, -1] as const) {
    const x = side * hipX;
    const T = side > 0 ? B.thighL : B.thighR;
    const S = side > 0 ? B.shinL : B.shinR;
    const F = side > 0 ? B.footL : B.footR;
    b.loft([
      { y: ankle * 0.9, x, z: -0.005, rx: L(0.036), rz: L(0.042), w: [S, 1] },
      { y: ankle + shin * 0.35, x, z: -0.012, rx: L(0.047), rz: L(0.052), w: [S, 1] },
      { y: ankle + shin * 0.68, x, z: -0.02, rx: L(0.06), rz: L(0.068), w: [S, 1] },
      { y: kneeY - 0.04 * s, x, rx: L(0.052), rz: L(0.056), w: [S, 0.8, T] },
      { y: kneeY, x, z: 0.006, rx: L(0.056), rz: L(0.062), w: [S, 0.5, T] },
      { y: kneeY + 0.05 * s, x, rx: L(0.06), rz: L(0.064), w: [T, 0.85, S] },
      { y: kneeY + thigh * 0.5, x, rx: L(0.078), rz: L(0.085), w: [T, 1] },
      { y: hipY, x: x * 0.95, rx: L(0.09), rz: L(0.098), w: [T, 0.6, B.pelvis] },
    ], look.skin);
    b.loft([
      { y: ankle * 0.7, x, z: -0.004, rx: L(0.043), rz: L(0.05), w: [S, 1] },
      { y: ankle + shin * 0.3, x, z: -0.01, rx: L(0.053), rz: L(0.058), w: [S, 1] },
    ], look.socks);
    const f = p.foot * s;
    b.loft([
      { y: 0.002, x, z: 0.05 * f, rx: 0.054 * f, rz: 0.142 * f, w: [F, 1], c: '#f4f4f0' },
      { y: 0.026 * f, x, z: 0.05 * f, rx: 0.057 * f, rz: 0.146 * f, w: [F, 1], c: '#f4f4f0' },
      { y: 0.03 * f, x, z: 0.05 * f, rx: 0.054 * f, rz: 0.14 * f, w: [F, 1] },
      { y: 0.065 * f, x, z: 0.028 * f, rx: 0.049 * f, rz: 0.108 * f, w: [F, 1] },
      { y: 0.105 * f, x, z: -0.012 * f, rx: 0.044 * f, rz: 0.06 * f, w: [F, 1] },
    ], look.shoes, Math.max(8, p.sides));
    if (!look.skirt) {
      b.loft([
        { y: kneeY + thigh * 0.34, x: x * 1.06, rx: L(0.106) * (0.6 + 0.4 * g), rz: L(0.112) * (0.6 + 0.4 * g), w: [T, 1] },
        { y: kneeY + thigh * 0.4, x: x * 1.06, rx: L(0.108) * (0.6 + 0.4 * g), rz: L(0.114) * (0.6 + 0.4 * g), w: [T, 1], c: look.trim },
        { y: kneeY + thigh * 0.42, x: x * 1.05, rx: L(0.108) * (0.6 + 0.4 * g), rz: L(0.114) * (0.6 + 0.4 * g), w: [T, 1] },
        { y: hipY - 0.02, x, rx: L(0.105) * (0.5 + 0.5 * g), rz: L(0.115) * (0.5 + 0.5 * g), w: [T, 0.55, B.pelvis] },
        { y: hipY + 0.012 * s, x: x * 0.8, rx: L(0.085), rz: L(0.095), w: [B.pelvis, 1] },
      ], look.shorts);
    }
  }
  const W1 = (0.6 + 0.4 * m) * g * s;
  if (look.skirt) {
    b.loft([
      { y: hipY - 0.23 * s, rx: 0.285 * W1, rz: 0.28 * W1, w: [B.pelvis, 1], split: 0.72 },
      { y: hipY - 0.2 * s, rx: 0.275 * W1, rz: 0.268 * W1, w: [B.pelvis, 1], split: 0.68, c: look.trim },
      { y: hipY - 0.185 * s, rx: 0.27 * W1, rz: 0.262 * W1, w: [B.pelvis, 1], split: 0.66 },
      { y: hipY - 0.08 * s, rx: 0.225 * W1, rz: 0.2 * W1, w: [B.pelvis, 1], split: 0.4 },
      { y: hipY + 0.02 * s, rx: 0.168 * W1, rz: 0.122 * W1, w: [B.pelvis, 1] },
      { y: waistY, rx: 0.15 * W1, rz: 0.115 * W1, w: [B.pelvis, 0.6, B.chest] },
    ], look.shorts, 14);
  } else {
    b.loft([
      { y: hipY - 0.07 * s, rx: 0.13 * W1, rz: 0.11 * W1, w: [B.pelvis, 1] },
      { y: hipY, rx: 0.178 * W1, rz: 0.13 * W1, w: [B.pelvis, 1] },
      { y: waistY, rx: 0.165 * W1, rz: 0.125 * W1, w: [B.pelvis, 0.6, B.chest] },
    ], look.shorts);
  }

  // Shirt.
  const sx = shoulderX;
  const belly = look.belly;
  const collarY = hipY + torso * 0.985;
  const shirt: Ring[] = [
    { y: hipY + 0.015 * s, z: belly * 0.02, rx: 0.196 * W1, rz: 0.15 * W1 + belly * 0.03, w: [B.pelvis, 0.85, B.chest] },
    { y: hipY + 0.035 * s, z: belly * 0.025, rx: 0.196 * W1, rz: 0.15 * W1 + belly * 0.035, w: [B.pelvis, 0.8, B.chest], c: look.trim },
    { y: hipY + 0.045 * s, z: belly * 0.03, rx: 0.194 * W1, rz: 0.148 * W1 + belly * 0.04, w: [B.pelvis, 0.75, B.chest] },
    { y: waistY, z: belly * 0.045, rx: 0.172 * W1 + belly * 0.012, rz: 0.13 * W1 + belly * 0.06, w: [B.chest, 0.6, B.pelvis] },
    { y: hipY + torso * 0.58, z: 0.008 + belly * 0.02, rx: sx * 0.93, rz: 0.128 * W1 + belly * 0.02, w: [B.chest, 1] },
    { y: hipY + torso * 0.78, z: 0.004, rx: sx * 1.02, rz: 0.126 * W1, w: [B.chest, 1] },
    { y: hipY + torso * 0.92, rx: sx * 0.92, rz: 0.098 * W1, w: [B.chest, 1] },
    ...(look.collar ? [{ y: collarY - 0.013 * s, rx: sx * 0.6, rz: 0.081 * W1, w: [B.chest, 1] as W }, { y: collarY - 0.012 * s, rx: sx * 0.59, rz: 0.08 * W1, w: [B.chest, 1] as W, c: look.collar }] : []),
    { y: collarY, rx: sx * 0.42, rz: 0.072 * W1, w: [B.chest, 1], ...(look.collar ? { c: look.collar } : {}) },
  ];
  const round = Math.max(p.sides, 10);
  b.loft(shirt, look.shirt, round, Math.PI / round);
  // From the waist to the shoulders: the same corners once more, so the print follows every fold.
  const printed = look.print ? printOn(shirt.slice(3, 7), round, 0.19 * s) : null;

  // Arms and sleeves.
  for (const side of [1, -1] as const) {
    const x = side * sx;
    const U = side > 0 ? B.armL : B.armR;
    const F = side > 0 ? B.foreL : B.foreR;
    b.loft([
      { y: wristY, x, rx: L(0.026), rz: L(0.03), w: [F, 1] },
      { y: wristY + fore * 0.55, x, rx: L(0.04), rz: L(0.042), w: [F, 1] },
      { y: elbowY - 0.03 * s, x, rx: L(0.04), rz: L(0.042), w: [F, 0.8, U] },
      { y: elbowY, x, rx: L(0.041), rz: L(0.044), w: [F, 0.5, U] },
      { y: elbowY + 0.04 * s, x, rx: L(0.042), rz: L(0.044), w: [U, 0.85, F] },
      { y: shoulderY - 0.09 * s, x, rx: L(0.05), rz: L(0.053), w: [U, 1] },
      { y: shoulderY, x: x * 0.98, rx: L(0.05), rz: L(0.055), w: [U, 0.7, B.chest] },
    ], look.skin);
    b.loft([
      { y: shoulderY - upper * 0.56, x: x * 1.02, rx: L(0.069), rz: L(0.073), w: [U, 1] },
      { y: shoulderY - upper * 0.5, x: x * 1.02, rx: L(0.07), rz: L(0.074), w: [U, 1], c: look.trim },
      { y: shoulderY - upper * 0.47, x: x * 1.02, rx: L(0.069), rz: L(0.073), w: [U, 1] },
      { y: shoulderY - 0.02 * s, x, rx: L(0.068), rz: L(0.074), w: [U, 0.8, B.chest] },
      { y: shoulderY + 0.03 * s, x: x * 0.93, rx: L(0.045), rz: L(0.055), w: [U, 0.5, B.chest] },
    ], look.shirt);
    // Wristband on the racket arm, and hands.
    if (side < 0 !== left) {
      b.loft([
        { y: wristY + 0.015 * s, x, rx: L(0.036), rz: L(0.039), w: [F, 1] },
        { y: wristY + 0.07 * s, x, rx: L(0.04), rz: L(0.043), w: [F, 1] },
      ], look.trim);
    }
    const h = p.hand * s;
    if (side < 0 !== left) b.blob(x, wristY - 0.045 * h, 0.004, 0.036 * h, 0.056 * h, 0.042 * h, look.skin, F, 4, 7);
    else {
      // The free hand is open, with the thumb in front.
      b.blob(x, wristY - 0.07 * h, 0, 0.02 * h, 0.086 * h, 0.042 * h, look.skin, F, 4, 7);
      b.blob(x, wristY - 0.045 * h, 0.044 * h, 0.015 * h, 0.042 * h, 0.018 * h, look.skin, F, 3, 5);
    }
  }

  // Neck and head.
  const r = headR;
  const hy = neckY + r * 1.18;
  b.loft([
    { y: neckY - 0.05 * s, rx: L(0.056), rz: L(0.056), w: [B.chest, 1] },
    { y: neckY + r * 0.5, z: 0.005, rx: L(0.05), rz: L(0.052), w: [B.head, 0.7, B.chest] },
  ], look.skin);
  const H: W = [B.head, 1];
  b.loft([
    { y: hy - r * 1.06, z: r * 0.26, rx: r * 0.34, rz: r * 0.34, w: H },
    { y: hy - r * 0.86, z: r * 0.16, rx: r * 0.62, rz: r * 0.72, w: H },
    { y: hy - r * 0.42, z: r * 0.06, rx: r * 0.83, rz: r * 0.94, w: H },
    { y: hy, rx: r * 0.92, rz: r * 1.03, w: H },
    { y: hy + r * 0.45, z: -r * 0.04, rx: r * 0.88, rz: r * 1.0, w: H },
    { y: hy + r * 0.82, z: -r * 0.06, rx: r * 0.62, rz: r * 0.72, w: H },
    { y: hy + r * 1.04, z: -r * 0.06, rx: r * 0.2, rz: r * 0.26, w: H },
  ], look.skin, Math.max(p.sides, 10));
  b.blob(0, hy - r * 0.12, r * 1.03, r * 0.13, r * 0.2, r * 0.17, look.skin, B.head, 3, 5);
  for (const side of [1, -1]) {
    b.blob(side * r * 0.36, hy + r * 0.1, r * 0.92, r * 0.1, r * 0.14, r * 0.07, '#16181d', B.head, 3, 6);
    b.blob(side * r * 0.36, hy + r * 0.38, r * 0.93, r * 0.2, r * 0.055, r * 0.08, look.hair === 'bald' ? '#4a382c' : look.hairColor, B.head, 2, 5);
    b.blob(side * r * 0.92, hy - r * 0.02, -r * 0.02, r * 0.1, r * 0.2, r * 0.15, look.skin, B.head, 3, 5);
  }
  if (look.beard) {
    b.loft([
      { y: hy - r * 1.16, z: r * 0.3, rx: r * 0.34, rz: r * 0.36, w: H },
      { y: hy - r * 0.88, z: r * 0.17, rx: r * 0.68, rz: r * 0.79, w: H },
      { y: hy - r * 0.4, z: r * 0.05, rx: r * 0.88, rz: r * 0.99, w: H },
      { y: hy - r * 0.2, z: -r * 0.12, rx: r * 0.88, rz: r * 0.84, w: H },
    ], look.hairColor, Math.max(p.sides, 10));
  }
  const cap = (k: number, front: number): void => b.loft([
    { y: hy - r * 0.3, z: -r * 0.3, rx: r * 0.93 * k, rz: r * 0.82 * k, w: H },
    { y: hy + r * 0.2, z: -r * 0.2, rx: r * 0.98 * k, rz: r * 0.95 * k, w: H },
    { y: hy + r * 0.52, z: -r * 0.08 + front * r, rx: r * 0.95 * k, rz: r * 1.03 * k, w: H },
    { y: hy + r * 0.9, z: -r * 0.05 + front * r, rx: r * 0.7 * k, rz: r * 0.8 * k, w: H },
    { y: hy + r * 1.16, z: -r * 0.05, rx: r * 0.24 * k, rz: r * 0.3 * k, w: H },
  ], look.hairColor, Math.max(p.sides, 10));
  if (look.hair === 'crop') cap(1.03, 0.05);
  if (look.hair === 'ponytail') {
    cap(1.05, 0);
    b.blob(0, hy + r * 0.42, -r * 1.22, r * 0.26, r * 0.26, r * 0.28, look.trim, B.head, 3, 6);
    b.loft([
      { y: hy - r * 1.35, z: -r * 1.62, rx: r * 0.08, rz: r * 0.1, w: H },
      { y: hy - r * 0.8, z: -r * 1.66, rx: r * 0.26, rz: r * 0.26, w: H },
      { y: hy - r * 0.1, z: -r * 1.58, rx: r * 0.32, rz: r * 0.3, w: H },
      { y: hy + r * 0.48, z: -r * 1.3, rx: r * 0.2, rz: r * 0.22, w: H },
    ], look.hairColor);
  }
  if (look.hair === 'bun') {
    cap(1.04, 0);
    b.blob(0, hy + r * 1.0, -r * 0.72, r * 0.4, r * 0.36, r * 0.4, look.hairColor, B.head, 4, 7);
  }
  if (look.hair === 'curls') {
    cap(1.0, 0.03);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const up = 0.35 + (i / 13) * 0.75;
      const ring = Math.sqrt(Math.max(0.05, 1.25 - up * up));
      b.blob(Math.cos(a) * r * 0.86 * ring, hy + r * up, Math.sin(a) * r * 0.9 * ring - r * 0.12, r * 0.34, r * 0.32, r * 0.34, look.hairColor, B.head, 3, 6);
    }
  }
  if (look.headband) {
    b.loft([
      { y: hy + r * 0.44, z: -r * 0.04, rx: r * 1.01, rz: r * 1.09, w: H },
      { y: hy + r * 0.68, z: -r * 0.05, rx: r * 0.96, rz: r * 1.03, w: H },
    ], look.headband, Math.max(p.sides, 10));
  }
  if (look.cap) {
    b.loft([
      { y: hy + r * 0.36, z: -r * 0.04, rx: r * 1.02, rz: r * 1.1, w: H },
      { y: hy + r * 0.85, z: -r * 0.06, rx: r * 0.86, rz: r * 0.95, w: H },
      { y: hy + r * 1.18, z: -r * 0.08, rx: r * 0.35, rz: r * 0.42, w: H },
    ], look.cap, Math.max(p.sides, 10));
    b.loft([
      { y: hy + r * 0.38, z: r * 0.95, rx: r * 0.72, rz: r * 0.78, w: H },
      { y: hy + r * 0.46, z: r * 0.9, rx: r * 0.7, rz: r * 0.72, w: H },
    ], look.cap, 10);
  }
  b.racket(racketScale, look.racket, look.racketFace, '#1b1d22', look.shape ?? 'allround');

  // Bind pose: every bone sits at its joint with no rotation.
  const at: [number, number, number][] = [];
  at[B.pelvis] = [0, hipY, 0];
  at[B.chest] = [0, waistY, 0];
  at[B.head] = [0, neckY, 0];
  at[B.armL] = [sx, shoulderY, 0];
  at[B.armR] = [-sx, shoulderY, 0];
  at[B.foreL] = [sx, elbowY, 0];
  at[B.foreR] = [-sx, elbowY, 0];
  at[B.racket] = [0, 0, 0];
  at[B.thighL] = [hipX, hipY, 0];
  at[B.thighR] = [-hipX, hipY, 0];
  at[B.shinL] = [hipX, kneeY, 0];
  at[B.shinR] = [-hipX, kneeY, 0];
  at[B.footL] = [hipX, ankle, 0];
  at[B.footR] = [-hipX, ankle, 0];
  const bones: THREE.Bone[] = [];
  const inverses: THREE.Matrix4[] = [];
  for (let i = 0; i < BONES; i++) {
    const bone = new THREE.Bone();
    bone.matrixAutoUpdate = false;
    bone.matrixWorldAutoUpdate = false;
    bones.push(bone);
    const [x, y, z] = at[i]!;
    inverses.push(new THREE.Matrix4().makeTranslation(-x, -y, -z));
  }
  return { look, dims, geometry: b.geometry(p.faceted), printed, skeleton: new THREE.Skeleton(bones, inverses), bones };
}

/** A mesh of this figure with any material. Detached, so its own matrix can flatten it into a shadow. */
export function figureMesh(f: Figure, material: THREE.Material, geometry = f.geometry): THREE.SkinnedMesh {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(f.skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  return mesh;
}
