/** TCH: a green court in the open air on a bright day in autumn, with a hedge, old trees a terrace along the side, and the club house at the other end. */
import * as THREE from 'three';
import { box, canvasTexture } from '../court.ts';
import { world } from '../fx.ts';
import { shaded } from '../lamplight.ts';
import { benches, dice, lettering, onlyDirect, people, Place, Props, sign, turfTexture } from './kit.ts';
import type { Watcher } from '../watchers.ts';
import type { Venue } from './venue.ts';

/** Low, over the trees on the left. */
const SUN = [-7, 8.5, -5.2] as const;
const LEAVES = ['#d6ae3c', '#b9b045', '#93a340', '#e2c050', '#7b9440', '#c79440'];

function tree(lit: Props, x: number, z: number, tall: number, rnd: () => number): void {
  const thick = tall * 0.022;
  lit.add(new THREE.CylinderGeometry(thick * 0.6, thick * 1.3, tall * 0.62, 6).translate(x, tall * 0.31, z), '#5b4a3a');
  for (let i = 0; i < 3; i++) lit.bar([x, tall * (0.36 + 0.08 * i), z], [x + (rnd() - 0.5) * tall * 0.35, tall * (0.58 + 0.08 * i), z + (rnd() - 0.5) * 2], thick, '#54443a');
  const color = LEAVES[Math.floor(rnd() * LEAVES.length)]!;
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const r = tall * (0.13 + 0.09 * rnd());
    const g = new THREE.IcosahedronGeometry(r, 1);
    const at = g.getAttribute('position');
    const cx = x + (rnd() - 0.5) * tall * 0.42;
    const cy = tall * (0.52 + 0.42 * rnd());
    const cz = z + (rnd() - 0.5) * tall * 0.3;
    // Every corner of the ball goes its own way, the same for all faces that share it.
    for (let j = 0; j < at.count; j++) {
      const [px, py, pz] = [at.getX(j), at.getY(j), at.getZ(j)];
      const k = 0.86 + 0.26 * Math.abs(Math.sin(px * 7.1 + py * 5.3 + pz * 9.7 + i));
      at.setXYZ(j, px * k, py * k * 0.82, pz * k);
    }
    lit.of('leaves', () => lit.add(g.translate(cx, cy, cz), i % 3 ? color : LEAVES[(i + n) % LEAVES.length]!, (_x, y) => 0.55 + 0.55 * Math.min(1, Math.max(0, (y - cy + r) / (2 * r)))));
  }
}

function hedge(lit: Props, x: number, z: number, w: number, h: number, d: number, seed: number): void {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w / 0.55)), 4, Math.max(2, Math.round(d / 0.55)));
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [px, py, pz] = [at.getX(i), at.getY(i), at.getZ(i)];
    const j = (k: number): number => Math.sin(px * 5.1 * k + py * 7.7 + pz * 6.3 * k + seed) * 0.13;
    at.setXYZ(i, px + j(1), py + (py > -h / 2 + 0.01 ? j(1.7) : 0), pz + j(2.3));
  }
  // So thick that no ball gets into it.
  lit.of('cloth', () => lit.add(g.translate(x, h / 2, z), '#46622a', (px, y, pz) => (0.5 + 0.6 * (y / h)) * (0.86 + 0.2 * Math.sin(px * 3.1 + pz * 2.7 + y * 4))));
}

/** Long soft shadows of trees and posts that lie across the court. */
function shadeOf(): NonNullable<Venue['shade']> {
  const map = canvasTexture(256, 512, (c) => {
    c.clearRect(0, 0, 256, 512);
    const rnd = dice(23);
    c.filter = 'blur(5px)';
    c.fillStyle = 'rgba(12,24,20,.36)';
    // The sun comes from the far left, so everything points to the near right.
    c.transform(1, 0, 0.82, 1, -200, 0);
    for (const [y, tall, wide] of [[0, 210, 26], [70, 150, 15], [150, 190, 20], [300, 150, 14]] as const) c.fillRect(20 + y * 0.35, y, wide, tall);
    for (let i = 0; i < 46; i++) {
      c.beginPath();
      c.ellipse(rnd() * 420, rnd() * rnd() * 330, 9 + 20 * rnd(), 6 + 11 * rnd(), rnd() * 3, 0, 7);
      c.fill();
    }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), world(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })));
  m.position.y = 0.004;
  return m;
}

export function tch(): Venue {
  const place = new Place();
  const { group } = place;
  const lit = new Props();
  const glow = new Props();
  const rnd = dice(41);

  // Grass all around, with leaves on it.
  const grass = canvasTexture(1024, 1024, (c) => {
    c.fillStyle = '#5a6f30';
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = ['rgba(40,62,18,.25)', 'rgba(150,170,70,.16)', 'rgba(94,120,44,.3)'][i % 3]!;
      c.fillRect(rnd() * 1024, rnd() * 1024, 3, 5);
    }
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = ['rgba(150,112,44,.6)', 'rgba(112,82,38,.6)', 'rgba(178,146,62,.6)'][i % 3]!;
      c.fillRect(rnd() * 1024, rnd() * 1024, 1.2, 1);
    }
  });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(110, 110).rotateX(-Math.PI / 2), shaded(world(new THREE.MeshStandardMaterial({ map: grass, roughness: 1, envMapIntensity: 0.2 }))));
  field.position.y = -0.03;
  group.add(field);

  // A strip of red gravel on the side of the terrace, a white kerb, and the terrace of grey stones.
  lit.box(-5.85, -0.01, 2.5, 0.9, 0.03, 16.4, '#94503a');
  lit.box(-6.38, -0.01, 0, 0.14, 0.05, 21.4, '#c9c7bf');
  const stones = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#6b6862';
    c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = -1; x < 4; x++) {
        const v = 120 + 45 * rnd();
        c.fillStyle = `rgb(${v},${v - 5},${v - 13})`;
        c.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
      }
    }
  });
  stones.wrapS = stones.wrapT = THREE.RepeatWrapping;
  stones.repeat.set(7, 14);
  const terrace = onlyDirect(new THREE.Mesh(new THREE.PlaneGeometry(9, 18).rotateX(-Math.PI / 2), shaded(world(new THREE.MeshStandardMaterial({ map: stones, roughness: 0.95, envMapIntensity: 0.2 })))));
  terrace.position.set(-10.95, -0.005, 0.5);
  group.add(terrace);

  // Hedges, and behind them the trees: big ones close by, smaller ones across the field.
  hedge(lit, 1.5, -14.4, 25, 1.9, 1.5, 1);
  hedge(lit, 14.2, -4, 1.5, 1.9, 22, 4);
  hedge(lit, -16.2, -7.5, 1.5, 1.6, 15, 7);
  for (const [x, z, tall] of [
    [-8.8, -19, 12], [-3.6, -25, 10], [7.4, -20.5, 12], [12.8, -18, 11], [-14, -17, 13], [-18, -11.5, 12], [18.6, -10, 12], [-19.5, -2, 11], [19, 1, 12], [-20, 7, 12],
    [-11.5, -32, 12], [2.2, -38, 10], [6.8, -35, 9], [13.4, -33, 12], [21, -28, 11], [-19, -28, 12], [-26, -20, 12], [27, -18, 12],
  ] as const) lit.whole(() => tree(lit, x, z, tall, rnd));

  // The other end: the white club house under a red roof, with an awning over its terrace, in the full light of the sun.
  const HOUSE = 19;
  lit.box(1, 2, HOUSE + 3, 19, 4, 6, '#e6e1d3', (_x, y) => 0.82 + 0.05 * y);
  lit.add(new THREE.CylinderGeometry(0.02, 4.9, 2.7, 4, 1).rotateY(Math.PI / 4).scale(3, 1, 1.12).translate(1, 5.3, HOUSE + 3), '#9c4a33', (_x, y) => 0.75 + 0.09 * (y - 4));
  lit.box(1, 3.98, HOUSE - 0.12, 20, 0.2, 0.4, '#f2efe6').box(6.4, 6.4, HOUSE + 2, 0.8, 1.8, 0.8, '#a2553d').box(1, 0.3, HOUSE - 0.04, 19.1, 0.6, 0.1, '#8d8a82');
  for (const x of [-6.6, -4, -1.4, 3.4, 6, 8.6]) {
    glow.add(new THREE.PlaneGeometry(1.7, 1.7).rotateY(Math.PI).translate(x, 1.9, HOUSE - 0.03), '#4c5f6c', (_x, y) => 0.7 + 0.35 * (y - 1));
    lit.box(x, 1.9, HOUSE - 0.07, 0.07, 1.7, 0.05, '#f4f2ea').box(x, 1.02, HOUSE - 0.1, 2, 0.1, 0.16, '#f4f2ea');
    for (const s of [-1, 1]) lit.box(x + s * 1.12, 1.9, HOUSE - 0.06, 0.44, 1.8, 0.07, '#2f5a43');
  }
  lit.box(1, 1.25, HOUSE - 0.05, 1.5, 2.5, 0.08, '#2f5a43');
  // Stripes of the awning, and white tables under it.
  lit.of('cloth', () => { for (let i = 0; i < 18; i++) lit.add(new THREE.BoxGeometry(0.5, 0.04, 2.7).rotateX(-0.24).translate(-3.25 + i * 0.5, 3.15, HOUSE - 1.35), i % 2 ? '#f3efe4' : '#b8402f'); });
  for (const x of [-3.4, 1, 5.4]) lit.box(x, 1.42, HOUSE - 2.6, 0.07, 2.84, 0.07, '#e9e7df');
  lit.box(1, 0.02, HOUSE - 2, 17, 0.08, 4, '#a39d90');
  // A low hedge with a gap in it, the trees behind the house, and a flag.
  hedge(lit, -8.6, 13.6, 9.4, 1.2, 1.1, 2);
  hedge(lit, 8.8, 13.6, 8.2, 1.2, 1.1, 9);
  hedge(lit, 14.2, 14.7, 1.5, 1.9, 16.6, 12);
  const more = dice(77);
  for (const [x, z, tall] of [[-12.5, 19, 12], [-16, 27, 13], [-8, 29, 11], [-1.5, 31, 13], [5, 29.5, 12], [12.5, 28, 13], [16.5, 19.5, 11], [22, 26, 12], [-22, 17, 12], [-26, 28, 12], [28, 14, 12]] as const) lit.whole(() => tree(lit, x, z, tall, more));
  lit.box(-6.3, 3.6, 15.4, 0.08, 7.2, 0.08, '#eceae4').box(-5.6, 6.55, 15.4, 1.4, 0.3, 0.03, '#b8402f').box(-5.6, 6.25, 15.4, 1.4, 0.3, 0.03, '#f3efe4').box(-5.6, 5.95, 15.4, 1.4, 0.3, 0.03, '#2a4f8f');
  benches(lit, '#8a6a48', '#2a2b2d');

  // A light mast, two globes on poles, and the goal on the field next door.
  lit.box(7.2, 4.6, -11.6, 0.16, 9.2, 0.16, '#b9bcbd').box(7.2, 9.1, -11.4, 1.5, 0.22, 0.5, '#8d9192');
  for (const [x, z] of [[-8, -12.2], [10.5, -12.4]] as const) lit.box(x, 1.6, z, 0.09, 3.2, 0.09, '#7f8784').add(new THREE.CylinderGeometry(0.3, 0.16, 0.34, 9).translate(x, 3.35, z), '#e8e9e2').add(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 9).translate(x, 3.55, z), '#5d6663');
  lit.box(-3.4, 1.2, -25, 0.1, 2.4, 0.1, '#f1f1ee').box(1.6, 1.2, -25, 0.1, 2.4, 0.1, '#f1f1ee').box(-0.9, 2.4, -25, 5.1, 0.1, 0.1, '#f1f1ee');

  // Chairs and tables on the terrace, for whoever watches with a drink.
  const seat = (x: number, z: number, turn: number): Watcher => {
    const g = [box(0, 0.45, 0, 0.46, 0.05, 0.44), box(0, 0.72, -0.22, 0.46, 0.44, 0.05)];
    for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) g.push(box(dx, 0.22, dz, 0.04, 0.44, 0.04));
    for (const p of g) lit.add(p.rotateY(turn).translate(x, 0, z), '#1b1c1e');
    return { x, y: 0, z, turn, seat: 0.475 };
  };
  // Whoever runs after a ball gets 11.6 metres from the middle, so they sit behind that.
  const watching = [seat(-12.5, -5.2, 1.4), seat(-12.4, -4.3, 1.7), seat(-12.6, -1.2, 1.5), seat(-12.5, -0.3, 1.6), seat(-3.6, -12.5, 0.2), seat(-2.8, -12.6, 0), seat(1.2, -12.5, -0.1), seat(3.4, -12.6, -0.3), seat(4.2, -12.5, -0.3)];
  seat(-12.5, 3.4, 1.4);
  seat(2, -12.6, 0);
  for (const [x, z] of [[-13.5, -4.8], [-13.6, -0.7], [-2, -12.9]] as const) lit.add(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 10).translate(x, 0.7, z), '#d8d6cf').box(x, 0.35, z, 0.06, 0.7, 0.06, '#2a2b2d').add(new THREE.CylinderGeometry(0.04, 0.035, 0.15, 6).translate(x + 0.1, 0.8, z), '#d9a02c');

  for (const [x, z] of [[-1.6, 17], [3.4, 16.8], [6.9, 17.1], [-1.9, 13.4], [3.1, 13.2]] as const) {
    lit.add(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10).translate(x, 0.72, z), '#efede6').box(x, 0.36, z, 0.06, 0.72, 0.06, '#2a2b2d');
    watching.push(seat(x - 0.75, z + 0.1, Math.PI - 0.5), seat(x + 0.75, z + 0.15, Math.PI + 0.4));
  }

  lit.lit(place);
  glow.bright(place);
  people(place, watching, ['#8c6a70', '#c9a89c', '#2c3340', '#4d5b3a', '#93432f', '#d5d3cb'], { long: 0.25, seed: 1 });
  const name = sign(3.2, 1.1, (c, w, h) => {
    c.fillStyle = '#23402f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f3efe4';
    c.fillRect(w * 0.02, h * 0.06, w * 0.96, h * 0.88);
    lettering(c, 'TCH', w / 2, h * 0.55, w * 0.46, '#23402f');
  });
  // It stands on the gutter.
  name.position.set(1, 4.62, HOUSE - 0.25);
  name.rotation.y = Math.PI;
  place.put(name);
  const shade = shadeOf();
  group.add(shade);

  return {
    group,
    ends: place.ends,
    heads: place.heads,
    solids: place.solids,
    turf: turfTexture({ base: '#4f7038', pool: '176,192,110', bright: 0.08, edge: '30,52,18', wear: (c) => {
      for (let i = 0; i < 9000; i++) {
        c.fillStyle = ['rgba(54,78,34,.28)', 'rgba(146,166,92,.2)', 'rgba(196,190,140,.16)'][i % 3]!;
        c.fillRect(rnd() * 512, rnd() * 1024, 2 + 5 * rnd(), 1.5 + 3 * rnd());
      }
      // Leaves that have blown against the glass.
      for (let i = 0; i < 150; i++) {
        c.fillStyle = ['#9a6a26', '#75501f', '#b58a34'][i % 3]!;
        const side = rnd() ** 3 * 40;
        c.fillRect(i % 2 ? side : 508 - side, rnd() * 1024, 2.5, 2);
      }
    }, grain: ['rgba(24,46,12,.14)', 'rgba(236,238,190,.13)'] }),
    line: { color: '#ffffff', emissive: '#ffffff', glow: 0.18 },
    steel: { color: '#141618', metalness: 0.4, roughness: 0.5 },
    wire: { color: '#23272a', opacity: 0.6, near: 0.13 },
    glass: '#dcebf5',
    tape: { emissive: '#ffffff', glow: 0.15 },
    background: '#7f97a0',
    fog: '#b9c6c4',
    lamps: [{ at: SUN, color: '#fff0cf', strength: 3.1 }, { at: [5, 7, 9], color: '#dbe8ff', strength: 1.15 }, { at: [7, 6, -4], color: '#cfe0ff', strength: 0.5 }],
    around: ['#d3e4fa', '#6f8a45', 1.05],
    room: { walls: '#9db7cf', floor: '#5f7f38', lamp: [16, 15, 12], at: [[-6, 7, -5]], strength: 0.5 },
    shadows: { from: [[SUN[0] * 100, SUN[1] * 100, SUN[2] * 100]], color: '#0b1a12', dark: 0.5 },
    grade: { bloom: 0.15, vignette: 0.2, exposure: 0.92, lift: '#1c2420' },
    chill: [0.68, 0.88, 0.9],
    day: true,
    shade,
  };
}
