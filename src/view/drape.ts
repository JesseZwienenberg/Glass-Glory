/**
 * Clothes and long hair that follow the body a moment later. A shirt, a pair of shorts and a head of hair each have a few places that hang loose: the
 * hem, the ends of the sleeves and the legs, the end of a ponytail. Each of them is a small weight on a spring, or on a rope. How loose every corner is
 * says how far it goes along (`loosen`), and the graphics card does the rest (`drapes`), so it costs next to nothing. Cloth stands off the body on the
 * side it swings to, and lies against it on the other.
 */
import * as THREE from 'three';
import { LOOSE, STUFF } from './bodies.ts';
import { B, type Joints } from './figure.ts';
import type { P3 } from './space.ts';
import { FREE, SKIRTED, Skirt, cutOf, shapeOf, type Cut, type Limb, type Paddle } from './skirt.ts';

/** The places that hang loose. A corner goes along with at most three of them, one after the other. */
const HEM = 0;
const SLEEVES = 1;
const LEGS = 3;
const HAIR = 5;
const PLACES = 8;

interface Spring {
  /** How fast it swings back and forth by itself, in radians per second: to the sides, and up and down. */
  sways: number; bounces: number;
  /** How much of a swing is left after one: 0 swings on forever, 1 not at all. */
  calms: number;
  /** Metres that it goes at most, to the sides and up. */
  most: number; up: number;
  /** How much the air holds it back, for every metre per second squared. */
  air: number;
}
const SHIRT: Spring = { sways: 13, bounces: 26, calms: 0.3, most: 0.05, up: 0.016, air: 0.3 };
const SLEEVE: Spring = { sways: 19, bounces: 26, calms: 0.35, most: 0.03, up: 0.016, air: 0.3 };
const SHORTS: Spring = { sways: 16, bounces: 26, calms: 0.35, most: 0.036, up: 0.018, air: 0.25 };
const SKIRT: Spring = { sways: 12, bounces: 22, calms: 0.35, most: 0.05, up: 0.014, air: 0.3 };
/** Hair that is not long enough to hang. */
const CURLS: Spring = { sways: 17, bounces: 21, calms: 0.22, most: 0.022, up: 0.016, air: 0.12 };
/** The hem of a shirt turns along with the hips a moment later. */
const TWIRL = { sways: 13, calms: 0.35, most: 0.3 };
/** Where the thickness of a thigh is measured, from the hip (0) to the knee (1), and how many metres clothes stay off it. */
const LIES = [0.35, 0.6, 0.006] as const;
/** How much further out a shirt lies than what is under it, and a skirt that it is tucked into. */
const OVER = 0.01;
const OVER_SKIRT = 0.016;
/** How thick a shin is at the knee and at the ankle, for a skirt that comes that far when somebody sits down low. */
const SHIN = [0.055, 0.045] as const;
/** Metres around the middle of a ball that a skirt makes room for, because its points are 8 cm from each other. And a fore arm: at the elbow, at the wrist, and how far the hand goes on from there. */
const BALL = 0.085;
const FORE = { thick: 0.045, thin: 0.035, hand: 0.07 } as const;
/** How much wider a trunk is than deep, and how much further out a shirt stands for every metre that it falls: hips get wider. */
const TRUNK = 1.4;
const WIDER = 0.3;
/** A ponytail: how fast it falls into the shape that it was made in, how much the air holds it, how soon it hangs still on a head that is still, how thick it is, how far it bends in the middle, in radians, and how quickly it loses its speed on a back. */
const TAIL = { stiff: 7, air: 0.12, calms: 4.5, thick: 0.035, folds: 1.1, rubs: 20 };
const FALLS = 9.8;
/** Seconds at a time, and metres in one picture that nobody goes: then the camera has cut to another moment. */
const STEP = 1 / 120;
const CUT = 0.6;

const clamp = THREE.MathUtils.clamp;
const smooth = (q: number): number => { const x = clamp(q, 0, 1); return x * x * (3 - 2 * x); };
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** What `loosen` finds out about somebody's clothes and hair. */
export interface Loose {
  /** For every corner the first of the places it goes along with, and how much with that one and the two after it. */
  at: Uint8Array;
  /** Where the loose ends are in the body as it was made, which bone they hang on, and what they are like. */
  ends: { place: number; bone: number; rest: THREE.Vector3; like: Spring }[];
  /** For the places of clothes what is inside of them, in the body as it was made: a point on the line through its middle, the way that line goes, and how much wider it is than deep. */
  round: { from: THREE.Vector4; along: THREE.Vector3 }[];
  /** Where each thigh starts and ends in the body as it was made, with how thick it is there. Clothes lie on them. */
  thighs: { bone: number; hip: THREE.Vector4; knee: THREE.Vector4 }[];
  /** A skirt is cloth of its own: see `skirt.ts`. */
  skirt: Cut | null;
  /** A ponytail: where it is tied, its middle and its end. */
  tail: { from: THREE.Vector3; middle: THREE.Vector3; end: THREE.Vector3; back: number } | null;
}

/** How loose every corner of somebody is. `parts` says from where to where the corners of each part go, and `tri` how those of the head are joined. */
export function loosen(pos: ArrayLike<number>, bone: ArrayLike<number>, weight: ArrayLike<number>, fade: (i: number) => number, parts: { name: string; stuff: number; from: number; to: number }[], rest: Joints, tri: readonly number[]): Loose {
  const at = new Uint8Array((4 * pos.length) / 3);
  const ends: Loose['ends'] = [];
  const round: Loose['round'] = Array.from({ length: HAIR }, () => ({ from: new THREE.Vector4(0, 0, 0, 1), along: V(0, 1, 0) }));
  const around = (place: number, { x, y, z }: THREE.Vector3, along = V(0, 1, 0), wide = 1): void => { round[place]!.from.set(x, y, z, wide * wide); round[place]!.along.copy(along); };
  const thighs: Loose['thighs'] = [];
  const p = V();
  const place = (i: number): THREE.Vector3 => p.set(pos[3 * i]!, pos[3 * i + 1]!, pos[3 * i + 2]!);
  const share = (i: number, ...bones: number[]): number => {
    let n = 0;
    for (let q = 4 * i; q < 4 * i + 4; q++) if (bones.includes(bone[q]!)) n += weight[q]! / 255;
    return n;
  };
  const put = (i: number, first: number, ...much: number[]): void => {
    at[4 * i] = first;
    much.forEach((m, k) => { at[4 * i + 1 + k] = Math.round(255 * clamp(m, 0, 1)); });
  };
  let tail: Loose['tail'] = null;
  for (const { name, stuff, from, to } of parts) {
    if (stuff === STUFF.shirt) {
      const arms = [[B.armAL, B.armBL, B.foreAL], [B.armAR, B.armBR, B.foreAR]] as const;
      let hem = Infinity;
      for (let i = from; i < to; i++) hem = Math.min(hem, pos[3 * i + 1]!);
      const top = rest.chest!.y + 0.04;
      // What is tucked into a skirt doesn't swing.
      const skirt = parts.find((q) => q.name === 'skirt');
      let band = -Infinity;
      if (skirt) for (let i = skirt.from; i < skirt.to; i++) band = Math.max(band, pos[3 * i + 1]!);
      const loose = (y: number): number => (skirt ? 0.01 + smooth((y - band) / BLOUSES) : 1);
      const long = [0, 0];
      const along = (['L', 'R'] as const).map((s) => rest[`elbow${s}`]!.clone().sub(rest[`shoulder${s}`]!).normalize());
      const down = (i: number, s: 0 | 1): number => place(i).sub(rest[s ? 'shoulderR' : 'shoulderL']!).dot(along[s]!);
      for (let i = from; i < to; i++) for (const s of [0, 1] as const) if (share(i, ...arms[s]) > 0.6) long[s] = Math.max(long[s]!, down(i, s));
      for (let i = from; i < to; i++) {
        const [l, r] = [share(i, ...arms[0]), share(i, ...arms[1])];
        const sleeve = (s: 0 | 1): number => clamp((down(i, s) - 0.3 * long[s]!) / (0.7 * long[s]!), 0, 1) ** 1.4;
        put(i, HEM, clamp((top - pos[3 * i + 1]!) / (top - hem), 0, 1) ** 1.6 * (1 - l - r) * loose(pos[3 * i + 1]!), l * sleeve(0), r * sleeve(1));
      }
      ends.push({ place: HEM, bone: B.pelvis, rest: V(0, hem, rest.pelvis!.z), like: SHIRT });
      around(HEM, V(0, hem, rest.pelvis!.z), undefined, TRUNK);
      for (const s of [0, 1] as const) around(SLEEVES + s, rest[s ? 'shoulderR' : 'shoulderL']!, along[s]!);
      for (const s of [0, 1] as const) ends.push({ place: SLEEVES + s, bone: arms[s][1], rest: rest[s ? 'shoulderR' : 'shoulderL']!.clone().addScaledVector(along[s]!, long[s]!), like: SLEEVE });
    } else if (name === 'shorts' || name === 'skirt') {
      const skirt = name === 'skirt';
      let hem = Infinity;
      for (let i = from; i < to; i++) hem = Math.min(hem, pos[3 * i + 1]!);
      const top = rest.hipL!.y + (skirt ? 0.03 : -0.02);
      for (let i = from; i < to; i++) {
        const w = clamp((top - pos[3 * i + 1]!) / (top - hem), 0, 1) ** 1.3;
        const left = smooth(0.5 + pos[3 * i]! / (skirt ? 0.3 : 0.06));
        put(i, LEGS, w * left, w * (1 - left));
      }
      for (const s of [0, 1] as const) {
        const [hip, knee] = [rest[s ? 'hipR' : 'hipL']!, rest[s ? 'kneeR' : 'kneeL']!];
        if (skirt) around(LEGS + s, V(0, hem, rest.pelvis!.z), undefined, TRUNK);
        else around(LEGS + s, hip, V().subVectors(knee, hip).normalize());
        ends.push({ place: LEGS + s, bone: s ? B.thighR : B.thighL, rest: V().lerpVectors(hip, knee, (hip.y - hem) / (hip.y - knee.y)), like: skirt ? SKIRT : SHORTS });
      }
    } else if (stuff === STUFF.head) {
      // Hair is what is further out than a skull can be, behind the face.
      const k = (rest.crown!.y - rest.neck!.y) / 0.27;
      const middle = V(0, rest.eyeL!.y + 0.01 * k, rest.head!.z);
      const out = (i: number): number => {
        if (fade(i) !== LOOSE && (fade(i) > 0 || pos[3 * i + 2]! > middle.z - 0.08 * k)) return 0;
        place(i).sub(middle);
        return Math.hypot(p.x / 0.085, p.y / 0.125, p.z / 0.115) / k;
      };
      // Loose hair is made of strips. One that starts at the back of the head and hangs far down is part of a ponytail.
      const strip = Int32Array.from({ length: to - from }, (_, i) => i);
      const root = (i: number): number => { while (strip[i] !== i) i = strip[i]!; return i; };
      for (let t = 0; t < tri.length; t += 3) {
        const three = [tri[t]!, tri[t + 1]!, tri[t + 2]!];
        if (three.every((i) => i >= from && i < to && fade(i) === LOOSE)) for (const i of three) strip[root(i - from)] = root(three[0]! - from);
      }
      const strips = new Map<number, number[]>();
      for (let i = from; i < to; i++) if (fade(i) === LOOSE) strips.set(root(i - from), [...(strips.get(root(i - from)) ?? []), i]);
      const height = (i: number): number => pos[3 * i + 1]!;
      const [tops, tips]: [number[], number[]] = [[], []];
      for (const all of strips.values()) {
        const [low, high] = [all.reduce((a, i) => (height(i) < height(a) ? i : a)), all.reduce((a, i) => (height(i) > height(a) ? i : a))];
        if (height(high) - height(low) < 0.13 * k || Math.abs(pos[3 * low]!) > 0.05 * k || pos[3 * low + 2]! > middle.z - 0.08 * k || out(low) < 1.4) continue;
        tops.push(high);
        tips.push(low);
      }
      const mean = (all: readonly number[]): THREE.Vector3 => all.reduce((sum, i) => sum.add(place(i)), V()).divideScalar(Math.max(1, all.length));
      const [tied, end] = [mean(tops), mean(tips)];
      // A strand that hangs beside the face is no part of it, and stays where it is.
      const beside = new Set<number>();
      for (const all of strips.values()) {
        const at_ = mean(all);
        if (Math.abs(at_.x) > 0.045 * k && at_.z > tied.z + 0.025 * k && at_.y < tied.y && all.every((i) => Math.abs(pos[3 * i]!) > 0.03 * k)) for (const i of all) beside.add(i);
      }
      // A bob or a head full of curls is wider than that.
      const wide = Array.from({ length: to - from }, (_, i) => from + i).some((i) => fade(i) === LOOSE && !(tops.length && beside.has(i)) && out(i) > 1.4 && Math.abs(pos[3 * i]!) > 0.1 * k);
      // What is tied in the neck lies on the back, and does not swing.
      if (tops.length && !wide && tied.y > middle.y - 0.05 * k) {
        const way = end.clone().sub(tied);
        const long = way.length();
        way.divideScalar(long);
        const mid: number[] = [];
        let back = -Infinity;
        for (let i = from; i < to; i++) {
          const o = out(i);
          if (o < 1.05 || beside.has(i)) continue;
          const w = clamp(place(i).sub(tied).dot(way) / long, 0, 1) * smooth((o - 1.05) / 0.2);
          put(i, HAIR, w * w, 2 * w * (1 - w));
          if (w > 0.4 && w < 0.6) mid.push(i);
          if (w > 0.4) back = Math.max(back, pos[3 * i + 2]!);
        }
        tail = { from: tied, middle: mid.length ? mean(mid) : tied.clone().lerp(end, 0.5), end, back };
      } else {
        let far = -1;
        let most = 1.25;
        for (let i = from; i < to; i++) {
          const o = out(i);
          put(i, HAIR, smooth((o - 1.08) / 0.55));
          if (o > most) [far, most] = [i, o];
        }
        if (far >= 0) ends.push({ place: HAIR, bone: B.head, rest: place(far).clone(), like: CURLS });
      }
    }
  }
  const skirt = ends.some((e) => e.like === SKIRT);
  const part = (name: string): { from: number; to: number } | undefined => parts.find((q) => q.name === name);
  for (const { bone: on } of ends.filter((e) => e.place >= LEGS && e.place < HAIR)) {
    const s = on === B.thighL ? 'L' : 'R';
    const [hip, along] = [rest[`hip${s}`]!, rest[`knee${s}`]!.clone().sub(rest[`hip${s}`]!)];
    // How thick it is around two places, from the corners there: of the leg under a skirt, or else of the shorts.
    const thick = (u: number): number => {
      const all: number[] = [];
      for (const { name, from, to } of parts) if (skirt ? name === 'legs' || name === 'under' : name === 'shorts') for (let i = from; i < to; i++) {
        if (pos[3 * i]! > 0 !== hip.x > 0) continue;
        const q = place(i).sub(hip).dot(along) / along.lengthSq();
        if (Math.abs(q - u) < 0.12) all.push(p.addScaledVector(along, -q).length());
      }
      return all.sort((a, b) => a - b)[Math.floor(0.85 * all.length)] ?? 0;
    };
    const [a, b] = [thick(LIES[0]), thick(LIES[1])];
    const at_ = (u: number): number => a + ((b - a) * (u - LIES[0])) / (LIES[1] - LIES[0]) + LIES[2];
    const knee = rest[`knee${s}`]!;
    thighs.push({ bone: on, hip: new THREE.Vector4(hip.x, hip.y, hip.z, at_(0)), knee: new THREE.Vector4(knee.x, knee.y, knee.z, at_(1)) });
  }
  return { at, ends, round, thighs, skirt: skirt ? cutOf(pos, part('skirt')!, part('under'), rest.hipL!.y) : null, tail };
}

/** The solid middle of a ponytail was made with its end in the neck. That end belongs at the end of the ponytail, and all of it goes along with the head. */
export function mend(pos: Float32Array, bone: Uint8Array, weight: Uint8Array, fade: (i: number) => number, tri: readonly number[], rest: Joints): number {
  const k = (rest.crown!.y - rest.neck!.y) / 0.27;
  const [low, front, back] = [rest.neck!.y + 0.045 * k, rest.head!.z - 0.03 * k, rest.head!.z - 0.088 * k];
  const hair = (i: number): boolean => fade(i) < 25;
  const inNeck = (i: number): boolean => hair(i) && pos[3 * i + 1]! < low && pos[3 * i + 2]! < front && pos[3 * i + 2]! >= back;
  const behind = (i: number): boolean => hair(i) && pos[3 * i + 2]! < back;
  const goes = new Map<number, number>();
  for (let t = 0; t < tri.length; t += 3) {
    const three = [tri[t]!, tri[t + 1]!, tri[t + 2]!];
    const to = three.find(behind);
    for (const i of three) {
      if (to !== undefined && behind(i)) for (let q = 0; q < 4; q++) [bone[4 * i + q], weight[4 * i + q]] = q ? [0, 0] : [B.head, 255];
      if (inNeck(i) && (to !== undefined || !goes.has(i))) goes.set(i, to ?? -1);
    }
  }
  const ends = [...goes.values()].filter((i) => i >= 0);
  if (!ends.length) return 0;
  const middle = ends.reduce((sum, i) => sum.add(V(pos[3 * i]!, pos[3 * i + 1]!, pos[3 * i + 2]!)), V()).divideScalar(ends.length);
  for (const i of goes.keys()) {
    middle.toArray(pos, 3 * i);
    for (let q = 0; q < 4; q++) [bone[4 * i + q], weight[4 * i + q]] = q ? [0, 0] : [B.head, 255];
  }
  return goes.size;
}

/** Metres that clothes and skin go in where other clothes are over them, and how far under the edge of those that starts. Nobody sees it, and nothing comes through when what is over it swings. */
const TUCKED = 0.018;
const UNDER = [0.012, 0.05] as const;
/** Over how many metres above a skirt a shirt that is tucked into it gets loose, how much wider the skirt is there, and how far in the shirt goes, over how many metres. */
const BLOUSES = 0.16;
const BAND = 0.003;
/** Metres that the band of a skirt comes in at the most to lie against the shirt. */
const SNUG = 0.015;
const INTO = [0.035, 0.015] as const;
/** So many metres of it lie against the skirt before that, or one could look in between them from above. */
const LAPS = 0.01;
/** How many metres under the edge of the skirt it ends. */
const ENDS = 0.025;
/** How far down a thigh that comes up the end of a shirt goes at the most, from the hip (0) to the knee (1): beside and under it, and on top of it. */
const LAP = [-0.15, 0.3] as const;
/** How far down from the first corners of an arm count as its edge, and how many metres that goes up under the sleeve. */
const EDGE = 0.012;
const REACHES = 0.05;

/** Makes room under clothes that swing: trousers under a shirt, legs in trousers and arms in sleeves. The result is the corners that nobody can see any more. */
export function tuck(pos: Float32Array, parts: { name: string; stuff: number; from: number; to: number }[], rest: Joints): Set<number> {
  const p = V();
  const lowest = ({ from, to }: { from: number; to: number }): number => { let y = Infinity; for (let i = from; i < to; i++) y = Math.min(y, pos[3 * i + 1]!); return y; };
  const highest = ({ from, to }: { from: number; to: number }): number => { let y = -Infinity; for (let i = from; i < to; i++) y = Math.max(y, pos[3 * i + 1]!); return y; };
  const over = (...names: string[]): number => { const part = parts.find((q) => names.includes(q.name)); return part ? lowest(part) : Infinity; };
  /** Towards the middle of a limb or the trunk, `deep` metres under the edge. */
  const go = (i: number, deep: number, from: THREE.Vector3, to: THREE.Vector3): void => {
    p.set(pos[3 * i]!, pos[3 * i + 1]!, pos[3 * i + 2]!);
    const in_ = line.subVectors(to, from).multiplyScalar(line.dot(aim.subVectors(p, from)) / line.lengthSq()).add(from).sub(p);
    const far = in_.length();
    p.addScaledVector(in_, (Math.min(TUCKED, 0.3 * far) * smooth((deep - UNDER[0]) / (UNDER[1] - UNDER[0]))) / Math.max(1e-4, far)).toArray(pos, 3 * i);
  };
  const [top, skirt] = [parts.find((q) => q.name === 'shirt'), parts.find((q) => q.name === 'skirt')];
  const gone = top && skirt ? tuckIn(pos, top, skirt, rest.pelvis!.z) : new Set<number>();
  // A shirt that is tucked in ends inside of what is under the skirt.
  const shirt = top && skirt ? highest(skirt) - UNDER[1] : over('shirt');
  const legs = over('shorts', 'under');
  for (const { name, from, to } of parts) {
    if (name === 'shorts' || name === 'under') for (let i = from; i < to; i++) if (pos[3 * i + 1]! > shirt) go(i, pos[3 * i + 1]! - shirt, rest.pelvis!, rest.chest!);
    if (name === 'legs') for (let i = from; i < to; i++) if (pos[3 * i + 1]! > legs) { const s = pos[3 * i]! > 0 ? 'L' : 'R'; go(i, pos[3 * i + 1]! - legs, rest[`knee${s}`]!, rest[`hip${s}`]!); }
    // Arms start right under the edge of a sleeve. Their first corners go further up, or a sleeve that swings would show that they are hollow.
    if (name === 'arms') for (const s of ['L', 'R'] as const) {
      const shoulder = rest[`shoulder${s}`]!;
      const up = shoulder.clone().sub(rest[`elbow${s}`]!).normalize();
      const down = (i: number): number => -p.set(pos[3 * i]!, pos[3 * i + 1]!, pos[3 * i + 2]!).sub(shoulder).dot(up);
      const mine = (i: number): boolean => pos[3 * i]! > 0 === shoulder.x > 0;
      let first = Infinity;
      for (let i = from; i < to; i++) if (mine(i)) first = Math.min(first, down(i));
      for (let i = from; i < to; i++) {
        if (!mine(i)) continue;
        const d = down(i);
        if (d > first + EDGE) continue;
        // `p` is still seen from the shoulder.
        p.addScaledVector(up, d).multiplyScalar(0.88).addScaledVector(up, REACHES - d).add(shoulder).toArray(pos, 3 * i);
      }
    }
  }
  return gone;
}
const [line, aim] = [V(), V()];

/** Puts the end of a shirt into the skirt: that goes around it, and the shirt goes in from there. The result is the corners that are not needed any more. */
function tuckIn(pos: Float32Array, shirt: { from: number; to: number }, skirt: { from: number; to: number }, middle: number): Set<number> {
  let band = -Infinity;
  for (let i = skirt.from; i < skirt.to; i++) band = Math.max(band, pos[3 * i + 1]!);
  const end: number[] = [];
  for (let i = shirt.from; i < shirt.to; i++) if (pos[3 * i + 1]! < band + 0.06 && Math.hypot(pos[3 * i]!, pos[3 * i + 2]! - middle) < 0.26) end.push(i);
  const at = (i: number): [turn: number, far: number] => [Math.atan2(pos[3 * i]!, pos[3 * i + 2]! - middle), Math.hypot(pos[3 * i]!, pos[3 * i + 2]! - middle)];
  const all = end.map((i) => [...at(i), pos[3 * i + 1]!] as const);
  const set = (i: number, far: number): void => {
    const [turn] = at(i);
    pos[3 * i] = Math.sin(turn) * far;
    pos[3 * i + 2] = middle + Math.cos(turn) * far;
  };
  for (let i = skirt.from; i < skirt.to; i++) {
    const y = pos[3 * i + 1]!;
    if (y < band - 0.1) continue;
    const [turn, far] = at(i);
    let most = 0;
    // As near beside it as there is something: somebody is wider than deep, and a few degrees further the shirt is centimetres further out.
    for (const beside of [0.994, 0.97]) if (!most) for (const [a, r, h] of all) if (Math.abs(h - Math.max(y, band - 0.01)) < 0.03 && Math.cos(a - turn) > beside) most = Math.max(most, r);
    set(i, far + (Math.max(most ? far - SNUG : far, most + BAND) - far) * smooth((y - band + 0.1) / 0.06));
  }
  // Further down it would be in the way of the legs when they are pulled up, and nobody sees it.
  const gone = new Set<number>();
  for (const i of end) {
    if (pos[3 * i + 1]! < band - ENDS) gone.add(i);
    set(i, at(i)[1] - INTO[0] * smooth((band - pos[3 * i + 1]! - LAPS) / INTO[1]));
  }
  return gone;
}

/** A weight that hangs on somebody: where it is now and how fast it goes. */
interface Hangs { p: THREE.Vector3; v: THREE.Vector3; was: THREE.Vector3 }
const reach = V();
const FAR = V(0, -99, 0);
const limb = (): Limb => ({ from: V(), to: V(), thick: 0, thin: 0 });
const hangs = (): Hangs => ({ p: V(), v: V(), was: V() });

/** The loose ends of one person while they move. */
export class Drape {
  /** For the graphics card: how far each place is from where it was made, in metres on court. */
  readonly swing = Array.from({ length: PLACES }, () => V());
  /** If a skirt is cloth of its own now (x), how far the hem has turned (z), and if anything hangs loose at all (w). */
  readonly twirl = new THREE.Vector4(0, 0, 0, 0);
  /** The thighs: hip and knee on court, and how thick they are there. */
  readonly thighs = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));
  readonly ends: Loose;
  readonly skirt: Skirt | null;
  private readonly inverse: readonly THREE.Matrix4[];
  private readonly springs: Hangs[];
  private readonly rope = [hangs(), hangs()] as const;
  private readonly tied = hangs();
  private yaw = { is: 0, v: 0, was: 0 };
  private fresh = true;

  /** `inverse` takes a corner of the body as it was made to the bone it is on. */
  constructor(loose: Loose, inverse: readonly THREE.Matrix4[]) {
    this.ends = loose;
    this.inverse = inverse;
    this.springs = loose.ends.map(hangs);
    this.skirt = loose.skirt && new Skirt(loose.skirt);
  }

  /** Where a ponytail is now. */
  get hanging(): Record<'tied' | 'middle' | 'end', THREE.Vector3> {
    return { tied: this.tied.was, middle: this.rope[0].p, end: this.rope[1].p };
  }

  reset(): void {
    this.fresh = true;
  }

  /** After the bones are in their place. A `ball` that flies past flicks a skirt out of its way. */
  step(bones: readonly THREE.Bone[], dt: number, ball?: P3): void {
    const { ends: loose, springs, swing, twirl, yaw } = this;
    const to = (rest: THREE.Vector3, bone: number, out: THREE.Vector3): THREE.Vector3 => out.copy(rest).applyMatrix4(this.inverse[bone]!).applyMatrix4(bones[bone]!.matrixWorld);
    const hips = bones[B.pelvis]!.matrixWorld.elements;
    const heading = Math.atan2(hips[8]!, hips[10]!);
    twirl.x = loose.skirt ? 1 : 0;
    twirl.w = 1;
    if (dt <= 0 && !this.fresh) return;
    const fresh = this.fresh || Math.hypot(hips[12]! - this.at.x, hips[14]! - this.at.y) > CUT;
    this.at.set(hips[12]!, hips[14]!);
    this.fresh = false;
    if (fresh) {
      Object.assign(yaw, { is: 0, v: 0, was: heading });
      twirl.z = 0;
    }
    const n = clamp(Math.ceil(dt / STEP), 1, 12);
    const h = Math.min(dt, 12 * STEP) / n;

    loose.ends.forEach(({ place, bone, rest, like }, i) => {
      const s = springs[i]!;
      to(rest, bone, now);
      if (fresh) {
        s.p.copy(s.was.copy(now));
        s.v.set(0, 0, 0);
      }
      goes.subVectors(now, s.was).divideScalar(Math.max(dt, 1e-4));
      for (let k = 1; k <= n; k++) {
        lag.lerpVectors(s.was, now, k / n).sub(s.p);
        // The air pushes against whatever goes through it, the more the faster.
        const wind = like.air * s.v.length();
        for (const c of ['x', 'y', 'z'] as const) {
          const w = c === 'y' ? like.bounces : like.sways;
          s.v[c] += (w * w * lag[c] + 2 * like.calms * w * (goes[c] - s.v[c]) - wind * s.v[c]) * h;
        }
        s.p.addScaledVector(s.v, h);
      }
      s.was.copy(now);
      const out = swing[place]!.subVectors(s.p, now);
      const side = 1 / Math.hypot(1, Math.hypot(out.x, out.z) / like.most);
      out.set(out.x * side, out.y / Math.hypot(1, out.y / like.up), out.z * side);
    });

    loose.thighs.forEach(({ bone, hip, knee }, i) => {
      const [a, b] = [to(rest0.set(hip.x, hip.y, hip.z), bone, rest0), to(rest1.set(knee.x, knee.y, knee.z), bone, rest1)];
      this.thighs[2 * i]!.set(a.x, a.y, a.z, hip.w);
      this.thighs[2 * i + 1]!.set(b.x, b.y, b.z, knee.w);
      const [thigh, shin] = [(this.limbs[i + 2] ??= limb()), (this.limbs[i + 4] ??= limb())];
      thigh.from.copy(a);
      thigh.to.copy(b);
      Object.assign(thigh, { thick: hip.w, thin: knee.w, thigh: true });
      shin.from.copy(b);
      shin.to.setFromMatrixPosition(bones[bone === B.thighL ? B.footL : B.footR]!.matrixWorld);
      [shin.thick, shin.thin] = SHIN;
    });
    if (this.skirt) {
      const { racket } = this;
      // The arms come first: what those push aside still doesn't go into a leg.
      for (const [i, from, to] of [[0, B.foreAL, B.handL], [1, B.foreAR, B.handR]] as const) {
        const arm = (this.limbs[i] ??= limb());
        arm.from.setFromMatrixPosition(bones[from]!.matrixWorld);
        arm.to.setFromMatrixPosition(bones[to]!.matrixWorld);
        arm.to.addScaledVector(reach.subVectors(arm.to, arm.from).normalize(), FORE.hand);
        Object.assign(arm, { thick: FORE.thick, thin: FORE.thin, arm: true });
      }
      const flies = (this.limbs[6] ??= limb());
      flies.from.copy(fresh || !ball ? FAR : flies.to);
      flies.to.copy(ball ? reach.set(ball.x, ball.y, ball.z) : FAR);
      if (flies.from.distanceTo(flies.to) > CUT) flies.from.copy(flies.to);
      Object.assign(flies, { thick: BALL, thin: BALL, ball: true });
      const held = bones[B.racket]!.matrixWorld;
      racket.at.setFromMatrixPosition(held);
      racket.dir.setFromMatrixColumn(held, 1).normalize();
      racket.face.setFromMatrixColumn(held, 2).normalize();
      this.skirt.step(this.hips.multiplyMatrices(bones[B.pelvis]!.matrixWorld, this.inverse[B.pelvis]!), this.limbs, racket, dt, fresh);
    }

    // How far the hem is behind when the hips turn.
    let turned = heading - yaw.was;
    turned -= Math.round(turned / (2 * Math.PI)) * 2 * Math.PI;
    yaw.was = heading;
    yaw.is -= turned;
    for (let k = 0; k < n; k++) {
      yaw.v += (-TWIRL.sways * TWIRL.sways * yaw.is - 2 * TWIRL.calms * TWIRL.sways * yaw.v) * h;
      yaw.is += yaw.v * h;
    }
    twirl.z = yaw.is / Math.hypot(1, yaw.is / TWIRL.most);

    if (loose.tail) this.hang(loose.tail, bones, to, dt, n, h, fresh);
  }
  private readonly at = new THREE.Vector2(1e6, 1e6);
  private readonly limbs: Limb[] = [];
  private readonly racket: Paddle = { at: V(), dir: V(), face: V() };
  /** Takes a place in the body as it was made to where the hips have it now. */
  readonly hips = new THREE.Matrix4();

  /** A ponytail is a rope with two weights on it. */
  private hang({ from, middle, end, back }: NonNullable<Loose['tail']>, bones: readonly THREE.Bone[], to: (rest: THREE.Vector3, bone: number, out: THREE.Vector3) => THREE.Vector3, dt: number, n: number, h: number, fresh: boolean): void {
    const { rope, tied, swing } = this;
    to(from, B.head, now);
    const rests = [to(middle, B.head, rest0), to(end, B.head, rest1)] as const;
    const long = [from.distanceTo(middle), middle.distanceTo(end)] as const;
    /** How near the end may come to where it is tied. */
    const least = Math.sqrt(long[0] ** 2 + long[1] ** 2 + 2 * long[0] * long[1] * Math.cos(TAIL.folds));
    if (fresh) {
      tied.was.copy(now);
      rope.forEach((r, i) => { r.p.copy(rests[i]!); r.v.set(0, 0, 0); });
    }
    // Nothing goes through the head or the back.
    const head = to(HEAD.set(0, from.y, 0), B.head, skull);
    const chest = bones[B.chest]!.matrixWorld.elements;
    out.set(chest[8]!, chest[9]!, chest[10]!).normalize();
    to(flat.set(0, end.y, back), B.chest, flat);
    const most = Math.hypot(from.z, from.x) + 0.2 * TAIL.thick;
    const moves = pace.subVectors(now, tied.was).divideScalar(Math.max(dt, 1e-4));
    for (let k = 1; k <= n; k++) {
      goes.lerpVectors(tied.was, now, k / n);
      // Between two pictures the head and the back are on their way as well.
      late.subVectors(goes, now);
      let above = goes;
      for (const [i, r] of rope.entries()) {
        const was = lag.copy(r.p);
        // It also has a shape of its own, that it was tied in.
        push.subVectors(rests[i]!, r.p).add(late).multiplyScalar(TAIL.stiff * TAIL.stiff);
        push.addScaledVector(r.v, -TAIL.calms - TAIL.air * r.v.length()).addScaledVector(moves, TAIL.calms);
        // The higher it gets the more it wants down: nobody's ponytail stands up.
        push.y -= FALLS * (1 + 6 * clamp((r.p.y - above.y) / long[i]!, 0, 1));
        r.v.addScaledVector(push, h);
        const fast = Math.max(r.v.length(), moves.length());
        r.p.addScaledVector(r.v, h);
        const [top, all] = [above, long[i]!];
        /** As far from what holds it as it is long. */
        const tight = (): void => {
          push.subVectors(r.p, top);
          r.p.copy(top).addScaledVector(push, all / Math.max(1e-4, push.length()));
        };
        tight();
        push.subVectors(r.p, head).sub(late);
        const far = push.length();
        if (far < most) r.p.addScaledVector(push, (most - far) / Math.max(1e-4, far));
        let lies = 0;
        for (let again = 0; again < 3; again++) {
          const inside = push.subVectors(r.p, flat).sub(late).dot(out);
          // The shoulders are round: over them it lies free, and further down it is behind the back all the way.
          const below = clamp((flat.y + late.y + 0.1 - r.p.y) / 0.12, 0, 1);
          if (inside > 0) r.p.addScaledVector(out, -inside * below);
          if (inside > 0) lies = Math.max(lies, below);
          tight();
          // Hair bends, but it doesn't fold.
          const near = i ? push.subVectors(r.p, goes).length() : least;
          if (near < least) r.p.addScaledVector(push, (least - near) / Math.max(1e-4, near));
          if (near < least) tight();
        }
        // The head and the back stop it. They never throw it away, or it would go round and round.
        r.v.subVectors(r.p, was).divideScalar(Math.max(h, 1e-4));
        r.v.multiplyScalar(Math.min(1, fast / Math.max(1e-4, r.v.length())));
        // And on a back it loses its speed, against that back.
        r.v.lerp(moves, lies * (1 - Math.exp(-TAIL.rubs * h)));
        above = r.p;
      }
    }
    if (dt > 0) tied.was.copy(now);
    // A bow through the middle to the end: the corners only know about its end and the point that it bends to.
    swing[HAIR]!.subVectors(rope[1].p, rests[1]);
    swing[HAIR + 1]!.subVectors(rope[0].p, rests[0]).multiplyScalar(2).addScaledVector(swing[HAIR]!, -0.5);
  }

  /** Everything as it was made. */
  rest(): void {
    for (const s of this.swing) s.set(0, 0, 0);
    this.twirl.set(0, 0, 0, 0);
    this.fresh = true;
  }
}
const [now, lag, goes, push, pace, out, flat, skull, rest0, rest1, HEAD, late] = Array.from({ length: 12 }, () => V()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** Over how many metres cloth bends away from the body. */
const BENDS = 0.22;

/** Makes a material of somebody go along with their loose ends. Hair has two sides that are the same, so nothing holds it off the body here. */
export function drapes(m: THREE.Material, { swing, twirl, thighs, skirt, ends: { round } }: Drape, cloth: boolean): void {
  const own = cloth && skirt;
  const [first, name] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    s.uniforms.uSwing = { value: swing };
    s.uniforms.uTwirl = { value: twirl };
    if (cloth) Object.assign(s.uniforms, { uInside: { value: round.map((r) => r.from) }, uAlong: { value: round.map((r) => r.along) }, uThighs: { value: thighs } });
    if (own) Object.assign(s.uniforms, { uSkirt: { value: own.off }, uCut: { value: shapeOf(own.cut) } });
    // Cloth never swings into what is inside of it. Which way out is does not follow from how a corner is lit: a hem is folded, and its corners look everywhere.
    s.vertexShader = `attribute vec4 drape; uniform vec3 uSwing[${PLACES}]; uniform vec4 uTwirl;${cloth ? ` uniform vec4 uInside[${HAIR}]; uniform vec3 uAlong[${HAIR}]; uniform vec4 uThighs[4];` : ''}\n${s.vertexShader}`
      .replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>${own ? SKIRTED : ''}`)
      .replace('#include <skinnormal_vertex>', /* glsl */ `#include <skinnormal_vertex>
        vec3 swung = vec3(0.0);
        vec3 skin_ = (skinMatrix * vec4(position, 1.0)).xyz;
        vec3 worn = skin_;
        ${own ? /* glsl */ `
        // A skirt hangs on the hips, and not on the legs.
        bool free = uTwirl.x > 0.0 && int(drape.x * 255.0 + 0.5) == ${LEGS};
        if (free) {
          mat4 hips = bindMatrixInverse * getBoneMatrix(${B.pelvis}.0) * bindMatrix;
          float much = 1.0 - smoothstep(uCut.y - ${(FREE[0]+FREE[1]).toFixed(3)}, uCut.y - ${FREE[0].toFixed(3)}, position.y);
          vec3 looks = mat3(hips) * normal;
          vec3 off = skirted(position, mat3(hips), looks);
          worn = mix(worn, (hips * vec4(position, 1.0)).xyz + off, much);
          looks = mix(objectNormal, looks, much);
          if (length(looks) > 0.01) objectNormal = normalize(looks);
        }` : 'bool free = false;'}
        int first = int(drape.x * 255.0 + 0.5);
        if (uTwirl.w > 0.0 && drape.y + drape.z + drape.w > 0.0 && !free) {
          swung = drape.y * uSwing[first] + drape.z * uSwing[first + 1]${cloth ? ' + drape.w * uSwing[first + 2]' : ''};
          ${cloth ? /* glsl */ `
          int own = drape.w > max(drape.y, drape.z) ? first + 2 : drape.z > drape.y ? first + 1 : first;
          vec3 out_ = position - uInside[own].xyz;
          out_ -= uAlong[own] * dot(out_, uAlong[own]);
          if (own == ${HEM}) {
            vec3 turns = mat3(skinMatrix) * out_;
            swung.xz += drape.y * uTwirl.z * vec2(turns.z, -turns.x);
          }
          out_ = mat3(skinMatrix) * vec3(out_.x, out_.y, out_.z * uInside[own].w);
          out_ /= max(length(out_), 0.0001);
          if (own == ${HEM}) swung += out_ * max(-swung.y, 0.0) * ${WIDER};
          float off = dot(swung, out_);
          swung -= out_ * min(off, 0.0);
          objectNormal = normalize(objectNormal + vec3(0.0, max(off, 0.0) / ${BENDS}, 0.0));` : ''}
        }
        ${cloth ? /* glsl */ `if (uThighs[0].w > 0.0 && (free || first == ${HEM} && drape.y > drape.z + drape.w)) {
          // What lies on a thigh goes up with it. Of a shirt that is only what lies on top of it: the rest stays at the hips.
          // And not at all where the shirt goes into the skirt: there both stay on the hips, or one could look in between them.
          float band_ = ${own ? `free ? smoothstep(${FREE[0].toFixed(3)}, ${(FREE[0] + FREE[1]).toFixed(3)}, uCut.y - position.y) : smoothstep(0.0, ${BLOUSES}, position.y - uCut.y)` : '1.0'};
          vec3 above = mat3(bindMatrixInverse * getBoneMatrix(${B.pelvis}.0) * bindMatrix) * vec3(0.0, 1.0, 0.0);
          for (int i = 0; i < 2; i++) {
            vec4 hip = uThighs[2 * i];
            vec3 thigh = uThighs[2 * i + 1].xyz - hip.xyz;
            vec3 from_ = worn + swung - hip.xyz;
            float down = dot(from_, thigh) / dot(thigh, thigh);
            from_ -= thigh * down;
            float far = max(length(from_), 0.0001);
            float thick = mix(hip.w, uThighs[2 * i + 1].w, down);
            float up = free ? 0.0 : smoothstep(-0.7, -0.2, dot(thigh, above) / length(thigh));
            float lap = mix(1.0, smoothstep(-0.1, 0.35, dot(from_, above) / far), up);
            float near_ = ${own ? 'free ? smoothstep(0.1, 0.35, down) : smoothstep(-0.1, 0.1, down)' : 'smoothstep(0.1, 0.35, down)'};
            swung += from_ * (band_ * lap * near_ * max(thick + (free ? ${OVER_SKIRT} : ${own ? OVER_SKIRT + OVER : OVER}) - far, 0.0) / far);
            swung -= thigh * (band_ * up * step(far, 2.0 * thick) * max(down - mix(${LAP[0]}, ${LAP[1]}, lap), 0.0));
          }
        }` : ''}`)
      .replace('#include <skinning_vertex>', /* glsl */ `#include <skinning_vertex>
        transformed += worn - skin_ + swung;`);
  };
  m.customProgramCacheKey = () => `${name}drape${cloth ? 'd' : ''}${own ? 's' : ''}`;
}
