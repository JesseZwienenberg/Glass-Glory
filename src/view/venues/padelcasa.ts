/** Padelcasa: a grey court in an old hall. Long curtains, rusty columns, blue courts on the left, a bar with a balcony on the right. One end has a yellow cabin, the other a curtain close behind the glass and the stairs to the balcony. */
import * as THREE from 'three';
import { canvasTexture } from '../court.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { world } from '../fx.ts';
import { barBetween, benches, dice, floor, folds, halos, lettering, onlyDirect, palm, people, Place, Props, sign, turfTexture } from './kit.ts';
import { BENCH } from '../space.ts';
import { nextDoor } from './next-door.ts';
import type { Watcher } from '../watchers.ts';
import type { Venue } from './venue.ts';

/** The lamps hang on bent arms at the posts of the cage. */
const ARMS: [number, number][] = [[-1, -6], [1, -6], [-1, 6], [1, 6]];
const FAR = -17;
/** This end is much closer: a few steps behind the glass. */
const NEAR = 13.4;
const RIGHT = 17;
const LEFT = -35;
/** Where the rusty beams cross the hall. */
const BEAMS = [FAR + 0.8, -9.4, -3.4, 2.6, 9.4];
/** How high the dark cord runs along the near curtain. */
const SEAM = 2.45;
const ROOF = 12.3;
/** The floor of the balcony. */
const DECK = 4.67;

/** Sand that has been swept together by a thousand feet: light along the net and the lines, dark where everybody stands. */
function wear(c: CanvasRenderingContext2D): void {
  const rnd = dice(11);
  // Threads in all directions, like felt.
  for (let i = 0; i < 15000; i++) {
    const v = 66 + 82 * rnd();
    c.fillStyle = `rgba(${v},${v},${v + 3},${0.2 + 0.22 * rnd()})`;
    c.save();
    c.translate(rnd() * 512, rnd() * 1024);
    c.rotate(rnd() * 3.2);
    c.fillRect(0, 0, 3 + 7 * rnd(), 2 + 2 * rnd());
    c.restore();
  }
  for (const [x, y, rx, ry] of [[128, 320, 95, 110], [384, 320, 95, 110], [128, 704, 95, 110], [384, 704, 95, 110], [256, 70, 200, 60], [256, 954, 200, 60]] as const) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(62,64,72,.42)');
    g.addColorStop(1, 'rgba(62,64,72,0)');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  // Dry sand, thickest where nobody walks.
  const near = (v: number, at: number, wide: number): number => Math.exp(-(((v - at) / wide) ** 2));
  for (let i = 0; i < 42000; i++) {
    const [x, y] = [rnd() * 512, rnd() * 1024];
    const much = Math.max(0.8 * near(y, 512, 60), 0.5 * near(x, 256, 26) * (Math.abs(y - 512) < 370 ? 1 : 0), 0.45 * near(y, 156, 26), 0.45 * near(y, 868, 26), 0.6 * near(x, 0, 24), 0.6 * near(x, 512, 24));
    if (rnd() > much) continue;
    c.fillStyle = `rgba(206,200,184,${0.14 + 0.22 * rnd()})`;
    c.fillRect(x, y, 2 + 5 * rnd(), 1.5 + 2 * rnd());
  }
}

/** The roof from below: grey insulation between dark purlins, rusty beams, strip lights, and a strip of old skylight over the walkway. */
function roof(): THREE.Mesh {
  const [wide, deep] = [RIGHT - LEFT, NEAR - FAR];
  const map = canvasTexture(1024, 640, (c) => {
    const rnd = dice(23);
    const x = (m: number): number => ((m - LEFT) / wide) * 1024;
    const y = (m: number): number => ((m - FAR) / deep) * 640;
    const patch = (x0: number, x1: number, z0: number, z1: number, color: string): void => {
      c.fillStyle = color;
      c.fillRect(x(x0), y(z0), x(x1) - x(x0), y(z1) - y(z0));
    };
    patch(LEFT, RIGHT, FAR, NEAR, '#55555a');
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = i % 2 ? 'rgba(20,20,22,.1)' : 'rgba(200,195,185,.06)';
      c.fillRect(rnd() * 1024, rnd() * 640, 4 + 16 * rnd(), 1.5);
    }
    for (let z = FAR + 1.6; z < NEAR; z += 1.6) patch(LEFT, RIGHT, z, z + 0.05, 'rgba(24,24,28,.5)');
    patch(6.6, 9, -12.6, 5, '#8a5f33');
    for (let z = -12.6; z < 5; z += 0.8) patch(6.6, 9, z, z + 0.12, '#4d321c');
    for (let m = LEFT + 1.5; m < RIGHT; m += 2.4) patch(m, m + 0.24, FAR, NEAR, '#17181d');
    for (const z of BEAMS) patch(LEFT, RIGHT, z - 0.2, z + 0.2, '#3b1f1b');
    for (const m of [-26, -18, -10.4, 11.6]) for (const z of [-11, -5, 1, 7]) patch(m, m + 0.16, z, z + 1.5, '#e6e9f2');
  });
  // It only looks down: a camera above it sees the court.
  const o = onlyDirect(new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(Math.PI / 2).scale(1, 1, -1), world(new THREE.MeshBasicMaterial({ map, side: THREE.BackSide }))));
  o.position.set((LEFT + RIGHT) / 2, ROOF, (FAR + NEAR) / 2);
  return o;
}

/**
 * The curtain behind the near glass, from `x0` to `x1`: fine folds with black gaps between the lengths of cloth, light where the lamps
 * reach it. The lower half hangs on a cord of its own, and that dark wavy seam runs along the whole wall.
 */
function drape(lit: Props, x0: number, x1: number): void {
  const [wide, mid] = [x1 - x0, (x0 + x1) / 2];
  const cloth = (x: number, y: number): number => {
    const gap = Math.sin(x * 2.3 + 0.7) + Math.sin(x * 5.9) + 0.6 * Math.sin(x * 0.83);
    return (gap > 1.3 || Math.sin(x * 3.7 + 1) + Math.sin(x * 9.1) > 1.75 ? 0.14 : 0.84 + 0.16 * Math.sin(x * 11)) * (1 - 0.66 * Math.min(1, Math.max(0, (y - 3) / 7)));
  };
  lit.add(folds(wide, ROOF - SEAM, 0.17, 0.12, 1, 4).rotateY(Math.PI).translate(mid, SEAM, NEAR), '#9c9994', cloth);
  lit.add(folds(wide, SEAM - 0.05, 0.17, 0.12, 1, 1).rotateY(Math.PI).translate(mid, 0.05, NEAR - 0.1), '#aaa7a1', (x, y) => cloth(x + 0.4, y) * (0.82 + 0.18 * Math.min(1, y)));
  const cord = new THREE.PlaneGeometry(wide, 0.075, Math.round(wide / 0.09), 1).rotateY(Math.PI).translate(mid, SEAM, NEAR - 0.26);
  const at = cord.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + 0.03 * Math.sin(at.getX(i) * 7.3) + 0.025 * Math.sin(at.getX(i) * 17));
  lit.add(cord, '#34343a');
}

/** A red wheel with a fire hose on the wall, with its grey boxes and pipes. */
function hose(lit: Props, x: number): void {
  const wheel = (r: number, thick: number, z: number, color: string): void => { lit.add(new THREE.CylinderGeometry(r, r, thick, 20).rotateX(Math.PI / 2).translate(x, 1.1, z), color); };
  wheel(0.37, 0.16, NEAR + 0.12, '#17181b');
  wheel(0.38, 0.05, NEAR + 0.02, '#b3261d');
  wheel(0.15, 0.04, NEAR - 0.02, '#8a1d17');
  wheel(0.05, 0.05, NEAR - 0.04, '#b9bab8');
  lit.box(x - 0.02, 1.32, NEAR - 0.02, 0.16, 0.07, 0.03, '#c9a53f');
  lit.box(x - 0.1, 2.2, NEAR + 0.2, 0.36, 0.42, 0.2, '#b9bab8').box(x + 0.24, 2.32, NEAR + 0.2, 0.2, 0.14, 0.18, '#8f9191');
  lit.box(x + 0.12, 1.75, NEAR + 0.24, 0.04, 0.9, 0.04, '#3a3b40').box(x + 0.02, 4.2, NEAR + 0.24, 0.05, 3.6, 0.05, '#77787a');
}

/** The wooden stairs to the balcony: up along the curtain, a landing, and a turn to the right wall. */
function stairs(lit: Props): void {
  const [x0, x1, z0, z1, half] = [7.05, 8.35, 10.2, 12.3, 2.1];
  const [wood, dark, rail] = ['#6f4029', '#40241a', '#83502f'];
  const post = (x: number, y: number, z: number): void => { lit.box(x, y + 0.5, z, 0.1, 1.05, 0.1, rail); };
  /** A flight between two places, with a rail on both sides. `across` is half its width. */
  const flight = (a: [number, number], b: [number, number], y0: number, y1: number, across: [number, number]): void => {
    const n = Math.round((y1 - y0) / 0.19);
    const [sx, sz] = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
    const [w, d] = [2 * across[0] + Math.abs(sx), 2 * across[1] + Math.abs(sz)];
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [a[0] + sx * (i + 0.5), y0 + ((y1 - y0) * (i + 1)) / n, a[1] + sz * (i + 0.5)];
      lit.box(x, y - 0.03, z, w + (sx ? 0.03 : 0), 0.06, d + (sz ? 0.03 : 0), wood).box(x + sx * 0.45, y - 0.12, z + sz * 0.45, sx ? 0.02 : w, 0.14, sz ? 0.02 : d, dark);
    }
    for (const s of [-1, 1]) {
      const [dx, dz] = [across[0] * s, across[1] * s];
      lit.bar([a[0] + dx, y0 + 0.06, a[1] + dz], [b[0] + dx, y1 - 0.06, b[1] + dz], 0.14, wood).bar([a[0] + dx, y0 + 1, a[1] + dz], [b[0] + dx, y1 + 1, b[1] + dz], 0.09, rail);
      for (let i = 1; i < n; i++) lit.box(a[0] + sx * i + dx, y0 + ((y1 - y0) * i) / n + 0.5, a[1] + sz * i + dz, 0.025, 0.95, 0.025, '#17181b');
      post(a[0] + dx, y0, a[1] + dz);
      post(b[0] + dx, y1, b[1] + dz);
    }
  };
  const mid = (x0 + x1) / 2;
  flight([mid, z0], [mid, z1], 0, half, [(x1 - x0) / 2, 0]);
  lit.box(mid, half - 0.08, z1 + 0.45, x1 - x0 + 0.1, 0.16, 0.95, wood);
  lit.box(x0, half + 1, z1 + 0.45, 0.09, 0.09, 0.95, rail);
  for (const [x, z] of [[x0, z1 + 0.85], [x1, z1 + 0.85]] as const) lit.box(x, half / 2, z, 0.12, half, 0.12, dark);
  flight([x1, z1 + 0.45], [RIGHT - 3.4, z1 + 0.45], half, DECK, [0, 0.45]);
}

export function padelcasa(): Venue {
  const place = new Place();
  const lit = new Props();
  const glow = new Props();
  place.put(floor('#16171b', ['#3d3f45', '#26282d'], { roughness: 0.8, metalness: 0, speckle: 'rgba(255,255,255,.05)' }));

  // The curtain behind the court, light at eye level and lost in the dark above, up to the roof.
  const up = (y: number): number => 1 - 0.62 * Math.min(1, Math.max(0, (y - 2.5) / 6));
  lit.of('cloth', () => {
    lit.add(folds(50, ROOF, 0.34, 0.26, 1, 6).translate(-10, 0, FAR), '#a39c92', (_x, y) => up(y) * (0.8 + 0.2 * Math.min(1, y)));
    // Left: the same curtain further off.
    lit.add(folds(34, ROOF, 0.5, 0.3, 1, 4).rotateY(Math.PI / 2).translate(LEFT, 0, 0), '#80796f', (_x, y) => up(y));
  });
  // Rusty columns, and beams that carry the roof.
  for (const z of [-14.2, -10.8, 10.8]) {
    lit.box(-7, 6, z, 0.36, 12, 0.36, '#6e3b2a', (_x, y) => 1 - 0.55 * Math.min(1, y / 11));
    lit.box(-7, 0.12, z, 0.62, 0.24, 0.62, '#4b4a4c');
  }
  for (const z of BEAMS) if (Math.abs(z) > 8.5) lit.box((LEFT + RIGHT) / 2, ROOF - 0.35, z, RIGHT - LEFT, 0.5, 0.3, '#4a241d');
  const above = roof();
  place.solid(above, 'hard', 0);

  // Two blue courts next door, side by side. They lie across: their short ends look at our long side.
  const screens = nextDoor(place, lit, glow, [5.1, -6.7].map((z) => ({ x: -22, z, turned: true, strength: 0.62 })), { turf: '#1f5fe0', steel: '#12151b', wire: '#4a4d55', glass: '#b4c2cf' });
  const cool: [number, number, number][] = [];
  for (const [x, z, out] of [[-17, -11.7, -1], [-27, -11.7, -1], [-17, 10.1, 1], [-27, 10.1, 1]] as const) {
    // They come and go with the courts that they stand on.
    lit.whole(() => lit.bar([x, 3, z], [x, 4.7, z + out * 0.7], 0.1, '#c9ccd2').bar([x, 4.7, z + out * 0.7], [x, 5.9, z + out * 0.2], 0.08, '#c9ccd2'), 0);
    glow.whole(() => glow.add(new THREE.BoxGeometry(0.4, 0.1, 0.95).rotateX(out * 0.2).translate(x, 5.95, z), '#8fa6ff', undefined, 3.2), 0);
    cool.push([x, 5.9, z]);
  }

  // The lamps over this court: white arms that lean out and come back over the side.
  const lamps: [number, number, number][] = [];
  const light = world(new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4f6ff').multiplyScalar(5.5) }));
  const white = world(new THREE.MeshStandardMaterial({ color: '#dddee2', roughness: 0.88, envMapIntensity: 0.5 }));
  const black = world(new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.88, envMapIntensity: 0.5 }));
  for (const [s, z] of ARMS) {
    const arm = mergeGeometries([barBetween([s * 5.06, 3.9, z], [s * 5.95, 5.7, z], 0.11), barBetween([s * 5.95, 5.65, z], [s * 5.45, 6.75, z], 0.09)]);
    place.head(s * 5.3, 6.72, z, [new THREE.BoxGeometry(1.0, 0.1, 0.46).rotateZ(s * 0.18).translate(s * 5.3, 6.8, z), light], [arm, white], [barBetween([s * 5.06, 3, z], [s * 5.06, 4, z], 0.1), black]);
    lamps.push([s * 5.3, 6.72, z]);
  }

  // The far right corner: a grey roller door, and the yellow cabin with its lit windows.
  for (let i = 0; i < 16; i++) lit.box(7.4, 4.1 + i * 0.28, FAR + 0.45, 6.4, 0.25, 0.1 + 0.05 * (i % 2), '#8d8f93');
  lit.box(7, 1.75, -15.5, 5, 3.5, 1.9, '#e0a011', (_x, y) => 0.75 + 0.25 * Math.min(1, y / 2));
  lit.box(4.4, 1.8, -15.4, 0.3, 3.7, 2.1, '#d8d9dc').box(7, 3.58, -15.4, 5.4, 0.14, 2.2, '#c9cacd').box(7, 1.75, -14.53, 0.06, 3.3, 0.06, '#8e6408');
  glow.add(new THREE.PlaneGeometry(1.5, 0.75).translate(5.9, 1.95, -14.53), '#cfdcff', undefined, 1.15).add(new THREE.PlaneGeometry(1.4, 0.75).translate(8.2, 1.95, -14.53), '#cfdcff', undefined, 1);
  for (let i = 0; i < 9; i++) lit.box(4.6 + i * 0.6, 0.16, -14.2, 0.6, 0.3, 0.12, i % 2 ? '#17181b' : '#f0bd10');
  palm(lit, 3.7, -13.2, 1.9, 5);
  palm(lit, -5.6, -13.2, 2.1, 9);
  palm(lit, -6.4, -11.7, 1.7, 17);

  // Right: a white wall above, a balcony with a wooden rail along it, and the bar under that.
  lit.box(RIGHT, ROOF / 2, (FAR + NEAR) / 2, 0.2, ROOF, NEAR - FAR, '#b9b8b4', (_x, y) => (y < 5 ? 0.3 : 0.92 - 0.4 * Math.max(0, (y - 7) / 5)));
  const [from, to] = [-14.5, NEAR - 0.1];
  lit.box(RIGHT - 1.7, DECK - 0.12, (from + to) / 2, 3.4, 0.24, to - from, '#26272b').box(RIGHT - 3.42, DECK - 0.42, (from + to) / 2, 0.08, 0.95, to - from, '#2b2a2c');
  lit.whole(() => {
    for (let z = from; z < 12.3; z += 0.17) lit.box(RIGHT - 3.4, DECK + 0.5, z, 0.03, 0.9, 0.03, '#d3d0c9');
    for (let z = from; z < 12.3; z += 2.4) lit.box(RIGHT - 3.4, DECK + 0.5, z, 0.13, 1.15, 0.13, '#6d3a27');
  }, 0);
  lit.box(RIGHT - 3.4, DECK + 1.02, (from + 12.2) / 2, 0.14, 0.08, 12.2 - from, '#7d4630');
  lit.box(RIGHT - 0.3, 2.2, -1, 0.3, 4.3, 19, '#2b2422');
  for (let y = 0.5; y < 4.2; y += 0.42) lit.box(RIGHT - 0.5, y, 1.5, 0.08, 0.3, 11, y % 0.84 < 0.42 ? '#7a4a2b' : '#653b22');
  for (const [z, w, c, k] of [[-7.6, 1.8, '#ffc27a', 1.5], [-5.2, 1.4, '#ff9b57', 1.2], [-0.8, 2.2, '#ffcf96', 1.5], [2.4, 1.4, '#ff7a3c', 1.2], [5.6, 2, '#ffc27a', 1.4]] as const) {
    glow.add(new THREE.PlaneGeometry(w, 0.75).rotateY(-Math.PI / 2).translate(RIGHT - 0.56, 2.5, z), c, (_x, y) => 0.7 + 0.3 * (y - 2), k);
  }
  lit.box(RIGHT - 2.4, 0.55, 1, 0.7, 1.1, 9, '#6b4227').box(RIGHT - 2.4, 1.13, 1, 0.9, 0.07, 9.3, '#a5713f');
  for (const z of [-2.6, -0.6, 1.4, 3.4]) lit.add(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 8).translate(RIGHT - 3.2, 0.78, z), '#c08a4e').box(RIGHT - 3.2, 0.38, z, 0.07, 0.76, 0.07, '#17181b');
  for (const [z, x] of [[-5.4, 12.6], [-2, 11.9], [5.4, 12.2]] as const) {
    lit.add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 12).translate(x, 0.74, z), '#8a5a33').box(x, 0.36, z, 0.08, 0.72, 0.08, '#17181b');
    for (const s of [-1, 1]) lit.box(x, 0.44, z + s * 0.85, 0.44, 0.06, 0.42, '#5c3d2c').box(x, 0.72, z + s * 1.05, 0.42, 0.5, 0.05, '#5c3d2c').box(x, 0.2, z + s * 0.85, 0.3, 0.4, 0.3, '#33343a');
  }

  // The benches are black boxes with a plank on top. A bag was left behind.
  benches(lit, '#2b2c31', '#101114');
  lit.whole(() => lit.box(BENCH.x, 0.66, -BENCH.z - 0.8, 0.34, 0.3, 0.7, '#1b1c20').box(BENCH.x, 0.83, -BENCH.z - 0.8, 0.24, 0.06, 0.6, '#b5352a'), 0);
  lit.add(new THREE.CylinderGeometry(0.24, 0.2, 0.8, 10).translate(-6.9, 0.4, 10.9), '#1a1b1f').add(new THREE.CylinderGeometry(0.24, 0.2, 0.8, 10).translate(6.6, 0.4, -10.9), '#1a1b1f');

  // The other end: the curtain hangs close behind the glass, and where it is open there is a white wall with a fire hose on it.
  lit.of('cloth', () => { for (const [a, b] of [[LEFT, 3.6], [4.6, 6.3], [7.6, RIGHT]] as const) drape(lit, a, b); });
  const blocks = (_x: number, y: number): number => 1 - 0.6 * Math.min(1, Math.max(0, (y - 3) / 7));
  lit.add(new THREE.PlaneGeometry(5.6, ROOF, 1, 8).rotateY(Math.PI).translate(5.8, ROOF / 2, NEAR + 0.32), '#c4c3ba', blocks);
  for (let y = 0.4; y < ROOF; y += 0.4) lit.box(5.8, y, NEAR + 0.31, 5.6, 0.02, 0.02, '#8f8e86', blocks);
  lit.box(3.78, ROOF / 2, NEAR + 0.2, 0.2, ROOF, 0.2, '#8a3b2b', blocks).box(3.8, 3, NEAR + 0.06, 0.26, 0.22, 0.05, '#c23a30');
  hose(lit, 4.22);
  hose(lit, 6.95);
  // The black screen that hangs in the middle.
  lit.box(0.2, 2.95, NEAR - 0.4, 0.95, 0.75, 0.08, '#0f1013').bar([-0.2, 3.3, NEAR - 0.4], [-0.2, ROOF, NEAR - 0.4], 0.02, '#17181b').bar([0.6, 3.3, NEAR - 0.4], [0.6, ROOF, NEAR - 0.4], 0.02, '#17181b');
  stairs(lit);
  palm(lit, -4.9, 12.2, 1.6, 7, 0.42);
  palm(lit, 6.2, 11.2, 1.3, 13, 0.3);
  // What people took off before they played, in a box behind the bench.
  lit.box(7.3, 0.22, 9, 0.5, 0.44, 0.7, '#17181b').box(7.3, 0.5, 8.85, 0.52, 0.16, 0.42, '#7f9a7c').box(7.34, 0.5, 9.22, 0.42, 0.14, 0.26, '#a8a394').box(7.04, 0.3, 9.1, 0.06, 0.3, 0.3, '#9c2f33');

  // The sign at the far end hangs from the first beam.
  for (const x of [-2.5, 2.5]) lit.bar([x, 6.28, FAR + 0.95], [x, ROOF - 0.5, FAR + 0.95], 0.03, '#17181b');
  lit.lit(place);
  glow.bright(place);
  const name = sign(13, 2.6, (c, w, h) => lettering(c, 'PADELCASA', w / 2, h * 0.54, w * 0.94, '#171a3a'));
  name.position.set(RIGHT - 0.15, 8.3, -3.5);
  name.rotation.y = -Math.PI / 2;
  const low = sign(5.4, 1.1, (c, w, h) => {
    c.fillStyle = '#121317';
    c.fillRect(0, 0, w, h);
    lettering(c, 'PADELCASA', w / 2, h * 0.55, w * 0.7, '#e9eaee');
  }, 0.85);
  low.position.set(0, 5.75, FAR + 0.95);
  for (const o of [name, low]) place.put(o);

  const at = (x: number, z: number, turn: number, seat?: number, y = 0): Watcher => ({ x, y, z, turn, ...(seat !== undefined && { seat }) });
  people(place, [
    at(-2.9, -13, 0.15), at(-2.1, -13.2, -0.1), at(1.5, -13.1, 0.1), at(12.6, -6.25, -0.6, 0.47), at(12.6, -4.55, -2.4, 0.47), at(11.9, -2.85, -0.9, 0.47), at(12.2, 4.55, -1.2, 0.47),
    at(RIGHT - 3.2, -0.6, -1.3, 0.51, 0.3), at(RIGHT - 3.2, 1.4, -1.8, 0.51, 0.3),
    // Nobody behind the near glass: between it and the curtain there is hardly room to stand.
    at(RIGHT - 3, 9.4, -1.9, undefined, DECK), at(RIGHT - 3, 10.3, -2.2, undefined, DECK), at(RIGHT - 3, -6, -1.4, undefined, DECK),
  ], ['#24262d', '#c8c9ce', '#3c4a63', '#7a2f28', '#5c5f68', '#2f5147'], { long: 0.65 });
  const shine = halos(place, [...lamps, ...cool], [[0, 'rgba(240,243,255,.8)'], [0.1, 'rgba(205,215,255,.34)'], [0.4, 'rgba(150,170,235,.07)'], [1, 'rgba(120,140,220,0)']], (z) => (z < 0 ? 4 : 2.6));

  return {
    group: place.group,
    ends: place.ends,
    heads: place.heads,
    solids: place.solids,
    screens,
    turf: turfTexture({ base: '#5a5b60', pool: '186,188,196', bright: 0.12, edge: '20,21,26', wear, grain: ['rgba(20,21,26,.16)', 'rgba(240,238,230,.13)'] }),
    line: { color: '#f4f1e2', emissive: '#e8e4d2', glow: 0.3 },
    steel: { color: '#15161a', metalness: 0.5, roughness: 0.5 },
    wire: { color: '#4d5058', opacity: 0.6, near: 0.13 },
    glass: '#cfd6e2',
    tape: { emissive: '#b9bfd0', glow: 0.25 },
    background: '#101116',
    fog: '#15161b',
    lamps: [{ at: [6, 8, 7], color: '#fff4e6', strength: 2 }, { at: [-6, 8, -7], color: '#eaf0ff', strength: 1.7 }, { at: [6, 7, -8], color: '#dfe6ff', strength: 1 }],
    around: ['#d9dde6', '#66676c', 0.8],
    room: { walls: '#25262b', floor: '#6a6b70', lamp: [18, 18, 19], at: ARMS.map(([s, z]) => [s * 6, 6, z] as const), strength: 0.55 },
    shadows: { from: ARMS.map(([s, z]) => [s * 4.6, 6.7, z * 0.85] as const), color: '#07080c', dark: 0.75 },
    grade: { bloom: 0.28, vignette: 0.28, exposure: 1, lift: '#1a1b22' },
    chill: [0.82, 0.86, 0.95],
    update: shine.fade,
    turn: shine.turn,
  };
}
