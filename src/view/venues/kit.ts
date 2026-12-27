/** Pieces to furnish a hall or a park with. Everything of one kind ends up in one mesh, so a full hall costs a handful of draw calls. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture, lines, netTape, steel } from '../court.ts';
import { glowTexture, world } from '../fx.ts';

/** How much light falls on a place, times its colour. */
type Shade = (x: number, y: number, z: number) => number;

export const dice = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

/** Metres from the net beyond which something belongs to an end of the place, and not to what stands around the court. */
const END = 8.5;

/**
 * Everything around a court, in three parts: beside it, behind the far glass and behind our own. What is put in goes to the right part
 * by itself. Of the ends only the one that we look at is drawn, because behind us the cameras need the room, see `Venue.ends`.
 */
export class Place {
  readonly group = new THREE.Group();
  readonly ends = [new THREE.Group(), new THREE.Group()] as const;

  constructor() {
    this.group.add(...this.ends);
  }

  /** Something that reaches from `z0` to `z1`. */
  put(o: THREE.Object3D, z0 = o.position.z, z1 = z0): void {
    (z1 < -END ? this.ends[0] : z0 > END ? this.ends[1] : this.group).add(o);
  }
}

/** Collects coloured shapes. `lit` ones catch the light of the lamps, the others shine by themselves. */
export class Props {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, shade?: Shade, strength = 1): this {
    const g = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const at = g.getAttribute('position');
    const c = new THREE.Color(color).multiplyScalar(strength);
    const colors = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const k = shade ? shade(at.getX(i), at.getY(i), at.getZ(i)) : 1;
      colors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, shade?: Shade): this {
    return this.add(box(x, y, z, w, h, d), color, shade);
  }

  /** A bar with a square section between two places. */
  bar(a: readonly [number, number, number], b: readonly [number, number, number], thick: number, color: THREE.ColorRepresentation): this {
    return this.add(barBetween(a, b, thick), color);
  }

  lit(to: Place): void {
    this.build(to, world(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 0.5 })));
  }

  bright(to: Place): void {
    this.build(to, world(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  private build(to: Place, material: THREE.Material): void {
    const parts = new Map<number, THREE.BufferGeometry[]>();
    for (const g of this.parts) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      const at = max.z < -END ? -1 : min.z > END ? 1 : 0;
      parts.set(at, [...(parts.get(at) ?? []), g]);
    }
    for (const [at, all] of parts) to.put(onlyDirect(new THREE.Mesh(mergeGeometries(all), material)), at * 2 * END);
  }
}

/** Not in the mirrors: those only show the court and the players. */
export function onlyDirect<T extends THREE.Object3D>(o: T): T {
  o.layers.set(1);
  return o;
}

export function barBetween(a: readonly [number, number, number], b: readonly [number, number, number], thick: number): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const way = to.clone().sub(from);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
  return new THREE.BoxGeometry(thick, way.length(), thick).applyQuaternion(turn).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** A wall in folds that looks at positive z: a curtain with uneven folds, or a metal sheet with even ones. */
export function folds(width: number, height: number, step: number, depth: number, uneven = 0, rows = 3): THREE.BufferGeometry {
  const n = Math.round(width / step);
  const g = new THREE.PlaneGeometry(width, height, n, rows);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const k = i % (n + 1);
    const wobble = uneven * (Math.sin(k * 1.93) + Math.sin(k * 0.71 + 2));
    at.setX(i, at.getX(i) + wobble * step * 0.3);
    at.setZ(i, (k % 2 ? depth : 0) * (1 + wobble * 0.4));
  }
  return g.translate(0, height / 2, 0);
}

/** A leafy plant in a black pot. */
export function palm(lit: Props, x: number, z: number, tall: number, seed = 5): void {
  const rnd = dice(seed);
  lit.add(new THREE.CylinderGeometry(0.26, 0.2, 0.55, 8).translate(x, 0.275, z), '#15161a');
  lit.add(new THREE.CylinderGeometry(0.035, 0.05, tall * 0.5, 5).translate(x, 0.5 + tall * 0.25, z), '#5a4630');
  for (let i = 0; i < 11; i++) {
    const long = tall * (0.42 + 0.2 * rnd());
    const leaf = new THREE.PlaneGeometry(0.2, long, 2, 4).translate(0, long / 2, 0);
    const at = leaf.getAttribute('position');
    for (let j = 0; j < at.count; j++) {
      const k = at.getY(j) / long;
      at.setX(j, at.getX(j) * (1.15 - k) * (0.4 + 2 * k));
      at.setZ(j, long * 0.75 * k * k - (Math.abs(at.getX(j)) > 0.01 ? 0.03 : 0));
      at.setY(j, at.getY(j) * (1 - 0.35 * k * k));
    }
    leaf.rotateX(0.25 + 0.35 * rnd()).rotateY(i * 2.4 + rnd()).translate(x, 0.45 + tall * 0.5, z);
    lit.add(leaf, i % 3 ? '#3f7a3a' : '#5c9444', (_x, y) => 0.65 + 0.35 * Math.min(1, y / (tall + 0.4)));
  }
}

/** A place to sit beside the court, for two: a plank on two blocks, along the cage. */
export function bench(lit: Props, x: number, z: number, long: number, plank: string, blocks: string): void {
  lit.box(x, 0.47, z, 0.48, 0.07, long, plank);
  for (const s of [-1, 1]) lit.box(x, 0.22, z + s * (long / 2 - 0.2), 0.46, 0.44, 0.36, blocks);
}

/** Wide steps to sit on, `rows` of them, with the lowest in front. They look at negative z. */
export function steps(lit: Props, x: number, z: number, wide: number, rows: number, color: string, edge: string): void {
  for (let r = 0; r < rows; r++) {
    const h = 0.42 * (r + 1);
    lit.box(x, h / 2, z + 0.45 + r * 0.9, wide, h, 0.9, color).box(x, h - 0.03, z + 0.03 + r * 0.9, wide + 0.02, 0.07, 0.06, edge);
  }
}

/** Little lamps on a wire that sags between two places. */
export function fairyLights(glow: Props, lit: Props, a: readonly [number, number, number], b: readonly [number, number, number], sag: number, every = 0.45): void {
  const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / every);
  const at = (k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = at(i / n);
    glow.add(new THREE.OctahedronGeometry(0.06).translate(x, y - 0.06, z), i % 4 ? '#ffb45a' : '#ff8038', undefined, 2.4);
    if (i % 4 === 0 && i < n) lit.bar(at(i / n), at(Math.min(1, (i + 4) / n)), 0.018, '#1a1714');
  }
}

/** Leaves out the side of a cage that stands towards us, except for its corners: cameras outside our court look past it. */
function without(cage: THREE.BufferGeometry, side: number): THREE.BufferGeometry {
  const g = cage.toNonIndexed();
  const at = g.getAttribute('position');
  const keep: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    const z = (at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)) / 3;
    if (side === 0 || at.getX(i) * side < 4.9 || Math.abs(z) > 9.9) for (let j = i; j < i + 3; j++) keep.push(at.getX(j), at.getY(j), at.getZ(j));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  out.computeVertexNormals();
  return out;
}

/** Another court next door: turf, lines, cage and net, without the glass. `open` is the side towards us, -1 or 1. */
export function nextDoor(lit: Props, glow: Props, x: number, z: number, turf: string, o: { steel?: string; strength?: number; open?: number } = {}): void {
  const k = o.strength ?? 0.8;
  const pool: Shade = (px, _y, pz) => k * (0.72 + 0.28 * Math.max(0, 1 - Math.hypot(px - x, (Math.abs(pz - z) - 5) * 0.8) / 6));
  glow.add(new THREE.PlaneGeometry(10, 20, 6, 12).rotateX(-Math.PI / 2).translate(x, -0.012, z), turf, pool);
  glow.add(lines(0.09, 0).translate(x, 0, z), '#dfe8f5', undefined, 0.75);
  for (const part of ['rest', 'near'] as const) lit.add(without(steel(part, 0.08), o.open ?? 0).translate(x, 0, z), o.steel ?? '#12151b');
  lit.box(x, 0.45, z, 10, 0.84, 0.02, '#1b2436');
  glow.add(netTape(0.08, 0.04).translate(x, 0, z), '#e8edf5', undefined, 0.8);
}

export interface Seated { x: number; y: number; z: number; turn: number }

/** People who watch: made up, faceted, and on their feet for a good point. `y` is the seat. */
export function people(to: Place, spots: readonly Seated[], coats: readonly string[], o: { jump?: number; seed?: number } = {}): void {
  for (const side of [-1, 0, 1]) {
    const here = spots.filter(({ z }) => (z < -END ? -1 : z > END ? 1 : 0) === side);
    if (here.length) to.put(crowd(here, coats, o), side * 2 * END);
  }
}

function crowd(spots: readonly Seated[], coats: readonly string[], o: { jump?: number; seed?: number }): THREE.Group {
  const body = mergeGeometries([new THREE.CylinderGeometry(0.17, 0.25, 0.62, 7).translate(0, 0.32, 0), new THREE.SphereGeometry(0.2, 7, 4).scale(1.15, 0.6, 0.8).translate(0, 0.62, 0)]);
  const head = new THREE.IcosahedronGeometry(0.145, 1).translate(0, 0.9, 0);
  const jump = o.jump ?? 0.3;
  const bodies = new THREE.InstancedMesh(body, world(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), { crowd: jump }), spots.length);
  const heads = new THREE.InstancedMesh(head, world(new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), { crowd: jump }), spots.length);
  const dummy = new THREE.Object3D();
  const skins = ['#d9a27e', '#b87a55', '#8a5638', '#e2b592', '#6b4029'];
  const seed = o.seed ?? 0;
  spots.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.y = s.turn;
    dummy.updateMatrix();
    bodies.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    bodies.setColorAt(i, new THREE.Color(coats[(i * 5 + seed) % coats.length]));
    heads.setColorAt(i, new THREE.Color(skins[(i * 3 + seed) % skins.length]));
  });
  const group = new THREE.Group();
  group.add(onlyDirect(bodies), onlyDirect(heads));
  return group;
}

/** A soft glow around lamps, which makes way when the court has to be clear. `size` is for a lamp that far away from us, less is further. */
export function halos(to: Place, at: readonly (readonly [number, number, number])[], stops: [number, string][], size: (z: number) => number): { fade: (hide: number) => void; turn: (swapped: boolean) => void } {
  const map = glowTexture(stops);
  const material = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const all = at.map(([x, y, z]) => {
    const s = onlyDirect(new THREE.Sprite(material));
    s.position.set(x, y, z);
    s.renderOrder = 11;
    to.put(s);
    return s;
  });
  return {
    fade: (hide) => { material.opacity = 1 - 0.8 * hide; },
    turn: (swapped) => { for (const s of all) s.scale.setScalar(size(swapped ? -s.position.z : s.position.z)); },
  };
}

export interface Turf {
  base: string;
  /** Light of the lamps on it, and how strong: the colour as `r,g,b`. */
  pool: string;
  bright: number;
  /** Darker along the side walls. */
  edge: string;
  /** Anything of its own, before the grains of sand. The canvas is 512 by 1024 for 10 by 20 metres. */
  wear?: (c: CanvasRenderingContext2D) => void;
  grain: readonly [string, string];
}

/** Turf with sand in it, lit in pools by four masts. */
export const turfTexture = (t: Turf): THREE.CanvasTexture => canvasTexture(512, 1024, (c) => {
  c.fillStyle = t.base;
  c.fillRect(0, 0, 512, 1024);
  t.wear?.(c);
  for (const [x, y, r, a] of [[90, 200, 330, 1], [422, 200, 330, 1], [90, 824, 330, 1], [422, 824, 330, 1], [256, 512, 420, 0.56]] as const) {
    if (t.bright === 0) break;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${t.pool},${a * t.bright})`);
    g.addColorStop(1, `rgba(${t.pool},0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 1024);
  }
  const edge = c.createLinearGradient(0, 0, 512, 0);
  edge.addColorStop(0, `rgba(${t.edge},.5)`);
  edge.addColorStop(0.09, `rgba(${t.edge},0)`);
  edge.addColorStop(0.91, `rgba(${t.edge},0)`);
  edge.addColorStop(1, `rgba(${t.edge},.5)`);
  c.fillStyle = edge;
  c.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 26000; i++) {
    c.fillStyle = t.grain[i % 3 ? 0 : 1];
    c.fillRect((i * 97.13) % 512, (i * 61.7 + (i % 512) * 1.9) % 1024, 1.4, 1.4);
  }
});

/** The floor around the court, 64 by 80 metres: light near the court, dark further off. */
export function floor(dark: string, glow: readonly [string, string], o: { roughness?: number; metalness?: number; speckle?: string } = {}): THREE.Mesh {
  const map = canvasTexture(512, 512, (c) => {
    c.fillStyle = dark;
    c.fillRect(0, 0, 512, 512);
    const g = c.createRadialGradient(256, 256, 70, 256, 256, 250);
    g.addColorStop(0, glow[0]);
    g.addColorStop(0.45, glow[1]);
    g.addColorStop(1, `${dark}00`);
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    if (!o.speckle) return;
    c.fillStyle = o.speckle;
    for (let i = 0; i < 9000; i++) c.fillRect((i * 97.13) % 512, (i * 61.7 + (i % 512) * 1.9) % 512, 1, 1);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(64, 80).rotateX(-Math.PI / 2), world(new THREE.MeshStandardMaterial({ map, roughness: o.roughness ?? 0.55, metalness: o.metalness ?? 0.1 })));
  m.position.y = -0.03;
  return m;
}

/** Words on a wall or a banner. */
export function sign(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, strength = 1): THREE.Mesh {
  const px = 1024 / Math.max(w, h);
  const [cw, ch] = [Math.round(w * px), Math.round(h * px)];
  return onlyDirect(new THREE.Mesh(new THREE.PlaneGeometry(w, h), world(new THREE.MeshBasicMaterial({
    map: canvasTexture(cw, ch, (c) => draw(c, cw, ch)), color: new THREE.Color(strength, strength, strength), transparent: true, side: THREE.DoubleSide,
  }))));
}

/** The type of the interface, as large as fits in this width. */
export function lettering(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, color: string): void {
  const font = (px: number): string => `800 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  c.font = font(100);
  c.font = font(Math.floor((100 * width) / c.measureText(text).width));
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, x, y);
}
