/** Rotterdam Ahoy as it is for the P2: a bright blue court on a blue floor in a dark arena, with full stands on all sides, boards of light and a car. After photos of the tournament. */
import * as THREE from 'three';
import { arena, atBothEnds, cables, gallery } from './arena.ts';
import { brand, type Brand } from './brands.ts';
import { sign, type Place, type Props } from './kit.ts';
import type { Block } from './stands.ts';
import type { Venue } from './venue.ts';

const EVENT: Brand = 'event:ROTTERDAM P2';

// The stands: low ones that were rolled in around the court, the ones of the hall behind those, and a ring above them.
const ends = ([-1, 1] as const).map((side): Block => ({ along: 'x', side, at: 14.6, from: -22, to: 22, stairs: [-14.6, -7.4, 0, 7.4, 14.6], y: 1.1, rows: 11, rise: 0.36, deep: 0.82, light: ['#d7bdf0', '#4c2f78'] }));
const beside = ([-1, 1] as const).flatMap((side): Block[] => [
  { along: 'z', side, at: 14.2, from: -13, to: 13, stairs: [-6.5, 6.5], y: 0.9, rows: 8, rise: 0.34, deep: 0.82, light: ['#cdb6e6', '#70559a'] },
  ...([[-24, -8.7, [-19.5, -13]], [-8.4, 8.4, [-6.5, 0, 6.5]], [8.7, 24, [13, 19.5]]] as const).flatMap(([from, to, stairs]): Block[] => [
    { along: 'z', side, at: 21.6, from, to, stairs, y: 4.4, rows: 8, rise: 0.45, deep: 0.82, light: ['#b9a0d6', '#7b63a4'] },
    { along: 'z', side, at: 28.6, from, to, stairs, y: 10.2, rows: 8, rise: 0.55, deep: 0.82, light: ['#8d79b4', '#43365f'] },
  ]),
]);

function hangs(place: Place, lit: Props): void {
  // Names around the ring above, and large ones over the ends.
  const ribbon: readonly Brand[] = [EVENT, 'decathlon', EVENT, 'decathlon'];
  const [short, middle] = [15.2, 16.8].map((long) => sign(long, 1.05, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    for (const [k, color] of [[0, '#15123c'], [0.3, '#241a5a'], [0.6, '#12153a'], [1, '#1d1750']] as const) g.addColorStop(k, color);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    ribbon.forEach((id, i) => brand(c, id, ((i + 0.5) * w) / 4, h / 2, w * 0.17, h * 0.62, '#b9b6d6', '#1a1648'));
  }, 0.8)) as [THREE.Mesh, THREE.Mesh];
  for (const s of [-1, 1]) for (const z of [-16.4, 0, 16.4]) {
    const m = (z ? short : middle).clone();
    m.position.set(s * 28.3, 9.5, z);
    m.rotation.y = (-s * Math.PI) / 2;
    place.solid(m, 'hard', z);
  }
  /** A cloth with names below each other, or in the middle one of the players, all light and shade. It hangs at both ends. */
  const cloth = (x: number, w: number, names: readonly Brand[]): void => {
    const one = sign(w, 5.4, (c, cw, ch) => {
      const g = c.createLinearGradient(0, 0, cw, ch);
      g.addColorStop(0, '#141a5c');
      g.addColorStop(0.55, names.length ? '#1c1a66' : '#4a2a94');
      g.addColorStop(1, names.length ? '#121446' : '#7c3fae');
      c.fillStyle = g;
      c.fillRect(0, 0, cw, ch);
      names.forEach((id, i) => brand(c, id, cw / 2, ((i + 0.6) * ch) / (names.length + 0.2), cw * 0.66, ch * 0.13, '#cfd2ee', '#1a1c60'));
      if (names.length) return;
      // Somebody who reaches for a smash, hardly more than light in the haze.
      const blur = (px: number): void => { c.shadowColor = 'rgba(232,140,96,.85)'; c.shadowBlur = px; c.shadowOffsetX = 2 * cw; };
      blur(ch / 26);
      c.lineCap = c.lineJoin = 'round';
      const at = (px: number, py: number): [number, number] => [(px - 2) * cw, py * ch];
      const limb = (wide: number, ...p: [number, number][]): void => {
        c.lineWidth = wide * ch;
        shapeOf(p);
        c.stroke();
      };
      const shapeOf = (p: [number, number][]): void => {
        c.beginPath();
        p.forEach(([px, py], i) => (i ? c.lineTo(...at(px, py)) : c.moveTo(...at(px, py))));
      };
      limb(0.05, [0.3, 0.66], [0.235, 0.5], [0.285, 0.33]);
      limb(0.05, [0.41, 0.64], [0.475, 0.42], [0.505, 0.2]);
      c.beginPath();
      c.ellipse(...at(0.35, 0.53), 0.05 * ch, 0.066 * ch, 0.25, 0, 7);
      c.fill();
      c.shadowColor = 'rgba(150,84,190,.9)';
      shapeOf([[0.27, 0.64], [0.44, 0.62], [0.42, 1.05], [0.27, 1.05]]);
      c.fill();
      c.shadowColor = 'rgba(214,190,255,.7)';
      c.beginPath();
      c.ellipse(...at(0.525, 0.1), 0.07 * ch, 0.085 * ch, 0.2, 0, 7);
      c.fill();
      c.shadowColor = 'transparent';
      c.shadowOffsetX = 0;
      brand(c, EVENT, cw * 0.76, ch * 0.5, cw * 0.36, ch * 0.2, 'rgba(236,232,255,.85)');
    }, 0.62, 512);
    atBothEnds(place, one, x, 10.4, 25, 'cloth');
    cables(lit, x, w, 13.1);
  };
  cloth(-10.1, 3.8, ['decathlon', 'ey']);
  cloth(-5.8, 3.8, ['cupra', 'qatar', 'heineken', 'audemars']);
  cloth(0, 6.8, []);
  cloth(5.8, 3.8, ['dentons', 'bullpadel', 'cupra', EVENT]);
  cloth(10.1, 3.8, ['title:ROTTERDAM P2', 'decathlon']);
}

export const ahoy = (): Venue => arena({
  net: 'ROTTERDAM P2',
  turf: { base: '#0868c2', pool: '70,166,250', bright: 0.28, edge: '4,40,96', grain: ['rgba(4,30,90,.10)', 'rgba(220,240,255,.10)'] },
  floor: { dark: '#04060f', glow: ['#0d3f78', '#071f42'], speckle: 'rgba(150,190,255,.035)' },
  light: {
    background: '#030308',
    fog: '#06050d',
    lamps: [{ at: [6, 8, 7], color: '#fbfaff', strength: 2.2 }, { at: [-6, 8, -7], color: '#f2f4ff', strength: 1.8 }, { at: [6, 7, -8], color: '#c9c4ff', strength: 1.1 }],
    around: ['#cfd6f2', '#1b63b8', 0.7],
    shadows: { from: [], color: '#03102e', dark: 0.72 },
    grade: { bloom: 0.34, vignette: 0.36, exposure: 1, lift: '#0d0f22' },
    chill: [0.5, 0.84, 1.18],
    haze: '150,130,235',
    pins: '#c04dff',
    lamp: 6,
    walls: '#0a0912',
  },
  stands: [...ends, ...beside],
  seats: { step: '#12101d', seat: '#1b1730', stair: ['#5d4a80', '#3c2f58'] },
  ads: [{ id: 'cupra' }, { id: 'heineken', foot: '#10185e' }, { id: 'audemars' }],
  names: { corner: 'dentons', side: ['cupra', 'decathlon'] },
  cars: ['#3f5a4c', '#aeb9c4'],
  chairs: ['#1f3fae', '#0d1020'],
  posts: '#1b2f9c',
  gates: '#1b2f9c',
  glass: '#a9cdf5',
  more({ place, lit, glow }) {
    gallery(lit, glow, ['#ffb566', '#c8321e'], 0.42, true);
    // Behind the last rows at both ends: a wall that is hardly there.
    for (const e of [-1, 1]) lit.box(0, 3.5, e * 24.2, 60, 7, 0.4, '#0b0912').box(0, 6.6, e * 23.9, 46, 0.06, 0.06, '#2c2a3a');
    hangs(place, lit);
  },
});
