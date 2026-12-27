/** Padelcasa: a grey court in an old hall. Long curtains, rusty columns, blue courts on the left, a bar with a balcony on the right, and old windows at the other end. */
import * as THREE from 'three';
import { bench, dice, fairyLights, floor, folds, halos, lettering, nextDoor, palm, people, Place, Props, sign, steps, turfTexture } from './kit.ts';
import type { Watcher } from '../watchers.ts';
import type { Venue } from './venue.ts';

/** The lamps hang on bent arms at the posts of the cage. */
const ARMS: [number, number][] = [[-1, -6], [1, -6], [-1, 6], [1, 6]];
const FAR = -17;
const NEAR = 17;
const RIGHT = 17;
const LEFT = -31;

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

export function padelcasa(): Venue {
  const place = new Place();
  const lit = new Props();
  const glow = new Props();
  place.put(floor('#16171b', ['#3d3f45', '#26282d'], { roughness: 0.8, metalness: 0, speckle: 'rgba(255,255,255,.05)' }));

  // The curtain behind the court, light at eye level and lost in the dark above, with the dark wall over it.
  const up = (y: number): number => 1 - 0.62 * Math.min(1, Math.max(0, (y - 2.5) / 6));
  lit.add(folds(46, 9, 0.34, 0.26, 1, 6).translate(-8, 0, FAR), '#a39c92', (_x, y) => up(y) * (0.8 + 0.2 * Math.min(1, y)));
  lit.box(-8, 11.5, FAR - 0.3, 56, 5.4, 0.2, '#1c1d22');
  // Left: the same curtain further off, and dark boards above it.
  lit.add(folds(34, 6, 0.5, 0.3, 1, 4).rotateY(Math.PI / 2).translate(LEFT, 0, 0), '#80796f', (_x, y) => up(y));
  lit.box(LEFT - 0.2, 10, 0, 0.2, 8, 36, '#17181d');
  // Rusty columns, and beams that carry the roof.
  for (const z of [-14.2, -8.6, 5, 13.6]) {
    lit.box(-7, 6, z, 0.36, 12, 0.36, '#6e3b2a', (_x, y) => 1 - 0.55 * Math.min(1, y / 11));
    lit.box(-7, 0.12, z, 0.62, 0.24, 0.62, '#4b4a4c');
  }
  for (const z of [FAR + 0.8, -13, -9.4, 9.4, 13, NEAR - 0.8]) lit.box(-7, 11.8, z, 52, 0.4, 0.3, '#2a1d1a');
  for (const x of [-26, -20, -14, -7, -1.5, 5, 11]) lit.box(x, 12.2, -13, 0.16, 0.3, 8, '#22232a').box(x, 12.2, 13, 0.16, 0.3, 8, '#22232a');
  // Daylight that never made it through the roof: planks between the beams on the left.
  for (let i = 0; i < 9; i++) lit.box(-25 + i * 1.6, 12.6, -13, 1.1, 0.06, 7, i % 2 ? '#5d5348' : '#443d37');

  // Blue courts next door, behind each other.
  nextDoor(lit, glow, -12.5, -5.5, '#1f5fe0', { strength: 0.66, open: 1 });
  nextDoor(lit, glow, -24, -5.5, '#1f5fe0', { strength: 0.5 });
  const cool: [number, number, number][] = [];
  for (const [x, z] of [[-17.5, -11.5], [-7.45, -11.5], [-19, -11.5], [-19, 0.5]] as const) {
    lit.bar([x, 3, z], [x - 0.5, 4.6, z], 0.1, '#c9ccd2').bar([x - 0.5, 4.6, z], [x + 0.1, 5.9, z], 0.08, '#c9ccd2');
    glow.add(new THREE.BoxGeometry(0.95, 0.1, 0.4).rotateZ(0.2).translate(x + 0.2, 5.95, z), '#8fa6ff', undefined, 3.2);
    cool.push([x + 0.2, 5.9, z]);
  }

  // The lamps over this court: white arms that lean out and come back over the side.
  const lamps: [number, number, number][] = [];
  for (const [s, z] of ARMS) {
    lit.bar([s * 5.06, 3, z], [s * 5.06, 4, z], 0.1, '#17181b').bar([s * 5.06, 3.9, z], [s * 5.95, 5.7, z], 0.11, '#e4e5e8').bar([s * 5.95, 5.65, z], [s * 5.45, 6.75, z], 0.09, '#d4d5d9');
    glow.add(new THREE.BoxGeometry(1.0, 0.1, 0.46).rotateZ(s * 0.18).translate(s * 5.3, 6.8, z), '#f4f6ff', undefined, 5.5);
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
  palm(lit, -6.3, -8.9, 1.7, 17);

  // Right: the wall, a balcony with a slatted rail, and the bar under it.
  const wall = (_x: number, y: number): number => 0.55 + 0.45 * Math.min(1, Math.max(0, (y - 5) / 3));
  lit.box(RIGHT, 6.5, 0, 0.2, 13, 36, '#55565c', wall);
  lit.box(RIGHT - 1.7, 4.55, -1.5, 3.4, 0.24, 26, '#26272b');
  for (let z = -14.4; z <= 11.4; z += 0.3) lit.box(RIGHT - 3.4, 5.3, z, 0.05, 1.25, 0.2, '#8a857d');
  lit.box(RIGHT - 3.4, 5.98, -1.5, 0.12, 0.08, 26, '#6d675f');
  for (const [a, b] of [[-14, -5.5], [-5.5, 3], [3, 11]] as const) fairyLights(glow, lit, [RIGHT - 3.45, 6.15, a], [RIGHT - 3.45, 6.15, b], 0.12, 0.34);
  lit.box(RIGHT - 0.3, 2.2, -1, 0.3, 4.3, 19, '#2b2422');
  for (let y = 0.5; y < 4.2; y += 0.42) lit.box(RIGHT - 0.5, y, 1.5, 0.08, 0.3, 11, y % 0.84 < 0.42 ? '#7a4a2b' : '#653b22');
  for (const [z, w, c, k] of [[-7.6, 1.8, '#ffc27a', 1.5], [-5.2, 1.4, '#ff9b57', 1.2], [-0.8, 2.2, '#ffcf96', 1.5], [2.4, 1.4, '#ff7a3c', 1.2], [5.6, 2, '#ffc27a', 1.4]] as const) {
    glow.add(new THREE.PlaneGeometry(w, 0.75).rotateY(-Math.PI / 2).translate(RIGHT - 0.56, 2.5, z), c, (_x, y) => 0.7 + 0.3 * (y - 2), k);
  }
  lit.box(RIGHT - 2.4, 0.55, 1, 0.7, 1.1, 9, '#6b4227').box(RIGHT - 2.4, 1.13, 1, 0.9, 0.07, 9.3, '#a5713f');
  for (const z of [-2.6, -0.6, 1.4, 3.4]) lit.add(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 8).translate(RIGHT - 3.2, 0.78, z), '#c08a4e').box(RIGHT - 3.2, 0.38, z, 0.07, 0.76, 0.07, '#17181b');
  for (const [z, x] of [[-5.4, 12.6], [-2, 11.9], [5.4, 12.2]] as const) {
    lit.add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 12).translate(x, 0.74, z), '#8a5a33').box(x, 0.36, z, 0.08, 0.72, 0.08, '#17181b');
    for (const s of [-1, 1]) lit.box(x, 0.44, z + s * 0.85, 0.44, 0.06, 0.42, '#d9dade').box(x, 0.72, z + s * 1.05, 0.42, 0.5, 0.05, '#d9dade').box(x, 0.2, z + s * 0.85, 0.3, 0.4, 0.3, '#33343a');
  }

  // Benches along the cage: black boxes with a plank on top. A bag was left behind.
  for (const [x, z, long] of [[6.25, -2.7, 2.6], [6.25, 2.7, 2.6], [-6.2, 2.4, 2.6], [-6.2, -4, 2.4]] as const) bench(lit, x, z, long, '#2b2c31', '#101114');
  lit.box(6.25, 0.66, -3.6, 0.34, 0.3, 0.7, '#1b1c20').box(6.25, 0.83, -3.6, 0.24, 0.06, 0.6, '#b5352a');
  lit.add(new THREE.CylinderGeometry(0.24, 0.2, 0.8, 10).translate(-6.9, 0.4, 5.9), '#1a1b1f').add(new THREE.CylinderGeometry(0.24, 0.2, 0.8, 10).translate(6.6, 0.4, -6.4), '#1a1b1f');

  // The other end: bricks with tall old windows in them, and the last daylight behind those.
  const bricks = new THREE.PlaneGeometry(50, 13, 125, 40).rotateY(Math.PI).translate(-8, 6.5, NEAR);
  lit.add(bricks, '#7a4a3b', (x, y) => up(y) * (0.82 + 0.3 * Math.abs(Math.sin(x * 12.9 + y * 78.2))));
  for (const x of [-25.5, -19.5, -13.8, -9.3, -4.8, 4.8, 9.3, 13.8]) {
    glow.add(new THREE.PlaneGeometry(3, 5.2, 1, 5).rotateY(Math.PI).translate(x, 7, NEAR - 0.06), '#86a0dc', (_x, y) => 0.5 + 0.5 * Math.min(1, Math.max(0, (y - 4.4) / 5)), 0.62);
    lit.box(x, 4.3, NEAR - 0.18, 3.5, 0.2, 0.36, '#6f6c68').box(x, 9.72, NEAR - 0.12, 3.5, 0.28, 0.22, '#4b2d25');
    for (const dx of [-1.5, -0.5, 0.5, 1.5]) lit.box(x + dx, 7, NEAR - 0.1, 0.09, 5.2, 0.08, '#17181b');
    for (let y = 5.3; y < 9.4; y += 1.04) lit.box(x, y, NEAR - 0.1, 3, 0.07, 0.07, '#17181b');
  }
  // Wooden steps to sit on, and the little shop with rackets on its wall.
  steps(lit, -2, 12.4, 8.4, 3, '#7d5535', '#a87446');
  lit.box(7.6, 1.75, 16, 6, 3.5, 0.3, '#2c211b').box(7.6, 3.6, 15.4, 6.4, 0.16, 1.5, '#1a1512').box(4.55, 1.75, 15.6, 0.16, 3.5, 1, '#2c211b').box(10.65, 1.75, 15.6, 0.16, 3.5, 1, '#2c211b');
  glow.add(new THREE.BoxGeometry(5.8, 0.05, 0.08).translate(7.6, 3.44, 15.3), '#ffc27a', undefined, 3);
  for (const [r, y] of [2.75, 1.95].entries()) {
    lit.box(7.6, y - 0.42, 15.78, 5.6, 0.04, 0.12, '#8a5a33');
    for (let i = 0; i < 9; i++) {
      const x = 5.1 + i * 0.62;
      lit.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12).rotateX(Math.PI / 2).translate(x, y, 15.76), ['#d8472f', '#2a57c9', '#e3e4e8', '#e0a011', '#1f8f63', '#22242a', '#8a4bc0'][(i * 3 + r * 2) % 7]!).box(x, y - 0.26, 15.76, 0.05, 0.22, 0.04, '#17181b');
    }
  }
  lit.box(7.6, 0.52, 14.1, 4.2, 1.04, 0.6, '#6b4227').box(7.6, 1.07, 14.1, 4.4, 0.07, 0.8, '#a5713f');
  // A basket full of balls, for a lesson.
  lit.box(4, 0.55, 11.6, 0.5, 0.36, 0.5, '#3a3c43').box(4, 0.2, 11.6, 0.06, 0.4, 0.06, '#17181b');
  for (let i = 0; i < 12; i++) lit.add(new THREE.IcosahedronGeometry(0.06, 1).translate(3.83 + (i % 4) * 0.115, 0.76 + 0.03 * (i % 3), 11.45 + Math.floor(i / 4) * 0.13), '#dbe43a');
  palm(lit, -6.9, 12.4, 2.1, 7);
  palm(lit, 3.4, 13.6, 1.9, 13);
  palm(lit, 11.3, 13.4, 2, 3);
  for (const [a, b] of [[-6.8, -2], [-2, 3.2]] as const) fairyLights(glow, lit, [a, 3.7, 12.1], [b, 3.7, 12.1], 0.3, 0.45);
  for (const x of [-6.8, 3.2]) lit.box(x, 1.85, 12.1, 0.08, 3.7, 0.08, '#17181b');

  lit.lit(place);
  glow.bright(place);
  const name = sign(13, 2.6, (c, w, h) => lettering(c, 'PADELCASA', w / 2, h * 0.54, w * 0.94, '#2a2b31'));
  name.position.set(RIGHT - 0.15, 8.3, -3.5);
  name.rotation.y = -Math.PI / 2;
  const low = sign(5.4, 1.1, (c, w, h) => {
    c.fillStyle = '#121317';
    c.fillRect(0, 0, w, h);
    lettering(c, 'PADELCASA', w / 2, h * 0.55, w * 0.7, '#e9eaee');
  }, 0.85);
  low.position.set(0, 5.75, FAR + 0.95);
  const board = low.clone();
  board.position.set(0, 6.6, NEAR - 0.2);
  board.rotation.y = Math.PI;
  for (const o of [name, low, board]) place.put(o);

  const at = (x: number, z: number, turn: number, seat?: number, y = 0): Watcher => ({ x, y, z, turn, ...(seat !== undefined && { seat }) });
  people(place, [
    at(-2.9, -13, 0.15), at(-2.1, -13.2, -0.1), at(1.5, -13.1, 0.1), at(12.6, -6.25, -0.6, 0.47), at(12.6, -4.55, -2.4, 0.47), at(11.9, -2.85, -0.9, 0.47), at(12.2, 4.55, -1.2, 0.47),
    at(RIGHT - 3.2, -0.6, -1.3, 0.51, 0.3), at(RIGHT - 3.2, 1.4, -1.8, 0.51, 0.3),
    ...([[-5.2, 0], [-4.3, 0], [-1.6, 0], [0.6, 0], [-3.4, 1], [-2.5, 1], [1.2, 1], [-4.9, 2], [-0.6, 2], [0.3, 2]] as const).map(([x, r]) => at(x, 12.65 + r * 0.9, Math.PI + 0.1 * Math.sin(x * 7), 0.42, 0.42 * r)),
    at(7.2, 14.9, Math.PI + 0.2),
  ], ['#24262d', '#c8c9ce', '#3c4a63', '#7a2f28', '#5c5f68', '#2f5147'], { long: 0.65 });
  const shine = halos(place, [...lamps, ...cool], [[0, 'rgba(240,243,255,.8)'], [0.1, 'rgba(205,215,255,.34)'], [0.4, 'rgba(150,170,235,.07)'], [1, 'rgba(120,140,220,0)']], (z) => (z < 0 ? 4 : 2.6));

  return {
    group: place.group,
    ends: place.ends,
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
