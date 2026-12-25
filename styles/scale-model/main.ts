/** Style 3, Scale model: a handmade miniature on a workbench. Felt, oak, brass, acrylic and clay. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import { start } from '../shared/app.ts';
import { box, canvasTexture, glassRects, lines, meshRects, netPosts, netSheet, netTape, onWall, panes, seats, steel, wireTexture, type Wall } from '../shared/court.ts';
import { figureMesh, type Look } from '../shared/figure.ts';
import { CALM_GLSL, glowTexture, shared, world } from '../shared/fx.ts';
import type { Env, Frame, StyleWorld } from '../shared/style.ts';

const TABLE = -1.1;

/** Clay: soft edges of light and small thumb dents, fixed to the figure. */
function clay(m: THREE.MeshStandardMaterial, still = false): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = `varying vec3 vClay;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vClay = position;');
    s.fragmentShader = `uniform float uCalm; varying vec3 vClay;
      float dent(vec3 p) { return sin(p.x * 31.0 + sin(p.y * 17.0) * 2.0) * sin(p.y * 27.0 + p.z * 13.0) * sin(p.z * 33.0 + sin(p.x * 11.0) * 2.0); }
      ${s.fragmentShader}`
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 0.006; float d0 = dent(vClay);
          vec3 g = vec3(dent(vClay + vec3(e, 0., 0.)) - d0, dent(vClay + vec3(0., e, 0.)) - d0, dent(vClay + vec3(0., 0., e)) - d0) / e;
          normal = normalize(normal + g * 0.004); }`)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * rim * 0.5;
        #include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${still ? '' : CALM_GLSL}`);
  };
  m.customProgramCacheKey = () => `clay${still}`;
  return m;
}

const wood = (base: string, dark: string, w = 512, h = 512): THREE.CanvasTexture => {
  const t = canvasTexture(w, h, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = dark;
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = 0.08 + ((i * 37) % 20) / 110;
      c.lineWidth = 0.8 + ((i * 13) % 5) * 0.6;
      const y = (i * 61.8) % h;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) c.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + i) * 5 + Math.sin((x / w) * Math.PI * 4 + i * 2) * 2);
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

function build({ scene, renderer }: Env): StyleWorld {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // One warm work lamp, up and to the left, and cool light from a window.
  const lamp = new THREE.DirectionalLight('#ffdfb0', 3.3);
  lamp.position.set(-9, 17, 7);
  lamp.target.position.set(0, 0, -2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, { left: -13, right: 13, top: 15, bottom: -15, near: 2, far: 44 });
  lamp.shadow.radius = 3.5;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.07;
  scene.add(lamp, lamp.target);
  scene.add(new THREE.HemisphereLight('#a9c4e6', '#6b4a2e', 1.15));
  const back = new THREE.DirectionalLight('#8fb4ea', 0.9);
  back.position.set(8, 7, -12);
  scene.add(back);

  const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}, crowd?: number): THREE.MeshStandardMaterial =>
    world(new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o }), crowd ? { crowd } : {});
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = true, receive = true): THREE.Mesh => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    scene.add(mesh);
    return mesh;
  };

  // Felt court on an oak base with rounded corners.
  const felt = canvasTexture(1024, 2048, (c) => {
    c.fillStyle = '#2c8490';
    c.fillRect(0, 0, 1024, 2048);
    for (let i = 0; i < 60000; i++) {
      const x = (i * 197.31) % 1024;
      const y = (i * 83.77 + (i % 1024) * 2.7) % 2048;
      const a = (i * 2.399) % 6.28;
      c.strokeStyle = i % 2 ? 'rgba(190,232,230,.10)' : 'rgba(4,40,50,.13)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
      c.stroke();
    }
  });
  add(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), std('#ffffff', { map: felt, roughness: 1 }), false);
  add(lines(0.09, 0.008), std('#fff8e6', { roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1.5 }), false);
  const oak = wood('#c08a52', '#6d421d');
  oak.repeat.set(0.12, 0.12);
  const slab = new THREE.Shape();
  const [W, D, R] = [7.1, 14.2, 0.8];
  slab.moveTo(-W + R, -D); slab.lineTo(W - R, -D); slab.quadraticCurveTo(W, -D, W, -D + R); slab.lineTo(W, D - R); slab.quadraticCurveTo(W, D, W - R, D);
  slab.lineTo(-W + R, D); slab.quadraticCurveTo(-W, D, -W, D - R); slab.lineTo(-W, -D + R); slab.quadraticCurveTo(-W, -D, -W + R, -D);
  const base = new THREE.ExtrudeGeometry(slab, { depth: 0.8, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, -0.945, -3.2);
  add(base, std('#ffffff', { map: oak, roughness: 0.55 }));

  // A cutting mat on the bench, with its grid, and tools that show how small all this is.
  const mat = canvasTexture(1024, 1024, (c) => {
    c.fillStyle = '#1d4a40';
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i <= 32; i++) {
      c.fillStyle = i % 4 ? 'rgba(214,232,190,.16)' : 'rgba(224,240,200,.42)';
      c.fillRect(i * 32 - 1, 0, i % 4 ? 1.5 : 2.5, 1024);
      c.fillRect(0, i * 32 - 1, 1024, i % 4 ? 1.5 : 2.5);
    }
  });
  add(new THREE.PlaneGeometry(40, 44).rotateX(-Math.PI / 2).translate(0, TABLE + 0.02, -4), std('#ffffff', { map: mat, roughness: 0.85 }), false);
  const walnut = wood('#4a2f1f', '#20120a');
  walnut.repeat.set(4, 4);
  add(new THREE.PlaneGeometry(140, 120).rotateX(-Math.PI / 2).translate(0, TABLE, -10), std('#ffffff', { map: walnut, roughness: 0.5 }), false);

  const rod = (r: number, len: number, sides = 6): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, len, sides);
  const pencil = new THREE.Group();
  const part = (g: THREE.BufferGeometry, m: THREE.Material): void => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    pencil.add(mesh);
  };
  part(rod(0.52, 13), std('#e9a820', { roughness: 0.4, flatShading: true }));
  part(new THREE.CylinderGeometry(0.14, 0.52, 1.7, 12).translate(0, 7.35, 0), std('#e3bd8b'));
  part(new THREE.CylinderGeometry(0.02, 0.14, 0.45, 10).translate(0, 8.42, 0), std('#23262b'));
  part(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16).translate(0, -6.9, 0), std('#c9ced2', { metalness: 0.8, roughness: 0.3 }));
  part(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 16).translate(0, -7.7, 0), std('#d9705f'));
  pencil.rotation.set(Math.PI / 2, 0, 0.16);
  pencil.position.set(9.3, TABLE + 0.55, 1);
  scene.add(pencil);
  // Paint pots and a jar of brushes behind the stand.
  const pots: [number, number, string, number, number][] = [[-9.6, -18, '#a83c2a', 1.7, 2.6], [-5.8, -20.2, '#e9a820', 1.7, 2.6], [8.6, -17.4, '#2c8490', 1.7, 2.6]];
  for (const [x, z, color, r, h] of pots) {
    add(new THREE.CylinderGeometry(r, r, h, 28).translate(x, TABLE + h / 2, z), std('#e9e4d8', { roughness: 0.35 }));
    add(new THREE.CylinderGeometry(r * 1.06, r * 1.06, 0.7, 28).translate(x, TABLE + h + 0.35, z), std(color, { roughness: 0.4 }));
  }
  add(new THREE.CylinderGeometry(2.4, 2.1, 6, 28, 1, true).translate(2.4, TABLE + 3, -22), std('#5e7f86', { roughness: 0.35, side: THREE.DoubleSide }));
  ([[1.2, -0.16, '#a83c2a'], [2.2, 0.03, '#d8c7a5'], [3.1, 0.13, '#1f5f66'], [3.8, 0.24, '#e9a820']] as const).forEach(([x, tilt, color], i) => {
    const h = 11 + (i % 2) * 2.2;
    const place = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ(-tilt).translate(x, TABLE + 1, -22 + (i % 2) * 0.8);
    add(place(rod(0.24, h, 10).translate(0, h / 2, 0)), std(color, { roughness: 0.4 }));
    add(place(new THREE.CylinderGeometry(0.34, 0.28, 1, 12).translate(0, h + 0.4, 0)), std('#cfd3d4', { metalness: 0.8, roughness: 0.3 }));
    add(place(new THREE.ConeGeometry(0.4, 1.9, 12).translate(0, h + 1.8, 0)), std('#4a3527'));
  });

  // The room, out of focus.
  const room = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#1b1613';
    c.fillRect(0, 0, 512, 512);
    const g = c.createRadialGradient(150, 300, 10, 150, 300, 330);
    g.addColorStop(0, '#8a5a34');
    g.addColorStop(0.5, '#3d291d');
    g.addColorStop(1, 'rgba(27,22,19,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    // Shelves with a few boxes.
    c.fillStyle = 'rgba(16,11,9,.75)';
    for (const y of [150, 290]) c.fillRect(0, y, 512, 12);
    ['#5b4634', '#7a3b2c', '#3e5d60', '#8a6a3a', '#4b3a31', '#2f4a4d'].forEach((k, i) => {
      c.fillStyle = k;
      const h = 44 + ((i * 29) % 46);
      c.fillRect(16 + i * 84, 150 - h, 50 + ((i * 17) % 24), h);
      c.fillRect(52 + i * 80, 290 - h * 0.9, 46, h * 0.9);
    });
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), world(new THREE.MeshBasicMaterial({ map: room })));
  wall.position.set(0, 18, -46);
  scene.add(wall);

  // Brass frame, acrylic panes.
  const brass = std('#c89b4a', { metalness: 0.55, roughness: 0.38 });
  add(steel('rest', 0.075), brass);
  const nearBrass = std('#c89b4a', { metalness: 0.55, roughness: 0.38, transparent: true });
  add(steel('near', 0.055), nearBrass, false).renderOrder = 20;
  const wire = wireTexture(0.2, 0.09);
  const farWire = std('#d9b56a', { map: wire, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const nearWire = std('#d9b56a', { map: wire, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const acrylic = (o: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...shared, o: { value: o }, uHit: { value: new THREE.Vector3() }, uAge: { value: 9 } },
    vertexShader: 'attribute vec2 pane; varying vec2 vP, vM; varying vec3 vW, vN; void main() { vP = pane; vM = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float o, uAge, uCalm; uniform vec3 uHit; varying vec2 vP, vM; varying vec3 vW, vN;
      void main() {
        vec3 v = normalize(cameraPosition - vW);
        float f = pow(1.0 - abs(dot(v, vN)), 3.0);
        vec2 e = min(vP, 1.0 - vP);
        // Thick cut edges catch the lamp.
        float edge = 1.0 - smoothstep(0.012, 0.03, min(e.x, e.y));
        float sheen = smoothstep(0.55, 1.0, sin((vM.x * 0.7 + vM.y) * 1.4 + v.x * 5.0));
        float d = distance(vW, uHit);
        float wob = max(0.0, exp(-uAge * 9.0) * exp(-d * 1.4) * sin(d * 9.0 - uAge * 60.0));
        vec3 c = mix(vec3(0.66, 0.86, 0.88), vec3(1.0, 0.95, 0.82), sheen);
        float a = 0.07 + 0.3 * f + 0.09 * sheen + edge * 0.55 + wob * 0.6;
        gl_FragColor = vec4(c, min(a, 0.85) * o);
        ${CALM_GLSL}
      }`,
  });
  const farGlass = acrylic(1);
  const nearGlass = acrylic(0.35);
  for (const w of ['far', 'left', 'right', 'near'] as Wall[]) {
    const near = w === 'near';
    const g = onWall(new THREE.Mesh(panes(glassRects(w), 0.02), near ? nearGlass : farGlass), w);
    const m = onWall(new THREE.Mesh(panes(meshRects(w)), near ? nearWire : farWire), w);
    g.renderOrder = near ? 19 : 5;
    m.renderOrder = near ? 21 : 6;
    scene.add(g, m);
  }
  const net = add(netSheet(), std('#f2ead6', { map: wireTexture(0.14, 0.13), transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }), false);
  net.renderOrder = 7;
  add(netTape(0.1, 0.06), std('#fffaf0'));
  add(netPosts(0.14), brass);

  // Stand of little oak steps, with painted peg dolls.
  add(mergeGeometries([0, 1, 2, 3].map((r) => box(0, 0.02 + r * 0.25, -13.2 - r * 0.95, 13.4, 0.22 + r * 0.5, 0.93))), std('#ffffff', { map: oak, roughness: 0.6 }));
  const crowd = seats().filter((s) => Math.abs(s.x) < 6.3).map((s) => ({ ...s, y: s.y - 0.32 + 0 * s.row }));
  const body = new THREE.LatheGeometry([[0, 0], [0.27, 0], [0.29, 0.1], [0.24, 0.45], [0.13, 0.66], [0.09, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const head = new THREE.SphereGeometry(0.21, 14, 10).translate(0, 0.86, 0);
  const bodies = new THREE.InstancedMesh(body, std('#ffffff', { roughness: 0.45 }, 0.28), crowd.length);
  const heads = new THREE.InstancedMesh(head, std('#e0b27c', { roughness: 0.55 }, 0.28), crowd.length);
  const dummy = new THREE.Object3D();
  const paints = ['#a83c2a', '#e9a820', '#2c8490', '#f1e7d0', '#5a7d4a', '#d97a4a', '#34506b'];
  crowd.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.updateMatrix();
    bodies.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    bodies.setColorAt(i, new THREE.Color(paints[(i * 5) % paints.length]));
  });
  for (const m of [bodies, heads]) {
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  // Model trees and four small lamps with real glow.
  const leaves: THREE.BufferGeometry[] = [];
  const trunks: THREE.BufferGeometry[] = [];
  for (const [x, z, k] of [[-6.25, -11.6, 1], [6.3, -11.4, 1.15], [-6.3, -2.6, 0.8], [6.3, -4.4, 0.85], [6.25, 4.6, 0.8], [-6.25, 5.2, 0.9]] as const) {
    trunks.push(new THREE.CylinderGeometry(0.07, 0.1, 1.3 * k, 8).translate(x, 0.6 * k, z));
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      leaves.push(new THREE.IcosahedronGeometry(0.5 * k, 2).translate(x + Math.cos(a) * 0.3 * k, (1.55 + (i % 3) * 0.36) * k, z + Math.sin(a) * 0.3 * k));
    }
  }
  add(mergeGeometries(trunks), std('#6d4a2c'));
  add(mergeGeometries(leaves), clay(new THREE.MeshStandardMaterial({ color: '#6f8f3c', roughness: 1 })));
  const poles: THREE.BufferGeometry[] = [];
  const bulbs: THREE.BufferGeometry[] = [];
  const glow = glowTexture([[0, 'rgba(255,226,160,.85)'], [0.2, 'rgba(255,196,110,.32)'], [1, 'rgba(255,170,80,0)']]);
  const halos: THREE.Sprite[] = [];
  for (const [x, z] of [[-5.75, -6.4], [5.75, -6.4], [-5.75, 6.4], [5.75, 6.4]] as const) {
    poles.push(new THREE.CylinderGeometry(0.05, 0.05, 5.6, 8).translate(x, 2.8, z), new THREE.CylinderGeometry(0.1, 0.32, 0.36, 14).translate(x * 0.95, 5.65, z), box(x * 0.975, 5.6, z, 0.3, 0.06, 0.06));
    bulbs.push(new THREE.SphereGeometry(0.15, 10, 8).translate(x * 0.95, 5.44, z));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    s.position.set(x * 0.95, 5.44, z);
    s.scale.setScalar(2.4);
    s.renderOrder = 11;
    halos.push(s);
    scene.add(s);
  }
  add(mergeGeometries(poles), brass);
  add(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 1.7) }), false, false);

  const figureClay = clay(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), true);
  const blob = glowTexture([[0, 'rgba(0,18,24,.6)'], [0.5, 'rgba(0,18,24,.25)'], [1, 'rgba(0,18,24,0)']]);
  const under: { mesh: THREE.Mesh; bone: THREE.Bone }[] = [];
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.033, 18, 12), new THREE.MeshStandardMaterial({ color: '#ffe23a', emissive: '#ffd400', emissiveIntensity: 0.55, roughness: 0.9 }));
  ball.castShadow = true;
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
  spot.renderOrder = 4;
  scene.add(spot);

  return {
    ball,
    player(f) {
      const m = figureMesh(f, figureClay);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      mesh.renderOrder = 1;
      scene.add(mesh);
      under.push({ mesh, bone: f.bones[0]! });
    },
    update(f: Frame) {
      for (const u of under) {
        const e = u.bone.matrixWorld.elements;
        u.mesh.position.set(e[12]!, 0.014, e[14]!);
      }
      spot.visible = ball.visible && Math.abs(f.ball.z) < 10;
      spot.position.set(f.ball.x, 0.016, f.ball.z);
      const hide = Math.max(f.calm, f.top);
      nearBrass.opacity = 0.85 - 0.6 * hide;
      nearWire.opacity = 0.2 * (1 - hide);
      nearGlass.uniforms.o!.value = 0.35 * (1 - 0.8 * hide);
      halos.forEach((h) => { h.material.opacity = 1 - 0.8 * hide; });
      for (const m of [farGlass, nearGlass]) {
        (m.uniforms.uHit!.value as THREE.Vector3).set(f.glass.p.x, f.glass.p.y, f.glass.p.z);
        m.uniforms.uAge!.value = f.glass.age;
      }
    },
    quality(level) {
      const size = level === 2 ? 2048 : 1024;
      if (lamp.shadow.mapSize.x !== size) {
        lamp.shadow.mapSize.set(size, size);
        lamp.shadow.map?.dispose();
        lamp.shadow.map = null;
      }
      net.castShadow = false;
    },
  };
}

const us = { shirt: '#f0ae26', trim: '#fff4d8', shorts: '#fff4d8', socks: '#fff4d8', racket: '#2a3334' };
const them = { shirt: '#a83c2a', trim: '#f1d9c4', shorts: '#4a2420', socks: '#f1d9c4', racket: '#2a3334' };
const looks: [Look, Look, Look, Look] = [
  { ...us, name: 'You', height: 1.9, girth: 1.02, shoulders: 1, belly: 0, hair: 'crop', hairColor: '#4a2c1c', skin: '#e2a67c', headband: '#c8452d', shoes: '#2c8490', racketFace: '#c8452d', stoop: 0.03, stance: 1.15 },
  { ...us, name: 'Milan', height: 2.08, girth: 1.18, shoulders: 1.14, belly: 0.3, hair: 'crop', hairColor: '#9a5a2c', skin: '#edbd98', beard: true, shoes: '#34506b', racketFace: '#fff4d8', stoop: 0, stance: 1.1 },
  { ...them, name: 'Ruben', height: 1.82, girth: 1.42, shoulders: 1.12, belly: 1.2, hair: 'bald', hairColor: '#3a2418', skin: '#c08557', beard: true, shoes: '#e9a820', racketFace: '#5fb0b8', stoop: 0.06, stance: 1.35 },
  { ...them, name: 'Sanne', height: 1.86, girth: 0.94, shoulders: 0.92, belly: 0, hair: 'ponytail', hairColor: '#f0c766', skin: '#f0c4a2', skirt: true, shoes: '#fff4d8', racketFace: '#e9a820', stoop: 0.02, stance: 1 },
];

start({
  id: 'scale-model', name: 'Scale model', index: 3, prev: 'screenprint', next: 'floodlight',
  proportions: { leg: 0.8, torso: 0.96, head: 1.72, limb: 1.42, shoulder: 1.06, hand: 1.5, foot: 1.42, racket: 1.45, sides: 14, faceted: false },
  looks,
  overlay: { target: '#ffe23a', targetInk: '#10282c', mine: '#ffb01f', mineFill: '#fff2cf', partner: '#ffffff', gap: '#0a2a30', path: '#ffe23a', shadow: '#0a2a30', line: 0.1, fill: 0.36, boost: 1.5 },
  trail: { color: '#fff0a0', width: 0.2, additive: false },
  flash: { color: '#fff6d8', additive: false },
  post: { bloom: 0.12, threshold: 0, tilt: { low: 0.2, high: 0.66, soft: 0.26 }, vignette: 0.6, grain: 0.015, exposure: 0.92, lift: '#2a1a10' },
  toneMapped: true, background: '#191512', ballScale: 2.4,
  build,
});
