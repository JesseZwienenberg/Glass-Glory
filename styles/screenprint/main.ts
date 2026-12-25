/** Style 2, Screenprint: a flat ink poster of a summer night. Six inks, halftone shade, hard shadows. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import { start } from '../shared/app.ts';
import { box, canvasTexture, glassRects, lines, meshRects, netPosts, netSheet, netTape, onWall, panes, seats, steel, wireTexture, type Wall } from '../shared/court.ts';
import { figureMesh, type Look } from '../shared/figure.ts';
import { CALM_GLSL, flatten, shadowMaterial, shared, world } from '../shared/fx.ts';
import type { Env, Frame, StyleWorld } from '../shared/style.ts';

const INK = '#10243d';
const PAPER = '#fff0d2';
const CLAY = '#e5633a';
const CLAY_DEEP = '#cf4f2b';
const SEA = '#1d6f78';
const SEA_DEEP = '#175660';
const SUN = '#ffc22e';
const NIGHT = '#12304f';

/** Light from the upper left, in front. */
const LIGHT = new THREE.Vector3(-0.62, 0.72, 0.42).normalize();
const screen = { uDot: { value: 6 }, uRes: { value: new THREE.Vector2(412, 915) } };

const COMMON_VERTEX = /* glsl */ `
  #include <common>
  #include <color_pars_vertex>
  #include <skinning_pars_vertex>
  uniform float uTime, uCheer;
  varying vec3 vN;
  varying float vFar;
`;
const POSED = /* glsl */ `
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #ifdef USE_INSTANCING
    float seat = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.9;
    transformed.y += 0.32 * uCheer * abs(sin(uTime * 7.0 + seat)) + 0.02 * sin(uTime * 1.3 + seat);
  #endif
  #include <skinning_vertex>
  #include <project_vertex>
`;

/** Two flat tones per ink, with a halftone edge between them. */
function print(o: { color?: string; vertexColors?: boolean; dots?: number; still?: boolean } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexColors: o.vertexColors ?? false,
    uniforms: { ...shared, ...screen, color: { value: new THREE.Color(o.color ?? '#ffffff') }, light: { value: LIGHT }, dots: { value: o.dots ?? 1 } },
    vertexShader: `${COMMON_VERTEX} void main() { ${POSED} vN = inverseTransformDirection(transformedNormal, viewMatrix); vFar = smoothstep(9.0, 17.0, gl_Position.w); }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <color_pars_fragment>
      uniform vec3 color, light; uniform float uCalm, uDot, dots; varying vec3 vN; varying float vFar;
      void main() {
        vec3 c = color;
        #ifdef USE_COLOR
          c *= vColor.rgb;
        #endif
        #ifdef USE_INSTANCING_COLOR
          c *= vColor.rgb;
        #endif
        float lit = dot(normalize(vN), light);
        vec2 p = mat2(0.866, 0.5, -0.5, 0.866) * gl_FragCoord.xy / (uDot * dots);
        float d = length(fract(p) - 0.5) * 1.35;
        float w = fwidth(d) * 0.7;
        // Dots grow until they close into solid shade. Far away they would only be noise, so there the edge is clean.
        float k = smoothstep(0.42, -0.08, lit);
        float dotted = lit < -0.08 ? 1.0 : (1.0 - smoothstep(k - w, k + w, d)) * step(0.001, k);
        float plain = 1.0 - smoothstep(0.08, 0.14, lit);
        float shade = mix(dotted, plain, vFar);
        vec3 dark = c * vec3(0.50, 0.44, 0.62) + vec3(0.004, 0.008, 0.03);
        gl_FragColor = vec4(mix(c, dark, shade), 1.0);
        ${o.still ? '' : CALM_GLSL}
        #include <colorspace_fragment>
      }`,
  });
}

/** Ink outline of constant thickness on screen. */
const outline = (px: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { ...shared, ...screen, px: { value: px }, color: { value: new THREE.Color(INK) } },
  vertexShader: `${COMMON_VERTEX} uniform float px; uniform vec2 uRes; void main() { ${POSED}
    vN = transformedNormal; vFar = 0.0;
    vec2 n = (projectionMatrix * vec4(normalize(transformedNormal), 0.0)).xy * uRes;
    gl_Position.xy += n / max(length(n), 1e-4) * px * 2.0 / uRes * gl_Position.w; }`,
  fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0);\n#include <colorspace_fragment>\n}',
});

function build({ scene }: Env): StyleWorld {
  const flat = (color: string, o: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial => world(new THREE.MeshBasicMaterial({ color, ...o }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, order = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };

  // Court: one flat clay ink with a second pass of coarse dots towards the glass.
  const turf = canvasTexture(1024, 2048, (c) => {
    c.fillStyle = CLAY;
    c.fillRect(0, 0, 1024, 2048);
    c.fillStyle = CLAY_DEEP;
    const s = 26;
    for (let j = 0; j * s * 0.5 < 2060; j++) {
      for (let i = 0; i * s < 1050; i++) {
        const x = i * s + (j % 2 ? s / 2 : 0);
        const y = j * s * 0.5;
        const e = Math.min(y, 2048 - y) / 2048;
        const r = Math.max(0, 1 - e / 0.17) * s * 0.42;
        if (r < 1.2) continue;
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
      }
    }
  });
  add(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), world(new THREE.MeshBasicMaterial({ map: turf })));
  add(new THREE.PlaneGeometry(120, 90).rotateX(-Math.PI / 2).translate(0, -0.04, 0), flat(SEA_DEEP));
  add(new THREE.PlaneGeometry(14.4, 25.4).rotateX(-Math.PI / 2).translate(0, -0.03, -0.4), flat(SEA));
  // Lines, with the slightly misplaced second ink of a hand-pulled print.
  add(lines(0.1, 0.004).translate(0.05, 0, 0.05), flat(CLAY_DEEP, { polygonOffset: true, polygonOffsetFactor: -1 }), 1);
  add(lines(0.1, 0.007), flat(PAPER, { polygonOffset: true, polygonOffsetFactor: -1.5 }), 1);

  // Steel in solid ink.
  add(steel('rest', 0.1), flat(INK));
  const nearSteel = flat(INK, { transparent: true });
  add(steel('near', 0.07), nearSteel, 20);
  const wire = wireTexture(0.3, 0.07, true);
  const farWire = flat(INK, { map: wire, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
  const nearWire = flat(INK, { map: wire, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  // Glass the way a poster draws it: a pale tint and two slashes per pane.
  const glass = (o: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...shared, o: { value: o }, uHit: { value: new THREE.Vector3() }, uAge: { value: 9 }, tint: { value: new THREE.Color('#bfe9e2') } },
    vertexShader: 'attribute vec2 pane; varying vec2 vP, vM; varying vec3 vW; void main() { vP = pane; vM = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float o, uAge, uCalm; uniform vec3 tint, uHit; varying vec2 vP, vM; varying vec3 vW;
      float band(float v, float a, float b) { float w = fwidth(v); return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }
      void main() {
        float s = vP.x * 1.1 + vP.y * 1.25;
        float slash = max(band(s, 1.05, 1.32), band(s, 1.42, 1.5)) * step(0.12, vP.y) * step(vP.y, 0.9) * step(0.08, vP.x) * step(vP.x, 0.92);
        // A hit draws a comic burst: three hard rings.
        float d = distance(vW, uHit);
        float ring = 0.0;
        for (int i = 0; i < 3; i++) { float r = uAge * 5.0 - float(i) * 0.32; ring = max(ring, step(0.0, r) * (1.0 - step(0.05, abs(d - r)))); }
        ring *= step(uAge, 0.34);
        float a = max(0.17, slash * 0.62) * o;
        gl_FragColor = vec4(mix(tint, vec3(1.0), slash), max(a, ring * 0.95));
        ${CALM_GLSL}
        #include <colorspace_fragment>
      }`,
  });
  const farGlass = glass(1);
  const nearGlass = glass(0.35);
  for (const wall of ['far', 'left', 'right', 'near'] as Wall[]) {
    const near = wall === 'near';
    const g = onWall(new THREE.Mesh(panes(glassRects(wall), 0.03), near ? nearGlass : farGlass), wall);
    const m = onWall(new THREE.Mesh(panes(meshRects(wall)), near ? nearWire : farWire), wall);
    g.renderOrder = near ? 19 : 5;
    m.renderOrder = near ? 21 : 6;
    scene.add(g, m);
  }

  add(netSheet(), flat(INK, { map: wireTexture(0.2, 0.12), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), 7);
  add(netTape(0.1, 0.04), flat(PAPER));
  add(netPosts(0.13), flat(INK));

  // Stand and crowd: rows of simple cut-outs.
  add(mergeGeometries([0, 1, 2, 3].map((r) => box(0, 0.12 + r * 0.25, -13.2 - r * 0.95, 19, 0.25 + r * 0.5, 0.95))), flat(INK));
  const banner = canvasTexture(2048, 128, (c) => {
    c.fillStyle = SUN;
    c.fillRect(0, 0, 2048, 128);
    c.fillStyle = INK;
    c.textBaseline = 'middle';
    c.font = '400 84px "Anton", Impact, sans-serif';
    for (let i = 0; i < 4; i++) c.fillText(i % 2 ? 'Club night' : 'Glass & Glory', 44 + i * 520, 68);
  });
  add(new THREE.PlaneGeometry(15, 0.92).translate(0, 0.46, -12.3), world(new THREE.MeshBasicMaterial({ map: banner })));
  const crowd = seats();
  const body = mergeGeometries([new THREE.CylinderGeometry(0.2, 0.3, 0.62, 10).translate(0, 0.32, 0), new THREE.SphereGeometry(0.2, 10, 6).scale(1.05, 0.6, 0.8).translate(0, 0.62, 0)]);
  const head = new THREE.SphereGeometry(0.17, 10, 8).translate(0, 0.94, 0);
  const bodies = new THREE.InstancedMesh(body, print({ dots: 0.8 }), crowd.length);
  const heads = new THREE.InstancedMesh(head, print({ dots: 0.8 }), crowd.length);
  const rims = [new THREE.InstancedMesh(body, outline(1.5), crowd.length), new THREE.InstancedMesh(head, outline(1.5), crowd.length)];
  const coats = [PAPER, SUN, CLAY, SEA, '#f29b6b', '#3f97a0'];
  const skins = ['#f2c39a', '#c98455', '#8d5433', '#f7d3b0'];
  const dummy = new THREE.Object3D();
  crowd.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.updateMatrix();
    for (const m of [bodies, heads, ...rims]) m.setMatrixAt(i, dummy.matrix);
    bodies.setColorAt(i, new THREE.Color(coats[(i * 5) % coats.length]));
    heads.setColorAt(i, new THREE.Color(skins[(i * 3) % skins.length]));
  });
  scene.add(bodies, heads, ...rims);

  // The night behind it: a huge moon, polder clouds, poplars, the village and its clubhouse.
  const sky = canvasTexture(2048, 1536, (c) => {
    c.fillStyle = NIGHT;
    c.fillRect(0, 0, 2048, 1536);
    c.fillStyle = '#1b4468';
    c.fillRect(0, 900, 2048, 636);
    c.fillStyle = PAPER;
    c.beginPath();
    c.arc(1130, 800, 330, 0, 7);
    c.fill();
    c.fillStyle = '#f3d9a8';
    for (const [x, y, r] of [[1010, 700, 62], [1230, 870, 92], [1180, 620, 34], [960, 890, 40]] as const) {
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
    const cloud = (x: number, y: number, w: number, h: number, ink: string): void => {
      c.fillStyle = ink;
      c.beginPath();
      c.roundRect(x, y, w, h, h / 2);
      c.fill();
    };
    cloud(560, 930, 760, 46, NIGHT); cloud(700, 976, 420, 40, NIGHT);
    cloud(1220, 700, 620, 40, NIGHT); cloud(1340, 664, 300, 38, NIGHT);
    cloud(240, 560, 420, 36, '#1b4468'); cloud(330, 594, 420, 36, '#1b4468');
    cloud(1500, 420, 380, 34, '#1b4468');
    c.fillStyle = PAPER;
    for (let i = 0; i < 60; i++) {
      const x = (i * 337) % 2048;
      const y = (i * 191) % 640;
      if (Math.hypot(x - 1130, y - 800) < 380) continue;
      c.beginPath();
      c.arc(x, y, i % 7 ? 3 : 6, 0, 7);
      c.fill();
    }
    c.fillStyle = '#0c2036';
    c.fillRect(0, 1210, 2048, 326);
    for (let i = 0; i < 30; i++) {
      const x = (i * 211) % 2048;
      if (x > 700 && x < 1500) continue;
      const h = 150 + ((i * 73) % 150);
      c.beginPath();
      c.ellipse(x, 1220 - h / 2, 24 + (i % 3) * 7, h * 0.62, 0, 0, 7);
      c.fill();
    }
    // Church and roofs.
    c.fillRect(770, 1010, 62, 220);
    c.beginPath(); c.moveTo(762, 1014); c.lineTo(801, 850); c.lineTo(840, 1014); c.fill();
    for (const [x, w, h] of [[850, 170, 120], [1030, 130, 90], [1350, 160, 110]] as const) {
      c.beginPath(); c.moveTo(x - 12, 1220 - h * 0.45); c.lineTo(x + w / 2, 1220 - h); c.lineTo(x + w + 12, 1220 - h * 0.45); c.lineTo(x + w, 1230); c.lineTo(x, 1230); c.fill();
    }
    c.fillStyle = SUN;
    for (const [x, y] of [[880, 1178], [920, 1178], [972, 1178], [1068, 1186], [1110, 1186], [1390, 1180], [1440, 1180]] as const) c.fillRect(x, y, 20, 26);
  });
  add(new THREE.PlaneGeometry(64, 48).translate(-3, 9.5, -34), world(new THREE.MeshBasicMaterial({ map: sky })));

  // Floodlights as flat shapes with one hard beam each.
  const beams: THREE.BufferGeometry[] = [];
  const masts: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-6.2, -7], [6.2, -7]] as const) {
    masts.push(box(x, 3.4, z, 0.16, 6.8, 0.16));
    lamps.push(box(x * 0.95, 6.9, z, 1.3, 0.62, 0.3));
    const s = new THREE.Shape([new THREE.Vector2(x * 0.95 - 0.5, 6.7), new THREE.Vector2(x * 0.95 + 0.5, 6.7), new THREE.Vector2(x < 0 ? 2.2 : 4.6, 0), new THREE.Vector2(x < 0 ? -4.6 : -2.2, 0)]);
    beams.push(new THREE.ShapeGeometry(s).translate(0, 0, z));
  }
  add(mergeGeometries(masts), flat(INK));
  add(mergeGeometries(lamps), flat(PAPER));
  const beam = flat(PAPER, { transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false });
  add(mergeGeometries(beams), beam, 4);

  const people = print({ vertexColors: true, dots: 0.62, still: true });
  const line = outline(1.7);
  const shade = shadowMaterial('#5c1f24', 0.62, 1);
  const flatM = flatten(new THREE.Vector3(-0.85, 1, 0.55), 0.012);
  const ball = new THREE.Group();
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 10), new THREE.MeshBasicMaterial({ color: SUN })), new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 10), outline(2)));
  const spot = add(new THREE.CircleGeometry(0.1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5c1f24', transparent: true, opacity: 0.75, depthWrite: false }), 4);

  return {
    ball,
    player(f) {
      const mesh = figureMesh(f, shade);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(flatM);
      mesh.renderOrder = 2;
      scene.add(mesh, figureMesh(f, people), figureMesh(f, line));
    },
    update(f: Frame) {
      const r = window.devicePixelRatio;
      screen.uRes.value.set(window.innerWidth, window.innerHeight);
      screen.uDot.value = 6 * Math.min(2, r);
      const hide = Math.max(f.calm, f.top);
      nearSteel.opacity = 0.85 - 0.65 * hide;
      nearWire.opacity = 0.22 * (1 - hide);
      nearGlass.uniforms.o!.value = 0.35 * (1 - hide);
      farGlass.uniforms.o!.value = 1 - 0.5 * hide;
      beam.opacity = 0.1 * (1 - hide);
      for (const m of [farGlass, nearGlass]) {
        (m.uniforms.uHit!.value as THREE.Vector3).set(f.glass.p.x, f.glass.p.y, f.glass.p.z);
        m.uniforms.uAge!.value = f.glass.age;
      }
      spot.visible = ball.visible && Math.abs(f.ball.z) < 10;
      spot.position.set(f.ball.x, 0.016, f.ball.z);
    },
    quality(level) {
      rims.forEach((r) => { r.visible = level > 0; });
    },
  };
}

const us = { shirt: PAPER, trim: INK, shorts: INK, socks: PAPER, racket: INK };
const them = { shirt: '#1f8088', trim: SUN, shorts: '#175660', socks: SUN, racket: INK };
const looks: [Look, Look, Look, Look] = [
  { ...us, name: 'You', height: 1.94, girth: 0.9, shoulders: 1, belly: 0, hair: 'crop', hairColor: '#2a1c1c', skin: '#eeb184', headband: SUN, shoes: SUN, racketFace: SUN, stoop: 0.04, stance: 1.15 },
  { ...us, name: 'Milan', height: 2.12, girth: 1.12, shoulders: 1.2, belly: 0.2, hair: 'crop', hairColor: '#8b4a1f', skin: '#f3c39b', beard: true, shoes: PAPER, racketFace: '#3f97a0', stoop: 0, stance: 1.05 },
  { ...them, name: 'Ruben', height: 1.84, girth: 1.36, shoulders: 1.12, belly: 1.1, hair: 'bald', hairColor: '#2a1c1c', skin: '#c98455', beard: true, shoes: PAPER, racketFace: '#f29b6b', stoop: 0.08, stance: 1.35 },
  { ...them, name: 'Sanne', height: 1.92, girth: 0.82, shoulders: 0.88, belly: 0, hair: 'ponytail', hairColor: '#ffd98a', skin: '#f7cda8', skirt: true, shoes: PAPER, racketFace: PAPER, stoop: 0.02, stance: 0.95 },
];

await Promise.race([document.fonts.load('400 84px "Anton"'), new Promise((r) => setTimeout(r, 1200))]);
start({
  id: 'screenprint', name: 'Screenprint', index: 2, prev: 'floodlight', next: 'scale-model',
  proportions: { leg: 1.1, torso: 0.96, head: 1.08, limb: 1.06, shoulder: 1.12, hand: 1.2, foot: 1.25, racket: 1.35, sides: 12, faceted: false },
  looks,
  overlay: { target: SUN, targetInk: INK, mine: PAPER, mineFill: PAPER, partner: INK, gap: '#7d1f1c', path: SUN, shadow: INK, line: 0.12, fill: 0.42, boost: 1 },
  trail: { color: SUN, width: 0.24, additive: false },
  flash: { color: PAPER, additive: false },
  post: null, toneMapped: false, background: NIGHT, ballScale: 2.3,
  build,
});
