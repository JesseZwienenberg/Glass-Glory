/**
 * A tournament in a full arena: a court on a dark floor, boards of light around it, stands, a car, seats for the players and the umpire. Everything that
 * makes one arena look different from another is in its `Arena`: `ahoy.ts` is one of them, and the others are in `arenas.ts`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture } from '../court.ts';
import { shared, world } from '../fx.ts';
import { brand, shapeOf, type Brand } from './brands.ts';
import { barBetween, benches, floor, halos, onlyDirect, people, Place, Props, sign, turfTexture, type Turf } from './kit.ts';
import { stands, type Block } from './stands.ts';
import type { Venue } from './venue.ts';

/** Somebody on the boards. `foot` is the colour of the board at our own feet when it is another one: two of them lie side by side. */
export interface Ad { id: Brand; ground?: string; ink?: string; foot?: string | readonly [string, string] }

/** The light in an arena, as a `Venue` wants it. */
export type Light = Pick<Venue, 'background' | 'fog' | 'lamps' | 'around' | 'shadows' | 'grade' | 'chill'> & Partial<Pick<Venue, 'day' | 'open' | 'horizon'>> & {
  /** The colour of the haze around every lamp, as `r,g,b`. */
  haze: string;
  /** The small coloured lamps under the roof, when they are another colour than the haze. */
  pins?: string;
  /** How bright the lamps themselves are. */
  lamp: number;
  /** What steel and glass reflect. */
  walls: string;
};

export interface Arena {
  /** On the net. */
  net: string;
  /** Beside those letters, when it isn't the airline. */
  netSide?: Brand;
  turf: Turf;
  floor: { dark: string; glow: readonly [string, string]; speckle?: string };
  light: Light;
  stands: readonly Block[];
  seats: { step: string; seat: string; stair: readonly [string, string] };
  /** Who is on the boards of light, one after the other. */
  ads: readonly Ad[];
  /** On the floor: in the corner next to our glass, and beside the court on our side of the net and on theirs. */
  names: { corner: Brand; side: readonly [Brand, Brand]; ink?: string };
  cars: readonly [string, string];
  /** Seats for the players, and the sides of their benches. */
  chairs: readonly [string, string];
  posts: string;
  gates: string;
  glass: string;
  line?: Venue['line'];
  /** Whatever else there is. */
  more?(k: { place: Place; lit: Props; glow: Props; far: Props }): void;
}

const CORNERS: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
/** How far from the middle the boards stand, behind the court and beside it. No camera gets further aside than 12.6. */
export const END = 13.6;
export const SIDE = 13.3;
const BLACK = '#0a0b0f';
/** For how many seconds a name stays on the boards. */
const STAYS = 15;
/** One name on a board: metres from one to the next, and how high the board is. */
const EACH = 5;
const HIGH = 1.05;

/** All names below each other. A board shows one row of it, over and over. */
const rolls = (ads: readonly Ad[], wide: number, high: number, foot = false): THREE.CanvasTexture => {
  const h = Math.round((1024 * high) / wide);
  const t = canvasTexture(1024, h * ads.length, (c) => ads.forEach(({ id, ground = '#07080b', ink = '#ffffff', foot: other = ground }, i) => {
    const [left, right] = !foot ? [ground, ground] : typeof other === 'string' ? [other, other] : other;
    c.fillStyle = left;
    c.fillRect(0, i * h, 1024, h);
    if (right !== left) {
      c.fillStyle = right;
      c.beginPath();
      for (const [x, y] of [[700, i], [1024, i], [1024, i + 1], [660, i + 1]] as const) c.lineTo(x, y * h);
      c.fill();
    }
    // A sign that is nearly as high as it is wide may fill more of the board.
    brand(c, id, 512, (i + 0.5) * h, 1024 * 0.76, h * (shapeOf(id) < 5 ? 0.8 : 0.54), ink, left);
  }));
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** A board that looks at positive z, for a row of such a picture. */
function board(long: number, high: number, each: number, of: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(long, high);
  const uv = g.getAttribute('uv');
  // A name in the middle, whatever the length.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((uv.getX(i) - 0.5) * long) / each + 0.5, 1 - (1 - uv.getY(i)) / of);
  return g;
}

/** A shape along x that has another height and width at every place: `at` has x, half the width below and above, and the lowest and highest y. */
function hull(at: readonly (readonly [number, number, number, number, number])[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const ring = ([x, low, high, y0, y1]: readonly [number, number, number, number, number]): [number, number, number][] => {
    const y = y0 + (y1 - y0) * 0.55;
    return [[x, y0, low * 0.94], [x, y, low], [x, y1 - 0.03, high], [x, y1, high * 0.86], [x, y1, -high * 0.86], [x, y1 - 0.03, -high], [x, y, -low], [x, y0, -low * 0.94]];
  };
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); };
  const rings = at.map(ring);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 8; k++) quad(rings[i]![k]!, rings[i + 1]![k]!, rings[i + 1]![(k + 1) % 8]!, rings[i]![(k + 1) % 8]!);
  for (const [r, turn] of [[rings[0]!, 1], [rings.at(-1)!, 0]] as const) for (let k = 1; k < 7; k++) {
    const [a, b] = turn ? [r[k + 1]!, r[k]!] : [r[k]!, r[k + 1]!];
    pos.push(...r[0]!, ...a, ...b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** The car of the sponsor, with its nose towards `turn` (0 is positive x). */
function car(place: Place, lit: Props, glow: Props, x: number, z: number, turn: number, paint: string, plate: THREE.Mesh): void {
  const there = <T extends THREE.BufferGeometry>(g: T): T => g.rotateY(turn).translate(x, 0, z) as T;
  const light = (_x: number, y: number): number => 0.55 + 0.6 * Math.min(1, y / 1.3);
  lit.add(there(hull([[-2.3, 0.8, 0.72, 0.42, 1.0], [-2.1, 0.92, 0.84, 0.3, 1.08], [-1.2, 0.95, 0.88, 0.26, 1.04], [0.75, 0.95, 0.86, 0.26, 0.98], [1.55, 0.94, 0.8, 0.27, 0.9], [2.15, 0.88, 0.7, 0.3, 0.76], [2.34, 0.72, 0.6, 0.36, 0.62]])), paint, light);
  lit.add(there(hull([[-2.12, 0.78, 0.62, 1.0, 1.12], [-1.5, 0.82, 0.62, 1.0, 1.5], [-0.5, 0.84, 0.64, 1.0, 1.62], [0.15, 0.84, 0.62, 0.96, 1.56], [1.15, 0.78, 0.7, 0.9, 0.98]])), '#0c1013');
  lit.add(there(hull([[-1.72, 0.6, 0.56, 1.36, 1.5], [-0.6, 0.64, 0.6, 1.5, 1.66], [0.1, 0.6, 0.56, 1.46, 1.58]])), paint, light);
  for (const [dx, s] of [[-1.42, -1], [-1.42, 1], [1.42, -1], [1.42, 1]] as const) {
    const wheel = (r: number, w: number, at: number): THREE.BufferGeometry => there(new THREE.CylinderGeometry(r, r, w, 18).rotateX(Math.PI / 2).translate(dx, 0.35, s * at));
    lit.add(wheel(0.35, 0.24, 0.85), '#08090a').add(wheel(0.23, 0.25, 0.86), '#6b5a48');
  }
  lit.add(there(new THREE.BoxGeometry(0.1, 0.17, 1.15).translate(2.31, 0.42, 0)), '#07080a');
  for (const s of [-1, 1]) {
    // Three little triangles in every lamp become one slanted strip from here.
    glow.add(there(new THREE.BoxGeometry(0.1, 0.045, 0.34).rotateX(s * -0.25).translate(2.2, 0.68, s * 0.62)), '#eef4ff', undefined, 2.6);
    lit.add(there(new THREE.BoxGeometry(0.14, 0.1, 0.2).translate(0.75, 1.06, s * 0.98)), paint);
  }
  glow.add(there(new THREE.BoxGeometry(0.05, 0.05, 1.5).translate(-2.3, 0.86, 0)), '#ff2a22', undefined, 1.3);
  const m = plate.clone();
  m.rotation.y = turn;
  m.position.set(x, 0, z);
  place.put(m);
}

/** The ring of stands above the first one: the wall under it, and above it a gallery with its bars, warm in the dark. */
export function gallery(lit: Props, glow: Props, warm: readonly [string, string], strength = 0.42, ends = false): void {
  // Together with the ring that it carries: that is one, or its ends are blocks of their own.
  const one = (build: () => void): void => { ends ? build() : lit.whole(() => glow.whole(build)); };
  one(() => { for (const s of [-1, 1]) {
    lit.box(s * 21.2, 2.1, 0, 0.5, 4.2, 16.8, '#0c0b14');
    lit.box(s * 28.5, 9.45, 0, 0.3, 1.5, 16.8, '#0b0a18');
    for (const z of [-16.4, 16.4]) lit.box(s * 21.2, 2.1, z, 0.5, 4.2, 15.2, '#0c0b14').box(s * 28.5, 9.45, z, 0.3, 1.5, 15.2, '#0b0a18');
    for (let z = -22; z <= 22; z += 4) {
      if (Math.abs(Math.abs(z) - 8.5) < 1.6) continue;
      glow.add(new THREE.PlaneGeometry(2.9, 0.7).rotateY((-s * Math.PI) / 2).translate(s * 28.45, 8.35, z), warm[Math.abs(z) % 3 === 1 ? 1 : 0], undefined, strength);
    }
  } });
}

/** A picture that hangs or stands at both ends, in memory once. */
export function atBothEnds(place: Place, one: THREE.Mesh, x: number, y: number, z: number, stuff: 'hard' | 'cloth'): void {
  for (const side of [-1, 1]) {
    const m = one.clone();
    m.position.set(side * -x, y, side * z);
    if (side > 0) m.rotation.y = Math.PI;
    place.solid(m, stuff);
  }
}

/** What such a picture hangs on, `w` metres wide and with its top at `y`: two cables up to the steel under the roof, or to whatever is `to` metres high. */
export function cables(lit: Props, x: number, w: number, y: number, to = 16.4): void {
  for (const e of [-1, 1]) for (const s of [-1, 1]) lit.of(null, () => lit.bar([e * -x + s * w * 0.42, y - 0.1, e * 25], [e * -x + s * w * 0.42, to, e * (to > 16 ? 25.9 : 25)], 0.035, '#1c1d24'));
}

/** The steel of the hall above, which is hardly there, with rows of small lamps. High cameras look down past it. */
function roofOf(place: Place, violet: string): THREE.Group {
  const beams: THREE.BufferGeometry[] = [];
  const pins: { white: THREE.BufferGeometry[]; violet: THREE.BufferGeometry[] } = { white: [], violet: [] };
  for (const z of [-26, -19, -12, -5, 5, 12, 19, 26]) beams.push(new THREE.BoxGeometry(64, 0.3, 0.3).translate(0, 17.5, z), new THREE.BoxGeometry(64, 0.12, 0.12).translate(0, 16.4, z));
  for (const x of [-22, -11, 0, 11, 22]) beams.push(new THREE.BoxGeometry(0.3, 0.3, 58).translate(x, 17.8, 0));
  const pin = (to: THREE.BufferGeometry[], x: number, y: number, z: number, r: number): void => { to.push(new THREE.SphereGeometry(r, 7, 5).translate(x, y, z)); };
  for (const e of [-1, 1]) {
    for (const x of [-4.6, -3.2, -2.4, -1.4, -0.6, 0.4, 1.2, 2.8]) pin(pins.violet, x * e, 15.2, e * 24, 0.11);
    for (let i = 0; i < 11; i++) pin(pins.white, -20 + i * 4 + (i % 3) * 0.5, 16.1, e * (12 + (i % 2) * 7), 0.09 + 0.03 * (i % 3));
    for (let i = 0; i < 9; i++) pin(pins.white, e * 21.5, 16.1, -24 + i * 6, 0.12);
  }
  const roof = new THREE.Group();
  const bright = (color: string, k: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false });
  roof.add(...([[beams, bright('#10111b', 1)], [pins.white, bright('#eef0ff', 3)], [pins.violet, bright(violet, 3)]] as const).map(([all, m]) => onlyDirect(new THREE.Mesh(mergeGeometries(all), m))));
  place.group.add(roof);
  return roof;
}

export function arena(a: Arena): Venue {
  const place = new Place();
  const lit = new Props();
  const glow = new Props();
  const far = new Props();
  const { light } = a;
  const outside = light.day || light.open;
  place.put(floor(a.floor.dark, a.floor.glow, { roughness: 0.8, metalness: 0, ...(a.floor.speckle ? { speckle: a.floor.speckle } : {}) }));

  stands(place, lit, a.stands, a.seats);
  // Rails in front of the first rows.
  for (const b of a.stands) {
    if (b.y > 2) continue;
    const [long, at] = [b.to - b.from, b.side * (b.at - 0.15)];
    lit.whole(() => {
      for (const y of [b.y + 0.5, b.y + 0.9]) b.along === 'x' ? lit.box((b.from + b.to) / 2, y, at, long, 0.035, 0.035, '#30323c') : lit.box(at, y, (b.from + b.to) / 2, 0.035, 0.035, long, '#30323c');
      // On posts, some two metres apart.
      const n = Math.round(long / 2);
      for (let i = 0; i <= n; i++) {
        const s = b.from + 0.02 + ((long - 0.04) * i) / n;
        lit.box(b.along === 'x' ? s : at, (b.y + 0.92) / 2, b.along === 'x' ? at : s, 0.045, b.y + 0.92, 0.045, '#30323c');
      }
    });
  }
  // Where everybody comes in: dark, with a light on the stairs.
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    lit.box(s * 13.6, 1.1, e * 13.3, 0.9, 2.2, 0.5, '#0d1020');
    if (!light.day) glow.add(new THREE.BoxGeometry(0.12, 0.5, 0.12).translate(s * 13.1, 2.0, e * 13), '#3a4bff', undefined, 1.8);
  }

  // The boards of light around the floor.
  const roll = rolls(a.ads, EACH, HIGH);
  const screen = world(new THREE.MeshBasicMaterial({ map: roll }));
  const wall = (g: THREE.BufferGeometry, z: number): void => {
    place.solid(onlyDirect(new THREE.Mesh(g, screen)), 'hard', z);
  };
  for (const s of [-1, 1] as const) {
    const y = HIGH / 2 + 0.04;
    wall(board(2 * SIDE - 1.2, HIGH, EACH, a.ads.length).rotateY(s < 0 ? 0 : Math.PI).translate(0, y, s * END), s * END);
    wall(board(2 * END - 1.8, HIGH, EACH, a.ads.length).rotateY((-s * Math.PI) / 2).translate(s * SIDE, y, 0), 0);
    lit.box(0, y - 0.01, s * (END + 0.16), 2 * SIDE - 1.2, HIGH + 0.06, 0.28, BLACK).box(s * (SIDE + 0.16), y - 0.01, 0, 0.28, HIGH + 0.06, 2 * END - 1.8, BLACK);
  }

  // The four lamps: a bar of light on a thin arm that bends out from the fence and back over the court.
  const lamps: [number, number, number][] = [];
  const shining = world(new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4f6ff').multiplyScalar(light.lamp) }));
  const black = world(new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.6, metalness: 0.4 }));
  for (const [sx, sz] of CORNERS) {
    const z = sz * 5.4;
    const way = new THREE.CatmullRomCurve3([[5.12, 0], [5.13, 2.9], [5.9, 4.3], [6.35, 5.6], [6.1, 6.8], [5.2, 7.5]].map(([x, y]) => new THREE.Vector3(sx * x!, y, z)));
    const at: [number, number, number] = [sx * 4.95, 7.4, z];
    place.head(...at, [new THREE.BoxGeometry(0.26, 0.09, 1.5).rotateZ(sx * 0.3).translate(...at), shining], [mergeGeometries([new THREE.TubeGeometry(way, 22, 0.04, 5), new THREE.BoxGeometry(0.34, 0.08, 1.56).rotateZ(sx * 0.3).translate(sx * 4.97, 7.48, z)]), black]);
    lamps.push(at);
  }

  // Beside the floor: the car, a stand with balls, seats for the players with the umpire between them, and a camera.
  const plate = sign(0.52, 0.12, (c, w, h) => {
    c.fillStyle = '#e9ecef';
    c.fillRect(0, 0, w, h);
    brand(c, 'cupra', w / 2, h / 2, w * 0.8, h * 0.56, '#0a0b0d', '#e9ecef');
  }, 1, 256);
  plate.geometry.rotateY(Math.PI / 2).translate(2.37, 0.44, 0);
  // All of it past where anybody runs: 11.6 metres from the middle, and 10.3 behind the net.
  car(place, lit, glow, -9.6, -12.1, -0.2, a.cars[0], plate);
  car(place, lit, glow, 9.6, 12.1, Math.PI - 0.2, a.cars[1], plate);
  const balls = sign(0.5, 0.6, (c, w, h) => brand(c, 'bullpadel', w / 2, h / 2, w * 0.9, h * 0.8), 0.9, 256);
  for (const [x, z] of [[9.1, -11.9], [-9.1, 11.9]] as const) {
    lit.box(x, 0.62, z, 0.62, 1.24, 0.62, '#0b0c10').box(x, 1.3, z, 0.7, 0.1, 0.7, '#1a1d26');
    lit.box(x - 0.14, 1.44, z, 0.16, 0.22, 0.2, '#5c86c8').box(x + 0.14, 1.44, z, 0.16, 0.22, 0.2, '#5c86c8');
    const label = balls.clone();
    label.position.set(x, 0.72, z + Math.sign(-z) * 0.32);
    if (z > 0) label.rotation.y = Math.PI;
    place.put(label);
  }
  const [chair, arm] = [a.chairs[0], new THREE.Color(a.chairs[0]).multiplyScalar(0.66)];
  for (const z of [-3.6, 3.6]) {
    lit.box(-12.38, 0.065, z, 0.72, 0.13, 2.5, '#0c0d11');
    lit.of('cloth', () => lit.box(-12.35, 0.3, z, 0.85, 0.34, 2.6, chair).box(-12.72, 0.66, z, 0.2, 0.62, 2.6, chair).box(-12.35, 0.5, z - 1.25, 0.8, 0.24, 0.16, arm).box(-12.35, 0.5, z + 1.25, 0.8, 0.24, 0.16, arm));
    lit.box(-12.3, 0.27, z + Math.sign(z) * 1.85, 0.5, 0.54, 0.5, '#15171d');
  }
  for (const [x, z] of [[11.2, -12.3], [-11.2, 12.3]] as const) {
    for (const t of [0.4, 2.5, 4.6]) lit.bar([x, 1.3, z], [x + 0.55 * Math.cos(t), 0, z + 0.55 * Math.sin(t)], 0.045, '#17181d');
    lit.add(new THREE.BoxGeometry(0.3, 0.32, 0.85).rotateY(Math.atan2(x, z)).translate(x, 1.5, z), '#17181d');
  }
  benches(lit, ...a.chairs);
  // The high chair beside the net, on four legs that stand wide. It makes way for a camera on that side.
  const [cx, up] = [-12.2, 1.86];
  const legs = [-1, 1].flatMap((s) => [
    barBetween([cx - 0.24, up, s * 0.25], [cx - 0.55, 0, s * 0.48], 0.05), barBetween([cx + 0.24, up, s * 0.25], [cx + 0.68, 0, s * 0.42], 0.05),
    barBetween([cx - 0.24, up, s * 0.27], [cx - 0.3, up + 0.62, s * 0.27], 0.045), barBetween([cx - 0.27, up + 0.26, s * 0.27], [cx + 0.26, up + 0.26, s * 0.27], 0.05),
  ]);
  // The steps on the side of the court.
  const steps = [0.3, 0.62, 0.94, 1.26].map((y) => { const k = 1 - y / up; return box(cx + 0.24 + 0.44 * k, y, 0, 0.07, 0.035, 2 * (0.25 + 0.17 * k)); });
  const white = world(new THREE.MeshStandardMaterial({ color: '#b9c0cc', roughness: 0.5, metalness: 0.2 }));
  place.head(cx, 1.3, 0, [mergeGeometries([...legs, ...steps]), white], [mergeGeometries([box(cx, up, 0, 0.54, 0.06, 0.56), box(cx - 0.28, up + 0.42, 0, 0.05, 0.4, 0.56), box(cx + 0.42, 1.4, 0, 0.3, 0.04, 0.52)]), black]);
  place.rides({ x: cx - 0.02, y: 1.43, z: 0, turn: Math.PI / 2, seat: 0.46 }, '#15171c', 3);

  // On the floor, readable for our own camera, whatever end we are at: they turn along with us, as does the long board at the foot of our glass.
  const front = new THREE.Group();
  const { ink = '#ffffff' } = a.names;
  // The first stands past the end of the benches, or they would lie on top of it.
  for (const [id, x, z, w, along] of [[a.names.corner, 6.25, 10.05, 1.5, false], [a.names.side[0], 6.7, 3.4, 2.6, true], [a.names.side[1], 6.7, -4.2, 2.6, true]] as const) {
    const m = sign(w, w * 0.24, (c, cw, ch) => brand(c, id, cw / 2, ch / 2, cw, ch * 0.94, ink, a.floor.glow[1]), 0.86, 512);
    m.geometry.rotateX(-Math.PI / 2);
    for (const s of [-1, 1]) {
      const one = m.clone();
      one.rotation.y = along ? (-s * Math.PI) / 2 : 0;
      one.position.set(s * x, -0.012, z);
      front.add(one);
    }
  }
  const foot = rolls(a.ads, 3.55, 0.62, true);
  const FOOT = 10.75;
  const slope = onlyDirect(new THREE.Mesh(board(FOOT, 0.62, FOOT / 3, a.ads.length).rotateX(-0.9).translate(0, 0.21, 10.62), world(new THREE.MeshBasicMaterial({ map: foot, side: THREE.DoubleSide }))));
  const edge = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(FOOT + 0.06, 0.03, 0.66).rotateX(Math.PI / 2 - 0.9).translate(0, 0.19, 10.605), new THREE.BoxGeometry(FOOT + 0.06, 0.4, 0.03).translate(0, 0.2, 10.36)]), world(new THREE.MeshStandardMaterial({ color: BLACK, roughness: 0.9 })));
  const low = [slope, onlyDirect(edge)];
  front.add(...low);
  place.group.add(front);

  a.more?.({ place, lit, glow, far });
  lit.lit(place);
  glow.bright(place);
  far.distant(place);

  // Everybody who works here.
  people(place, [
    { x: -7.1, y: 0, z: -12.9, turn: 0.4 }, { x: 7.6, y: 0, z: -12.9, turn: -0.3 }, { x: 11.75, y: 0, z: -12.85, turn: -0.7 }, { x: 7.1, y: 0, z: 12.9, turn: Math.PI + 0.4 }, { x: -11.75, y: 0, z: 12.85, turn: Math.PI - 0.7 },
    { x: -12.17, y: 0, z: -3.1, turn: 1.4, seat: 0.46 }, { x: -12.17, y: 0, z: 3.9, turn: 1.7, seat: 0.46 },
  ], ['#15171c', '#1d2230', '#4b4f5a', '#20304a'], { long: 1, seed: 6 });

  const roof = outside ? null : roofOf(place, light.pins ?? `rgb(${light.haze})`);
  const spots: [number, number, number][] = outside ? [] : [[-15, 16, -12.4], [15, 16, -19.4], [-15, 16, 19.4], [15, 16, 12.4]];
  const shine = light.day ? null : halos(place, [...lamps, ...spots], [[0, 'rgba(240,242,255,.9)'], [0.1, 'rgba(206,212,255,.36)'], [0.4, `rgba(${light.haze},.07)`], [1, `rgba(${light.haze},0)`]], (z) => (z < 0 ? 4.6 : 3));

  const print = canvasTexture(2048, 180, (c) => {
    brand(c, `title:${a.net}`, 1024, 104, 1010, 128, '#cfe6ff');
    for (const x of [190, 1858]) brand(c, a.netSide ?? 'qatar', x, 104, 176, 76);
  });

  let shows = 0;
  let since = 0;
  let last = 0;
  const { haze: _, lamp: _l, pins: _p, walls, ...lights } = light;
  return {
    ...lights,
    accent: `rgb(${light.haze})`,
    group: place.group,
    ends: place.ends,
    heads: place.heads,
    solids: place.solids,
    turf: turfTexture(a.turf),
    line: a.line ?? { color: '#ffffff', emissive: '#dfe9f8', glow: 0.34 },
    steel: { color: '#101218', metalness: 0.6, roughness: 0.42 },
    wire: { color: '#39404e', opacity: 0.58, near: 0.12 },
    glass: a.glass,
    tape: { emissive: '#b9c6de', glow: 0.28 },
    print,
    posts: a.posts,
    gates: a.gates,
    flat: true,
    room: { walls, floor: a.turf.base, lamp: [20, 20, 21], at: CORNERS.map(([x, z]) => [x * 6, 6, z * 6] as const), strength: 0.55 },
    shadows: { ...light.shadows, from: light.day ? light.shadows.from : lamps },
    update(hide, eye) {
      shine?.fade(hide);
      if (roof) roof.visible = eye.y < 10;
      // From low behind our own glass it would stand in front of the floor.
      for (const m of low) m.visible = eye.y > 3.2;
      // The boards change now and then, but never while time stands still.
      const now = shared.uTime.value;
      if (hide < 0.2) since += Math.min(0.2, Math.max(0, now - last));
      last = now;
      if (since > STAYS) {
        since = 0;
        shows = (shows + 1) % a.ads.length;
      }
      for (const t of [roll, foot]) t.offset.y = -shows / a.ads.length;
    },
    turn(swapped) {
      shine?.turn(swapped);
      front.rotation.y = swapped ? Math.PI : 0;
    },
  };
}
