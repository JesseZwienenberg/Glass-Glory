/**
 * The arenas of the Premier Padel tour. Twelve of them are made after pictures of a match on television (Brussels, Germany, Italy, Kuwait, Mexico, Barcelona,
 * Paris, Qatar, London, Málaga, Valencia and Milano). Of the others only the hall, or that it is in the open air, is true: how they look is our own idea.
 * They are all built by `arena.ts`. Here is only what makes each of them different.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CourtId } from '../../data/courts.ts';
import { canvasTexture } from '../court.ts';
import { world } from '../fx.ts';
import { arena, atBothEnds, cables, gallery, type Ad, type Arena, type Light } from './arena.ts';
import { brand, type Brand } from './brands.ts';
import { dice, onlyDirect, people, sign, type Place, type Props, type Turf } from './kit.ts';
import type { Block } from './stands.ts';
import type { Venue } from './venue.ts';

type Pair = readonly [THREE.ColorRepresentation, THREE.ColorRepresentation];
type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const ENDS = [-1, 1] as const;

// ---- The floor of the court

const blue = (base: string, pool = '90,160,250', bright = 0.2): Turf => ({ base, pool, bright, edge: '4,20,70', grain: ['rgba(4,20,80,.10)', 'rgba(220,235,255,.09)'] });
const black = (base: string): Turf => ({ base, pool: '150,165,170', bright: 0.12, edge: '8,10,12', grain: ['rgba(0,0,0,.16)', 'rgba(230,240,240,.07)'] });

// ---- The light

/** A show in the dark: all light is on the court, and the stands have the colour of the evening. */
const show = (haze: string, o: Partial<Light> = {}): Light => ({
  background: '#030308', fog: '#06060d', haze, lamp: 6, walls: '#0a0912',
  lamps: [{ at: [6, 8, 7], color: '#fbfaff', strength: 2.1 }, { at: [-6, 8, -7], color: '#f4f5ff', strength: 1.7 }, { at: [6, 7, -8], color: '#d8d6ff', strength: 1 }],
  around: ['#cfd4ea', '#3a4c78', 0.7],
  shadows: { from: [], color: '#04081c', dark: 0.68 },
  grade: { bloom: 0.32, vignette: 0.34, exposure: 1, lift: '#0d0e1c' },
  chill: [0.52, 0.84, 1.16],
  ...o,
});
/** The lights of the hall are on. */
const bright = (haze = '200,210,235', o: Partial<Light> = {}): Light => show(haze, {
  background: '#101218', fog: '#1a1d25', lamp: 5,
  around: ['#e2e6f0', '#5a6272', 1],
  shadows: { from: [], color: '#070b14', dark: 0.5 },
  grade: { bloom: 0.24, vignette: 0.22, exposure: 1, lift: '#14161f' },
  ...o,
});
const SUN = [-700, 950, -420] as const;
/** In the open air, or under a roof that lets the day through. */
const day = (o: Partial<Light> = {}): Light => show('255,255,255', {
  background: '#9fb4c4', fog: '#c3cdd2', lamp: 1.6, walls: '#9db7cf', day: true,
  lamps: [{ at: [-7, 9.5, -4.2], color: '#fff3dc', strength: 2.3 }, { at: [5, 7, 9], color: '#e4ecff', strength: 1.1 }, { at: [7, 6, -4], color: '#d8e4ff', strength: 0.5 }],
  around: ['#dfe9f8', '#8a8c8e', 1],
  shadows: { from: [SUN], color: '#0a1020', dark: 0.38 },
  grade: { bloom: 0.14, vignette: 0.18, exposure: 0.95, lift: '#1b2026' },
  chill: [0.68, 0.88, 0.95],
  ...o,
});

// ---- The stands

interface Bowl {
  /** Rows at the ends and beside the court. Without rows at the ends something else stands there. */
  ends: number;
  sides: number;
  /** The light on whoever sits in front and at the back. */
  light: Pair;
  /** Another ring beside the court, further back and higher, and the light on it. */
  ring?: Pair;
  rise?: number;
  full?: number;
}
const bowl = ({ ends, sides, light, ring, rise = 0.36, full = 0.96 }: Bowl): Block[] => ENDS.flatMap((side): Block[] => [
  ...(ends ? [{ along: 'x', side, at: 14.6, from: -20, to: 20, stairs: [-13, -5.6, 5.6, 13], y: 1.1, rows: ends, rise, deep: 0.82, light, full } as const] : []),
  ...(sides ? [{ along: 'z', side, at: 14.2, from: -13, to: 13, stairs: [-6.5, 6.5], y: 0.9, rows: sides, rise: 0.34, deep: 0.82, light, full } as const] : []),
  ...(ring ? [{ along: 'z', side, at: 21.6, from: -24, to: 24, stairs: [-16, -8, 0, 8, 16], y: 4.4, rows: 9, rise: 0.45, deep: 0.82, light: ring, full } as const] : []),
]);
/** So much brighter than in the pictures they were made from: for a stand in the sun. */
const times = (color: string, k: number): THREE.Color => new THREE.Color(color).multiplyScalar(k);
const SUNNY: Pair = [times('#fff6e8', 1.35), times('#fff6e8', 1.2)];
const DARK_SEATS: Arena['seats'] = { step: '#15161c', seat: '#1d2029', stair: ['#4a4d58', '#34363f'] };
const CONCRETE: Arena['seats'] = { step: '#8f908f', seat: '#3c4046', stair: ['#c9c8c4', '#b4b3af'] };
const SCAFFOLD: Arena['seats'] = { step: '#3a3d43', seat: '#22252b', stair: ['#8b8e93', '#717479'] };

// ---- What stands and hangs at the ends

const fill = (c: CanvasRenderingContext2D, w: number, h: number, ...colors: string[]): void => {
  const g = c.createLinearGradient(0, 0, w, h * 0.6);
  colors.forEach((color, i) => g.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, color));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
};
interface Hall { place: Place; lit: Props }
/** A screen high over the stands at both ends, on cables from the roof or from a beam that is `on` so many metres, or on two posts. */
const screen = ({ place, lit }: Hall, paint: Paint, w = 15, h = 5, y = 10.2, on: 'posts' | number = 16.4): void => {
  atBothEnds(place, sign(w, h, paint, 0.7, 768), 0, y, 25, 'hard');
  for (const e of ENDS) {
    lit.box(0, y, e * 25.12, w + 0.12, h + 0.12, 0.2, '#101116');
    if (on === 'posts') for (const s of ENDS) lit.box(s * w * 0.36, (y + h / 2) / 2, e * 25.35, 0.28, y + h / 2, 0.28, '#3c4147');
  }
  if (on !== 'posts') cables(lit, 0, w, y + h / 2, on);
};
/** The same with the name of the tournament. */
const named = (hall: Hall, net: string, colors: readonly string[], ink = '#ffffff', by: Brand = 'qatar'): void => screen(hall, (c, w, h) => {
  fill(c, w, h, ...colors);
  brand(c, `event:${net}`, w / 2, h * 0.4, w * 0.62, h * 0.4, ink);
  brand(c, by, w / 2, h * 0.8, w * 0.24, h * 0.17, ink);
});
/** A cloth on both sides of that screen. */
const cloths = ({ place, lit }: Hall, paint: Paint): void => {
  const one = sign(3.4, 5, paint, 0.62, 256);
  for (const x of [-10.4, 10.4]) {
    atBothEnds(place, one, x, 10.2, 25, 'cloth');
    cables(lit, x, 3.4, 12.7);
  }
};
const stripes = (...colors: string[]): Paint => (c, w, h) => colors.forEach((color, i) => {
  c.fillStyle = color;
  c.fillRect(0, (i * h) / colors.length, w, h / colors.length + 1);
});
/** A wall behind the court instead of a stand, up to 7.6 metres high. */
const wall = (place: Place, lit: Props, paint: Paint, strength = 0.8): void => {
  for (const e of ENDS) lit.box(0, 3.9, e * 15.9, 25, 7.8, 0.4, '#0b0c10');
  atBothEnds(place, sign(24.4, 6.5, paint, strength, 1600), 0, 4.4, 15.68, 'hard');
};
const words = (c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, color: string): void => brand(c, `title:${text}`, x, y, w, h, color);

// ---- Other pieces

/** In the first row people in white robes, as there are around the Gulf. They sit in armchairs on a low platform in front of the stand. */
const ROBES = ['#f1efe9', '#e6e4dd', '#dcdad4', '#f6f5f1', '#1d1c20'];
const robes = (place: Place, lit: Props): void => {
  const seats = [-9.4, -8.5, -7.6, -5, -4.1, -3.2, -2.3, 1.9, 2.8, 3.7, 5.9, 6.8, 9];
  for (const e of ENDS) {
    lit.box(0, 0.5, e * 14.45, 24, 1, 1.3, '#16171c');
    lit.of('cloth', () => {
      for (const x of seats.map((s) => s * e)) {
        lit.box(x, 1.22, e * 14.53, 0.62, 0.44, 0.56, '#6d5a38').box(x, 1.5, e * 14.83, 0.78, 1, 0.14, '#7d6842');
        for (const s of ENDS) lit.box(x + s * 0.35, 1.34, e * 14.55, 0.08, 0.68, 0.6, '#7d6842');
      }
    });
  }
  people(place, ENDS.flatMap((e) => seats.map((x) => ({ x: x * e, y: 1, z: e * 14.5, turn: e < 0 ? 0 : Math.PI, seat: 0.45 }))), ROBES, { long: 1, seed: 17 });
};
/** Flowers on top of the boards beside the court. */
const flowers = (lit: Props, ...colors: string[]): void => {
  const rnd = dice(9);
  for (const s of ENDS) {
    lit.of('leaves', () => lit.box(s * 13.62, 1.12, 0, 0.5, 0.24, 25, '#2e4a2c'));
    // All of them stay with that box, also the ones past the end of the court.
    for (let i = 0; i < 110; i++) lit.whole(() => lit.of('leaves', () => lit.add(new THREE.IcosahedronGeometry(0.09 + 0.06 * rnd(), 0).translate(s * (13.45 + 0.34 * rnd()), 1.26 + 0.08 * rnd(), 24.6 * rnd() - 12.3), colors[i % colors.length]!)), 0);
  }
};
/** What the floor lies on in the open air, as far as anybody can see. */
const ground = (lit: Props, color: string): void => { lit.of(null, () => lit.add(new THREE.PlaneGeometry(150, 150).rotateX(-Math.PI / 2).translate(0, -0.08, 0), color)); };
function palmTree(far: Props, x: number, z: number, tall: number, seed: number): void {
  const rnd = dice(seed);
  const lean = (rnd() - 0.5) * 1.6;
  const top: [number, number, number] = [x + lean, tall, z];
  far.bar([x, 0, z], [x + lean * 0.4, tall * 0.55, z], 0.3, '#8a7350').bar([x + lean * 0.4, tall * 0.55, z], top, 0.24, '#96805a');
  for (let i = 0; i < 13; i++) {
    const long = 2.6 + 1.1 * rnd();
    const leaf = new THREE.PlaneGeometry(0.75, long, 2, 5).translate(0, long / 2, 0);
    const at = leaf.getAttribute('position');
    for (let j = 0; j < at.count; j++) {
      const k = at.getY(j) / long;
      at.setXYZ(j, at.getX(j) * (1.1 - k) * (0.5 + 1.6 * k), at.getY(j) * (1 - 0.45 * k * k), long * 0.85 * k * k - (Math.abs(at.getX(j)) > 0.01 ? 0.12 : 0));
    }
    leaf.rotateX(0.5 + 0.7 * rnd()).rotateY(i * 2.4 + rnd()).translate(...top);
    far.of('leaves', () => far.add(leaf, i % 3 ? '#4d7a34' : '#6b9440', (_x, y) => 0.7 + 0.3 * Math.min(1, Math.max(0, (y - tall + 1.5) / 2.5))));
  }
}
/** A house front of the Plaza Mayor: an arcade of stone, three floors of dark red with white windows and balconies, and a roof. It looks at positive z from z = 0. */
function house(far: Props, put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, from: number, to: number, gap?: readonly [number, number]): void {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): void => { far.add(put(new THREE.BoxGeometry(w, h, d).translate(x, y, z)), color); };
  const mid = (from + to) / 2;
  box(mid, 2.1, -1.2, to - from, 4.2, 0.3, '#3a2c27');
  box(mid, 8.6, -0.6, to - from, 8.8, 1.2, '#a8452f');
  box(mid, 4.35, 0.03, to - from, 0.5, 0.2, '#d9c7a4');
  box(mid, 13.15, 0.15, to - from, 0.35, 0.6, '#e3d6bb');
  box(mid, 13.9, -0.7, to - from, 1.2, 1.2, '#6a6f78');
  for (let x = from + 1.5; x < to; x += 3) {
    if (gap && x > gap[0] && x < gap[1]) continue;
    box(x - 1.5, 2.1, 0, 0.5, 4.2, 0.5, '#d2bf9c');
    for (const y of [5.9, 8.7, 11.4]) {
      box(x, y + 0.1, 0.02, 1.5, 2.2, 0.12, '#f0e7d6');
      box(x, y + 0.1, 0.07, 1.05, 1.9, 0.1, '#46525c');
      if (y < 11) {
        box(x, y - 0.95, 0.35, 1.9, 0.1, 0.7, '#cdbb9a');
        box(x, y - 0.5, 0.68, 1.9, 0.75, 0.04, '#35302f');
      }
    }
  }
}

// ---- All of them

type Own = Pick<Arena, 'net' | 'turf' | 'floor' | 'light' | 'stands' | 'ads' | 'names'> & Partial<Arena>;
/** What is the same on most evenings of the tour. */
const tour = (a: Own): (() => Venue) => () => arena({ seats: DARK_SEATS, cars: ['#4a5560', '#8f9aa3'], chairs: ['#1f4fae', '#0e111a'], posts: '#1b2f9c', gates: '#1b2f9c', glass: '#a9c6f2', ...a });
const TOUR: readonly Ad[] = [{ id: 'airways', foot: '#5c1538' }, { id: 'cupra' }, { id: 'padel3' }];
const PAD: Arena['names'] = { corner: 'qatar', side: ['cupra', 'wilson'] };
/** The boards of a tournament without pictures: its own name first, and then the sponsors of the whole tour. */
const own = (net: string, color: string, ink = '#ffffff'): readonly Ad[] => [{ id: `title:${net}`, ground: color, ink }, ...TOUR];

export const ARENAS: Record<Exclude<CourtId, 'padelcasa' | 'plaza' | 'tch' | 'ahoy' | 'floodlight'>, () => Venue> = {
  abudhabi: tour({
    net: 'ABU DHABI P1', turf: blue('#084c9b'), floor: { dark: '#07100f', glow: ['#1c3635', '#0d1c1a'] },
    light: show('120,220,205'), stands: bowl({ ends: 0, sides: 8, light: ['#f3e2c0', '#7f6c4c'], ring: ['#b79b6c', '#4b3d2a'] }),
    ads: own('ABU DHABI P1', '#0e4a47', '#f4dfae'), names: PAD, chairs: ['#0f5f5a', '#0e1514'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#e9b765', '#2fb3a4']);
      robes(place, lit);
      wall(place, lit, (c, w, h) => {
        fill(c, w, h, '#0b3a3a', '#11605a', '#0b3a3a');
        // A row of white arches, as around the courtyard of a mosque.
        c.fillStyle = '#eadfc6';
        for (let i = 0; i < 13; i++) {
          const [x, r] = [((i + 0.5) * w) / 13, w / 31];
          c.beginPath();
          c.moveTo(x - r, h);
          c.lineTo(x - r, h * 0.78);
          c.quadraticCurveTo(x - r * 0.9, h * 0.66, x, h * 0.58);
          c.quadraticCurveTo(x + r * 0.9, h * 0.66, x + r, h * 0.78);
          c.lineTo(x + r, h);
          c.globalAlpha = 0.5;
          c.fill();
        }
        c.globalAlpha = 1;
        words(c, 'ABU DHABI P1', w / 2, h * 0.3, w * 0.5, h * 0.3, '#f4dfae');
        for (const x of [0.12, 0.88]) brand(c, 'qatar', w * x, h * 0.28, w * 0.1, h * 0.2, '#f4dfae');
      }, 0.62);
    },
  }),
  asuncion: tour({
    net: 'ASUNCIÓN P2', turf: blue('#114d9e'), floor: { dark: '#101218', glow: ['#353840', '#1f2228'] },
    light: bright(), stands: bowl({ ends: 9, sides: 8, light: ['#f2ece6', '#a89f9a'] }),
    ads: own('ASUNCIÓN P2', '#a51d27'), names: PAD, chairs: ['#a51d27', '#14161c'],
    more({ place, lit }) {
      named({ place, lit }, 'ASUNCIÓN P2', ['#a51d27', '#7c1420']);
      cloths({ place, lit }, stripes('#c8202c', '#f2f2f0', '#1d3f94'));
    },
  }),
  barcelona: tour({
    net: 'BARCELONA FINALS', turf: blue('#0838a1'), floor: { dark: '#050609', glow: ['#2d3332', '#181c1d'] },
    light: show('60,80,255', { around: ['#c6d0f0', '#33508c', 0.66] }), stands: bowl({ ends: 12, sides: 9, light: ['#4a5cff', '#1a2390'], ring: ['#2f3fd0', '#131a66'] }),
    seats: { step: '#090b1c', seat: '#0d1130', stair: ['#232c70', '#171e52'] },
    ads: [{ id: 'cupra', ground: '#7b2b60', foot: '#07080b' }, { id: 'airways', ground: '#5c1538' }, { id: 'padel3' }], names: { corner: 'esportcat', side: ['airways', 'title:BARCELONA'] },
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#3b4cff', '#7b2b60']);
      named({ place, lit }, 'BARCELONA FINALS', ['#141a5c', '#5a1f58', '#141a5c'], '#ffffff', 'cupra');
    },
  }),
  bordeaux: tour({
    net: 'BORDEAUX P2', turf: blue('#0e4a9c'), floor: { dark: '#1a1b21', glow: ['#727a82', '#454b53'] },
    light: bright('255,150,170', { around: ['#ece2e8', '#6c6a74', 0.95] }), stands: bowl({ ends: 9, sides: 8, light: ['#f0b9c0', '#7d3244'] }),
    seats: { step: '#1f1419', seat: '#3a1420', stair: ['#6b4650', '#4c3039'] },
    ads: own('BORDEAUX P2', '#5d1027'), names: PAD, chairs: ['#6b1630', '#16151a'],
    more({ place, lit }) {
      // The white boards of the ice rink behind ours, with their yellow edge.
      for (const e of ENDS) lit.box(0, 0.62, e * 14.3, 30, 1.24, 0.14, '#eceff2').box(0, 0.14, e * 14.2, 30, 0.26, 0.06, '#e0b52e');
      for (const s of ENDS) lit.box(s * 13.95, 0.62, 0, 0.14, 1.24, 26, '#eceff2');
      named({ place, lit }, 'BORDEAUX P2', ['#5d1027', '#8e2340']);
    },
  }),
  brussels: tour({
    net: 'BRUSSELS P2', turf: black('#1a1d1a'), floor: { dark: '#4a2719', glow: ['#5b3a2b', '#4d3124'] },
    light: day({ background: '#c9d2d6', horizon: ['#2a3a22', '#46583a'], lamps: [{ at: [6, 9, 7], color: '#ffffff', strength: 1.7 }, { at: [-6, 9, -7], color: '#f3f7ff', strength: 1.5 }, { at: [7, 6, -4], color: '#e6efff', strength: 0.6 }], shadows: { from: [[500, 900, 500], [-500, 900, -500]], color: '#0c0a0a', dark: 0.3 } }),
    stands: bowl({ ends: 12, sides: 8, light: [times('#fff8f0', 1.15), '#f2ece6'] }), seats: SCAFFOLD, glass: '#d3dde0',
    ads: [{ id: 'cbc', ground: '#171a1f', ink: '#a9c2ff' }, { id: 'cupra' }, { id: 'padel3' }], names: { corner: 'bullpadel', side: ['title:P2', 'title:BRUSSELS'] }, cars: ['#2c3138', '#59636c'],
    more({ place, lit }) {
      ground(lit, '#4f6a35');
      // A tent on steel posts: the day comes in on all sides.
      for (const s of ENDS) lit.whole(() => {
        for (const z of [-24.5, -12, 0, 12, 24.5]) lit.box(s * 22.6, 5, z, 0.35, 10, 0.35, '#3c4147');
        lit.box(s * 22.6, 9.9, 0, 0.4, 0.4, 49.4, '#3c4147');
      });
      for (const e of ENDS) {
        for (const x of [-13, 0, 13]) lit.box(x, 6, e * 25.2, 0.35, 12, 0.35, '#3c4147');
        lit.box(0, 9.9, e * 25, 46, 0.4, 0.4, '#3c4147');
      }
      screen({ place, lit }, (c, w, h) => { fill(c, w, h, '#171a1f'); brand(c, 'event:BRUSSELS P2', w / 2, h / 2, w * 0.7, h * 0.56); }, 11, 2.6, 8, 9.8);
      // White cloth with its ribs, which only looks down: a camera above it sees the court.
      const cloth = canvasTexture(64, 512, (c) => {
        c.fillStyle = '#e4e9ea';
        c.fillRect(0, 0, 64, 512);
        for (let i = 0; i <= 8; i++) {
          c.fillStyle = i % 2 ? 'rgba(120,134,140,.35)' : '#5b646a';
          c.fillRect(0, (i * 512) / 8 - 3, 64, 6);
        }
      });
      const roof = onlyDirect(new THREE.Mesh(mergeGeometries(ENDS.map((s) => new THREE.PlaneGeometry(Math.hypot(22.8, 3.4), 50).rotateX(Math.PI / 2).rotateZ(-s * Math.atan(3.4 / 22.8)).translate(s * 11.4, 11.8, 0))), world(new THREE.MeshBasicMaterial({ map: cloth, fog: false }))));
      place.solid(roof, 'cloth', 0);
    },
  }),
  buenosaires: tour({
    net: 'BUENOS AIRES P1', turf: blue('#0a4798'), floor: { dark: '#060a12', glow: ['#17253a', '#0c1422'] },
    light: show('130,200,255', { around: ['#d6e6f6', '#3a5c84', 0.8] }), stands: bowl({ ends: 12, sides: 9, light: ['#d6ecff', '#5a86b0'], ring: ['#8fbbe0', '#375a80'] }),
    ads: own('BUENOS AIRES P1', '#3f93cf'), names: PAD, chairs: ['#3f8fcb', '#10151c'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#8fd0ff', '#ffffff'], 0.34);
      named({ place, lit }, 'BUENOS AIRES P1', ['#14365c', '#2f7fbd', '#14365c']);
      cloths({ place, lit }, (c, w, h) => {
        stripes('#6db6e6', '#f5f7f8', '#6db6e6')(c, w, h);
        c.fillStyle = '#e7a92c';
        c.beginPath();
        c.arc(w / 2, h / 2, w * 0.13, 0, 7);
        c.fill();
      });
    },
  }),
  cancun: tour({
    net: 'CANCÚN P2', turf: blue('#1350a1'), floor: { dark: '#b7a077', glow: ['#a3906e', '#9a8765'] },
    light: day({ horizon: ['#23502b', '#3b6b34'], fog: '#bfdbe2', background: '#8fc3da' }), stands: bowl({ ends: 7, sides: 6, light: SUNNY }), seats: SCAFFOLD, glass: '#cfe6f2',
    ads: own('CANCÚN P2', '#0e8f9f'), names: { ...PAD, ink: '#4b3d24' }, cars: ['#e9ecec', '#3b5f63'], chairs: ['#0e8f9f', '#3a3a38'],
    more({ place, lit, far }) {
      ground(lit, '#d9c79c');
      for (const [x, z, tall] of [[-19, -25, 9], [-12.5, -27.5, 11], [-5, -24, 8.4], [3.5, -28, 11.5], [9, -24.5, 9], [16, -27, 10.5], [22, -23, 9], [-22.5, -12, 9.5], [-23.5, 3, 10.5], [-22, 13, 9], [22.5, -9, 10.5], [23.5, 4, 9], [22, 15, 10], [-17, 25, 10], [-8, 27, 11], [2, 24, 9], [10, 27, 11], [18, 25, 9]] as const) far.whole(() => palmTree(far, x, z, tall, Math.round(100 + 3 * x + 7 * z)));
      // The sea, behind the palms on both sides.
      for (const e of ENDS) far.of(null, () => far.box(0, 0.5, e * 58, 150, 3, 0.5, '#2aa6b5').box(0, 1.6, e * 57.5, 150, 0.5, 0.5, '#1c8095'));
      screen({ place, lit }, (c, w, h) => { fill(c, w, h, '#0e8f9f', '#14b0a8'); brand(c, 'event:CANCÚN P2', w / 2, h / 2, w * 0.7, h * 0.56); }, 11, 2.4, 6.2, 'posts');
    },
  }),
  dubai: tour({
    net: 'DUBAI P1', turf: blue('#09489a'), floor: { dark: '#050506', glow: ['#1f1c1a', '#0f0f0e'] },
    light: show('255,205,120'), stands: bowl({ ends: 0, sides: 9, light: ['#f0dcb6', '#6d5835'], ring: ['#a88a55', '#40321c'] }),
    ads: own('DUBAI P1', '#1a1712', '#f0c566'), names: PAD, chairs: ['#8a6d2f', '#100f0d'], cars: ['#c8a85a', '#2a2b2e'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#ffcf7a', '#c98f2a']);
      robes(place, lit);
      wall(place, lit, (c, w, h) => {
        fill(c, w, h, '#0c1230', '#2c1d4c', '#0c1230');
        const rnd = dice(31);
        c.fillStyle = '#05070f';
        for (let x = 0; x < w; x += w / 46) {
          const tall = h * (0.16 + 0.26 * rnd() * (1 - Math.abs(x / w - 0.5)));
          c.fillRect(x, h - tall, w / 50, tall);
        }
        // The tower, in steps, and little windows everywhere.
        for (const [wide, tall] of [[0.036, 0.42], [0.027, 0.58], [0.018, 0.74], [0.009, 0.87], [0.003, 0.97]] as const) c.fillRect(w * (0.63 - wide / 2), h * (1 - tall), w * wide, h * tall);
        c.fillStyle = '#ffd27a';
        for (let i = 0; i < 620; i++) {
          const x = rnd();
          const tower = i % 4 === 0;
          c.fillRect(w * (tower ? 0.622 + 0.016 * x : x), h * (1 - (tower ? 0.66 : 0.17) * rnd()), 2, 2.5);
        }
        words(c, 'DUBAI P1', w * 0.43, h * 0.32, w * 0.26, h * 0.34, '#f0c566');
      }, 0.72);
    },
  }),
  durban: tour({
    net: 'DURBAN P1', turf: blue('#0c4f9b'), floor: { dark: '#04100f', glow: ['#15383c', '#0a1f23'] },
    light: show('255,190,90', { around: ['#e2e2d6', '#3d6a70', 0.8] }), stands: bowl({ ends: 11, sides: 8, light: ['#ffe2ae', '#8a6a3c'] }),
    ads: own('DURBAN P1', '#0b6b5c', '#ffd65a'), names: PAD, chairs: ['#0b6b5c', '#0d1413'],
    more({ place, lit }) {
      named({ place, lit }, 'DURBAN P1', ['#063b4a', '#0b6b5c', '#0e8f8a'], '#ffe08a');
      cloths({ place, lit }, stripes('#c8372d', '#f4f4f0', '#12804f', '#f2b632', '#15171a', '#f4f4f0', '#23408f'));
    },
  }),
  germany: tour({
    net: 'GERMANY P2', turf: blue('#0345d6', '60,160,255', 0.26), floor: { dark: '#050408', glow: ['#261e2b', '#150f17'] },
    light: show('150,90,255', { background: '#040207', fog: '#07040c' }), stands: bowl({ ends: 9, sides: 6, light: ['#6a3a78', '#1f1030'] }),
    seats: { step: '#0c0912', seat: '#120d1b', stair: ['#241a33', '#181124'] },
    ads: [{ id: 'dsports' }, { id: 'cupra' }, { id: 'wilson' }], names: { corner: 'matrix', side: ['wilson', 'cupra'] }, cars: ['#e9ecef', '#dfe3e6'],
    more({ place, lit, glow }) {
      // Warm little lamps in two lines over the far end, and red and purple light on the walls.
      for (const e of ENDS) {
        for (const x of [-3.1, 3.1]) for (let i = 0; i < 12; i++) glow.of(null, () => glow.add(new THREE.OctahedronGeometry(0.05).translate(x * (1 + i * 0.01), 6.4 + i * 0.5, e * (17 + i * 0.25)), '#ffc26a', undefined, 2.2));
        for (const s of ENDS) lit.box(s * 19, 4, e * 23.52, 6.1, 8, 0.2, '#0c0a12');
        for (const s of ENDS) glow.add(new THREE.PlaneGeometry(6, 7).rotateY(e < 0 ? 0 : Math.PI).translate(s * 19, 4.4, e * 23.4), s * e > 0 ? '#5a1020' : '#2a1468', undefined, 0.5);
      }
      named({ place, lit }, 'GERMANY P2', ['#150d2a', '#3a1550', '#150d2a'], '#d9d2ee');
    },
  }),
  gijon: tour({
    net: 'GIJÓN P2', turf: blue('#114e9b'), floor: { dark: '#0c1112', glow: ['#364243', '#1e2727'] },
    light: bright('190,235,225'), stands: bowl({ ends: 10, sides: 8, light: ['#e2f2ec', '#7f9c94'] }),
    ads: own('GIJÓN P2', '#0f5d4c'), names: PAD, chairs: ['#b3202c', '#14171a'],
    more({ place, lit }) {
      named({ place, lit }, 'GIJÓN P2', ['#0c3f3a', '#0f6f5a']);
      cloths({ place, lit }, stripes('#f2f2f0', '#f2f2f0', '#c2202c', '#c2202c'));
    },
  }),
  italy: tour({
    net: 'ITALY MAJOR', turf: blue('#1735ba', '90,130,250', 0.14), floor: { dark: '#33353c', glow: ['#393a3f', '#313136'] },
    light: day({ lamps: [{ at: [-7, 9.5, -4.2], color: '#fff0d8', strength: 1.9 }, { at: [5, 7, 9], color: '#e4ecff', strength: 1.3 }, { at: [7, 6, -4], color: '#d8e4ff', strength: 0.6 }], horizon: ['#27381f', '#3c4d2c'], shadows: { from: [SUN], color: '#0a1020', dark: 0.26 } }),
    stands: bowl({ ends: 12, sides: 11, light: [times('#fff2e0', 1.12), '#efe3d6'] }), seats: CONCRETE, posts: '#e8eaee', glass: '#b9cff5',
    ads: [{ id: 'bnl', ground: '#4a4650', ink: '#f3b9e6' }, { id: 'oysho', ground: '#4a4650' }, { id: 'padel3', ground: '#4a4650' }], names: { corner: 'qatar', side: ['bnl', 'title:ITALY MAJOR'] },
    more({ place, lit, far }) {
      ground(lit, '#55663a');
      flowers(lit, '#e89ab4', '#f6f0ee', '#d9476a');
      // Umbrella pines around the stadium.
      const rnd = dice(3);
      for (const [x, z] of [[-24, -29], [-13, -31], [-3, -30], [8, -32], [18, -29], [27, -25], [-28, -14], [28, -10], [-28, 5], [28, 8], [-22, 29], [-9, 31], [4, 30], [15, 31], [25, 27]] as const) {
        const tall = 12 + 3 * rnd();
        far.whole(() => {
          far.bar([x, 0, z], [x + 0.6, tall, z], 0.45, '#5d4837');
          for (let i = 0; i < 5; i++) far.of('leaves', () => far.add(new THREE.IcosahedronGeometry(2.5, 1).scale(1.25, 0.42, 1.1).translate(x + 0.6 + 2.4 * Math.cos(i * 1.3) * rnd(), tall + 0.5 * rnd(), z + 1.6 * Math.sin(i * 1.3)), i % 2 ? '#2f4f2a' : '#3d6132', (_x, y) => 0.75 + 0.35 * Math.min(1, Math.max(0, y - tall + 0.5))));
        });
      }
      screen({ place, lit }, (c, w, h) => { fill(c, w, h, '#3a3742', '#5b3a5e'); brand(c, 'bnl', w / 2, h / 2, w * 0.6, h * 0.76, '#f3c6ea'); }, 9, 2.8, 8.2, 'posts');
    },
  }),
  kuwait: tour({
    net: 'KUWAIT MAJOR', turf: blue('#133dc6', '100,150,255', 0.16), floor: { dark: '#07080c', glow: ['#474442', '#252424'], speckle: 'rgba(90,150,255,.16)' },
    light: show('255,170,90'), stands: [
      ...ENDS.map((side): Block => ({ along: 'x', side, at: 15.2, from: -20, to: 20, stairs: [-13, -5.6, 5.6, 13], y: 1.5, rows: 9, rise: 0.4, deep: 0.82, light: ['#b98a5c', '#ff9a3c'], full: 0.8 })),
    ],
    ads: [{ id: 'airways', ground: '#15171c', foot: '#8f2a72' }, { id: 'cupra' }, { id: 'ooredoo' }], names: { corner: 'who', side: ['airways', 'title:KUWAIT MAJOR'] },
    more({ place, lit, glow }) {
      robes(place, lit);
      // Open floor on both sides, up to walls in orange light.
      for (const s of ENDS) {
        lit.box(s * 24.3, 2.6, 0, 0.3, 5.2, 50, '#15100d');
        for (let z = -21; z <= 21; z += 6) glow.whole(() => glow.add(new THREE.PlaneGeometry(4.4, 3.2).rotateY((-s * Math.PI) / 2).translate(s * 24.1, 2.5, z), z % 4 === 0 ? '#ff7a2a' : '#c9541a', undefined, 0.42), 0);
      }
      named({ place, lit }, 'KUWAIT MAJOR', ['#1d120c', '#5c2a10', '#1d120c'], '#ffd7a8');
    },
  }),
  london: tour({
    net: 'LONDON P1', turf: black('#242a28'), floor: { dark: '#0b0e14', glow: ['#525856', '#2e3334'] },
    light: bright('205,215,255', { background: '#07080c', fog: '#0e1016' }), stands: bowl({ ends: 12, sides: 9, light: ['#dfe2ea', '#6d7280'], ring: ['#8a90a0', '#3c404c'] }), glass: '#c3d4dc',
    seats: { step: '#12203c', seat: '#1a1d26', stair: ['#3c4250', '#2b303b'] },
    ads: [{ id: 'heineken', ground: '#2b3036', foot: ['#0b7a2a', '#16419c'] }, { id: 'oysho', ground: '#2b3036' }, { id: 'cupra', ground: '#2b3036' }], names: { corner: 'oysho', side: ['title:LONDON P1', 'oysho'] }, cars: ['#4f8a92', '#3d464d'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#a8b6e8', '#4a62c8'], 0.3);
      named({ place, lit }, 'LONDON P1', ['#0f1a3c', '#1d2f6a', '#0f1a3c'], '#ffffff', 'heineken');
    },
  }),
  madrid: tour({
    net: 'MADRID P1', turf: blue('#0b4491'), floor: { dark: '#060607', glow: ['#2c2d30', '#17181c'] },
    light: show('255,90,100'), stands: bowl({ ends: 13, sides: 9, light: ['#f2b0b4', '#8a2a38'], ring: ['#c05a66', '#541a26'] }),
    seats: { step: '#1a0d12', seat: '#260f16', stair: ['#5a2630', '#3b1820'] },
    ads: [{ id: 'event:MADRID P1', ground: '#c8102e' }, { id: 'oysho' }, { id: 'cupra' }, { id: 'airways' }], names: { corner: 'qatar', side: ['title:MADRID P1', 'oysho'] }, chairs: ['#1f4fae', '#14161c'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#ff4a5c', '#ffffff'], 0.34);
      named({ place, lit }, 'MADRID P1', ['#8f0c22', '#c8102e', '#8f0c22'], '#ffffff', 'oysho');
      // Seven white stars on red: the flag of the region.
      cloths({ place, lit }, (c, w, h) => {
        fill(c, w, h, '#c8102e');
        c.fillStyle = '#f6f4f2';
        for (let i = 0; i < 7; i++) {
          const [x, y] = i < 4 ? [(i + 0.9) / 4.8, 0.38] : [(i - 2.6) / 4.8 + 0.06, 0.58];
          c.beginPath();
          for (let k = 0; k < 10; k++) c.lineTo(x * w + w * (k % 2 ? 0.035 : 0.09) * Math.sin((k * Math.PI) / 5), y * h - w * (k % 2 ? 0.035 : 0.09) * Math.cos((k * Math.PI) / 5));
          c.fill();
        }
      });
    },
  }),
  malaga: tour({
    net: 'MÁLAGA P1', turf: blue('#0f3e85', '90,140,210'), floor: { dark: '#08070a', glow: ['#45453e', '#252524'] },
    light: show('95,90,255'), stands: bowl({ ends: 12, sides: 9, light: ['#6f6bd8', '#252070'], ring: ['#4540a8', '#1a1650'] }),
    seats: { step: '#0c0b1a', seat: '#11102a', stair: ['#25224e', '#1a1838'] },
    ads: [{ id: 'title:MOVISTAR ARENA', foot: '#e0121f' }, { id: 'heineken' }, { id: 'cupra' }], names: { corner: 'qatar', side: ['title:MÁLAGA P1', 'cupra'] },
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#5a55ff', '#2f2a9a']);
      named({ place, lit }, 'MÁLAGA P1', ['#141240', '#2b2780', '#141240'], '#e6e4ff', 'cupra');
    },
  }),
  mexico: tour({
    net: 'MEXICO MAJOR', turf: blue('#054fe3', '60,140,255', 0.24), floor: { dark: '#050506', glow: ['#2d2c26', '#191815'] },
    light: show('190,210,255', { open: true }), stands: bowl({ ends: 0, sides: 11, light: ['#c9b9a4', '#3c342c'] }),
    ads: [{ id: 'gnp', ground: '#12181d' }, { id: 'mifel', ground: '#12181d' }, { id: 'vivir', ground: '#0d3a4a' }, { id: 'cupra', ground: '#12181d' }], names: { corner: 'qatar', side: ['gnp', 'title:MEXICO MAJOR'] }, chairs: ['#1a5fa8', '#0e1318'],
    more({ place, lit }) {
      ground(lit, '#08090c');
      wall(place, lit, (c, w, h) => {
        fill(c, w, h, '#15161a');
        brand(c, 'vivir', w / 2, h * 0.24, w * 0.34, h * 0.3);
        for (const x of [0.2, 0.8]) brand(c, 'gnp', w * x, h * 0.22, w * 0.15, h * 0.26);
        for (const [x, id] of [[0.07, 'qatar'], [0.93, 'event:MEXICO MAJOR']] as const) brand(c, id, w * x, h * 0.22, w * 0.1, h * 0.14);
        c.fillStyle = '#0c0d10';
        c.fillRect(0, h * 0.46, w, h);
      });
    },
  }),
  miami: tour({
    net: 'MIAMI P1', turf: blue('#0a4ca1'), floor: { dark: '#0c0512', glow: ['#2c1835', '#170c1d'] },
    light: show('255,90,190', { around: ['#e8d6f0', '#3b5c96', 0.75] }), stands: bowl({ ends: 0, sides: 9, light: ['#ffb4dc', '#4a2c86'], ring: ['#58c8d8', '#1c3c6c'] }),
    ads: own('MIAMI P1', '#e0357f'), names: PAD, chairs: ['#0fa3a8', '#17101c'], cars: ['#e8eaee', '#0fa3a8'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#ff4fa8', '#28d5d8']);
      wall(place, lit, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        for (const [k, color] of [[0, '#2a1152'], [0.5, '#a42c80'], [0.86, '#f0784e'], [1, '#12505e']] as const) g.addColorStop(k, color);
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        // The sun goes down behind two palms on either side.
        c.fillStyle = '#ffc46a';
        c.beginPath();
        c.arc(w * 0.5, h * 0.86, h * 0.36, Math.PI, 0);
        c.fill();
        c.fillStyle = '#12505e';
        c.fillRect(0, h * 0.86, w, h);
        c.strokeStyle = '#170a2c';
        c.lineCap = 'round';
        for (const [x, tall, lean] of [[0.1, 0.72, 0.02], [0.18, 0.55, -0.015], [0.83, 0.6, 0.015], [0.91, 0.76, -0.02]] as const) {
          const [tx, ty] = [w * (x + lean), h * (1 - tall)];
          c.lineWidth = h * 0.022;
          c.beginPath();
          c.moveTo(w * x, h);
          c.quadraticCurveTo(w * x, h * 0.6, tx, ty);
          c.stroke();
          for (let i = 0; i < 9; i++) {
            const a = Math.PI + (i * Math.PI) / 8;
            c.lineWidth = h * 0.03;
            c.beginPath();
            c.moveTo(tx, ty);
            c.quadraticCurveTo(tx + h * 0.13 * Math.cos(a), ty + h * 0.15 * Math.sin(a) - h * 0.03, tx + h * 0.23 * Math.cos(a), ty + h * 0.11 * Math.sin(a) + h * 0.07);
            c.stroke();
          }
        }
        words(c, 'MIAMI P1', w / 2, h * 0.3, w * 0.42, h * 0.34, '#ffffff');
      }, 0.66);
    },
  }),
  milano: tour({
    net: 'MILANO P1', turf: blue('#05369d'), floor: { dark: '#060606', glow: ['#37372c', '#1d1e18'] },
    light: show('190,110,255'), stands: bowl({ ends: 11, sides: 9, light: ['#dba6e0', '#5a2fb8'], ring: ['#8a4fd8', '#33187a'] }),
    seats: { step: '#120c20', seat: '#1a1130', stair: ['#3a2860', '#281a46'] },
    ads: [{ id: 'padel3', ground: '#3b3d42', foot: '#07080b' }, { id: 'oysho', ground: '#3b3d42' }, { id: 'philips', ground: '#3b3d42' }], names: { corner: 'qatar', side: ['oysho', 'title:MILANO P1'] }, cars: ['#8c9c96', '#5b6a66'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#b45cff', '#ff4fa0']);
      named({ place, lit }, 'MILANO P1', ['#1d1040', '#5a2a9a', '#1d1040'], '#f0e6ff', 'bullpadel');
    },
  }),
  munich: tour({
    net: 'MUNICH P2', turf: blue('#0a4a9f'), floor: { dark: '#07090d', glow: ['#252d36', '#13171e'] },
    light: show('150,205,255', { around: ['#dbe8fa', '#3b5f94', 0.78] }), stands: bowl({ ends: 14, sides: 9, light: ['#d2e6ff', '#5b7ca8'], ring: ['#8db2dc', '#34506f'], rise: 0.42 }),
    ads: own('MUNICH P2', '#1f6fb8'), names: PAD, chairs: ['#1f6fb8', '#11151a'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#bfe0ff', '#3a8fe0'], 0.34);
      named({ place, lit }, 'MUNICH P2', ['#0f2c4c', '#1f6fb8', '#0f2c4c']);
      // The white and blue diamonds of Bavaria.
      cloths({ place, lit }, (c, w, h) => {
        fill(c, w, h, '#f2f5f8');
        c.fillStyle = '#2a86cf';
        const [a, b] = [w / 4, h / 7];
        for (let i = -1; i < 9; i++) for (let j = -1; j < 5; j++) {
          const [x, y] = [j * a + (i * a) / 2, i * b];
          c.beginPath();
          for (const [dx, dy] of [[a / 2, 0], [a * 0.75, b], [a / 4, b], [0, 0]] as const) c.lineTo(x + dx, y + dy);
          c.fill();
        }
      });
    },
  }),
  newgiza: tour({
    net: 'NEWGIZA P2', turf: blue('#154c9f'), floor: { dark: '#a98a5c', glow: ['#9b825d', '#8f7651'] },
    light: day({ horizon: ['#c2a273', '#a98a5e'], fog: '#dccdb0', background: '#c8d2d4', grade: { bloom: 0.14, vignette: 0.18, exposure: 0.95, lift: '#26211a' } }), stands: bowl({ ends: 7, sides: 6, light: SUNNY }), seats: SCAFFOLD, glass: '#dbe6ec',
    ads: own('NEWGIZA P2', '#7a4a1c', '#ffe3ae'), names: { ...PAD, ink: '#4a3519' }, cars: ['#e6e2d8', '#6a5a44'], chairs: ['#a0622a', '#4a3a28'],
    more({ lit, far }) {
      ground(lit, '#cdae7c');
      // The three pyramids, light on the side of the sun. At the other end there are only palms.
      for (const [x, z, tall] of [[-17, -56, 22], [7, -62, 21], [26, -58, 13]] as const) {
        const wide = tall * 0.78;
        for (const [turn, light] of [[0, 0.86], [Math.PI / 2, 0.62], [Math.PI, 0.7], [-Math.PI / 2, 1.12]] as const) {
          const side = new THREE.PlaneGeometry(2 * wide, tall, 1, 16).translate(0, tall / 2, 0);
          const at = side.getAttribute('position');
          for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) * (1 - at.getY(i) / tall), at.getY(i), wide * (1 - at.getY(i) / tall));
          // Every few steps of stones are a little lighter or darker than the next.
          far.add(side.rotateY(turn + 0.45).translate(x, -0.5, z), '#d6b684', (_x, y) => light * (0.97 + 0.06 * Math.sin(y * 9.1)) * (0.9 + 0.14 * (y / tall)));
        }
      }
      for (const [x, z, tall] of [[-23, -24, 8], [23.5, -22, 9], [-23, -6, 9], [-24, 8, 8], [23, -3, 8.5], [24, 10, 9.5], [-18, 25, 9], [-11, 28, 10], [-3, 25, 8.5], [5, 28, 10.5], [12, 25, 9], [19, 27, 10]] as const) far.whole(() => palmTree(far, x, z, tall, Math.round(100 + 3 * x + 7 * z)));
    },
  }),
  paris: tour({
    net: 'PARIS MAJOR', netSide: 'alpine', turf: blue('#193abd', '100,140,250', 0.12), floor: { dark: '#171616', glow: ['#28241d', '#1f1c17'] },
    light: day({ lamps: [{ at: [-7, 9.5, -4.2], color: '#fff4e2', strength: 1.9 }, { at: [5, 7, 9], color: '#e8eeff', strength: 1.3 }, { at: [7, 6, -4], color: '#d8e4ff', strength: 0.6 }], horizon: ['#2c3d26', '#48593a'], shadows: { from: [SUN], color: '#0a1020', dark: 0.24 } }),
    stands: [
      ...ENDS.map((side): Block => ({ along: 'x', side, at: 14.6, from: -11, to: 11, stairs: [0], y: 1.1, rows: 4, rise: 0.36, deep: 0.82, light: SUNNY })),
      ...ENDS.map((side): Block => ({ along: 'x', side, at: 18.8, from: -22, to: 22, stairs: [-14.6, -7.4, 0, 7.4, 14.6], y: 4.6, rows: 10, rise: 0.46, deep: 0.82, light: SUNNY })),
      ...bowl({ ends: 0, sides: 14, light: SUNNY, rise: 0.42 }),
    ],
    seats: CONCRETE, glass: '#bdd2f8',
    ads: [{ id: 'veolia', ground: '#232a55', foot: '#8b8c95' }, { id: 'alpine', ground: '#232a55' }, { id: 'airways', ground: '#232a55' }, { id: 'wilson', ground: '#232a55' }], names: { corner: 'wilson', side: ['alpine', 'title:PARIS MAJOR'] }, chairs: ['#2a3a8c', '#1b1d26'],
    more({ place, lit }) {
      ground(lit, '#7c8a72');
      atBothEnds(place, sign(22, 1.5, (c, w, h) => {
        fill(c, w, h, '#1f2650');
        words(c, 'ALPINE PARIS MAJOR', w / 2, h / 2, w * 0.56, h * 0.66, '#ffffff');
        for (const x of [0.09, 0.91]) brand(c, 'event:PARIS MAJOR', w * x, h / 2, w * 0.14, h * 0.7);
      }, 0.95, 1400), 0, 4, 18.3, 'hard');
      for (const e of ENDS) for (const s of ENDS) lit.box(s * 16.4, 1.9, e * 17.6, 9.6, 3.8, 0.3, '#2b3360');
    },
  }),
  pretoria: tour({
    net: 'PRETORIA P1', turf: blue('#0a489a'), floor: { dark: '#08060b', glow: ['#28242e', '#15131a'] },
    light: show('200,130,255'), stands: bowl({ ends: 12, sides: 9, light: ['#ffdcae', '#7c5136'], ring: ['#a67a8c', '#4a2f52'] }),
    ads: own('PRETORIA P1', '#5a3a96'), names: { corner: 'qatar', side: ['heineken', 'cupra'] }, chairs: ['#5a3a96', '#131118'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#ffb35a', '#9a5cff']);
      named({ place, lit }, 'PRETORIA P1', ['#2c1a58', '#6a44b0', '#2c1a58'], '#ffe9c4', 'heineken');
      cloths({ place, lit }, stripes('#c8372d', '#f4f4f0', '#12804f', '#f2b632', '#15171a', '#f4f4f0', '#23408f'));
    },
  }),
  qatar: tour({
    net: 'QATAR MAJOR', turf: { ...blue('#1548de', '110,165,255', 0.14), wear: (c) => {
      // Sand that has been swept to the sides, and that came back.
      const rnd = dice(51);
      for (let i = 0; i < 120; i++) {
        c.fillStyle = `rgba(206,222,246,${0.03 + 0.05 * rnd()})`;
        c.beginPath();
        c.ellipse(512 * rnd(), 1024 * rnd(), 20 + 60 * rnd(), 5 + 16 * rnd(), rnd() - 0.5, 0, 7);
        c.fill();
      }
    } }, floor: { dark: '#141517', glow: ['#2e312c', '#20231f'] },
    light: bright('255,230,200', { background: '#08080a', fog: '#111114' }), stands: bowl({ ends: 0, sides: 12, light: ['#f3efe8', '#8d8a86'] }), posts: '#c8a874', gates: '#16171a',
    ads: [{ id: 'dutyfree', ground: '#4a4440', ink: '#fbe9cf', foot: '#57504a' }, { id: 'ooredoo', ground: '#33302e', ink: '#f2c78a' }, { id: 'airways', ground: '#33302e' }], names: { corner: 'ooredoo', side: ['airways', 'title:QATAR MAJOR'] }, chairs: ['#2d5a9a', '#15181e'],
    more({ place, lit }) {
      flowers(lit, '#c9372f', '#f2efe8', '#e0574a');
      wall(place, lit, (c, w, h) => {
        fill(c, w, h, '#37322f');
        brand(c, 'ooredoo', w * 0.39, h * 0.21, w * 0.17, h * 0.22, '#f2c78a', '#37322f');
        words(c, 'QATAR MAJOR', w * 0.61, h * 0.21, w * 0.22, h * 0.22, '#f2c78a');
        brand(c, 'event:QATAR MAJOR', w * 0.85, h * 0.2, w * 0.13, h * 0.16, '#f2c78a');
        brand(c, 'qatar', w * 0.16, h * 0.2, w * 0.1, h * 0.16, '#f2c78a');
        c.fillStyle = '#211e1d';
        c.fillRect(0, h * 0.44, w, h);
      });
    },
  }),
  riyadh: tour({
    net: 'RIYADH P1', turf: blue('#0c479b'), floor: { dark: '#060409', glow: ['#221a2f', '#120d19'] },
    light: show('120,110,255'), stands: bowl({ ends: 0, sides: 9, light: ['#dcd2f4', '#4d3a8c'], ring: ['#3fb0a0', '#1a4a58'] }),
    ads: [{ id: 'title:RIYADH SEASON', ground: '#4b1d8f' }, { id: 'title:RIYADH P1', ground: '#0c7a6c' }, ...TOUR], names: PAD, chairs: ['#4b1d8f', '#110e18'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#8a5cff', '#2fe0b8']);
      robes(place, lit);
      wall(place, lit, (c, w, h) => {
        fill(c, w, h, '#2a0f62', '#6a2bc0', '#0c7a6c');
        // Triangles in rows, as on the mud walls of the old town.
        c.fillStyle = 'rgba(255,255,255,.1)';
        for (let y = 0; y < 5; y++) for (let x = 0; x < 34; x++) {
          const [s, px, py] = [w / 34, (x + (y % 2) / 2) * (w / 34), h * (0.52 + y * 0.1)];
          c.beginPath();
          for (const [dx, dy] of [[0.15, 0.8], [0.5, 0.15], [0.85, 0.8]] as const) c.lineTo(px + dx * s, py + dy * s);
          c.fill();
        }
        words(c, 'RIYADH SEASON P1', w / 2, h * 0.27, w * 0.46, h * 0.32, '#ffffff');
      }, 0.62);
    },
  }),
  valencia: tour({
    net: 'VALÈNCIA P1', turf: blue('#0537ab'), floor: { dark: '#060c0e', glow: ['#4b5459', '#272f33'] },
    light: show('70,220,205', { around: ['#d2e8ea', '#33607c', 0.8] }), stands: bowl({ ends: 12, sides: 9, light: ['#8fe0dc', '#1f6e74'], ring: ['#3c9a9c', '#123f48'] }),
    seats: { step: '#08181c', seat: '#3a1a1c', stair: ['#1f4a50', '#153438'] },
    ads: [{ id: 'cupra', ground: '#394248', foot: '#1c2a31' }, { id: 'padel3', ground: '#394248' }, { id: 'airways', ground: '#394248' }], names: { corner: 'qatar', side: ['title:VALÈNCIA P1', 'cupra'] }, cars: ['#39414a', '#5b656d'],
    more({ place, lit, glow }) {
      gallery(lit, glow, ['#3fe0d4', '#1c7f88'], 0.36);
      named({ place, lit }, 'VALÈNCIA P1', ['#06262c', '#0f5f66', '#06262c'], '#dffcf8', 'cupra');
    },
  }),
  valladolid: tour({
    net: 'VALLADOLID P2', turf: blue('#154a9e'), floor: { dark: '#8b8378', glow: ['#837c71', '#7a7469'] },
    light: day({ horizon: ['#6a5a4c', '#85705c'], lamps: [{ at: [-7, 9.5, -4.2], color: '#ffe3b8', strength: 2.2 }, { at: [5, 7, 9], color: '#e4ecff', strength: 1.1 }, { at: [7, 6, -4], color: '#d8e4ff', strength: 0.5 }] }), stands: bowl({ ends: 9, sides: 8, light: SUNNY }), seats: SCAFFOLD, glass: '#d6e2ea',
    ads: [{ id: 'title:VALLADOLID P2', ground: '#5a1f4e' }, { id: 'oysho' }, ...TOUR.slice(0, 2)], names: { corner: 'qatar', side: ['oysho', 'title:VALLADOLID'], ink: '#2b2722' }, chairs: ['#5a1f4e', '#2b2a2c'],
    more({ lit, far }) {
      ground(lit, '#a89f92');
      for (const e of ENDS) {
        const turn = e < 0 ? 0 : Math.PI;
        far.whole(() => house(far, (g) => g.rotateY(turn).translate(0, 0, e * 30), -33, 33, e < 0 ? [-8, 8] : undefined));
        far.whole(() => house(far, (g) => g.rotateY((-e * Math.PI) / 2).translate(e * 30, 0, 0), -30, 30));
      }
      // The town hall in the middle of the far side, of light stone, with its clock tower between two others.
      const stone = (x: number, y: number, z: number, w: number, h: number, d: number, color = '#d8c6a2'): void => { far.box(x, y, -30 + z, w, h, d, color); };
      stone(0, 7.2, 0.4, 16, 14.4, 1.6);
      stone(0, 14.5, 0.5, 16.6, 0.5, 2, '#eadcc0');
      for (const s of ENDS) {
        stone(s * 7, 9, 0.6, 2.8, 18, 2, '#cdb991');
        far.add(new THREE.ConeGeometry(2, 3, 4).rotateY(Math.PI / 4).translate(s * 7, 19.5, -29.4), '#5d636d');
      }
      stone(0, 17, 0.4, 4, 5, 2);
      far.add(new THREE.ConeGeometry(2.6, 3, 4).rotateY(Math.PI / 4).translate(0, 21, -29.6), '#5d636d');
      far.add(new THREE.CylinderGeometry(1.1, 1.1, 0.15, 24).rotateX(Math.PI / 2).translate(0, 17.3, -28.5), '#f4f0e4');
      far.box(0, 17.65, -28.4, 0.12, 0.8, 0.08, '#22211f').box(0.25, 17.3, -28.4, 0.6, 0.12, 0.08, '#22211f');
      for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const y of [2.1, 6.9, 11.3]) stone(x, y, 1.15, 1.5, y < 3 ? 4 : 2.6, 0.2, y < 3 ? '#3a2c27' : '#4a555e');
      for (const y of [5.1, 9.6]) stone(0, y, 1.5, 11, 0.16, 0.8, '#eadcc0');
    },
  }),
};

