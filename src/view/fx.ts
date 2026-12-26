/** Uniforms every world material shares, and small effects: calm (frozen time), crowd bounce, flat shadows. */
import * as THREE from 'three';

export const shared = {
  uTime: { value: 0 },
  /** 0 = live, 1 = time is frozen: colours calm down so the decision layers stand out. */
  uCalm: { value: 0 },
  uCheer: { value: 0 },
  /** The colour of frozen time. */
  uChill: { value: new THREE.Color(0.55, 0.85, 1.15) },
};

export const CALM_GLSL = /* glsl */ `
  float calmGrey = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, calmGrey * uChill, 0.62 * uCalm) * (1.0 - 0.28 * uCalm);
`;

/** Adds the shared effects to a built-in material. `still` keeps full colour when time freezes: for the players. */
export function world<T extends THREE.Material>(m: T, o: { crowd?: number; still?: boolean } = {}): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.fragmentShader = `uniform float uCalm;\nuniform vec3 uChill;\n${s.fragmentShader}`
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${o.still ? '' : CALM_GLSL}`);
    if (o.crowd) {
      s.vertexShader = `uniform float uTime;\nuniform float uCheer;\n${s.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float seat = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.9;
          transformed.y += ${o.crowd.toFixed(3)} * (uCheer * abs(sin(uTime * 7.0 + seat)) + 0.06 * sin(uTime * 1.3 + seat));
          transformed.x += 0.05 * sin(uTime * 0.9 + seat) * (transformed.y + 0.2);
        #endif`,
      );
    }
  };
  m.customProgramCacheKey = () => `world${o.crowd ?? 0}${o.still ? 's' : ''}`;
  return m;
}

/** Matrix that flattens the world onto y = h along a light direction (pointing to the light). */
export function flatten(l: THREE.Vector3, h: number): THREE.Matrix4 {
  const kx = l.x / l.y;
  const kz = l.z / l.y;
  return new THREE.Matrix4().set(1, -kx, 0, kx * h, 0, 0, 0, h, 0, -kz, 1, kz * h, 0, 0, 0, 1);
}

/** Shadow material that never darkens the same spot twice. */
export function shadowMaterial(color: THREE.ColorRepresentation, opacity: number, ref: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    stencilWrite: true, stencilRef: ref, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
}

/** A strip that faces the camera and follows a list of points: ball trail and planned path. */
export class Ribbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos: THREE.BufferAttribute;
  private readonly info: THREE.BufferAttribute;
  private readonly n: number;
  private readonly color: THREE.Color;

  constructor(n: number, color: THREE.ColorRepresentation, o: { dash?: number; fade?: boolean; opacity?: number; additive?: boolean; depthTest?: boolean; casing?: THREE.ColorRepresentation } = {}) {
    this.n = n;
    this.color = new THREE.Color(color);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
    this.info = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('info', this.info);
    const idx: number[] = [];
    for (let i = 0; i + 1 < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: o.depthTest ?? false, side: THREE.DoubleSide,
      blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: o.opacity ?? 1 }, dash: { value: o.dash ?? 0 }, fade: { value: o.fade ? 1 : 0 }, cased: { value: o.casing === undefined ? 0 : 1 }, casing: { value: new THREE.Color(o.casing ?? '#000') } },
      vertexShader: /* glsl */ `
        attribute vec3 info; varying vec3 vInfo;
        void main() { vInfo = info; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color, casing; uniform float opacity, dash, fade, cased; varying vec3 vInfo;
        void main() {
          float a = opacity * mix(1.0, vInfo.y * vInfo.y, fade);
          float w = fwidth(vInfo.z);
          a *= 1.0 - smoothstep(1.0 - 2.0 * w, 1.0, abs(vInfo.z));
          if (dash > 0.0) {
            float d = abs(fract(vInfo.x / dash) - 0.5) * 2.0;
            float dw = fwidth(vInfo.x / dash) * 2.0;
            a *= 1.0 - smoothstep(0.55 - dw, 0.55 + dw, d);
          }
          float rim = cased * smoothstep(0.55 - w, 0.55 + w, abs(vInfo.z));
          gl_FragColor = vec4(mix(color, casing, rim), a * (1.0 - 0.45 * rim));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }

  /** Lies over what is behind it, instead of adding light to it: on a light floor that would hardly show. */
  solid(on: boolean): void {
    this.mesh.material.blending = on ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.mesh.material.uniforms.color!.value.copy(this.color).multiplyScalar(on ? 1.9 : 1);
  }

  set(points: THREE.Vector3[], eye: THREE.Vector3, width: number, taper = false): void {
    const { n } = this;
    const dir = new THREE.Vector3();
    const side = new THREE.Vector3();
    let len = 0;
    for (let i = 0; i < n; i++) {
      const p = points[Math.min(i, points.length - 1)]!;
      const a = points[Math.max(0, Math.min(i, points.length - 1) - 1)]!;
      const b = points[Math.min(points.length - 1, i + 1)]!;
      if (i > 0) len += p.distanceTo(a);
      dir.subVectors(b, a);
      side.subVectors(eye, p).cross(dir);
      const s = i / (n - 1);
      if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
      // Close to the eye a line would turn into a wall.
      side.normalize().multiplyScalar((width / 2) * (taper ? s : 1) * Math.min(1, eye.distanceTo(p) / 9));
      this.pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
      this.pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      this.info.setXYZ(i * 2, len, s, 1);
      this.info.setXYZ(i * 2 + 1, len, s, -1);
    }
    this.pos.needsUpdate = true;
    this.info.needsUpdate = true;
  }
}

/** Soft round sprite. */
export function glowTexture(stops: [number, string][]): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  const c = el.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
