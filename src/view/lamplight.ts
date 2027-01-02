/**
 * The shadows of the lamps. They are drawn on one small picture of the floor from above, in which every lamp has a colour of its own, and
 * the floor looks up in it how much light it gets. Whoever moves is drawn again for every frame, and the net and the cage once for every place. A shadow is
 * sharp at the feet and softer further away, because a lamp is not a point, and it is darkest when it comes from the nearest lamp.
 */
import * as THREE from 'three';
import { netPosts, netSheet, netTape, allSteel } from './court.ts';
import { B, type Figure } from './figure.ts';

type Spot = readonly [number, number, number];

/** The part of the floor on the picture, around the middle of the court: the court and the free floor beside it. In metres. */
const WIDE = 22;
const LONG = 26;
const SHARP = [704, 832] as const;
const SOFT = [176, 208] as const;

/** What the floor has to know. The first four numbers of everything are for four lamps or four players. */
const uniforms = {
  uSharp: { value: null as THREE.Texture | null },
  uSoft: { value: null as THREE.Texture | null },
  uStill: { value: null as THREE.Texture | null },
  uLampX: { value: new THREE.Vector4() },
  uLampY: { value: new THREE.Vector4() },
  uLampZ: { value: new THREE.Vector4() },
  uWhoX: { value: new THREE.Vector4() },
  uWhoZ: { value: new THREE.Vector4() },
  /** The colour of the floor where no lamp shines, and how much of that is left of its own. */
  uNight: { value: new THREE.Color() },
  uDark: { value: 0 },
  /** How high up somebody's shadow is as soft as it gets, in metres. */
  uCrisp: { value: 2 },
};

const LOOK_UP = /* glsl */ `
  uniform sampler2D uSharp, uSoft, uStill; uniform vec4 uLampX, uLampY, uLampZ, uWhoX, uWhoZ; uniform vec3 uNight; uniform float uDark, uCrisp; varying vec2 vFloor;
  float shadowAt(vec2 p) {
    vec2 at = p / vec2(${WIDE}.0, ${LONG}.0) + 0.5;
    if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return 0.0;
    // Most of the floor has no shadow, and is done here. The soft picture reaches a little further than the sharp one.
    vec4 soft = texture2D(uSoft, at), still = texture2D(uStill, at);
    if (dot(soft + still, vec4(1.0)) < 0.01) return 0.0;
    // Who is nearest, and how high above the floor the part of them is that keeps the light away from here.
    vec4 dx = p.x - uWhoX, dz = p.y - uWhoZ, far = dx * dx + dz * dz;
    vec4 near = step(far, vec4(min(min(far.x, far.y), min(far.z, far.w))));
    vec2 feet = vec2(dot(near, uWhoX), dot(near, uWhoZ)) / dot(near, vec4(1.0));
    vec4 ax = feet.x - uLampX, az = feet.y - uLampZ, away = sqrt(ax * ax + az * az + 1e-4);
    vec4 along = max(vec4(0.0), ((p.x - feet.x) * ax + (p.y - feet.y) * az) / away);
    vec4 high = uLampY * along / (away + along);
    vec4 shade = max(mix(texture2D(uSharp, at), soft, smoothstep(0.0, uCrisp, high)), still);
    // How much of the light here comes from each of the lamps: they are turned towards the court, so the ones further off count too.
    vec4 lx = p.x - uLampX, lz = p.y - uLampZ;
    vec4 light = step(0.1, uLampY) / (lx * lx + lz * lz + uLampY * uLampY + 1e-4);
    vec2 edge = smoothstep(vec2(0.0), vec2(0.06), at) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - at);
    return edge.x * edge.y * (1.0 - exp(-2.6 * dot(shade, light) / dot(light, vec4(1.0))));
  }
`;

/** Makes a floor that shadows fall on. */
export function shaded<T extends THREE.Material>(m: T): T {
  const [first, name] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `varying vec2 vFloor;\n${s.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\nvFloor = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = LOOK_UP + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uNight, uDark * shadowAt(vFloor));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `${name}shaded`;
  return m;
}

/** Flattens something on the floor, away from every lamp in turn. Where two are on top of each other it gets no darker. */
const flat = (much: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uLampX: uniforms.uLampX, uLampY: uniforms.uLampY, uLampZ: uniforms.uLampZ, much: { value: much } },
  side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    uniform vec4 uLampX, uLampY, uLampZ; varying vec4 vLamp;
    void main() {
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec3 p = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vec3 lamp = vec3(uLampX[gl_InstanceID], uLampY[gl_InstanceID], uLampZ[gl_InstanceID]);
      p.y = clamp(p.y, 0.0, lamp.y - 0.5);
      vec2 floor_ = p.xz + (p.xz - lamp.xz) * p.y / (lamp.y - p.y);
      vLamp = vec4(equal(ivec4(gl_InstanceID), ivec4(0, 1, 2, 3)));
      gl_Position = vec4(floor_ / vec2(${WIDE / 2}.0, ${LONG / 2}.0), 0.0, 1.0);
    }`,
  fragmentShader: 'uniform float much; varying vec4 vLamp; void main() { gl_FragColor = vLamp * much; }',
});

/** The same shape for every lamp. */
function forLamps(g: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const out = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'skinIndex', 'skinWeight']) if (g.hasAttribute(name)) out.setAttribute(name, g.getAttribute(name));
  out.setIndex(g.getIndex());
  return out;
}

export interface Lamplight {
  /** Somebody who has a shadow as long as `group` can be seen. The result takes it away. */
  add(f: Figure, group: THREE.Object3D): () => void;
  /** Where the lamps are, four at most, and the colour of the floor without them. The sun is one lamp, very far away. */
  set(from: readonly Spot[], night: THREE.ColorRepresentation): void;
  /** Whether there are posts between the panes of glass. Comes before `set`, which draws what stands still. */
  framed(yes: boolean): void;
  /** How dark it is without them, from 0 to 1. */
  dark(much: number): void;
  /** Has to be done before every picture of the court. */
  draw(): void;
}

export function buildLamplight(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Lamplight {
  const target = ([w, h]: readonly [number, number], samples = 0): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples });
  const sharp = target(SHARP, 4);
  const half = target(SOFT);
  const soft = target(SOFT);
  const still = target(SHARP, 4);
  uniforms.uSharp.value = sharp.texture;
  uniforms.uSoft.value = soft.texture;
  uniforms.uStill.value = still.texture;

  const camera = new THREE.Camera();
  const moving = new THREE.Scene();
  const fixed = new THREE.Scene();
  const solid = flat(1);
  const body = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(forLamps(g), m);
    mesh.frustumCulled = false;
    return mesh;
  };
  // Thin bars high up lose most of their shadow on the way down.
  const thin = flat(0.45);
  const frames = [false, true].map((framed) => body(allSteel(framed), thin));
  fixed.add(...[netTape(), netPosts()].map((g) => body(g, solid)), ...frames, body(netSheet(), flat(0.3)));

  // Softens in two steps, one along each side, on a picture with few points.
  const blur = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: null as THREE.Texture | null }, way: { value: new THREE.Vector2() }, side: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform vec2 way, side; varying vec2 vUv;
      vec4 at(float k) { return texture2D(map, vUv + way * k + side) + texture2D(map, vUv + way * k - side); }
      void main() { gl_FragColor = 0.15 * at(0.0) + 0.115 * (at(-1.0) + at(1.0)) + 0.06 * (at(-2.0) + at(2.0)); }`,
  }));
  blur.frustumCulled = false;
  const page = new THREE.Scene();
  page.add(blur);

  const everybody = new Set<{ f: Figure; mesh: THREE.SkinnedMesh; group: THREE.Object3D }>();
  let count = 0;

  // It is dark right under the feet and the body, whatever the lamps do.
  const PLACES = 12;
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uNight: uniforms.uNight }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'attribute float dark; varying vec2 vUv; varying float vDark; void main() { vUv = uv * 2.0 - 1.0; vDark = dark; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uNight; varying vec2 vUv; varying float vDark; void main() { float k = max(0.0, 1.0 - dot(vUv, vUv)); gl_FragColor = vec4(uNight, vDark * k * k); }',
  }), PLACES);
  const dark = new THREE.InstancedBufferAttribute(new Float32Array(PLACES), 1);
  spots.geometry.setAttribute('dark', dark);
  spots.renderOrder = 1;
  spots.frustumCulled = false;
  scene.add(spots);
  const place = new THREE.Matrix4();
  const [toe, heel] = [new THREE.Vector3(), new THREE.Vector3()];
  const under = (i: number, x: number, z: number, turn: number, wide: number, long: number, much: number): void => {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    spots.setMatrixAt(i, place.set(c * wide, 0, s * long, x, 0, 1, 0, 0.014, -s * wide, 0, c * long, z, 0, 0, 0, 1));
    dark.setX(i, much);
  };

  const old = new THREE.Color();
  /** Draws on one of the pictures, which is empty to start with. */
  const on = (to: THREE.WebGLRenderTarget, what: THREE.Scene): void => {
    renderer.setRenderTarget(to);
    renderer.clear(true, false, false);
    renderer.render(what, camera);
  };
  const soften = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void => {
    const u = blur.material.uniforms;
    for (const [src, dst, x, y] of [[from, half, 1, 0], [half, to, 0, 1]] as const) {
      u.map!.value = src.texture;
      u.way!.value.set(x / half.width, y / half.height);
      u.side!.value.set(y / src.width, x / src.height);
      on(dst, page);
    }
  };
  /** The pictures are empty where no shadow is, also in the last colour. */
  const cleared = (job: () => void): void => {
    const [before, alpha] = [renderer.getRenderTarget(), renderer.getClearAlpha()];
    renderer.getClearColor(old);
    renderer.setClearColor(0x000000, 0);
    job();
    renderer.setClearColor(old, alpha);
    renderer.setRenderTarget(before);
  };

  return {
    add(f, group) {
      const geometry = forLamps(f.few);
      geometry.instanceCount = count;
      const mesh = new THREE.SkinnedMesh(geometry, solid);
      mesh.frustumCulled = false;
      mesh.bindMode = THREE.DetachedBindMode;
      mesh.bind(f.skeleton, new THREE.Matrix4());
      moving.add(mesh);
      const one = { f, mesh, group };
      everybody.add(one);
      return () => {
        moving.remove(mesh);
        geometry.dispose();
        everybody.delete(one);
      };
    },
    set(from, night) {
      uniforms.uNight.value.set(night);
      count = from.length;
      uniforms.uCrisp.value = from[0]![1] > 100 ? 20 : 3.2;
      for (let i = 0; i < 4; i++) {
        const [x, y, z] = from[i] ?? [0, 0, 0];
        uniforms.uLampX.value.setComponent(i, x);
        uniforms.uLampY.value.setComponent(i, y);
        uniforms.uLampZ.value.setComponent(i, z);
      }
      for (const { mesh } of everybody) (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
      for (const m of fixed.children) ((m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = count;
      cleared(() => on(still, fixed));
    },
    framed(yes) {
      frames.forEach((m, i) => { m.visible = yes === (i === 1); });
    },
    dark(much) {
      uniforms.uDark.value = much;
    },
    draw() {
      let i = 0;
      for (const { f, mesh, group } of everybody) {
        mesh.visible = group.visible;
        if (i >= 4 || !group.visible) continue;
        const e = f.bones[B.pelvis]!.matrixWorld.elements;
        uniforms.uWhoX.value.setComponent(i, e[12]!);
        uniforms.uWhoZ.value.setComponent(i, e[14]!);
        under(3 * i, e[12]!, e[14]!, 0, 1.2, 1.2, 0.4);
        [[B.footL, B.toeL], [B.footR, B.toeR]].forEach(([a, b], n) => {
          heel.setFromMatrixPosition(f.bones[a!]!.matrixWorld);
          toe.setFromMatrixPosition(f.bones[b!]!.matrixWorld);
          const off = Math.max(0, Math.min(heel.y - f.dims.ankle, toe.y - 0.04));
          under(3 * i + 1 + n, (heel.x + toe.x) / 2, (heel.z + toe.z) / 2, Math.atan2(toe.x - heel.x, toe.z - heel.z), 0.3 + off, 0.48 + off, 0.8 * Math.exp(-7 * off));
        });
        i++;
      }
      for (let n = i; n < 4; n++) {
        uniforms.uWhoX.value.setComponent(n, 999);
        uniforms.uWhoZ.value.setComponent(n, 999);
        for (let q = 0; q < 3; q++) under(3 * n + q, 0, 0, 0, 0, 0, 0);
      }
      spots.instanceMatrix.needsUpdate = true;
      dark.needsUpdate = true;
      cleared(() => {
        on(sharp, moving);
        soften(sharp, soft);
      });
    },
  };
}
