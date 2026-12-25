/** The decision layers on the court: spread ellipse, both reach zones, the gap, the planned path. */
import * as THREE from 'three';
import { ballOn, BALL_R, SHOTS, type Choice, type Flight, type P2 } from './rally.ts';
import { Ribbon } from './fx.ts';

export interface OverlayTheme {
  target: string; targetInk: string; mine: string; mineFill: string; partner: string; gap: string; path: string; shadow: string;
  /** Outline thickness of the zones and the ellipse, in metres. */
  line: number; fill: number;
  /** Makes up for film-like grading, which dulls pure colours. */
  boost: number;
}

/** Reach radii shown on these pages: I am quick, Milan is not. */
export const REACH = { me: { x: 2.35, z: 2.75 }, partner: { x: 1.75, z: 2.1 } };

/** Half axes of the ellipse that holds about nine out of ten shots. */
export function spreadFor(c: Choice, from: P2): P2 {
  const s = SHOTS[c.shot].spread;
  const far = Math.hypot(c.target.x - from.x, c.target.z - from.z) / 11.5;
  const angle = Math.abs(c.target.x - from.x) / 9;
  return { x: s.x * (0.6 + 0.4 * far + 0.35 * angle), z: s.z * (0.55 + 0.45 * far) };
}

const phi = (x: number): number => 1 / (1 + Math.exp(-1.7 * x));
/** Share of the spread that lands inside the court. */
export function chanceIn(target: P2, spread: P2): number {
  const sx = spread.x / 2.1;
  const sz = spread.z / 2.1;
  const inX = phi((5 - target.x) / sx) - phi((-5 - target.x) / sx);
  const inZ = phi((-0.4 - target.z) / sz) - phi((-10 - target.z) / sz);
  return 0.97 * inX * inZ;
}

const FLOOR_VERT = /* glsl */ `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export class Overlay {
  readonly group = new THREE.Group();
  private readonly target: THREE.ShaderMaterial;
  private readonly zones: THREE.ShaderMaterial;
  private readonly path: Ribbon;
  private readonly after: Ribbon;
  private readonly drop: Ribbon;
  private readonly come: Ribbon;

  constructor(th: OverlayTheme) {
    const floor = (z0: number, z1: number, y: number, m: THREE.ShaderMaterial, order: number): void => {
      const g = new THREE.PlaneGeometry(10, z1 - z0).rotateX(-Math.PI / 2).translate(0, y, (z0 + z1) / 2);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = order;
      this.group.add(mesh);
    };
    const color = (c: string): THREE.IUniform => ({ value: new THREE.Color(c).multiplyScalar(th.boost) });
    const base = { transparent: true, depthWrite: false, vertexShader: FLOOR_VERT, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;
    this.target = new THREE.ShaderMaterial({
      ...base,
      uniforms: { c: { value: new THREE.Vector2() }, r: { value: new THREE.Vector2(1, 1) }, show: { value: 0 }, line: { value: th.line }, col: color(th.target), ink: color(th.targetInk), fill: { value: th.fill } },
      fragmentShader: /* glsl */ `
        uniform vec2 c, r; uniform float show, line, fill; uniform vec3 col, ink; varying vec2 vP;
        void main() {
          vec2 d = vP - c;
          float k = length(d / r);
          float g = length(d / (r * r)) / max(k, 1e-3);
          float dist = (k - 1.0) / max(g, 1e-3);
          float w = fwidth(dist) + 1e-4;
          float body = 1.0 - smoothstep(-w, w, dist);
          float ring = 1.0 - smoothstep(line * 0.5 - w, line * 0.5 + w, abs(dist));
          float halo = 1.0 - smoothstep(line * 1.2 - w, line * 1.2 + w, abs(dist));
          float dk = (k - 0.5) / max(g, 1e-3);
          float inner = (1.0 - smoothstep(line * 0.25 - w, line * 0.25 + w, abs(dk))) * 0.55;
          float cross = max(step(abs(d.x), line * 0.4) * step(abs(d.y), 0.26), step(abs(d.y), line * 0.4) * step(abs(d.x), 0.26));
          float dense = body * fill * (1.25 - 0.75 * k);
          float a = max(max(dense, ring), max(inner, cross));
          vec3 rgb = mix(ink, col, max(max(ring, inner), max(cross, step(halo, ring) * body)));
          a = max(a, halo * 0.75);
          rgb = halo > ring && ring < 0.5 ? mix(ink, col, ring) : rgb;
          gl_FragColor = vec4(rgb, a * show);
          #include <colorspace_fragment>
        }`,
    });
    floor(-10, -0.05, 0.022, this.target, 3);
    this.zones = new THREE.ShaderMaterial({
      ...base,
      uniforms: {
        me: { value: new THREE.Vector4(0, 5, REACH.me.x, REACH.me.z) }, pa: { value: new THREE.Vector4(2, 3, REACH.partner.x, REACH.partner.z) },
        show: { value: 0 }, line: { value: th.line }, fill: { value: th.fill }, mine: color(th.mine), mineFill: { value: new THREE.Color(th.mineFill) }, partner: color(th.partner), gap: color(th.gap),
      },
      fragmentShader: /* glsl */ `
        uniform vec4 me, pa; uniform float show, line, fill; uniform vec3 mine, mineFill, partner, gap; varying vec2 vP;
        vec2 zone(vec4 z) {
          vec2 d = vP - z.xy;
          float k = length(d / z.zw);
          float g = length(d / (z.zw * z.zw)) / max(k, 1e-3);
          return vec2(k, (k - 1.0) / max(g, 1e-3));
        }
        float stripes(float v, float gapw, float on) { float f = abs(fract(v / gapw) - 0.5) * 2.0; float w = fwidth(v / gapw) * 2.0; return 1.0 - smoothstep(on - w, on + w, f); }
        void over(inout vec4 o, vec3 c, float a) { float t = a + o.a * (1.0 - a); o = vec4(t > 0.0 ? (c * a + o.rgb * o.a * (1.0 - a)) / t : c, t); }
        void main() {
          vec2 a = zone(me);
          vec2 b = zone(pa);
          float w = fwidth(a.y) + 1e-4;
          float inA = 1.0 - smoothstep(-w, w, a.y);
          float inB = 1.0 - smoothstep(-w, w, b.y);
          float ringA = 1.0 - smoothstep(line * 0.5 - w, line * 0.5 + w, abs(a.y));
          float ringB = (1.0 - smoothstep(line * 0.5 - w, line * 0.5 + w, abs(b.y))) * (1.0 - inA * 0.6);
          // My zone is a plain tint, my partner's is hatched: readable without colour.
          float hatchB = inB * stripes(vP.x + vP.y, 0.42, 0.26);
          // The gap: between us, out of reach for both.
          float between = smoothstep(min(me.x, pa.x), min(me.x, pa.x) + 0.3, vP.x) * (1.0 - smoothstep(max(me.x, pa.x) - 0.3, max(me.x, pa.x), vP.x));
          float open = (1.0 - inA) * (1.0 - inB) * between * (1.0 - smoothstep(max(me.y, pa.y) + 2.5, max(me.y, pa.y) + 2.6, vP.y));
          float hole = open * stripes(vP.x - vP.y, 0.3, 0.42);
          // Layer the marks over each other, softest first.
          vec4 o = vec4(gap, hole * 0.7);
          over(o, mineFill, inA * fill * 0.62);
          over(o, partner, max(inB * fill * 0.35, hatchB * 0.55));
          over(o, mine, ringA);
          over(o, partner, ringB);
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    });
    floor(0.05, 10, 0.02, this.zones, 2);
    const path = new THREE.Color(th.path).multiplyScalar(th.boost);
    this.path = new Ribbon(48, path, { casing: th.shadow });
    this.after = new Ribbon(48, path, { dash: 0.5, opacity: 0.9 });
    this.drop = new Ribbon(48, th.shadow, { opacity: 0.55, dash: 0.5 });
    this.come = new Ribbon(32, path, { fade: true, opacity: 0.55 });
    for (const [r, o] of [[this.drop, 4], [this.come, 8], [this.after, 9], [this.path, 9]] as const) {
      r.mesh.renderOrder = o;
      this.group.add(r.mesh);
    }
  }

  update(show: number, c: Choice, from: P2, partner: P2, incoming: Flight, mine: Flight, freezeAt: number, eye: THREE.Vector3, pulse: number): void {
    this.group.visible = show > 0.01;
    if (!this.group.visible) return;
    const s = spreadFor(c, from);
    (this.target.uniforms.c!.value as THREE.Vector2).set(c.target.x, c.target.z);
    (this.target.uniforms.r!.value as THREE.Vector2).set(s.x * (0.6 + 0.4 * show), s.z * (0.6 + 0.4 * show));
    this.target.uniforms.show!.value = show * (0.92 + 0.08 * pulse);
    (this.zones.uniforms.me!.value as THREE.Vector4).set(c.recover.x, c.recover.z, REACH.me.x * (0.7 + 0.3 * show), REACH.me.z * (0.7 + 0.3 * show));
    (this.zones.uniforms.pa!.value as THREE.Vector4).set(partner.x, partner.z, REACH.partner.x, REACH.partner.z);
    this.zones.uniforms.show!.value = show;
    const line = (f: Flight, t0: number, t1: number, n: number, flat = false): THREE.Vector3[] =>
      Array.from({ length: n }, (_, i) => {
        const p = ballOn(f, t0 + ((t1 - t0) * i) / (n - 1));
        return new THREE.Vector3(p.x, flat ? 0.03 : Math.max(p.y, BALL_R + 0.02), p.z);
      });
    const landed = mine.bounces[0]!.t;
    // The path draws itself from the racket to the target.
    const reachT = mine.t0 + (landed - mine.t0) * Math.min(1, show * 1.15);
    this.path.set(line(mine, mine.t0, reachT, 48), eye, 0.19);
    this.drop.set(line(mine, mine.t0, reachT, 48, true), eye, 0.07);
    this.after.set(line(mine, landed, landed + (mine.t1 - landed) * 0.92, 48), eye, 0.1);
    this.come.set(line(incoming, Math.max(incoming.t0, freezeAt - 1.1), freezeAt, 32), eye, 0.09);
    for (const r of [this.path, this.drop, this.come]) r.mesh.material.uniforms.opacity!.value = show * (r === this.path ? 1 : 0.6);
    this.after.mesh.material.uniforms.opacity!.value = Math.max(0, show - 0.5) * 1.8;
  }
}
