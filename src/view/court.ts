/** Geometry of the court, in scene coordinates. Units are metres; z > 0 is the near half. */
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
    { x0: -10, x1: -8, y0: 0, y1: 3 }, { x0: -8, x1: -6, y0: 0, y1: 3 },
    { x0: 6, x1: 8, y0: 0, y1: 3 }, { x0: 8, x1: 10, y0: 0, y1: 3 },
  ];
}

export function meshRects(wall: Wall): Rect[] {
  if (wall === 'far' || wall === 'near') return [{ x0: -5, x1: 5, y0: 3, y1: 4 }];
  return [
    { x0: -10, x1: -8, y0: 3, y1: 4 },
    { x0: -6, x1: -1, y0: 0, y1: 3 }, { x0: 1, x1: 6, y0: 0, y1: 3 },
    { x0: -1, x1: 1, y0: 2.1, y1: 3 },
    { x0: 8, x1: 10, y0: 3, y1: 4 },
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

/** Pieces of steel: the ends, the sides, and what stands beside our own corner, because an ordinary camera looks through that as well. */
export type Steel = Wall | 'nearLeft' | 'nearRight';

/**
 * Steel posts and rails. The near end is separate, because the camera looks through it. Only a `framed` court has posts between its panes of glass: on
 * others the glass stands by itself, up to the corners, and there are only short posts for the wire on top of it.
 */
export function steel(part: Steel, framed: boolean, k = 0.07): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [];
  const o = k / 2 + 0.012;
  const post = (x: number, z: number): THREE.BufferGeometry => (framed ? box(x, 2, z, k, 4, k) : box(x, 3.5, z, k, 1, k));
  if (part === 'near' || part === 'far') {
    const z = (part === 'near' ? 1 : -1) * (10 + o);
    for (const x of [-5, -3, -1, 1, 3, 5]) g.push(post(x + Math.sign(x) * (Math.abs(x) === 5 ? o : 0), z));
    for (const y of [3, 4]) g.push(box(0, y, z, 10 + 2 * k, k * 0.8, k * 0.8));
    return mergeGeometries(g);
  }
  const x = (part === 'left' || part === 'nearLeft' ? -1 : 1) * (5 + o);
  const s = part === 'nearLeft' || part === 'nearRight' ? 1 : -1;
  g.push(post(x, s * 8), box(x, 1.5, s * 6, k, 3, k));
  g.push(box(x, 4, s * 9, k * 0.8, k * 0.8, 2), box(x, 3, s * 8, k * 0.8, k * 0.8, 4));
  if (s < 0) {
    for (const z of [-3.5, -1, 1, 3.5]) g.push(box(x, 1.5, z, k, 3, k));
    g.push(box(x, 3, 0, k * 0.8, k * 0.8, 12), box(x, 2.1, 0, k * 0.8, k * 0.8, 2));
    g.push(box(x, 0.06, 3.5, k * 0.6, k * 0.6, 5), box(x, 0.06, -3.5, k * 0.6, k * 0.6, 5));
  }
  return mergeGeometries(g);
}

/** What stands around the gate in this side wall: a little thicker than the steel, so it covers that. */
export function gate(wall: 'left' | 'right', k = 0.1): THREE.BufferGeometry {
  const x = (wall === 'left' ? -1 : 1) * (5 + 0.047);
  return mergeGeometries([box(x, 1.075, -1, k * 0.9, 2.15, k), box(x, 1.075, 1, k * 0.9, 2.15, k), box(x, 2.1, 0, k * 0.9, k, 2)]);
}

/** All of it in one piece. */
export const allSteel = (framed: boolean, k = 0.07): THREE.BufferGeometry =>
  mergeGeometries((['far', 'left', 'right', 'near', 'nearLeft', 'nearRight'] as const).map((part) => steel(part, framed, k)));

/** Service lines and the centre line, as thin quads. */
export function lines(width = 0.07, y = 0.006): THREE.BufferGeometry {
  const quad = (x: number, z: number, w: number, d: number): THREE.BufferGeometry =>
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);
  return mergeGeometries([
    quad(0, -6.95, 10, width), quad(0, 6.95, 10, width), quad(0, 0, width, 14.3),
  ]);
}

const netTop = (x: number): number => 0.88 + 0.04 * (x / 5) ** 2;

/** The net as a sagging sheet, uv in metres. With more `rows` it can also give, see `netting.ts`. */
export function netSheet(columns = 20, rows = 1): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(10, 1, columns, rows);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = 0.02 + (netTop(x) - 0.02) * (p.getY(i) + 0.5);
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
export function seats(seed = 7): { x: number; row: number; turn: number }[] {
  const out: { x: number; row: number; turn: number }[] = [];
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let row = 0; row < 4; row++) {
    for (let x = -8.4; x <= 8.4; x += 0.82) {
      if (rnd() < 0.2) continue;
      out.push({ x: x + (rnd() - 0.5) * 0.25, row, turn: -x * 0.03 });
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
