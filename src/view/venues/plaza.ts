/** Plaza Padel: deep blue courts side by side in a big dark hall, black cages, a wall of light metal, and a terrace with parasols behind the glass. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fairyLights, floor, folds, halos, lettering, nextDoor, palm, people, Props, sign, turfTexture, type Seated } from './kit.ts';
import type { Venue } from './venue.ts';

const CORNERS: [number, number][] = [[-1, -7.5], [1, -7.5], [-1, 7.5], [1, 7.5]];
/** The metal wall behind everything, and the dark one on the left. */
const FAR = -34;
const LEFT = -21;
const RIGHT = 24;
const BLUE = '#1757c4';

/** A lamp on a black arm that rises from a post and bends over the court. */
function lamp(lit: Props, glow: Props, x: number, z: number, s: number, strength: number): [number, number, number] {
  lit.bar([x, 3, z], [x, 4.6, z], 0.1, '#0d0e11').bar([x, 4.55, z], [x - s * 0.75, 6.5, z], 0.1, '#0d0e11').bar([x - s * 0.72, 6.48, z], [x + s * 0.3, 6.95, z], 0.08, '#0d0e11');
  glow.add(new THREE.BoxGeometry(0.95, 0.1, 0.5).rotateZ(-s * 0.35).translate(x + s * 0.4, 6.95, z), '#fff6e2', undefined, strength);
  return [x + s * 0.4, 6.88, z];
}

function parasol(lit: Props, x: number, z: number, wide: number, turn: number): void {
  const r = wide / Math.SQRT2;
  const place = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateY(Math.PI / 4 + turn).translate(x, 0, z);
  lit.add(place(new THREE.ConeGeometry(r, 0.95, 4, 1, true).translate(0, 3.05, 0)), '#24262b', (px, y) => (0.7 + 0.5 * (y - 2.5)) * (px > x ? 1.25 : 0.85));
  lit.add(place(new THREE.CylinderGeometry(r, r, 0.24, 4, 1, true).translate(0, 2.46, 0)), '#191a1e');
  lit.add(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 6).translate(x, 1.5, z), '#0f1013');
}

export function plaza(): Venue {
  const group = new THREE.Group();
  const lit = new Props();
  const glow = new Props();
  group.add(floor('#0b0c0f', ['#2b2d33', '#191b20'], { roughness: 0.75, metalness: 0.05, speckle: 'rgba(255,255,255,.04)' }));

  // The wall of light corrugated metal, with dark columns and a dark skirting. Lamps shine up against it.
  const lift = (_x: number, y: number): number => (0.55 + 0.45 * Math.min(1, y / 4)) * (1 - 0.45 * Math.min(1, Math.max(0, (y - 7) / 6)));
  lit.add(folds(46, 13, 0.3, 0.07, 0, 6).translate(1.5, 0, FAR), '#b8b6ae', lift);
  lit.add(folds(44, 13, 0.4, 0.09, 0, 6).rotateY(-Math.PI / 2).translate(RIGHT, 0, -12), '#b8b6ae', lift);
  lit.box(1.5, 1, FAR + 0.16, 46, 2, 0.12, '#17191d').box(RIGHT - 0.16, 1, -12, 0.12, 2, 44, '#17191d');
  for (let x = -18; x <= 21; x += 5.6) lit.box(x, 6.5, FAR + 0.3, 0.42, 13, 0.4, '#25272c');
  for (let z = -30; z <= 9; z += 5.6) lit.box(RIGHT - 0.3, 6.5, z, 0.4, 13, 0.42, '#25272c');
  for (const y of [5.2, 9.4]) lit.box(1.5, y, FAR + 0.14, 46, 0.12, 0.12, '#8c8a84').box(RIGHT - 0.14, y, -12, 0.12, 0.12, 44, '#8c8a84');
  // Left: a black wall with a walkway along it.
  lit.box(LEFT, 7, -12, 0.2, 14, 46, '#17181c').box(LEFT + 0.7, 4.4, -12, 1.4, 0.16, 44, '#22242a');
  for (let z = -33; z <= 9; z += 1.4) lit.box(LEFT + 1.4, 5, z, 0.06, 1.1, 0.06, '#2c2f36');
  for (const y of [5.05, 5.55]) lit.box(LEFT + 1.4, y, -12, 0.06, 0.06, 44, '#2c2f36');
  // Beams under the roof.
  for (const z of [-31, -24, -17, -11]) lit.box(1.5, 12.4, z, 46, 0.5, 0.3, '#1a1c21');

  // Courts on both sides, and two more behind the terrace.
  const lamps: [number, number, number][] = [];
  const others: [number, number, number][] = [];
  for (const [s, z] of CORNERS) lamps.push(lamp(lit, glow, s * 5.06, z, -s, 6));
  for (const [x, z] of [[-13.2, -3], [13.2, -3], [-13.4, -25], [-1.6, -26], [10.4, -26]] as const) {
    nextDoor(lit, glow, x, z, BLUE, { steel: '#0e1013', strength: 0.82, open: z > -10 ? -Math.sign(x) : 0 });
    for (const [s, dz] of [[-1, -7.5], [1, 7.5]] as const) others.push(lamp(lit, glow, x + s * 5.06, z + dz, -s, 4.5));
  }

  // The terrace: planks, two black parasols, lounge chairs and long tables.
  const planks = new THREE.BoxGeometry(1, 0.12, 0.3);
  for (let i = 0; i < 17; i++) {
    for (const [j, x] of [-6.4, -3.2, 0, 3.2, 6.4].entries()) {
      lit.add(planks.clone().scale(3.18, 1, 0.94).translate(x, 0.05, -11.9 - i * 0.3), ['#9b7a4e', '#8d6d44', '#a68557', '#93734a'][(i * 3 + j * 5) % 4]!);
    }
  }
  parasol(lit, -4.4, -14.7, 3.9, 0.12);
  parasol(lit, 3.5, -14.6, 4.1, -0.14);
  for (const [x, z] of [[-4.4, -13.4], [3.4, -15.9]] as const) {
    lit.box(x, 0.86, z, 3.2, 0.07, 0.8, '#6f5134').box(x, 0.56, z + 0.75, 3.2, 0.06, 0.32, '#6f5134').box(x, 0.56, z - 0.75, 3.2, 0.06, 0.32, '#6f5134');
    for (const s of [-1.3, 1.3]) lit.box(x + s, 0.48, z, 0.1, 0.74, 1.5, '#1b1c20');
    for (const s of [-0.9, 0.2, 1]) glow.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6).translate(x + s, 0.96, z), '#ffb861', undefined, 2);
  }
  // A dark sofa with cushions, and round wicker chairs.
  lit.box(0, 0.36, -12.9, 2.6, 0.36, 0.9, '#2b2e35').box(0, 0.72, -13.25, 2.6, 0.5, 0.22, '#2b2e35').box(-1.2, 0.6, -12.9, 0.22, 0.4, 0.9, '#2b2e35').box(1.2, 0.6, -12.9, 0.22, 0.4, 0.9, '#2b2e35');
  lit.box(-0.6, 0.68, -13.05, 0.42, 0.36, 0.14, '#b7472f').box(-0.1, 0.68, -13.05, 0.4, 0.34, 0.14, '#4f8a86').box(0.6, 0.68, -13.05, 0.42, 0.36, 0.14, '#a9845a');
  for (const [x, z, t] of [[5.9, -13, 0.4], [6.7, -14.2, -0.3], [-7, -13, 0.3]] as const) {
    lit.add(new THREE.SphereGeometry(0.48, 9, 6, 0, Math.PI * 2, 0.9, 1.5).scale(1, 1, 0.9).rotateX(-0.5).rotateY(t).translate(x, 0.85, z), '#b98a4c');
    lit.add(new THREE.CylinderGeometry(0.34, 0.26, 0.2, 9).translate(x, 0.4, z + 0.05), '#2f4348');
  }
  palm(lit, -1.8, -13.2, 2.3, 3);
  palm(lit, 7.4, -12.7, 2, 8);
  palm(lit, -7.6, -14.6, 2.2, 21);
  for (const [a, b] of [[-7.6, -2.2], [-2.2, 1.6], [1.6, 7.6]] as const) fairyLights(glow, lit, [a, 2.75, -12.3], [b, 2.75, -12.3], 0.28, 0.5);
  for (const x of [-7.6, 7.6]) lit.box(x, 1.4, -12.3, 0.07, 2.8, 0.07, '#17181b');

  group.add(lit.lit(), glow.bright());

  // Banners from red to violet, as in the hall.
  const banner = (x: number, y: number, z: number, tall: number): void => {
    const m = sign(tall * 0.36, tall, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w * 0.4, h);
      g.addColorStop(0, '#e0503f');
      g.addColorStop(0.55, '#b3476a');
      g.addColorStop(1, '#4b4290');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.translate(w / 2, h / 2);
      c.rotate(-Math.PI / 2);
      lettering(c, 'PLAZA PADEL', 0, 4, h * 0.82, '#fdeee8');
    }, 0.95);
    m.position.set(x, y, z);
    group.add(m);
  };
  banner(4.4, 7.6, -17.2, 4.6);
  banner(-9.6, 8, -21, 4.2);

  const at = (x: number, z: number, turn: number, y = 0.42): Seated => ({ x, y, z, turn });
  group.add(people([
    at(-5.4, -12.65, 0.1, 0.5), at(-4.2, -12.65, -0.1, 0.5), at(-3.4, -14.15, 0, 0.5), at(-5.1, -14.15, 0.2, 0.5), at(0.5, -12.85, 0, 0.45), at(-0.7, -12.85, 0.2, 0.45),
    at(2.6, -15.15, -0.1, 0.5), at(4.2, -15.15, 0.1, 0.5), at(5.9, -12.95, -0.3), at(6.7, -14.15, -0.4), at(2.2, -12.2, 0.1, 0.62), at(2.9, -12.25, -0.2, 0.62),
  ], ['#1e222b', '#c65a34', '#39507a', '#d3d2cd', '#6c2f3e', '#2f4a44', '#8b8f99'], { jump: 0.24, seed: 2 }));

  const shine = halos([...lamps, ...others], [[0, 'rgba(255,248,232,.85)'], [0.12, 'rgba(255,240,210,.32)'], [0.45, 'rgba(210,205,190,.06)'], [1, 'rgba(180,180,180,0)']], (z) => (z < 0 ? 4.4 : 2.8));
  group.add(shine.group);
  // A strip of light at the foot of the metal wall.
  const wash = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(46, 0.05).translate(1.5, 2.05, FAR + 0.25)]), new THREE.MeshBasicMaterial({ color: '#d8d4c8' }));
  wash.layers.set(1);
  group.add(wash);

  return {
    group,
    turf: turfTexture({ base: '#1450b8', pool: '96,160,240', bright: 0.36, edge: '4,12,44', grain: ['rgba(4,16,70,.12)', 'rgba(220,232,255,.11)'] }),
    line: { color: '#ffffff', emissive: '#dfe6f2', glow: 0.32 },
    steel: { color: '#0c0d10', metalness: 0.55, roughness: 0.45 },
    wire: { color: '#3b4048', opacity: 0.6, near: 0.13 },
    glass: '#c3d4ee',
    tape: { emissive: '#aeb9d0', glow: 0.25 },
    background: '#08090c',
    fog: '#0c0e13',
    lamps: [{ at: [6, 8, 7], color: '#fff2dc', strength: 2.2 }, { at: [-6, 8, -7], color: '#fff6e6', strength: 1.8 }, { at: [6, 7, -8], color: '#e6ecff', strength: 1.1 }],
    around: ['#d5dcea', '#1c4fa8', 0.7],
    room: { walls: '#111318', floor: '#1b54bd', lamp: [20, 19, 16], at: CORNERS.map(([s, z]) => [s * 6, 6, z] as const), strength: 0.55 },
    shadows: { from: CORNERS.map(([s, z]) => [s * 4.4, 6.9, z * 0.8] as const), color: '#030819', dark: 0.24 },
    grade: { bloom: 0.5, vignette: 0.55, exposure: 1, lift: '#10131c' },
    chill: [0.5, 0.82, 1.2],
    update: shine.fade,
  };
}
