/** The club at night: a glowing blue court, true reflections in the glass, a dark hall around it. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture, glassRects, lines, meshRects, netPosts, netSheet, netTape, onWall, panes, seats, steel, wireTexture, type Wall } from './court.ts';
import { figureMesh, type Figure } from './figure.ts';
import { CALM_GLSL, flatten, glowTexture, shadowMaterial, shared, world } from './fx.ts';
import { INDOORS, buildWeather, type Evening, type Weather } from './weather.ts';
import type { P3 } from './space.ts';

export interface Frame {
  ball: P3;
  /** 0 is live, 1 is frozen time. */
  calm: number;
  /** 1 is the flat view from above. */
  top: number;
  camera: THREE.PerspectiveCamera;
  /** Seconds since the last glass hit and where it was. */
  glass: { age: number; p: P3 };
}

/** A player in the scene, with shadows: `group.visible` hides everything at once. */
export interface Entry { group: THREE.Group; leave: () => void }

export interface Hall {
  ball: THREE.Mesh;
  /** Puts a player on court; the result takes them off again. */
  player(f: Figure): Entry;
  update(f: Frame): void;
  /** The sky or the roof, and how wet it is. */
  evening(e: Evening): void;
  readonly weather: Pick<Weather, 'wind' | 'update'>;
  /** 2 is everything, 1 lighter, 0 lightest. */
  quality(level: number): void;
}

const LAMPS: [number, number][] = [[-6.1, -6.4], [6.1, -6.4], [-6.1, 6.4], [6.1, 6.4]];

export function buildHall(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Hall {
  const fog = new THREE.Fog('#071226', 30, 62);
  scene.fog = fog;

  // A simple room of light strips, for highlights on racket, ball and steel.
  const room = new THREE.Scene();
  room.background = new THREE.Color('#0a1730');
  for (const [x, z] of LAMPS) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(18, 19, 22) }));
    lamp.position.set(x, 6, z);
    room.add(lamp);
  }
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(20, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1a56c8' }));
  floorGlow.position.y = -2;
  room.add(floorGlow);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.55;

  const sun = (x: number, y: number, z: number, c: string, i: number): void => {
    const l = new THREE.DirectionalLight(c, i);
    l.position.set(x, y, z);
    scene.add(l);
  };
  sun(-6, 8, -7, '#dfeaff', 1.9);
  sun(6, 8, 7, '#fff3df', 2.1);
  sun(6, 7, -8, '#9fc2ff', 1.2);
  scene.add(new THREE.HemisphereLight('#bcd3ff', '#1b56d6', 0.75));

  // Turf: sand-dressed blue, lit in pools by the four masts.
  const turfMap = canvasTexture(512, 1024, (c) => {
    c.fillStyle = '#1452d8';
    c.fillRect(0, 0, 512, 1024);
    for (const [x, y, r, a] of [[90, 200, 330, 0.5], [422, 200, 330, 0.5], [90, 824, 330, 0.5], [422, 824, 330, 0.5], [256, 512, 420, 0.28]] as const) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(84,150,255,${a})`);
      g.addColorStop(1, 'rgba(84,150,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 1024);
    }
    const edge = c.createLinearGradient(0, 0, 512, 0);
    edge.addColorStop(0, 'rgba(3,14,60,.5)'); edge.addColorStop(0.09, 'rgba(3,14,60,0)');
    edge.addColorStop(0.91, 'rgba(3,14,60,0)'); edge.addColorStop(1, 'rgba(3,14,60,.5)');
    c.fillStyle = edge;
    c.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = i % 3 ? 'rgba(4,20,90,.10)' : 'rgba(214,226,255,.13)';
      c.fillRect((i * 97.13) % 512, (i * 61.7 + (i % 512) * 1.9) % 1024, 1.4, 1.4);
    }
  });
  const turf = new THREE.Mesh(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), world(new THREE.MeshStandardMaterial({ map: turfMap, roughness: 0.95, envMapIntensity: 0.3 })));
  scene.add(turf);
  const wet = turf.material;
  const line = new THREE.Mesh(lines(0.075), world(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#c9dcff', emissiveIntensity: 0.32, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 })));
  scene.add(line);

  // The dark hall around it.
  const hallMap = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#060d1c';
    c.fillRect(0, 0, 512, 512);
    const g = c.createRadialGradient(256, 256, 70, 256, 256, 250);
    g.addColorStop(0, '#1b3f8f');
    g.addColorStop(0.45, '#0d1f47');
    g.addColorStop(1, 'rgba(6,13,28,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
  });
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(64, 72).rotateX(-Math.PI / 2), world(new THREE.MeshStandardMaterial({ map: hallMap, roughness: 0.55, metalness: 0.1 })));
  hall.position.set(0, -0.03, -4);
  scene.add(hall);

  const steelMat = world(new THREE.MeshStandardMaterial({ color: '#1a2436', metalness: 0.75, roughness: 0.38 }));
  scene.add(new THREE.Mesh(steel('rest'), steelMat));
  const nearSteel = world(new THREE.MeshStandardMaterial({ color: '#1a2436', metalness: 0.7, roughness: 0.4, transparent: true }));
  const nearFrame = new THREE.Mesh(steel('near', 0.055), nearSteel);
  nearFrame.renderOrder = 20;
  nearFrame.layers.set(1);
  scene.add(nearFrame);

  // Wire mesh.
  const wire = wireTexture(0.16, 0.075);
  const wireMat = (opacity: number): THREE.MeshStandardMaterial => world(new THREE.MeshStandardMaterial({ color: '#7f92b5', alphaMap: null, map: wire, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, metalness: 0.4, roughness: 0.6 }));
  const farWire = wireMat(0.62);
  const nearWire = wireMat(0.16);
  for (const wall of ['far', 'left', 'right', 'near'] as Wall[]) {
    const m = onWall(new THREE.Mesh(panes(meshRects(wall)), wall === 'near' ? nearWire : farWire), wall);
    m.renderOrder = wall === 'near' ? 21 : 6;
    m.layers.set(1);
    scene.add(m);
  }

  // Glass: a real mirror image of the court, stronger at a glancing angle, plus a sheen and polished edges.
  const glassShader = {
    name: 'glass',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uCalm: shared.uCalm, uHit: { value: new THREE.Vector3() }, uAge: { value: 9 }, mirror: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix; attribute vec2 pane; varying vec4 vR; varying vec2 vPane; varying vec2 vM; varying vec3 vW; varying vec3 vN;
      void main() {
        vR = textureMatrix * vec4(position, 1.0); vPane = pane; vM = uv;
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color, uHit; uniform sampler2D tDiffuse; uniform float uCalm, uAge, mirror; varying vec4 vR; varying vec2 vPane, vM; varying vec3 vW, vN;
      void main() {
        vec3 v = normalize(cameraPosition - vW);
        float f = 0.12 + 0.88 * pow(1.0 - abs(dot(v, vN)), 3.0);
        vec4 q = vR;
        float d = distance(vW, uHit);
        float ripple = exp(-uAge * 9.0) * exp(-d * 1.5) * sin(d * 9.0 - uAge * 60.0);
        q.xy += ripple * 0.035 * q.w;
        vec3 r = texture2DProj(tDiffuse, q).rgb * mirror;
        vec2 e = min(vPane, 1.0 - vPane);
        float edge = 1.0 - smoothstep(0.0, 0.022, min(e.x, e.y * 1.4));
        float sheen = smoothstep(0.0, 0.5, sin((vM.x * 0.55 + vM.y) * 1.5 + dot(v, vec3(3.0, 0.0, 1.0)))) * 0.035 * (0.4 + vPane.y);
        vec3 c = r * f * 0.85 + color * (0.022 + sheen) + vec3(0.5, 0.78, 1.0) * edge * 0.32;
        c += vec3(0.7, 0.85, 1.0) * max(0.0, ripple) * 0.45;
        gl_FragColor = vec4(c, 0.1 + 0.25 * f);
        ${CALM_GLSL}
      }`,
  };
  const mirrors: Reflector[] = [];
  const mirrorMats: THREE.ShaderMaterial[] = [];
  const stands = new Map<Reflector, THREE.Mesh>();
  for (const wall of ['far', 'left', 'right'] as Wall[]) {
    const g = panes(glassRects(wall), 0.012);
    const m = onWall(new Reflector(g, { color: '#a9cbff', textureWidth: 384, textureHeight: 768, multisample: 0, shader: glassShader }), wall);
    // Mirrors show the court and the players only: no crowd, and no mirrors in mirrors.
    const reflected = m.getReflectionCamera.bind(m);
    m.getReflectionCamera = (c) => {
      const r = reflected(c);
      r.layers.set(0);
      return r;
    };
    const mat = m.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.uniforms.uCalm = shared.uCalm;
    m.renderOrder = 5;
    m.layers.set(1);
    // The same pane without a mirror image, for slower phones.
    const image = mat.uniforms.tDiffuse!.value as THREE.Texture;
    mat.uniforms.tDiffuse!.value = null;
    const plainMat = mat.clone();
    mat.uniforms.tDiffuse!.value = image;
    plainMat.uniforms.uCalm = shared.uCalm;
    plainMat.uniforms.mirror!.value = 0;
    const plain = onWall(new THREE.Mesh(g, plainMat), wall);
    plain.renderOrder = 5;
    plain.layers.set(1);
    plain.visible = false;
    mirrors.push(m);
    mirrorMats.push(mat, plainMat);
    stands.set(m, plain);
    scene.add(m, plain);
  }
  const nearGlass = onWall(new THREE.Mesh(panes(glassRects('near'), 0.012), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { o: { value: 1 } },
    vertexShader: 'attribute vec2 pane; varying vec2 vP; varying vec2 vM; void main() { vP = pane; vM = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float o; varying vec2 vP, vM; void main() {
      vec2 e = min(vP, 1.0 - vP); float edge = 1.0 - smoothstep(0.0, 0.015, min(e.x, e.y));
      float s = smoothstep(0.75, 0.95, sin((vM.x * 0.8 + vM.y) * 1.25 + 0.6));
      gl_FragColor = vec4(vec3(0.55, 0.75, 1.0) * (edge * 0.16 + s * 0.02), 1.0) * o; }`,
  })), 'near');
  nearGlass.renderOrder = 20;
  nearGlass.layers.set(1);
  scene.add(nearGlass);

  // Net.
  const net = new THREE.Mesh(netSheet(), world(new THREE.MeshStandardMaterial({ map: wireTexture(0.09, 0.13), color: '#0b1326', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
  net.renderOrder = 7;
  scene.add(net, new THREE.Mesh(netTape(), world(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, emissive: '#9db4e0', emissiveIntensity: 0.25 }))));
  scene.add(new THREE.Mesh(netPosts(), steelMat));

  // Floodlights.
  const masts = mergeGeometries(LAMPS.flatMap(([x, z]) => [box(x, 3.2, z, 0.12, 6.4, 0.12), box(x * 0.965, 6.4, z, 0.5, 0.16, 1.3)]));
  scene.add(new THREE.Mesh(masts, steelMat));
  const bulbs = mergeGeometries(LAMPS.map(([x, z]) => box(x * 0.955, 6.29, z, 0.4, 0.06, 1.16)));
  const bulbMesh = new THREE.Mesh(bulbs, new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 9), fog: false }));
  scene.add(bulbMesh);
  const glow = glowTexture([[0, 'rgba(225,236,255,.9)'], [0.12, 'rgba(170,200,255,.42)'], [0.45, 'rgba(90,140,255,.1)'], [1, 'rgba(60,100,255,0)']]);
  const halos: THREE.Sprite[] = [];
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { o: { value: 1 } },
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main() { vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float o; varying float vY; varying vec3 vN, vV; void main() { float a = pow(abs(dot(vN, vV)), 2.2) * vY * vY * 0.075 * o; gl_FragColor = vec4(vec3(0.6, 0.76, 1.0) * a, 1.0); }',
  });
  for (const [x, z] of LAMPS) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    s.position.set(x * 0.95, 6.25, z);
    s.scale.setScalar(z < 0 ? 5.5 : 3);
    s.layers.set(1);
    s.renderOrder = 11;
    halos.push(s);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 3.4, 6.2, 28, 1, true).translate(0, -3.1, 0), beamMat);
    cone.position.set(x * 0.95, 6.3, z);
    cone.rotation.z = Math.sign(x) * -0.5;
    cone.layers.set(1);
    cone.renderOrder = 10;
    scene.add(s, cone);
  }

  // Stand, crowd, boards and the lit bar behind them.
  const stepMat = world(new THREE.MeshStandardMaterial({ color: '#0e1930', roughness: 0.9 }));
  scene.add(new THREE.Mesh(mergeGeometries([0, 1, 2, 3].map((r) => box(0, 0.12 + r * 0.25, -13.2 - r * 0.95, 19, 0.25 + r * 0.5, 0.95))), stepMat));
  const crowd = seats();
  const body = mergeGeometries([new THREE.CylinderGeometry(0.17, 0.25, 0.62, 7).translate(0, 0.32, 0), new THREE.SphereGeometry(0.2, 7, 4).scale(1.15, 0.6, 0.8).translate(0, 0.62, 0)]);
  const head = new THREE.IcosahedronGeometry(0.145, 1).translate(0, 0.9, 0);
  const bodies = new THREE.InstancedMesh(body, world(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), { crowd: 0.3 }), crowd.length);
  const heads = new THREE.InstancedMesh(head, world(new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), { crowd: 0.3 }), crowd.length);
  const dummy = new THREE.Object3D();
  const coats = ['#24385f', '#1b2a4a', '#3a4d78', '#5b2b2b', '#6f7f9f', '#2c4a63', '#a34a34', '#cfd7e6'];
  const skins = ['#d9a27e', '#b87a55', '#8a5638', '#e2b592', '#6b4029'];
  crowd.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.y = s.turn;
    dummy.updateMatrix();
    bodies.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    bodies.setColorAt(i, new THREE.Color(coats[(i * 5) % coats.length]));
    heads.setColorAt(i, new THREE.Color(skins[(i * 3) % skins.length]));
  });
  bodies.layers.set(1);
  heads.layers.set(1);
  scene.add(bodies, heads);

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
  const boards = new THREE.Mesh(new THREE.PlaneGeometry(15, 0.92), world(new THREE.MeshBasicMaterial({ map: board })));
  boards.position.set(0, 0.46, -12.3);
  boards.layers.set(1);
  scene.add(boards);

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
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.5), world(new THREE.MeshBasicMaterial({ map: club, color: '#b9b2ad', fog: false })));
  bar.position.set(0, 5.4, -20);
  bar.layers.set(1);
  scene.add(bar);
  // Roof trusses with small warm lamps, so the hall has a ceiling.
  const beams: THREE.BufferGeometry[] = [];
  const pins: THREE.BufferGeometry[] = [];
  for (const [i, z] of [-18, -13.5, -9].entries()) {
    beams.push(box(0, 10.2 + i * 0.3, z, 34, 0.14, 0.14), box(0, 9.3 + i * 0.3, z, 34, 0.1, 0.1));
    for (let x = -15; x <= 15; x += 1.5) beams.push(new THREE.BoxGeometry(0.06, 1.7, 0.06).rotateZ((x / 1.5) % 2 ? 0.98 : -0.98).translate(x, 9.75 + i * 0.3, z));
    for (let x = -12; x <= 12; x += 4) pins.push(new THREE.SphereGeometry(0.11, 8, 6).translate(x, 9.05 + i * 0.3, z));
  }
  const truss = new THREE.Mesh(mergeGeometries(beams), world(new THREE.MeshBasicMaterial({ color: '#142444', fog: false })));
  const lamps = new THREE.Mesh(mergeGeometries(pins), world(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 0.95), fog: false })));
  truss.layers.set(1);
  lamps.layers.set(1);
  scene.add(truss, lamps);
  const weather = buildWeather(scene);
  // Neighbouring courts, glowing further off.
  for (const x of [-17, 17]) {
    const other = new THREE.Mesh(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), world(new THREE.MeshBasicMaterial({ color: '#10378f' })));
    other.position.set(x, -0.01, -3);
    other.layers.set(1);
    scene.add(other);
  }

  // Players: matte clothes, faceted, with four soft floodlight shadows each.
  const skinMat = world(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.9 }), { still: true });
  const shadows = LAMPS.map(([x, z], i) => ({ m: flatten(new THREE.Vector3(x * 0.8, 6.3, z * 0.8), 0.012), mat: shadowMaterial('#020a2c', 0.24, i + 1) }));
  const blob = glowTexture([[0, 'rgba(0,4,24,.75)'], [0.5, 'rgba(0,4,24,.32)'], [1, 'rgba(0,4,24,0)']]);
  const under: { mesh: THREE.Mesh; bone: THREE.Bone }[] = [];
  const ballGeo = new THREE.IcosahedronGeometry(0.033, 2);
  const ball = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: '#e6f23c', emissive: '#cfe000', emissiveIntensity: 1.5, roughness: 0.6 }));
  const ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
  ballShadow.renderOrder = 4;
  scene.add(ballShadow);

  const evening = (e: Evening): void => {
    truss.visible = lamps.visible = e.indoor;
    // A wet floor holds the light of the masts.
    const shine = e.indoor ? 0 : Math.min(1, e.damp * 1.3);
    wet.roughness = 0.95 - 0.55 * shine;
    wet.envMapIntensity = 0.3 + 0.5 * shine;
    weather.set(e);
  };
  evening(INDOORS);

  return {
    ball,
    evening,
    weather,
    player(f) {
      const parts: THREE.Mesh[] = [figureMesh(f, skinMat)];
      for (const s of shadows) {
        const mesh = figureMesh(f, s.mat);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(s.m);
        mesh.layers.set(1);
        mesh.renderOrder = 1;
        parts.push(mesh);
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      mesh.renderOrder = 1;
      parts.push(mesh);
      const group = new THREE.Group();
      group.add(...parts);
      scene.add(group);
      const spot = { mesh, bone: f.bones[0]! };
      under.push(spot);
      const leave = (): void => {
        scene.remove(group);
        under.splice(under.indexOf(spot), 1);
        mesh.geometry.dispose();
        mesh.material.dispose();
        f.geometry.dispose();
        f.skeleton.dispose();
      };
      return { group, leave };
    },
    update(f: Frame) {
      for (const u of under) {
        const e = u.bone.matrixWorld.elements;
        u.mesh.position.set(e[12]!, 0.014, e[14]!);
      }
      ballShadow.visible = ball.visible && Math.abs(f.ball.z) < 10;
      ballShadow.position.set(f.ball.x, 0.016, f.ball.z);
      ballShadow.scale.setScalar(0.8 + f.ball.y * 0.22);
      (ballShadow.material as THREE.MeshBasicMaterial).opacity = 1 / (1 + f.ball.y * 0.35);
      for (const m of mirrorMats) {
        (m.uniforms.uHit!.value as THREE.Vector3).set(f.glass.p.x, f.glass.p.y, f.glass.p.z);
        m.uniforms.uAge!.value = f.glass.age;
      }
      // The high cameras stand further off; the haze must not swallow the court.
      fog.near = Math.max(30, f.camera.position.length() + 4);
      fog.far = fog.near + 32;
      const hide = Math.max(f.calm, f.top);
      // From right behind the glass a post would stand in front of whoever is filmed.
      const eye = f.camera.position;
      const against = eye.y < 3 && eye.z > 10 && eye.z < 14;
      nearSteel.opacity = against ? 0.12 : 0.7 - 0.5 * hide;
      nearWire.opacity = 0.16 * (1 - hide);
      nearGlass.material.uniforms.o!.value = 1 - 0.8 * hide;
      beamMat.uniforms.o!.value = 1 - 0.85 * hide;
      halos.forEach((h) => { h.material.opacity = 1 - 0.8 * hide; });
    },
    quality(level) {
      mirrors.forEach((m, i) => {
        const on = level === 2 || (level === 1 && i === 0);
        m.visible = on;
        stands.get(m)!.visible = !on;
      });
    },
  };
}
