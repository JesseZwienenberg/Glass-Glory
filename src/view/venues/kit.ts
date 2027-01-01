/** Pieces to furnish a hall or a park with. Everything of one kind ends up in one mesh, so a full hall costs a handful of draw calls. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture } from '../court.ts';
import { glowTexture, world } from '../fx.ts';
import { shaded } from '../lamplight.ts';
import type { Stuff } from '../../match/loose.ts';
import { END, Solids, endBit, lampBit, partOf, type End } from '../solids.ts';
import { watchers, type Watcher } from '../watchers.ts';

/** Where the lamps of a court next door belong that stands beside ours: with that court, although they hang a little past the end of ours. */
const beyond = (z: number): number => (Math.abs(z) > 12 ? z : 0);
/** How much light falls on a place, times its colour. */
type Shade = (x: number, y: number, z: number) => number;

export const dice = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

/**
 * Everything around a court, in three parts: beside it, behind the far glass and behind our own. What is put in goes to the right part
 * by itself. Of the ends only the one that we look at is drawn, because behind us the cameras need the room, see `Venue.ends`.
 */
export class Place {
  readonly group = new THREE.Group();
  readonly ends = [new THREE.Group(), new THREE.Group()] as const;
  /** The lamps over the court, one by one: see `Venue.heads`. */
  readonly heads: THREE.Object3D[] = [];
  /** What a ball bounces off: see `Venue.solids`. */
  readonly solids = new Solids();

  constructor() {
    this.group.add(...this.ends);
  }

  /** Something that reaches from `z0` to `z1`. */
  put(o: THREE.Object3D, z0 = o.position.z, z1 = z0): void {
    const part = partOf(z0, z1);
    (part < 0 ? this.ends[0] : part > 0 ? this.ends[1] : this.group).add(o);
  }

  /** The same for a piece of its own that a ball bounces off. What `Props` and `people` make does that by itself. */
  solid(m: THREE.Mesh, stuff: Stuff, z0?: number): void {
    this.put(m, z0);
    m.updateMatrix();
    this.solids.add(m.geometry, stuff, m.matrix);
  }

  /** A lamp over the court with its light at this place, together with the arm that it hangs on. It folds away when it is in the way of a camera, and then a ball goes past it too. */
  head(x: number, y: number, z: number, ...parts: readonly (readonly [THREE.BufferGeometry, THREE.Material])[]): void {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    for (const [shape] of parts) this.solids.add(shape, 'hard', undefined, lampBit(this.heads.length));
    o.add(...parts.map(([shape, material]) => onlyDirect(new THREE.Mesh(shape.translate(-x, -y, -z), material))));
    this.heads.push(o);
    this.put(o, beyond(z));
  }

  /** Somebody who sits on the last `head`, and comes and goes with it. */
  rides(who: Watcher, coat: string, seed: number): void {
    const o = this.heads.at(-1)!;
    const m = onlyDirect(watchers([who], [coat], dice(seed), 1));
    m.name = 'people';
    m.position.copy(o.position).negate();
    o.add(m);
    blocks(this.solids, who, lampBit(this.heads.length - 1));
  }
}

/** Collects coloured shapes. `lit` ones catch the light of the lamps, the others shine by themselves. A ball bounces off all of them. */
export class Props {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly stuff: (Stuff | null)[] = [];
  /** What belongs together, see `whole`: a number for every piece, and the part of the place it has to be in when that is known. */
  private readonly of1: number[] = [];
  private readonly fixed = new Map<number, End>();
  private is: Stuff | null = 'hard';
  private one = 0;
  private ones = 0;

  /** Everything that `build` puts in here is made of this, and not of wood, stone or steel. With null a ball goes right past it. */
  of(stuff: Stuff | null, build: () => void): this {
    const was = this.is;
    this.is = stuff;
    build();
    this.is = was;
    return this;
  }

  /**
   * One thing of many pieces: a bench, a tree, a stand. All of it is in the same part of the place, or one half would be drawn without the other.
   * That is the end in which the whole of it stands, and else the part beside the court, unless `part` says so.
   */
  whole(build: () => void, part?: End): this {
    // What is already part of something larger stays with that.
    if (this.one) build();
    else {
      this.one = ++this.ones;
      if (part !== undefined) this.fixed.set(this.one, part);
      build();
      this.one = 0;
    }
    return this;
  }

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
    this.stuff.push(this.is);
    this.of1.push(this.one || ++this.ones);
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

  /** What stands so far away that the haze of the hall would swallow it: a town, hills. It brings its own light. */
  distant(to: Place): void {
    this.build(to, world(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));
  }

  private build(to: Place, material: THREE.Material): void {
    const reach = new Map<number, [number, number]>();
    this.parts.forEach((g, i) => {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      const [z0, z1] = reach.get(this.of1[i]!) ?? [Infinity, -Infinity];
      reach.set(this.of1[i]!, [Math.min(z0, min.z), Math.max(z1, max.z)]);
    });
    const parts = new Map<End, THREE.BufferGeometry[]>();
    this.parts.forEach((g, i) => {
      const one = this.of1[i]!;
      const at = this.fixed.get(one) ?? partOf(...reach.get(one)!);
      const stuff = this.stuff[i]!;
      if (stuff) to.solids.add(g, stuff, undefined, endBit(at));
      parts.set(at, [...(parts.get(at) ?? []), g]);
    });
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

/** A leafy plant in a black pot, with leaves `broad` metres wide. */
export function palm(lit: Props, x: number, z: number, tall: number, seed = 5, broad = 0.2): void {
  const rnd = dice(seed);
  lit.add(new THREE.CylinderGeometry(0.26, 0.2, 0.55, 8).translate(x, 0.275, z), '#15161a');
  lit.add(new THREE.CylinderGeometry(0.035, 0.05, tall * 0.5, 5).translate(x, 0.5 + tall * 0.25, z), '#5a4630');
  for (let i = 0; i < 11; i++) {
    const long = tall * (0.42 + 0.2 * rnd());
    const leaf = new THREE.PlaneGeometry(broad, long, 2, 4).translate(0, long / 2, 0);
    const at = leaf.getAttribute('position');
    for (let j = 0; j < at.count; j++) {
      const k = at.getY(j) / long;
      at.setX(j, at.getX(j) * (1.15 - k) * (0.4 + 2 * k));
      at.setZ(j, long * 0.75 * k * k - (Math.abs(at.getX(j)) > 0.01 ? 0.03 : 0));
      at.setY(j, at.getY(j) * (1 - 0.35 * k * k));
    }
    leaf.rotateX(0.25 + 0.35 * rnd()).rotateY(i * 2.4 + rnd()).translate(x, 0.45 + tall * 0.5, z);
    lit.of('leaves', () => lit.add(leaf, i % 3 ? '#3f7a3a' : '#5c9444', (_x, y) => 0.65 + 0.35 * Math.min(1, y / (tall + 0.4))));
  }
}

/** A place to sit beside the court, for two: a plank on two blocks. */
function bench(lit: Props, x: number, z: number, long: number, plank: string, blocks: string): void {
  lit.whole(() => {
    lit.box(x, 0.47, z, 0.48, 0.07, long, plank);
    for (const s of [-1, 1]) lit.box(x, 0.22, z + s * (long / 2 - 0.2), 0.46, 0.44, 0.36, blocks);
  });
}
/** Where the benches of the players stand: near the corners, where next to nobody runs after a ball. The rest of the floor beside the court has to stay free. */
export const BENCH = { x: 6.5, z: 8.1 } as const;
/** Two for each side of the court, on either side of the net. */
export function benches(lit: Props, plank: string, blocks: string): void {
  for (const x of [-BENCH.x, BENCH.x]) for (const z of [-BENCH.z, BENCH.z]) bench(lit, x, z, 2.4, plank, blocks);
}

/** Wide steps to sit on, `rows` of them, with the lowest in front. They look at negative z. */
export function steps(lit: Props, x: number, z: number, wide: number, rows: number, color: string, edge: string): void {
  for (let r = 0; r < rows; r++) {
    const h = 0.42 * (r + 1);
    lit.box(x, h / 2, z + 0.45 + r * 0.9, wide, h, 0.9, color).box(x, h - 0.03, z + 0.03 + r * 0.9, wide + 0.02, 0.07, 0.06, edge);
  }
}

/** Little lamps on a wire that sags between two places. From the court nobody sees what a ball would bounce off there, so it doesn't. */
export function fairyLights(glow: Props, lit: Props, a: readonly [number, number, number], b: readonly [number, number, number], sag: number, every = 0.45): void {
  const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / every);
  const at = (k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = at(i / n);
    glow.of(null, () => glow.add(new THREE.OctahedronGeometry(0.06).translate(x, y - 0.06, z), i % 4 ? '#ffb45a' : '#ff8038', undefined, 2.4));
    if (i % 4 === 0 && i < n) lit.of(null, () => lit.bar(at(i / n), at(Math.min(1, (i + 4) / n)), 0.018, '#1a1714'));
  }
}

/** People who watch, all of them made up. */
export function people(to: Place, spots: readonly Watcher[], coats: readonly string[], o: { long?: number; seed?: number } = {}): void {
  const rnd = dice(o.seed ?? 11);
  for (const side of [-1, 0, 1]) {
    const here = spots.filter(({ z }) => partOf(z, z) === side);
    if (!here.length) continue;
    const crowd = onlyDirect(watchers(here, coats, rnd, o.long));
    crowd.name = 'people';
    to.put(crowd, side * 2 * END);
  }
  for (const s of spots) blocks(to.solids, s);
}

/** Nobody can tell a head from a shoulder when a ball bounces off somebody that far away. */
function blocks(solids: Solids, { x, y, z, turn, seat }: Watcher, bit?: number): void {
  const at = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  const part = (h0: number, h1: number, ahead: number, deep: number): void => solids.add(box(0, (h0 + h1) / 2, ahead, 0.44, h1 - h0, deep), 'people', at, bit);
  if (seat === undefined) part(0, 1.72, 0, 0.3);
  else {
    part(seat, seat + 0.86, 0, 0.3);
    part(0, seat + 0.14, 0.32, 0.4);
  }
}

/** A soft glow around lamps, which makes way when the court has to be clear. `size` is for a lamp that far away from us, less is further. */
export function halos(to: Place, at: readonly (readonly [number, number, number])[], stops: [number, string][], size: (z: number) => number): { fade: (hide: number) => void; turn: (swapped: boolean) => void } {
  const map = glowTexture(stops);
  const material = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const all = at.map(([x, y, z]) => {
    const s = onlyDirect(new THREE.Sprite(material));
    s.renderOrder = 11;
    const head = to.heads.find((h) => h.position.distanceToSquared(s.position.set(x, y, z)) < 1e-6);
    if (head) head.add(s.translateX(-x).translateY(-y).translateZ(-z));
    else to.put(s, beyond(z));
    return { s, z };
  });
  return {
    fade: (hide) => { material.opacity = 1 - 0.8 * hide; },
    turn: (swapped) => { for (const { s, z } of all) s.scale.setScalar(size(swapped ? -z : z)); },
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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(64, 80).rotateX(-Math.PI / 2), shaded(world(new THREE.MeshStandardMaterial({ map, roughness: o.roughness ?? 0.55, metalness: o.metalness ?? 0.1 }))));
  m.position.y = -0.03;
  return m;
}

/** Words on a wall or a banner, `points` on its longest side. What hangs in more than one place is a `clone()`, so that its picture is in memory once. */
export function sign(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, strength = 1, points = 1024): THREE.Mesh {
  const px = points / Math.max(w, h);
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
