/** Plaza Padel: deep blue courts side by side in a big dark hall, black cages, a wall of light metal, and a terrace with parasols behind the glass, and the desk where everybody comes in at the other end. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { world } from '../fx.ts';
import { barBetween, benches, fairyLights, floor, folds, halos, lettering, palm, people, Place, Props, sign, steps, turfTexture } from './kit.ts';
import { nextDoor } from './next-door.ts';
import { partOf } from '../solids.ts';
import type { Watcher } from '../watchers.ts';
import type { Venue } from './venue.ts';

const CORNERS: [number, number][] = [[-1, -7.5], [1, -7.5], [-1, 7.5], [1, 7.5]];
/** The metal wall behind everything, and the dark one on the left. */
const FAR = -34;
const NEAR = 25;
/** The middle and the length of the walls beside the court. */
const SIDE = (FAR + NEAR) / 2;
const LONG = NEAR - FAR;
const LEFT = -25;
const RIGHT = 24;
/** How wide the walls at the ends are, and their middle. */
const WIDE = 50;
const MID = -0.5;
const BLUE = '#1757c4';
const BLACK = '#0d0e11';

/** A lamp on a black arm that rises from a post and bends over the court. */
function lamp(x: number, z: number, s: number, put: (light: THREE.BufferGeometry, arm: THREE.BufferGeometry, x: number, y: number, z: number) => void): [number, number, number] {
  const arm = mergeGeometries([barBetween([x, 3, z], [x, 4.6, z], 0.1), barBetween([x, 4.55, z], [x - s * 0.75, 6.5, z], 0.1), barBetween([x - s * 0.72, 6.48, z], [x + s * 0.3, 6.95, z], 0.08)]);
  put(new THREE.BoxGeometry(0.95, 0.1, 0.5).rotateZ(-s * 0.35).translate(x + s * 0.4, 6.95, z), arm, x + s * 0.4, 6.88, z);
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
  const place = new Place();
  const lit = new Props();
  const glow = new Props();
  place.put(floor('#0b0c0f', ['#2b2d33', '#191b20'], { roughness: 0.75, metalness: 0.05, speckle: 'rgba(255,255,255,.04)' }));

  // The wall of light corrugated metal, with dark columns and a dark skirting. Lamps shine up against it.
  const lift = (_x: number, y: number): number => (0.55 + 0.45 * Math.min(1, y / 4)) * (1 - 0.45 * Math.min(1, Math.max(0, (y - 7) / 6)));
  lit.add(folds(WIDE, 13, 0.3, 0.07, 0, 6).translate(MID, 0, FAR), '#b8b6ae', lift);
  lit.add(folds(LONG, 13, 0.4, 0.09, 0, 6).rotateY(-Math.PI / 2).translate(RIGHT, 0, SIDE), '#b8b6ae', lift);
  lit.add(folds(WIDE, 13, 0.3, 0.07, 0, 6).rotateY(Math.PI).translate(MID, 0, NEAR), '#b8b6ae', lift);
  lit.box(MID, 1, FAR + 0.16, WIDE, 2, 0.12, '#17191d').box(RIGHT - 0.16, 1, SIDE, 0.12, 2, LONG, '#17191d').box(MID, 1, NEAR - 0.16, WIDE, 2, 0.12, '#17191d');
  for (let x = -23.6; x <= 21; x += 5.6) lit.box(x, 6.5, FAR + 0.3, 0.42, 13, 0.4, '#25272c').box(x, 6.5, NEAR - 0.3, 0.42, 13, 0.4, '#25272c');
  lit.whole(() => { for (let z = -30; z <= NEAR; z += 5.6) lit.box(RIGHT - 0.3, 6.5, z, 0.4, 13, 0.42, '#25272c'); }, 0);
  for (const y of [5.2, 9.4]) lit.box(MID, y, FAR + 0.14, WIDE, 0.12, 0.12, '#8c8a84').box(RIGHT - 0.14, y, SIDE, 0.12, 0.12, LONG, '#8c8a84').box(MID, y, NEAR - 0.14, WIDE, 0.12, 0.12, '#8c8a84');
  // Left: a black wall with a walkway along it.
  lit.box(LEFT, 7, SIDE, 0.2, 14, LONG, '#17181c').box(LEFT + 0.7, 4.4, SIDE, 1.4, 0.16, LONG, '#22242a');
  lit.whole(() => { for (let z = -33; z <= NEAR; z += 1.4) lit.box(LEFT + 1.4, 5, z, 0.06, 1.1, 0.06, '#2c2f36'); }, 0);
  for (const y of [5.05, 5.55]) lit.box(LEFT + 1.4, y, SIDE, 0.06, 0.06, LONG, '#2c2f36');
  // Beams under the roof.
  for (const z of [-31, -24, -17, -11, 11, 17, 23]) lit.box(MID, 12.4, z, WIDE, 0.5, 0.3, '#1a1c21');

  // Courts on both sides, and two more behind the terrace.
  const lamps: [number, number, number][] = [];
  const others: [number, number, number][] = [];
  const light = world(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e2').multiplyScalar(6) }));
  const black = world(new THREE.MeshStandardMaterial({ color: BLACK, roughness: 0.88 }));
  for (const [s, z] of CORNERS) lamps.push(lamp(s * 5.06, z, -s, (g, arm, ...at) => place.head(...at, [g, light], [arm, black])));
  const around = [[-17, -3], [17, -3], [-13.4, -25], [-1.6, -26], [10.4, -26]] as const;
  const screens = nextDoor(place, lit, glow, around.map(([x, z]) => ({ x, z, strength: 0.82 })), { turf: BLUE, steel: '#0e1013', wire: '#3f444d', glass: '#b9cbdc' });
  for (const [x, z] of around) {
    for (const [s, dz] of [[-1, -7.5], [1, 7.5]] as const) others.push(lamp(x + s * 5.06, z + dz, -s, (g, arm, ...at) => {
      // The ones on our side of the courts next door can stand in front of a camera, just like our own.
      if (Math.abs(at[0]) < 12.5) place.head(...at, [g, light], [arm, black]);
      else {
        // With the court that they stand on.
        const part = partOf(z - 10, z + 10);
        glow.whole(() => glow.add(g, '#fff6e2', undefined, 4.5), part);
        lit.whole(() => lit.add(arm, BLACK), part);
      }
    }));
  }

  // The terrace: planks, two black parasols, lounge chairs and long tables.
  const planks = new THREE.BoxGeometry(1, 0.12, 0.3);
  for (let i = 0; i < 17; i++) {
    for (const [j, x] of [-6.4, -3.2, 0, 3.2, 6.4].entries()) {
      lit.add(planks.clone().scale(3.18, 1, 0.94).translate(x, 0.05, -11.9 - i * 0.3), ['#9b7a4e', '#8d6d44', '#a68557', '#93734a'][(i * 3 + j * 5) % 4]!);
    }
  }
  lit.of('cloth', () => {
    parasol(lit, -4.4, -14.7, 3.9, 0.12);
    parasol(lit, 3.5, -14.6, 4.1, -0.14);
  });
  for (const [x, z] of [[-4.4, -13.4], [3.4, -15.9]] as const) {
    lit.box(x, 0.86, z, 3.2, 0.07, 0.8, '#6f5134').box(x, 0.56, z + 0.75, 3.2, 0.06, 0.32, '#6f5134').box(x, 0.56, z - 0.75, 3.2, 0.06, 0.32, '#6f5134');
    for (const s of [-1.3, 1.3]) lit.box(x + s, 0.48, z, 0.1, 0.74, 1.5, '#1b1c20');
    for (const s of [-0.9, 0.2, 1]) glow.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6).translate(x + s, 0.96, z), '#ffb861', undefined, 2);
  }
  // A dark sofa with cushions, and round wicker chairs.
  lit.box(0, 0.14, -12.9, 2.3, 0.12, 0.7, '#121317').box(0, 0.36, -12.9, 2.6, 0.36, 0.9, '#2b2e35').box(0, 0.72, -13.25, 2.6, 0.5, 0.22, '#2b2e35').box(-1.2, 0.6, -12.9, 0.22, 0.4, 0.9, '#2b2e35').box(1.2, 0.6, -12.9, 0.22, 0.4, 0.9, '#2b2e35');
  lit.box(-0.6, 0.68, -13.05, 0.42, 0.36, 0.14, '#b7472f').box(-0.1, 0.68, -13.05, 0.4, 0.34, 0.14, '#4f8a86').box(0.6, 0.68, -13.05, 0.42, 0.36, 0.14, '#a9845a');
  for (const [x, z, t] of [[5.9, -13, -0.3], [6.7, -14.2, -0.4], [-7, -13, 0.3]] as const) {
    // Round the back of whoever sits in it, and open towards the court.
    lit.add(new THREE.SphereGeometry(0.48, 9, 6, Math.PI / 2 + 1, Math.PI * 2 - 2, 0.75, 1.65).scale(1, 1, 0.9).rotateX(-0.2).rotateY(t).translate(x, 0.85, z), '#b98a4c');
    lit.add(new THREE.CylinderGeometry(0.34, 0.26, 0.2, 9).translate(x, 0.4, z + 0.05), '#2f4348').add(new THREE.CylinderGeometry(0.24, 0.3, 0.24, 9).translate(x, 0.2, z + 0.05), '#8a6535');
  }
  palm(lit, -1.8, -13.2, 2.3, 3);
  palm(lit, 7.05, -12.7, 2, 8);
  palm(lit, -7.6, -14.6, 2.2, 21);
  for (const [a, b] of [[-7.6, -2.2], [-2.2, 1.6], [1.6, 7.6]] as const) fairyLights(glow, lit, [a, 2.75, -12.3], [b, 2.75, -12.3], 0.28, 0.5);
  for (const x of [-7.6, 7.6]) lit.box(x, 1.4, -12.3, 0.07, 2.8, 0.07, '#17181b');

  // The other end: a house of light wood in the hall, with the desk and the bar behind large windows, and a roof to look out from.
  const DESK = 18;
  lit.box(1, 3.6, DESK + 2.6, 19, 0.24, 5.4, '#2a2620').box(1, 1.8, DESK + 5, 19, 3.6, 0.2, '#5a4128');
  for (let x = -8.4; x <= 10.4; x += 0.26) lit.box(x, 3.18, DESK, 0.17, 0.62, 0.08, Math.round(x * 100) % 3 ? '#a67c4d' : '#8f683f');
  for (const x of [-8.4, -4.6, -0.9, 2.9, 6.6, 10.4]) lit.box(x, 1.8, DESK, 0.16, 3.6, 0.2, '#17181b');
  for (const x of [-6.5, -2.75, 1, 4.75, 8.5]) {
    glow.add(new THREE.PlaneGeometry(3.5, 2.7, 1, 4).rotateY(Math.PI).translate(x, 1.45, DESK + 0.5), '#ffcf93', (_x, y) => 0.24 + 0.2 * y, 0.9);
    lit.box(x, 0.14, DESK, 3.6, 0.28, 0.12, '#17181b');
  }
  // What stands behind those windows: the desk, shelves with bottles, and lamps over the bar.
  lit.box(-2.75, 0.625, DESK + 0.3, 3, 1.25, 0.2, '#5c3d24').box(4.75, 0.625, DESK + 0.3, 3.2, 1.25, 0.2, '#4a3220');
  for (const y of [1.57, 2.07]) lit.box(8.5, y, DESK + 0.35, 2.9, 0.04, 0.16, '#4a3220');
  for (const x of [7.08, 9.92]) lit.box(x, 1.05, DESK + 0.35, 0.05, 2.1, 0.16, '#4a3220');
  for (const x of [3.6, 4.75, 5.9, -3.6, -1.9]) glow.add(new THREE.SphereGeometry(0.13, 8, 6).translate(x, 2.35, DESK + 0.3), '#fff0cf', undefined, 3);
  for (let i = 0; i < 12; i++) lit.box(7.3 + i * 0.22, 1.75 + (i % 2) * 0.5, DESK + 0.35, 0.1, 0.32, 0.08, ['#3f7a4a', '#b7472f', '#2a57a9', '#d8d6cf'][i % 4]!);
  for (let x = -8.2; x <= 10.2; x += 0.92) lit.box(x, 4.3, DESK + 0.1, 0.05, 1.1, 0.05, '#1c1e23');
  lit.box(1, 4.86, DESK + 0.1, 19, 0.07, 0.07, '#1c1e23');
  // Steps of wood to watch from, and somewhere to sit between the plants.
  steps(lit, 4.4, 12.3, 7.2, 2, '#8d6d44', '#b99763');
  lit.box(-4.6, 0.09, 13.4, 2.7, 0.18, 0.7, '#121317').box(-4.6, 0.36, 13.4, 3, 0.36, 0.9, '#2b2e35').box(-4.6, 0.72, 13.8, 3, 0.5, 0.22, '#2b2e35').box(-5.3, 0.68, 13.6, 0.42, 0.36, 0.14, '#b7472f').box(-3.9, 0.68, 13.6, 0.42, 0.36, 0.14, '#4f8a86');
  lit.add(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 12).translate(-4.6, 0.42, 12.3), '#a67c4d').box(-4.6, 0.2, 12.3, 0.1, 0.4, 0.1, '#17181b');
  palm(lit, -7.2, 13.1, 2.3, 4);
  palm(lit, -1.6, 13.4, 2.2, 12);
  palm(lit, 8.9, 12.9, 2.1, 6);
  benches(lit, '#8d6d44', '#0f1013');

  // Banners, each on two cords from a beam.
  const BANNERS = [[4.4, 7.6, -17, 4.6], [-9.6, 8, -24, 4.2], [-5.6, 7.9, 23, 4.8], [7.6, 7.9, 23, 4.8]] as const;
  for (const [x, y, z, tall] of BANNERS) for (const s of [-1, 1]) lit.bar([x + s * tall * 0.16, y + tall / 2, z], [x + s * tall * 0.16, 12.2, z], 0.03, '#17181b');

  lit.lit(place);
  glow.bright(place);

  // From red to violet, as in the hall.
  for (const [x, y, z, tall] of BANNERS) {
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
    if (z > 0) m.rotation.y = Math.PI;
    place.solid(m, 'cloth');
  }

  const at = (x: number, y: number, z: number, turn: number, seat?: number): Watcher => ({ x, y, z, turn, ...(seat !== undefined && { seat }) });
  /** On the terrace: on a bench, on the sofa, in a wicker chair, or on their feet. */
  const out = (x: number, z: number, turn: number, seat?: number): Watcher => at(x, 0.11, z, turn, seat);
  people(place, [
    out(-5.4, -12.65, 0.1, 0.48), out(-4.2, -12.65, -0.1, 0.48), out(-3.4, -14.15, 0, 0.48), out(-5.1, -14.15, 0.2, 0.48), out(0.5, -12.72, 0, 0.43), out(-0.7, -12.72, 0.1, 0.43),
    out(2.6, -15.15, -0.1, 0.48), out(4.2, -15.15, 0.1, 0.48), out(5.88, -12.86, -0.3, 0.4), out(6.67, -14.06, -0.4, 0.4), out(2.2, -12.2, 0.1), out(2.9, -12.25, -0.2),
    at(-5.2, 0, 13.22, 3.2, 0.54), at(-4, 0, 13.22, 3.05, 0.54),
    ...([[1.6, 0], [2.5, 0], [4.8, 0], [6.9, 0], [3.4, 1], [4.2, 1], [6.1, 1]] as const).map(([x, r]) => at(x, 0.42 * r, 12.55 + r * 0.9, Math.PI + 0.12 * Math.sin(x * 5), 0.42)),
    ...[-6.4, -2.2, -1.3, 3.8, 7.7].map((x) => at(x, 3.72, 18.45, Math.PI + 0.2 * Math.sin(x))),
  ], ['#1e222b', '#c65a34', '#39507a', '#d3d2cd', '#6c2f3e', '#2f4a44', '#8b8f99'], { seed: 2 });

  const shine = halos(place, [...lamps, ...others], [[0, 'rgba(255,248,232,.85)'], [0.12, 'rgba(255,240,210,.32)'], [0.45, 'rgba(210,205,190,.06)'], [1, 'rgba(180,180,180,0)']], (z) => (z < 0 ? 4.4 : 2.8));
  // A strip of light at the foot of the metal wall.
  const wash = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(WIDE, 0.05).translate(MID, 2.05, FAR + 0.25)]), new THREE.MeshBasicMaterial({ color: '#d8d4c8' }));
  wash.layers.set(1);
  place.put(wash, FAR);

  return {
    group: place.group,
    ends: place.ends,
    heads: place.heads,
    solids: place.solids,
    screens,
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
    shadows: { from: CORNERS.map(([s, z]) => [s * 4.4, 6.9, z * 0.8] as const), color: '#030819', dark: 0.75 },
    grade: { bloom: 0.32, vignette: 0.3, exposure: 1, lift: '#10131c' },
    chill: [0.5, 0.82, 1.2],
    update: shine.fade,
    turn: shine.turn,
  };
}
