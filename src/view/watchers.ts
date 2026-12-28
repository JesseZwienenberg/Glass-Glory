/**
 * People who watch: the people of `bodies.ts` with very few triangles, everybody in a build, clothes and a posture of their own. They
 * are bent once, when their place is made, and all of them go into one mesh, so a full stand is one draw call. Whatever moves is
 * moved by the graphics card: heads follow the ball, and hands come together for a good point.
 */
import * as THREE from 'three';
import { facesOf } from '../data/faces.ts';
import { STUFF, bodies, type Baked } from './bodies.ts';
import { skinOf, tintOf } from './faces.ts';
import { B, grow, inside, normals, orient, restFrames, type Build, type Joints } from './figure.ts';
import { world } from './fx.ts';
import { reach } from './pose.ts';
import { crowdPicture } from './skin.ts';

/** `y` is the floor under their feet, and `seat` how high they sit above it: without it they stand. They look towards `turn`. */
export interface Watcher { x: number; y: number; z: number; turn: number; seat?: number }

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const { clamp } = THREE.MathUtils;
const pick = <T>(rnd: () => number, from: readonly T[]): T => from[Math.floor(rnd() * from.length) % from.length]!;

// ---- Who they are

interface Somebody extends Build { coat: string; long: boolean; trousers: string; shoes: string }

const TROUSERS = ['#2b3548', '#1c1e24', '#3d4c66', '#4a4e57', '#8a7d68', '#232833', '#5d6f8c'];
const SHOES = ['#e6e6e3', '#1d1e21', '#6a4a33', '#c9c9c6'];

/** `long` is how many of them wear long sleeves. */
function somebody(rnd: () => number, coats: readonly string[], long: number): Somebody {
  const woman = rnd() < 0.45;
  const { id: face, hair } = pick(rnd, facesOf(woman));
  return {
    woman, face, hair, height: (woman ? 1.68 : 1.8) + 0.16 * (rnd() - 0.5), girth: 0.88 + 0.36 * rnd() ** 1.5, shoulders: (woman ? 0.92 : 1) + 0.14 * (rnd() - 0.4),
    belly: woman ? 0 : Math.max(0, rnd() * 1.5 - 0.7), stance: 0.9 + 0.2 * rnd(),
    coat: pick(rnd, coats), long: rnd() < long, trousers: pick(rnd, TROUSERS), shoes: pick(rnd, SHOES),
  };
}

// ---- How they sit and stand

interface Posture {
  /** How far the hips and the chest lean forward, and how far the head looks down. */
  hips: number; chest: number; nod: number;
  /** The left wrist, for somebody of 1.8 m: metres from the middle of the knees, of the hips or of the chest. */
  from: 'knees' | 'hips' | 'chest'; left: readonly [number, number, number];
  /** The right one, when that is not the mirror image. */
  right?: readonly [number, number, number];
  /** Where the elbows go, and how far the palms turn inwards. */
  elbow: readonly [number, number, number]; palm: number;
  /** How far the feet are apart, and how far the knees are drawn in. */
  wide: number; tuck: number;
}

const SITTING: readonly Posture[] = [
  // Elbows on the knees, hands together.
  { hips: 0.3, chest: 0.72, nod: 0.05, from: 'knees', left: [0.045, 0.02, 0.05], elbow: [0.9, -0.5, -0.2], palm: 0.9, wide: 0.17, tuck: 0.06 },
  // Upright, with the hands on the legs.
  { hips: -0.1, chest: 0.1, nod: 0.08, from: 'knees', left: [0.13, 0.12, -0.14], elbow: [0.7, -0.4, -0.7], palm: 0.2, wide: 0.14, tuck: 0.02 },
  // Against the back of a chair, arms crossed.
  { hips: -0.22, chest: -0.06, nod: 0.08, from: 'chest', left: [-0.07, -0.03, 0.225], right: [0.05, -0.08, 0.25], elbow: [0.6, -0.9, -0.1], palm: 1.2, wide: 0.12, tuck: -0.12 },
];
const STANDING: readonly Posture[] = [
  { hips: 0, chest: -0.02, nod: 0.08, from: 'chest', left: [-0.07, -0.03, 0.225], right: [0.05, -0.08, 0.25], elbow: [0.6, -0.9, -0.1], palm: 1.2, wide: 0.13, tuck: 0 },
  // Hands in their pockets.
  { hips: 0.02, chest: 0.04, nod: 0.1, from: 'hips', left: [0.2, 0.02, 0.06], elbow: [0.6, 0, -0.9], palm: 0.6, wide: 0.12, tuck: 0 },
];
/** Hands together in front of the chest. */
const CLAPPING: Posture = { hips: 0, chest: 0.06, nod: -0.02, from: 'chest', left: [0.035, 0.1, 0.33], elbow: [0.8, -0.8, -0.1], palm: 0.9, wide: 0.15, tuck: 0.02 };

/** Puts the bones in place for somebody with their feet on the floor at 0 and their hips above the origin, looking at positive z. */
function bend(r: Joints, seat: number | undefined, p: Posture): { bones: THREE.Matrix4[]; neck: THREE.Vector3 } {
  const j = (name: string): THREE.Vector3 => r[name]!;
  const s = j('crown').y / 1.72;
  const rest = restFrames(r, false);
  const bones = rest.map(() => new THREE.Matrix4());
  const put = (bone: number, at: THREE.Vector3, turn: THREE.Matrix4): void => { bones[bone]!.copy(turn).setPosition(at); };
  const between = (a: THREE.Matrix4, b: THREE.Matrix4): THREE.Matrix4 =>
    new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(a).slerp(new THREE.Quaternion().setFromRotationMatrix(b), 0.5));
  const next = (to: string, from: string, turn: THREE.Matrix4, at: THREE.Vector3): THREE.Vector3 => j(to).clone().sub(j(from)).applyMatrix4(turn).add(at);

  const middle = V(0, (j('hipL').y + j('hipR').y) / 2);
  const hips = V(0, seat === undefined ? middle.y - 0.006 : seat + 0.09 * s);
  const [pelvis, chest, head] = [p.hips, p.chest, p.nod].map((x) => new THREE.Matrix4().makeRotationX(x)) as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4];
  const spine = between(pelvis, chest);
  const up = between(chest, head);
  const low = (name: string): THREE.Vector3 => j(name).clone().sub(middle).applyMatrix4(pelvis).add(hips);
  put(B.pelvis, low('pelvis'), pelvis);
  const waist = low('spine');
  put(B.spine, waist, spine);
  const ribs = next('chest', 'spine', spine, waist);
  put(B.chest, ribs, chest);
  const neck = next('neck', 'chest', chest, ribs);
  put(B.neck, neck, up);
  const top = next('head', 'neck', up, neck);
  put(B.head, top, head);
  for (const [bone, name] of [[B.eyeL, 'eyeL'], [B.eyeR, 'eyeR'], [B.lids, 'eyeL'], [B.jaw, 'jaw']] as const) put(bone, next(name, 'head', head, top), head);

  const thigh = j('hipL').distanceTo(j('kneeL'));
  const knees: THREE.Vector3[] = [];
  for (const [side, o, S] of [[1, 0, 'L'], [-1, 10, 'R']] as const) {
    const hip = low(`hip${S}`);
    const ankle = V(side * p.wide * s, j(`ankle${S}`).y, seat === undefined ? 0.01 : thigh * 0.96 - p.tuck * s);
    const knee = V();
    reach(hip, ankle, thigh, j(`kneeL`).distanceTo(j('ankleL')), seat === undefined ? V(side * 0.1, 0, 1) : V(side * 0.15, 1, 0.8), knee);
    knees.push(knee);
    const front = V(side * 0.15, 0.2, 1);
    orient(bones[B.thighL + o]!, hip, hip.clone().sub(knee), seat === undefined ? front : V(side * 0.1, 1, 0.3));
    orient(bones[B.shinL + o]!, knee, knee.clone().sub(ankle), front);
    const out = V(Math.sin(side * 0.25), 0, Math.cos(0.25));
    orient(bones[B.footL + o]!, ankle, V(0, 1), out);
    const sole = j(`ball${S}`).clone().sub(j(`ankle${S}`));
    orient(bones[B.toeL + o]!, ankle.clone().addScaledVector(out, Math.hypot(sole.x, sole.z)).setY(j(`ball${S}`).y), V(0, 1), out);
  }

  const origin = p.from === 'hips' ? hips : p.from === 'chest' ? ribs.clone().addScaledVector(V(0, 1).applyMatrix4(chest), 0.1 * s) : V().addVectors(knees[0]!, knees[1]!).multiplyScalar(0.5);
  for (const [side, o, S] of [[1, 0, 'L'], [-1, 10, 'R']] as const) {
    const clav = next(`clav${S}`, 'chest', chest, ribs);
    put(B.clavL + o, clav, chest);
    const shoulder = next(`shoulder${S}`, `clav${S}`, chest, clav);
    const [x, y, z] = side < 0 && p.right ? p.right : [side * p.left[0], p.left[1], p.left[2]];
    const wrist = V(x, y, z).multiplyScalar(s).add(origin);
    const pole = V(side * p.elbow[0], p.elbow[1], p.elbow[2]).applyMatrix4(chest);
    const elbow = V();
    reach(shoulder, wrist, j('shoulderL').distanceTo(j('elbowL')), j('elbowL').distanceTo(j('wristL')), pole, elbow);
    const front = inside(shoulder, elbow, wrist, V());
    if (front.lengthSq() < 1e-7) front.copy(pole).negate();
    bones[B.armBL + o]!.copy(orient(bones[B.armAL + o]!, shoulder, shoulder.clone().sub(elbow), front));
    bones[B.foreBL + o]!.copy(orient(bones[B.foreAL + o]!, elbow, elbow.clone().sub(wrist), front));
    // The hand lies on the forearm as in the body as it was made, and turns along with it.
    const hand = rest[B.foreAL + o]!.clone().invert().multiply(rest[B.handL + o]!);
    const turn = new THREE.Matrix4().makeRotationY(side * p.palm);
    bones[B.foreBL + o]!.multiply(new THREE.Matrix4().makeRotationY(side * p.palm * 0.6));
    bones[B.handL + o]!.copy(bones[B.foreAL + o]!).multiply(turn).multiply(hand).setPosition(wrist);
  }
  return { bones: bones.map((m, i) => m.multiply(rest[i]!.invert())), neck };
}

// ---- What they are made of

/** The corners and triangles of everything that somebody wears, what each corner is made of, and how far it stands out from the body. */
interface Cut { src: number[]; tri: number[]; weld: Uint32Array; stuff: number[]; out: number[] }
const cuts = new Map<string, Cut>();
const HAND = new Set<number>([B.handL, B.handR]);

/** How much of a corner goes along with these bones, from 0 to 1. */
const share = (from: Baked, corner: number, bones: Set<number>): number =>
  [0, 1, 2, 3].reduce((n, q) => n + (bones.has(from.bone[4 * corner + q]!) ? from.weight[4 * corner + q]! / 255 : 0), 0);

function cut(from: Baked, face: string, long: boolean): Cut {
  const key = `${face} ${long}`;
  const had = cuts.get(key);
  if (had) return had;
  const c: Cut = { src: [], tri: [], weld: new Uint32Array(0), stuff: [], out: [] };
  const known = new Map<number, number>();
  const chest = new Set<number>([B.chest, B.clavL, B.clavR]);
  for (const name of [`head-${face}`, 'arms', 'legs', 'socks', 'shirt', 'under', 'shoes', ...(from.parts.bust ? ['bust'] : [])]) {
    const part = from.parts[name]!;
    for (let t = part.crowd[0]; t < part.crowd[0] + part.crowd[1]; t += 3) {
      const three = [0, 1, 2].map((i) => from.crowd[t + i]!);
      // Trousers and sleeves are the leg and the arm, a little thicker.
      const sleeve = long && name === 'arms' && Math.min(...three.map((at) => share(from, at, HAND))) <= 0.5;
      const stuff = sleeve ? STUFF.shirt : name === 'legs' || name === 'socks' ? STUFF.shorts : part.stuff;
      for (const at of three) {
        const same = at * 2 + (sleeve ? 1 : 0);
        let n = known.get(same);
        if (n === undefined) {
          n = c.src.push(at) - 1;
          known.set(same, n);
          c.stuff.push(stuff);
          // What is under the collar must not come through it.
          c.out.push(sleeve ? 0.009 : name === 'legs' ? 0.017 : name === 'socks' ? 0.01 : part.stuff === STUFF.head ? -0.012 * share(from, at, chest) : 0);
        }
        c.tri.push(n);
      }
    }
  }
  c.weld = Uint32Array.from(c.src, (at, i) => 2 * from.weld[at]! + (long && c.stuff[i] === STUFF.shirt ? 1 : 0));
  cuts.set(key, c);
  return c;
}

/** Four corners at a time, in one row for everybody. */
class Rows {
  pos: number[] = []; uv: number[] = []; nor: number[] = []; col: number[] = []; cheer: number[] = []; who: number[] = []; rise: number[] = []; part: number[] = []; idx: number[] = [];
}

const HANDS: Record<number, number> = { [B.handL]: 1, [B.foreBL]: 0.7, [B.foreAL]: 0.3, [B.handR]: -1, [B.foreBR]: -0.7, [B.foreAR]: -0.3 };

function add(to: Rows, w: Watcher, who: Somebody, rnd: () => number): void {
  const { from, face, rest, corners } = grow(who);
  const c = cut(from, face, who.long);
  const n = c.src.length;
  const body = corners(c.src);
  const out = normals(body, c.tri, c.weld);
  const [p, a, b, v] = [V(), V(), V(), V()];
  const wrists = [rest.wristL!, rest.wristR!];
  const palms = [rest.middleL!, rest.middleR!].map((m, i) => m.clone().sub(wrists[i]!).normalize());
  for (let i = 0; i < n; i++) {
    p.fromArray(body, 3 * i).addScaledVector(v.fromArray(out, 3 * i), c.out[i]!);
    if (share(from, c.src[i]!, HAND) > 0.5) {
      // With this few triangles fingers are thorns: a hand is a little closed, and its fingers are together.
      const side = p.x > 0 ? 0 : 1;
      p.sub(wrists[side]!);
      const along = p.dot(palms[side]!);
      p.addScaledVector(palms[side]!, -along).multiplyScalar(0.72).addScaledVector(palms[side]!, along * 0.8).add(wrists[side]!);
    }
    p.toArray(body, 3 * i);
  }
  const { faces, crowd } = bodies();
  const color: Record<number, THREE.Color> = {
    [STUFF.skin]: skinOf(faces[face]!, who.skin), [STUFF.head]: tintOf(faces[face]!, who.skin), [STUFF.shirt]: new THREE.Color(who.coat), [STUFF.shorts]: new THREE.Color(who.trousers),
    [STUFF.shoe]: new THREE.Color(who.shoes),
  };
  /** Where their face is on the picture of all faces. The place after the last one is white, for everything else. */
  const cell = Object.keys(faces).indexOf(face);
  const onSheet = (n: number, u: number, v: number): [number, number] => [((n % crowd.row) + u) / crowd.row, (Math.floor(n / crowd.row) + v) / crowd.rows];
  const white = onSheet(Object.keys(faces).length, 0.5, 0.5);

  const stands = w.seat === undefined;
  const calm = bend(rest, w.seat, stands ? pick(rnd, STANDING) : pick(rnd, SITTING));
  // Some get up from their seats, but only for the best points.
  const rises = !stands && rnd() < 0.3;
  const glad = bend(rest, rises ? undefined : w.seat, CLAPPING);
  const place = new THREE.Matrix4().makeRotationY(w.turn).setPosition(w.x, w.y, w.z);
  if (rises) glad.bones.forEach((m) => m.premultiply(new THREE.Matrix4().makeTranslation(0, 0, 0.12)));
  if (rises) glad.neck.z += 0.12;
  for (const p of [calm, glad]) {
    for (const m of p.bones) m.premultiply(place);
    p.neck.applyMatrix4(place);
  }
  const first = to.pos.length / 3;
  const at = new Float32Array(3 * n);
  const start = rises ? 0.52 + 0.15 * rnd() : 0.04 + 0.4 * rnd();
  const phase = rnd();
  for (let i = 0; i < n; i++) {
    const s = c.src[i]!;
    p.fromArray(body, 3 * i);
    a.set(0, 0, 0);
    b.set(0, 0, 0);
    let [head, hand] = [0, 0];
    for (let q = 0; q < 4; q++) {
      const k = from.weight[4 * s + q]! / 255;
      if (!k) continue;
      const bone = from.bone[4 * s + q]!;
      a.addScaledVector(v.copy(p).applyMatrix4(calm.bones[bone]!), k);
      b.addScaledVector(v.copy(p).applyMatrix4(glad.bones[bone]!), k);
      head += bone === B.head || bone >= B.eyeL ? k : bone === B.neck ? 0.45 * k : 0;
      hand += (HANDS[bone] ?? 0) * k;
    }
    // Whoever sits, sits on their shirt.
    if (c.stuff[i] === STUFF.shirt && !stands) {
      const plank = w.y + w.seat! + 0.01;
      a.y = Math.max(a.y, plank);
      if (!rises) b.y = Math.max(b.y, plank);
    }
    a.toArray(at, 3 * i);
    to.cheer.push(b.x - a.x, b.y - a.y, b.z - a.z);
    const stuff = c.stuff[i]!;
    const least = stuff === STUFF.skin || stuff === STUFF.head ? 0.65 : 0.35;
    const light = least + ((1 - least) * from.light[s]!) / 255;
    const tone = color[stuff]!;
    if (stuff === STUFF.head) to.uv.push(...onSheet(cell, clamp((from.uv[2 * s]! / 65535) * faces[face]!.wide, 0.01, 0.99), clamp(from.uv[2 * s + 1]! / 65535 / crowd.shown, 0.01, 0.99)));
    else to.uv.push(...white);
    to.col.push(tone.r * light, tone.g * light, tone.b * light);
    to.who.push(calm.neck.x, calm.neck.z, w.turn, phase);
    to.rise.push(glad.neck.x - calm.neck.x, glad.neck.z - calm.neck.z);
    to.part.push(head, hand, clamp((a.y - w.y - (w.seat ?? 0.5)) / 0.8, 0, 1), start);
  }
  for (const x of at) to.pos.push(x);
  // A thin piece with the same triangle on both sides looks nowhere, and that is a hole in the picture.
  const nor = normals(at, c.tri, c.weld);
  for (let i = 0; i < 3 * n; i += 3) {
    const flat = Math.hypot(nor[i]!, nor[i + 1]!, nor[i + 2]!) < 0.5;
    to.nor.push(flat ? Math.sin(w.turn) : nor[i]!, flat ? 0.1 : nor[i + 1]!, flat ? Math.cos(w.turn) : nor[i + 2]!);
  }
  for (const i of c.tri) to.idx.push(first + i);
}

// ---- What moves

const VERTEX = /* glsl */ `
  attribute vec3 cheer; attribute vec4 who, part; attribute vec2 rise;
  uniform float uTime, uCheer; uniform vec3 uBall;
`;
/** Everybody starts and stops clapping at a moment of their own, in their own rhythm. */
const TURN = /* glsl */ `
  float glad = smoothstep(part.w, part.w + 0.3, uCheer);
  vec2 neckAt = who.xy + rise * glad, toBall = uBall.xz - neckAt;
  float look = clamp(mod(atan(toBall.x, toBall.y) - who.z + 0.12 * sin(uTime * 0.37 + who.w * 40.0) + PI, PI2) - PI, -1.15, 1.15) * 0.85 * part.x;
  mat2 facing = mat2(cos(look), -sin(look), sin(look), cos(look));
`;

function material(): THREE.MeshStandardMaterial {
  const m = world(new THREE.MeshStandardMaterial({ map: crowdPicture(), vertexColors: true, roughness: 0.88, envMapIntensity: 0.8 }));
  const [first, name] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    s.vertexShader = VERTEX + s.vertexShader
      .replace('#include <beginnormal_vertex>', `${TURN}\n#include <beginnormal_vertex>\nobjectNormal.xz = facing * objectNormal.xz;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        transformed += cheer * glad;
        transformed.xz = neckAt + facing * (transformed.xz - neckAt);
        transformed.xz += vec2(cos(who.z), -sin(who.z)) * (part.y * glad * 0.075 * (0.5 + 0.5 * sin(uTime * (19.0 + 5.0 * who.w) + who.w * 50.0)) + part.z * 0.012 * sin(uTime * 0.7 + who.w * 30.0));
        transformed.y += part.z * 0.004 * sin(uTime * 1.5 + who.w * 20.0);`);
  };
  m.customProgramCacheKey = () => `${name}watch`;
  return m;
}

/** Everybody at these places. `coats` are the colours to choose from, and `long` is how many of them wear long sleeves. */
export function crowdOf(spots: readonly Watcher[], coats: readonly string[], rnd: () => number, long = 0.6): THREE.BufferGeometry {
  const to = new Rows();
  for (const w of spots) add(to, w, somebody(rnd, coats, long), rnd);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(to.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(to.uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(to.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(to.col, 3));
  g.setAttribute('cheer', new THREE.Float32BufferAttribute(to.cheer, 3));
  g.setAttribute('who', new THREE.Float32BufferAttribute(to.who, 4));
  g.setAttribute('rise', new THREE.Float32BufferAttribute(to.rise, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(to.part, 4));
  g.setIndex(to.idx);
  return g;
}

/** The same people in one mesh, moving. */
export const watchers = (...who: Parameters<typeof crowdOf>): THREE.Mesh => new THREE.Mesh(crowdOf(...who), material());
