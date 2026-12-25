/** Court measurements and geometry shared by the three styles. Units are metres; z > 0 is our half. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Wall = 'far' | 'near' | 'left' | 'right';
export interface Rect { x0: number; x1: number; y0: number; y1: number }

/** Glass panes per wall, in the wall's own axis (x for the ends, z for the sides). */
export function glassRects(wall: Wall): Rect[] {
  if (wall === 'far' || wall === 'near') {
    return [-5, -3, -1, 1, 3].map((x) => ({ x0: x, x1: x + 2, y0: 0, y1: 3 }));
  }
  return [
    { x0: -10, x1: -8, y0: 0, y1: 3 }, { x0: -8, x1: -6, y0: 0, y1: 2 },
    { x0: 6, x1: 8, y0: 0, y1: 2 }, { x0: 8, x1: 10, y0: 0, y1: 3 },
  ];
}

export function meshRects(wall: Wall): Rect[] {
  if (wall === 'far' || wall === 'near') return [{ x0: -5, x1: 5, y0: 3, y1: 4 }];
  return [
    { x0: -10, x1: -8, y0: 3, y1: 4 }, { x0: -8, x1: -6, y0: 2, y1: 3 },
    { x0: -6, x1: -1, y0: 0, y1: 3 }, { x0: 1, x1: 6, y0: 0, y1: 3 },
    { x0: -1, x1: 1, y0: 2.1, y1: 3 },
    { x0: 6, x1: 8, y0: 2, y1: 3 }, { x0: 8, x1: 10, y0: 3, y1: 4 },
  ];
}

/** Flat panes in the wall's local plane, uv in metres. `inset` leaves a joint between panes. */
export function panes(rects: Rect[], inset = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const pane: number[] = [];
  const idx: number[] = [];
  rects.forEach((r) => {
    const x0 = r.x0 + inset;
    const x1 = r.x1 - inset;
    const y0 = r.y0 + inset;
    const y1 = r.y1 - inset;
    const n = pos.length / 3;
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(x0, y0, x1, y0, x1, y1, x0, y1);
    pane.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('pane', new THREE.Float32BufferAttribute(pane, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Puts something built in a wall's local plane in its place; its front looks at the court. */
export function onWall<T extends THREE.Object3D>(o: T, wall: Wall): T {
  if (wall === 'far') o.position.z = -10;
  if (wall === 'near') { o.position.z = 10; o.rotation.y = Math.PI; }
  if (wall === 'left') { o.position.x = -5; o.rotation.y = Math.PI / 2; }
  if (wall === 'right') { o.position.x = 5; o.rotation.y = -Math.PI / 2; }
  return o;
}

export const box = (x: number, y: number, z: number, w: number, h: number, d: number): THREE.BufferGeometry =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Steel posts and rails. The near end is separate, because the camera looks through it. */
export function steel(part: 'near' | 'rest', k = 0.07): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [];
  const o = k / 2 + 0.012;
  const ends = part === 'near' ? [1] : [-1];
  for (const s of ends) {
    for (const x of [-5, -3, -1, 1, 3, 5]) g.push(box(x + Math.sign(x) * (Math.abs(x) === 5 ? o : 0), 2, s * (10 + o), k, 4, k));
    for (const y of [3, 4]) g.push(box(0, y, s * (10 + o), 10 + 2 * k, k * 0.8, k * 0.8));
  }
  for (const side of [-1, 1]) {
    const x = side * (5 + o);
    for (const s of [-1, 1]) {
      const isNear = s > 0;
      if (isNear !== (part === 'near')) continue;
      g.push(box(x, 2, s * 8, k, 4, k), box(x, 1.5, s * 6, k, 3, k));
      g.push(box(x, 4, s * 9, k * 0.8, k * 0.8, 2), box(x, 3, s * 8, k * 0.8, k * 0.8, 4), box(x, 2, s * 7, k * 0.8, k * 0.8, 2));
    }
    if (part === 'rest') {
      for (const z of [-3.5, -1, 1, 3.5]) g.push(box(x, 1.5, z, k, 3, k));
      g.push(box(x, 3, 0, k * 0.8, k * 0.8, 12), box(x, 2.1, 0, k * 0.8, k * 0.8, 2));
      g.push(box(x, 0.06, 3.5, k * 0.6, k * 0.6, 5), box(x, 0.06, -3.5, k * 0.6, k * 0.6, 5));
    }
  }
  return mergeGeometries(g);
}

/** Service lines and the centre line, as thin quads. */
export function lines(width = 0.07, y = 0.006): THREE.BufferGeometry {
  const quad = (x: number, z: number, w: number, d: number): THREE.BufferGeometry =>
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);
  return mergeGeometries([
    quad(0, -6.95, 10, width), quad(0, 6.95, 10, width), quad(0, 0, width, 14.3),
  ]);
}

const netTop = (x: number): number => 0.88 + 0.04 * (x / 5) ** 2;

/** The net as a sagging sheet, uv in metres. */
export function netSheet(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(10, 1, 20, 1);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i) > 0 ? netTop(x) : 0.02;
    p.setY(i, y);
    uv.setXY(i, x, y);
  }
  g.computeVertexNormals();
  return g;
}

export function netTape(h = 0.07, d = 0.03): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(10, h, d, 20, 1, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + netTop(p.getX(i)) - h / 2);
  return mergeGeometries([g, box(0, 0.45, 0, 0.05, 0.86, d)]);
}

export const netPosts = (k = 0.09): THREE.BufferGeometry =>
  mergeGeometries([box(-5, 0.48, 0, k, 0.96, k), box(5, 0.48, 0, k, 0.96, k)]);

/** Seats around the far half: position, and how far back. */
export function seats(seed = 7): { x: number; y: number; z: number; turn: number; row: number }[] {
  const out: { x: number; y: number; z: number; turn: number; row: number }[] = [];
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let row = 0; row < 4; row++) {
    for (let x = -8.4; x <= 8.4; x += 0.82) {
      if (rnd() < 0.2) continue;
      out.push({ x: x + (rnd() - 0.5) * 0.25, y: 0.45 + row * 0.5, z: -13.1 - row * 0.95, turn: -x * 0.03, row });
    }
  }
  return out;
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Repeating mesh pattern, one tile per `size` metres, drawn as alpha. */
export function wireTexture(size: number, thickness: number, diamond = false, color = '#fff'): THREE.CanvasTexture {
  const t = canvasTexture(64, 64, (c) => {
    c.strokeStyle = color;
    c.lineWidth = thickness * 64;
    c.beginPath();
    if (diamond) {
      for (const o of [-64, 0, 64]) {
        c.moveTo(o, 0); c.lineTo(o + 64, 64);
        c.moveTo(o + 64, 0); c.lineTo(o, 64);
      }
    } else {
      c.moveTo(32, 0); c.lineTo(32, 64);
      c.moveTo(0, 32); c.lineTo(64, 32);
    }
    c.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / size, 1 / size);
  return t;
}
