/** The club at night: a glowing blue court under four masts, a stand and a lit bar, and a terrace with a scoreboard at the other end. Under a roof or in the open air. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture, seats } from '../court.ts';
import { world } from '../fx.ts';
import { benches, fairyLights, floor, halos, lettering, onlyDirect, palm, people, Place, Props, sign, steps, turfTexture } from './kit.ts';
import { nextDoor } from './next-door.ts';
import type { Watcher } from '../watchers.ts';
import type { Venue } from './venue.ts';

const MASTS: [number, number][] = [[-6.1, -6.4], [6.1, -6.4], [-6.1, 6.4], [6.1, 6.4]];

export function floodlight(): Venue {
  const place = new Place();
  const { group } = place;
  place.put(floor('#060d1c', ['#1b3f8f', '#0d1f47']));

  // Floodlights, each on an arm: their posts stand against the cage, out of the way of whoever runs outside it.
  const steelMat = world(new THREE.MeshStandardMaterial({ color: '#1a2436', metalness: 0.75, roughness: 0.38 }));
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 9), fog: false });
  for (const [x, z] of MASTS) place.head(x * 0.95, 6.25, z, [mergeGeometries([box(Math.sign(x) * 5.2, 3.2, z, 0.12, 6.4, 0.12), box(Math.sign(x) * 5.5, 6.42, z, 0.7, 0.1, 0.1), box(x * 0.965, 6.4, z, 0.5, 0.16, 1.3)]), steelMat], [box(x * 0.955, 6.29, z, 0.4, 0.06, 1.16), bulb]);
  const shine = halos(place, MASTS.map(([x, z]) => [x * 0.95, 6.25, z] as const), [[0, 'rgba(225,236,255,.9)'], [0.12, 'rgba(170,200,255,.42)'], [0.45, 'rgba(90,140,255,.1)'], [1, 'rgba(60,100,255,0)']], (z) => (z < 0 ? 5.5 : 3));
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { o: { value: 1 } },
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main() { vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float o; varying float vY; varying vec3 vN, vV; void main() { float a = pow(abs(dot(vN, vV)), 2.2) * vY * vY * 0.075 * o; gl_FragColor = vec4(vec3(0.6, 0.76, 1.0) * a, 1.0); }',
  });
  for (const [x, z] of MASTS) {
    const cone = onlyDirect(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 3.4, 6.2, 28, 1, true).translate(0, -3.1, 0), beamMat));
    cone.position.set(x * 0.95, 6.3, z);
    cone.rotation.z = Math.sign(x) * -0.5;
    cone.renderOrder = 10;
    group.add(cone);
  }

  // Stand, crowd, boards and the lit bar behind them.
  const stepMat = world(new THREE.MeshStandardMaterial({ color: '#0e1930', roughness: 0.9 }));
  // Every row has a bench on its step, on legs.
  const step = (r: number): number => 0.245 + r * 0.5;
  place.solid(new THREE.Mesh(mergeGeometries([0, 1, 2, 3].flatMap((r) => [
    box(0, 0.12 + r * 0.25, -13.2 - r * 0.95, 19, 0.25 + r * 0.5, 0.95), box(0, step(r) + 0.4, -13.46 - r * 0.95, 18.6, 0.05, 0.3),
    ...[-9, -6.75, -4.5, -2.25, 0, 2.25, 4.5, 6.75, 9].map((x) => box(x, step(r) + 0.18, -13.46 - r * 0.95, 0.07, 0.4, 0.24))])), stepMat), 'hard', -13);
  const coats = ['#24385f', '#1b2a4a', '#3a4d78', '#5b2b2b', '#6f7f9f', '#2c4a63', '#a34a34', '#cfd7e6'];
  people(place, seats().map(({ x, row, turn }) => ({ x, y: step(row), z: -13.44 - row * 0.95, turn, seat: 0.425 })), coats);
  const board = canvasTexture(2048, 128, (c) => {
    c.fillStyle = '#0c1c3e';
    c.fillRect(0, 0, 2048, 128);
    c.textBaseline = 'middle';
    c.font = '800 88px "Barlow Condensed", "Arial Narrow", sans-serif';
    ['Glass & Glory', 'Club night', 'Glass & Glory', 'Bar open'].forEach((w, i) => {
      c.fillStyle = i % 2 ? '#ff5a36' : '#f3f6fb';
      c.fillText(w, 40 + i * 520, 70);
    });
  });
  const boards = onlyDirect(new THREE.Mesh(new THREE.PlaneGeometry(15, 0.92), world(new THREE.MeshBasicMaterial({ map: board }))));
  boards.position.set(0, 0.46, -12.3);
  place.solid(boards, 'hard');

  const club = canvasTexture(1024, 256, (c) => {
    c.fillStyle = '#081226';
    c.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 9; i++) {
      const x = 22 + i * 111;
      const g = c.createLinearGradient(0, 40, 0, 190);
      g.addColorStop(0, '#ffcf8a');
      g.addColorStop(1, '#a4582c');
      c.fillStyle = i === 2 || i === 7 ? '#13233f' : g;
      c.fillRect(x, 56, 92, 130);
      c.fillStyle = '#081226';
      c.fillRect(x + 44, 56, 4, 130);
      if (i % 3 !== 2) {
        c.fillStyle = 'rgba(30,14,8,.85)';
        c.beginPath();
        c.arc(x + 26, 128, 13, 0, 7);
        c.arc(x + 70, 134, 12, 0, 7);
        c.fill();
        c.fillRect(x + 10, 140, 32, 46);
        c.fillRect(x + 55, 145, 30, 41);
      }
    }
  });
  const bar = onlyDirect(new THREE.Mesh(new THREE.PlaneGeometry(30, 7.5), world(new THREE.MeshBasicMaterial({ map: club, color: '#b9b2ad', fog: false }))));
  bar.position.set(0, 5.4, -20);
  place.solid(bar, 'hard');
  // Roof trusses with small warm lamps, so the hall has a ceiling.
  const beams: THREE.BufferGeometry[] = [];
  const pins: THREE.BufferGeometry[] = [];
  for (const [i, z] of [-18, -13.5, -9].entries()) {
    beams.push(box(0, 10.2 + i * 0.3, z, 34, 0.14, 0.14), box(0, 9.3 + i * 0.3, z, 34, 0.1, 0.1));
    for (let x = -15; x <= 15; x += 1.5) beams.push(new THREE.BoxGeometry(0.06, 1.7, 0.06).rotateZ((x / 1.5) % 2 ? 0.98 : -0.98).translate(x, 9.75 + i * 0.3, z));
    for (let x = -12; x <= 12; x += 4) pins.push(new THREE.SphereGeometry(0.11, 8, 6).translate(x, 9.05 + i * 0.3, z));
  }
  const truss = onlyDirect(new THREE.Mesh(mergeGeometries(beams), world(new THREE.MeshBasicMaterial({ color: '#142444', fog: false }))));
  const lamps = onlyDirect(new THREE.Mesh(mergeGeometries(pins), world(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 0.95), fog: false }))));
  const roof = [truss, lamps, ...[truss, lamps].map((m) => {
    const other = m.clone();
    other.rotation.y = Math.PI;
    return other;
  })];
  roof.forEach((m, i) => place.put(m, i < 2 ? -9 : 9));

  // The other end: a terrace with high tables and a few steps to sit on, under the scoreboard on the wall of the changing rooms.
  const lit = new Props();
  const glow = new Props();
  // The wall under the windows of the bar, which a high camera sees behind the stand.
  lit.box(0, 0.85, -20.1, 30, 1.7, 0.2, '#081226');
  lit.box(0, 4, 19, 34, 8, 0.3, '#0f1d38', (_x, y) => 1.25 - 0.09 * y).box(0, 8.1, 18.9, 34.4, 0.24, 0.7, '#1b2f57');
  for (const x of [-13.5, -10.5, 10.5, 13.5]) {
    glow.add(new THREE.PlaneGeometry(1.7, 2.7).rotateY(Math.PI).translate(x, 1.36, 18.82), '#ffbf74', (_x, y) => 0.45 + 0.2 * y, 0.95);
    lit.box(x, 1.36, 18.8, 0.07, 2.7, 0.05, '#0a1326').box(x, 2.8, 18.75, 2, 0.14, 0.24, '#22386a');
  }
  for (let x = -7.2; x <= 7.2; x += 2.4) glow.add(new THREE.PlaneGeometry(1.9, 1.05).rotateY(Math.PI).translate(x, 2.25, 18.82), '#7fb0ff', undefined, 0.4);
  for (const x of [-15, -12, -9, 9, 12, 15]) glow.add(new THREE.SphereGeometry(0.1, 8, 6).translate(x, 3.5, 18.6), '#ffd9a0', undefined, 3);
  steps(lit, -4.6, 13.2, 8.6, 3, '#132342', '#2c4a86');
  lit.box(4.7, 0.09, 14.6, 8.4, 0.18, 4, '#33261f').box(4.7, 0.14, 12.58, 8.5, 0.12, 0.08, '#6b4a30');
  const drinks: Watcher[] = [];
  for (const [x, z] of [[2, 13.6], [4.9, 15.1], [7.6, 13.7]] as const) {
    lit.add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12).translate(x, 1.24, z), '#8a5f3a').box(x, 0.7, z, 0.08, 1.06, 0.08, '#141d30');
    glow.add(new THREE.CylinderGeometry(0.05, 0.05, 0.13, 6).translate(x + 0.12, 1.34, z), '#ffb861', undefined, 2.2);
    for (const [dx, dz, turn] of [[-0.72, 0.15, 2.2], [0.7, 0.3, -2.4]] as const) {
      drinks.push({ x: x + dx, y: 0.18, z: z + dz, turn });
    }
  }
  for (const [a, b] of [[0.6, 4.8], [4.8, 9]] as const) fairyLights(glow, lit, [a, 3.5, 12.7], [b, 3.5, 12.7], 0.32, 0.42);
  for (const x of [0.6, 4.8, 9]) lit.box(x, 1.75, 12.7, 0.07, 3.5, 0.07, '#1a2a4c');
  palm(lit, 9.4, 13.2, 2.1, 5);
  palm(lit, 0.3, 14.6, 2, 9);
  palm(lit, -9.6, 13, 2.2, 15);
  // Benches for the players, where the net is.
  benches(lit, '#2a4377', '#0d1830');
  // Neighbouring courts, glowing further off.
  const screens = nextDoor(place, lit, glow, [-17, 17].map((x) => ({ x, z: -3, strength: 1 })), { turf: '#10378f', steel: '#16213a', wire: '#33415f', glass: '#a9cbff' });
  lit.lit(place);
  glow.bright(place);
  const score = sign(8.4, 2.5, (c, w, h) => {
    c.fillStyle = '#0a1732';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff5a36';
    c.fillRect(0, 0, w * 0.018, h);
    lettering(c, 'GLASS & GLORY', w / 2, h * 0.4, w * 0.84, '#f3f6fb');
    lettering(c, 'CLUB NIGHT', w / 2, h * 0.8, w * 0.34, '#e6f23c');
  }, 1.1);
  score.position.set(0, 5.9, 18.7);
  score.rotation.y = Math.PI;
  place.put(score);
  people(place, [
    ...drinks,
    ...([[-7.9, 0], [-7, 0], [-4.9, 0], [-2.7, 0], [-1.8, 0], [-6.2, 1], [-5.3, 1], [-3.4, 1], [-1.4, 1], [-7.4, 2], [-4.4, 2], [-3.6, 2], [-2.2, 2]] as const).map(([x, r]) => ({ x, y: 0.42 * r, z: 13.45 + r * 0.9, turn: Math.PI + 0.12 * Math.sin(x * 5), seat: 0.42 })),
  ], coats, { seed: 4 });

  return {
    group,
    ends: place.ends,
    heads: place.heads,
    solids: place.solids,
    screens,
    turf: turfTexture({ base: '#1452d8', pool: '84,150,255', bright: 0.5, edge: '3,14,60', grain: ['rgba(4,20,90,.10)', 'rgba(214,226,255,.13)'] }),
    line: { color: '#ffffff', emissive: '#c9dcff', glow: 0.32 },
    steel: { color: '#1a2436', metalness: 0.75, roughness: 0.38 },
    wire: { color: '#7f92b5', opacity: 0.62, near: 0.16 },
    glass: '#a9cbff',
    tape: { emissive: '#9db4e0', glow: 0.25 },
    background: '#050b16',
    fog: '#071226',
    lamps: [{ at: [6, 8, 7], color: '#fff3df', strength: 2.1 }, { at: [-6, 8, -7], color: '#dfeaff', strength: 1.9 }, { at: [6, 7, -8], color: '#9fc2ff', strength: 1.2 }],
    around: ['#bcd3ff', '#1b56d6', 0.75],
    room: { walls: '#0a1730', floor: '#1a56c8', lamp: [18, 19, 22], at: MASTS.map(([x, z]) => [x, 6, z] as const), strength: 0.55 },
    shadows: { from: MASTS.map(([x, z]) => [x * 0.8, 6.3, z * 0.8] as const), color: '#020a2c', dark: 0.75 },
    grade: { bloom: 0.36, vignette: 0.3, exposure: 1, lift: '#0a1b44' },
    chill: [0.55, 0.85, 1.15],
    update(hide) {
      beamMat.uniforms.o!.value = 1 - 0.85 * hide;
      shine.fade(hide);
    },
    turn: shine.turn,
    evening(e) {
      for (const m of roof) m.visible = e.indoor;
    },
  };
}
