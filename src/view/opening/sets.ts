/**
 * What is filmed before a match and is not on the court: the gold sign of the tour, the tunnel with its lit gates, a piece of the stands from close by, and a grey
 * wall for portraits. Every one is a small scene with as many lamps as the hall has, so that bodies and clothes don't have to be made again for it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture, shared } from '../fx.ts';
import { FAR } from '../camera.ts';
import type { Nation } from '../../players/known.ts';
import { crowdPicture } from '../skin.ts';
import { watchers, type Watcher } from '../watchers.ts';
import { brand, type Brand } from '../venues/brands.ts';
import { dice, sign } from '../venues/kit.ts';

type Spot = readonly [number, number, number];
interface Light { at: Spot; color: THREE.ColorRepresentation; strength: number }

export class Scenery {
  readonly scene = new THREE.Scene();
  constructor(ground: THREE.ColorRepresentation, lights: readonly [Light, Light, Light], around: readonly [THREE.ColorRepresentation, THREE.ColorRepresentation, number], fog: readonly [number, number] = [90, FAR]) {
    this.scene.background = new THREE.Color(ground);
    this.scene.fog = new THREE.Fog(ground, ...fog);
    for (const { at, color, strength } of lights) {
      const l = new THREE.DirectionalLight(color, strength);
      l.position.set(...at);
      l.target.position.set(0, 0, 0);
      this.scene.add(l);
    }
    this.scene.add(new THREE.HemisphereLight(...around));
  }

  add<T extends THREE.Object3D>(o: T): T {
    // The camera sees what the mirrors of the hall don't.
    o.traverse((x) => x.layers.enable(1));
    this.scene.add(o);
    return o;
  }

  dispose(): void {
    this.scene.traverse((x) => {
      if (!(x instanceof THREE.Mesh || x instanceof THREE.Sprite) || x instanceof THREE.SkinnedMesh) return;
      if (x instanceof THREE.Mesh) x.geometry.dispose();
      const m = x.material as THREE.MeshBasicMaterial;
      // The faces of everybody who watches are on one picture, which stays.
      if (m.map !== crowdPicture()) m.map?.dispose();
      m.dispose();
    });
  }
}

const shine = (color: THREE.ColorRepresentation, k: number, o: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false, ...o });
const bar = (a: readonly [number, number], b: readonly [number, number], z: number, thick: number, deep = thick): THREE.BufferGeometry => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return new THREE.BoxGeometry(long + thick, thick, deep).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
};

// ---- The sign of the tour

/** Five pads on thin arms around a small star. */
function flower(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 - (i * 2 * Math.PI) / 5;
    const at = (x: number, y: number): [number, number] => [x * Math.sin(a) + y * Math.cos(a), y * Math.sin(a) - x * Math.cos(a)];
    const valley = [0.13 * Math.cos(a + Math.PI / 5), 0.13 * Math.sin(a + Math.PI / 5)] as const;
    if (i) s.lineTo(...valley);
    else s.moveTo(...valley);
    s.lineTo(...at(-0.052, 0.3));
    s.bezierCurveTo(...at(-0.055, 0.46), ...at(-0.23, 0.55), ...at(-0.235, 0.77));
    s.bezierCurveTo(...at(-0.235, 0.94), ...at(-0.1, 1), ...at(0, 1));
    s.bezierCurveTo(...at(0.1, 1), ...at(0.235, 0.94), ...at(0.235, 0.77));
    s.bezierCurveTo(...at(0.23, 0.55), ...at(0.055, 0.46), ...at(0.052, 0.3));
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.05);
}

export class Sign extends Scenery {
  readonly flower = new THREE.Mesh(flower(), new THREE.MeshStandardMaterial({ color: '#d2aa58', metalness: 0.92, roughness: 0.3, envMapIntensity: 2.2 }));
  constructor() {
    super('#000000', [{ at: [3, 5, 8], color: '#fff2d6', strength: 3.2 }, { at: [-6, 2, 3], color: '#ffd9a0', strength: 1.5 }, { at: [0, -5, 4], color: '#c9b6ff', strength: 0.5 }], ['#fff4dc', '#20180a', 0.7]);
    this.add(this.flower);
  }
}

// ---- The way in

/** Where its middle is: further than any wall that a hand could be kept off. */
export const TUNNEL = 60;
/** Where the last gate stands, which they come out of, and how high it is. */
const GATE = { z: TUNNEL - 2.2, tall: 3.05, wide: 1.72 } as const;

export class Tunnel extends Scenery {
  private readonly frames: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly color: THREE.Color;
  constructor(accent: THREE.Color, event: string) {
    const pale = accent.clone().lerp(new THREE.Color('#ffffff'), 0.55);
    super('#040308', [{ at: [1.5, 6, 7], color: '#fff4ea', strength: 2.1 }, { at: [-5, 3, -6], color: pale, strength: 2.4 }, { at: [5, 3, -5], color: pale, strength: 2 }], ['#cfc8e6', '#2b2440', 0.75], [6, 30]);
    this.color = accent;
    // One gate behind the other: a broad one of light panels in front, and thin lines further in.
    const ring = ([w, h]: readonly [number, number], z: number, thick: number): THREE.BufferGeometry => {
      const p = [[w * 0.72, 0], [w, h * 0.5], [w * 0.72, h], [-w * 0.72, h], [-w, h * 0.5], [-w * 0.72, 0]] as const;
      return mergeGeometries([0, 1, 2, 3, 4].map((i) => bar(p[i]!, p[i + 1]!, z, thick)))!;
    };
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ring([GATE.wide, GATE.tall], GATE.z - 0.35 - 1.25 * i, 0.045), shine(accent, 1));
      this.frames.push(this.add(m));
      const image = new THREE.Mesh(m.geometry, m.material);
      image.scale.y = -1;
      this.add(image);
    }
    // The panels on both sides of the last one: slanted stripes of light.
    const panel = (c: CanvasRenderingContext2D, w: number, h: number): void => {
      const [dark, light] = [accent.clone().multiplyScalar(0.22), accent.clone().lerp(new THREE.Color('#ffffff'), 0.62)].map((x) => `#${x.getHexString()}`) as [string, string];
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, dark);
      g.addColorStop(0.5, `#${accent.getHexString()}`);
      g.addColorStop(1, dark);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = light;
      for (let i = -2; i < 7; i++) {
        c.lineWidth = i % 2 ? w * 0.045 : w * 0.13;
        c.globalAlpha = i % 2 ? 0.9 : 0.55;
        c.beginPath();
        c.moveTo(w * 1.1, h * (0.18 * i));
        c.lineTo(w * 0.1, h * (0.18 * i + 0.16));
        c.lineTo(w * 1.1, h * (0.18 * i + 0.32));
        c.stroke();
      }
      c.globalAlpha = 1;
    };
    for (const s of [-1, 1]) {
      const m = sign(0.62, GATE.tall, panel, 1.15, 512);
      m.scale.x = s;
      (m.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
      m.position.set(s * 1.62, GATE.tall / 2, GATE.z + 0.1);
      m.rotation.y = -s * 0.42;
      this.add(m);
    }
    // Above it the name, on a black board, and people who lean over.
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.02, 0.3).translate(0, GATE.tall + 0.53, GATE.z - 0.1), shine('#07070b', 1));
    const name = sign(2.5, 0.74, (c, w, h) => brand(c, `event:${event}` as Brand, w / 2, h / 2, w * 0.96, h * 0.86), 1.25, 1024);
    name.position.set(0, GATE.tall + 0.53, GATE.z + 0.06);
    const walls = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(6, 9, 0.2).translate(5, 4.5, GATE.z - 0.1), new THREE.BoxGeometry(6, 9, 0.2).translate(-5, 4.5, GATE.z - 0.1)])!, shine('#050509', 1));
    this.add(board);
    this.add(name);
    this.add(walls);
    const rnd = dice(11);
    const up: Watcher[] = Array.from({ length: 12 }, (_, i) => ({ x: (i % 6) * 0.62 - 1.55 + 0.2 * rnd() + (i > 5 ? 0.25 : 0), y: GATE.tall + (i > 5 ? 0.75 : 0.35), z: GATE.z - (i > 5 ? 1.5 : 0.75), turn: 0.3 * (rnd() - 0.5) }));
    this.add(watchers(up, ['#8f8aa8', '#4a4760', '#c9c4dc', '#5f3b52'], rnd));
    // A dark floor that shines: what is under it is the image of the gates.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 24).rotateX(-Math.PI / 2).translate(0, 0, TUNNEL), new THREE.MeshBasicMaterial({ color: '#08070d', transparent: true, opacity: 0.86, fog: false }));
    this.add(floor);
    const lines = mergeGeometries([-1, 0, 1].flatMap((i) => [bar([i * 1.1 - 0.5, 0], [i * 1.1 + 0.5, 0], GATE.z + 0.5, 0.02), new THREE.BoxGeometry(0.02, 0.01, 9).rotateY(i * 0.16).translate(i * 1.3, 0.004, TUNNEL + 1.5)]))!;
    this.add(new THREE.Mesh(lines, shine(accent, 0.55)));
  }

  /** The light runs along the gates towards us. */
  update(t: number): void {
    this.frames.forEach((m, i) => m.material.color.copy(this.color).multiplyScalar(0.5 + 1.7 * Math.max(0, Math.sin(t * 5.2 + i * 0.95)) ** 3));
  }
}

/** A dark spot under somebody's feet, for a floor without the shadows of the hall. */
export function spot(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture([[0, 'rgba(0,0,0,.85)'], [0.45, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, fog: false }));
  m.position.y = 0.012;
  m.renderOrder = 2;
  return m;
}

// ---- The people who watch

/** The colours of a flag, from above or from the left. */
export const FLAGS: Record<Nation, (c: CanvasRenderingContext2D, w: number, h: number) => void> = {
  es: (c, w, h) => { stripes(c, w, h, [['#aa151b', 1], ['#f1bf00', 2], ['#aa151b', 1]]); arms(c, w * 0.33, h * 0.5, h * 0.2); },
  ar: (c, w, h) => { stripes(c, w, h, [['#74acdf', 1], ['#ffffff', 1], ['#74acdf', 1]]); disc(c, w / 2, h / 2, h * 0.11, '#f6b40e'); },
  br: (c, w, h) => {
    c.fillStyle = '#009c3b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffdf00';
    c.beginPath();
    for (const [x, y] of [[0.08, 0.5], [0.5, 0.1], [0.92, 0.5], [0.5, 0.9]] as const) c.lineTo(x * w, y * h);
    c.fill();
    disc(c, w / 2, h / 2, h * 0.24, '#002776');
  },
  pt: (c, w, h) => {
    c.fillStyle = '#da291c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#046a38';
    c.fillRect(0, 0, w * 0.4, h);
    disc(c, w * 0.4, h / 2, h * 0.2, '#ffe900');
    disc(c, w * 0.4, h / 2, h * 0.12, '#da291c');
  },
};
function stripes(c: CanvasRenderingContext2D, w: number, h: number, all: readonly (readonly [string, number])[]): void {
  const total = all.reduce((n, [, k]) => n + k, 0);
  let y = 0;
  for (const [color, k] of all) {
    c.fillStyle = color;
    c.fillRect(0, y, w, (h * k) / total + 1);
    y += (h * k) / total;
  }
}
/** A shield with a crown, between two pillars. */
function arms(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const box = (color: string, x0: number, y0: number, w: number, h: number): void => { c.fillStyle = color; c.fillRect(x + x0 * r, y + y0 * r, w * r, h * r); };
  for (const s of [-1, 1]) {
    box('#e9e4da', s * 0.86 - 0.08, -0.5, 0.16, 1.1);
    box('#b3852b', s * 0.86 - 0.13, -0.6, 0.26, 0.12);
    box('#b3852b', s * 0.86 - 0.13, 0.55, 0.26, 0.12);
  }
  c.save();
  c.beginPath();
  c.moveTo(x - 0.56 * r, y - 0.5 * r);
  c.lineTo(x + 0.56 * r, y - 0.5 * r);
  c.lineTo(x + 0.56 * r, y + 0.25 * r);
  c.quadraticCurveTo(x + 0.5 * r, y + 0.75 * r, x, y + 0.85 * r);
  c.quadraticCurveTo(x - 0.5 * r, y + 0.75 * r, x - 0.56 * r, y + 0.25 * r);
  c.clip();
  box('#aa151b', -0.6, -0.5, 0.6, 0.66);
  box('#efe9ea', 0, -0.5, 0.6, 0.66);
  box('#e2b532', -0.6, 0.16, 0.6, 0.7);
  box('#8f1a20', 0, 0.16, 0.6, 0.7);
  for (const k of [-0.45, -0.2]) box('#aa151b', k, 0.16, 0.1, 0.7);
  c.restore();
  box('#b3852b', -0.42, -0.78, 0.84, 0.2);
  for (const k of [-0.3, 0, 0.3]) disc(c, x + k * r, y - 0.84 * r, 0.12 * r, '#b3852b');
}
function disc(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}

/** Where the front row sits, and the first floor of it. */
export const STAND = { z: -30, rise: 0.42, deep: 0.82, rows: 7 } as const;

export class Fans extends Scenery {
  private readonly cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly flat: Float32Array;
  /** `words` are on a banner when there is no flag to wave. */
  constructor(accent: THREE.Color, event: string, flag: Nation | null, words: string, seed: number) {
    const glow = accent.clone().lerp(new THREE.Color('#ffffff'), 0.35);
    super(accent.clone().multiplyScalar(0.035), [{ at: [2, 7, 8], color: glow, strength: 1.9 }, { at: [-7, 4, 1], color: accent, strength: 2.2 }, { at: [6, 5, -6], color: '#ffffff', strength: 0.9 }], [glow, '#201c30', 0.85], [5, 17]);
    const rnd = dice(seed % 1000 + 5);
    const spots: Watcher[] = [];
    for (let row = 0; row < STAND.rows; row++) for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * 0.58 + (row % 2 ? 0.29 : 0) + 0.1 * (rnd() - 0.5);
      // Whoever holds the flag stands behind it.
      const holds = row === 2 && Math.abs(x) < 0.75;
      spots.push({ x, y: row * STAND.rise, z: STAND.z - row * STAND.deep, turn: 0.35 * (rnd() - 0.5), ...(holds || (row > 1 && rnd() < 0.35) ? {} : { seat: 0.44 }) });
    }
    this.add(watchers(spots, ['#dfe3ec', '#3d4560', '#c8543c', '#e8c35a', '#5a7fae', '#f4f4f2', '#2a2e3a'], rnd, 0.3));
    this.add(new THREE.Mesh(mergeGeometries(Array.from({ length: STAND.rows }, (_, r) => new THREE.BoxGeometry(9, STAND.rise, STAND.deep).translate(0, (r - 0.5) * STAND.rise, STAND.z - r * STAND.deep - 0.1)))!, new THREE.MeshLambertMaterial({ color: '#2a2838' })));
    // A board in front of them hides what nobody needs to see of people on a stand.
    this.add(new THREE.Mesh(new THREE.BoxGeometry(9, 3.4, 0.08).translate(0, -1.13, STAND.z + 0.78), new THREE.MeshLambertMaterial({ color: '#0b0c12' })));
    for (const x of [-2.6, 0, 2.6]) {
      const m = sign(1.9, 0.42, (c, w, h) => brand(c, x ? 'title:PREMIER PADEL' : `event:${event}`, w / 2, h / 2, w, h * 0.9), 0.95, 512);
      m.position.set(x, 0.27, STAND.z + 0.83);
      this.add(m);
    }
    // Lamps and phones far away, out of focus.
    const blur = glowTexture([[0, 'rgba(255,255,255,.55)'], [0.72, 'rgba(255,255,255,.42)'], [0.86, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
    for (let i = 0; i < 76; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: blur, color: i % 3 ? accent : glow, transparent: true, opacity: 0.16 + 0.3 * rnd(), depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
      // Behind them, and on both sides for who is seen from there.
      if (i < 22) s.position.set((rnd() - 0.5) * 11, 3.2 + 5 * rnd(), STAND.z - 8 - 3 * rnd());
      else s.position.set((i % 2 ? 1 : -1) * (6.5 + 2 * rnd()), 0.3 + 4.2 * rnd(), STAND.z - 0.5 + 6.5 * rnd());
      s.scale.setScalar((i < 22 ? 0.35 : 0.5) + 0.6 * rnd());
      this.add(s);
    }
    const g = new THREE.PlaneGeometry(1.62, 1.02, 18, 10);
    this.flat = Float32Array.from(g.getAttribute('position').array);
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [512, 320];
    const c = canvas.getContext('2d')!;
    if (flag) FLAGS[flag](c, 512, 320);
    else {
      c.fillStyle = '#f5f2ea';
      c.fillRect(0, 0, 512, 320);
      c.fillStyle = '#20242e';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const [text, y] of [['¡VAMOS', 100], [`${words}!`, 220]] as const) {
        c.font = '800 128px "Barlow Condensed", "Arial Narrow", sans-serif';
        c.fillText(text, 256, y, 450);
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.cloth = this.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.1 })));
    this.cloth.position.set(0, 2 * STAND.rise + 0.86, STAND.z - 2 * STAND.deep + 0.42);
  }

  update(t: number): void {
    const p = this.cloth.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [this.flat[3 * i]!, this.flat[3 * i + 1]!];
      // Two hands hold its upper corners, and between them it hangs and waves.
      const low = 0.5 - y;
      const mid = 1 - (x / 0.81) ** 2;
      p.setZ(i, 0.07 * low * Math.sin(5 * x + 6 * t) + 0.05 * Math.sin(3 * y + 4 * t + 2 * x) * (0.3 + low));
      p.setY(i, y - 0.09 * mid * (1 - low * 0.6) + 0.03 * Math.sin(5 * t));
    }
    p.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
    shared.uBall.value.set(2.5 * Math.sin(0.5 * t), 1.5, STAND.z + 14);
  }
}

// ---- Portraits

/** Where whoever has their picture taken stands. */
export const STUDIO = 90;

export class Studio extends Scenery {
  constructor() {
    super('#c3c6cb', [{ at: [2.5, 4, 6], color: '#ffffff', strength: 2.3 }, { at: [-5, 2.5, 3], color: '#eef2ff', strength: 0.9 }, { at: [0, 4, -6], color: '#ffffff', strength: 1.1 }], ['#ffffff', '#b6b8bd', 1.1]);
    const wall = sign(8, 8, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h * 0.47, 0, w / 2, h * 0.47, w * 0.18);
      g.addColorStop(0, '#dfe1e5');
      g.addColorStop(1, '#a5a9b1');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }, 1, 512);
    wall.position.set(0, 1.6, STUDIO - 1.6);
    (wall.material as THREE.MeshBasicMaterial).fog = false;
    this.add(wall);
  }
}
