/** The club at night: a glowing blue court under four masts, a stand and a lit bar. Under a roof or in the open air. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture, seats } from '../court.ts';
import { world } from '../fx.ts';
import { floor, halos, onlyDirect, people, turfTexture } from './kit.ts';
import type { Venue } from './venue.ts';

const MASTS: [number, number][] = [[-6.1, -6.4], [6.1, -6.4], [-6.1, 6.4], [6.1, 6.4]];

export function floodlight(): Venue {
  const group = new THREE.Group();
  group.add(floor('#060d1c', ['#1b3f8f', '#0d1f47']));

  // Floodlights.
  const steelMat = world(new THREE.MeshStandardMaterial({ color: '#1a2436', metalness: 0.75, roughness: 0.38 }));
  group.add(new THREE.Mesh(mergeGeometries(MASTS.flatMap(([x, z]) => [box(x, 3.2, z, 0.12, 6.4, 0.12), box(x * 0.965, 6.4, z, 0.5, 0.16, 1.3)])), steelMat));
  const bulbs = mergeGeometries(MASTS.map(([x, z]) => box(x * 0.955, 6.29, z, 0.4, 0.06, 1.16)));
  group.add(new THREE.Mesh(bulbs, new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 9), fog: false })));
  const glow = halos(MASTS.map(([x, z]) => [x * 0.95, 6.25, z] as const), [[0, 'rgba(225,236,255,.9)'], [0.12, 'rgba(170,200,255,.42)'], [0.45, 'rgba(90,140,255,.1)'], [1, 'rgba(60,100,255,0)']], (z) => (z < 0 ? 5.5 : 3));
  group.add(glow.group);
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
  group.add(new THREE.Mesh(mergeGeometries([0, 1, 2, 3].map((r) => box(0, 0.12 + r * 0.25, -13.2 - r * 0.95, 19, 0.25 + r * 0.5, 0.95))), stepMat));
  group.add(people(seats(), ['#24385f', '#1b2a4a', '#3a4d78', '#5b2b2b', '#6f7f9f', '#2c4a63', '#a34a34', '#cfd7e6']));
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
  group.add(boards);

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
  group.add(bar);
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
  group.add(truss, lamps);
  // Neighbouring courts, glowing further off.
  for (const x of [-17, 17]) {
    const other = onlyDirect(new THREE.Mesh(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), world(new THREE.MeshBasicMaterial({ color: '#10378f' }))));
    other.position.set(x, -0.01, -3);
    group.add(other);
  }

  return {
    group,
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
    shadows: { from: MASTS.map(([x, z]) => [x * 0.8, 6.3, z * 0.8] as const), color: '#020a2c', dark: 0.24 },
    grade: { bloom: 0.55, vignette: 0.55, exposure: 1, lift: '#0a1b44' },
    chill: [0.55, 0.85, 1.15],
    update(hide) {
      beamMat.uniforms.o!.value = 1 - 0.85 * hide;
      glow.fade(hide);
    },
    evening(e) {
      truss.visible = lamps.visible = e.indoor;
    },
  };
}
