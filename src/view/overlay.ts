/** The decision layers on the court: spread, open floor, both reach zones, the gap, the ball path. */
import * as THREE from 'three';
import { GRID_X, GRID_Y, type Cut, type Field } from '../match/read.ts';
import { ballOn, type Path } from '../match/film.ts';
import { Ribbon } from './fx.ts';

export interface Layers {
  /** One standard deviation of the landing point, in court coordinates. Null when I only move. */
  ellipse: { x: number; y: number; long: number; short: number; angle: number } | null;
  /** Where the ball has to land: the far half, or a service box. */
  box: { x0: number; x1: number; y0: number; y1: number };
  mine: Field;
  partner: Field;
  foes: readonly [Field, Field] | null;
  /** Where I will be when they hit, where I am heading, and where I am now. */
  me: { x: number; y: number };
  goal: { x: number; y: number };
  mate: { x: number; y: number };
  path: Path | null;
  /** Seconds from the hit to the first bounce. */
  landed: number;
  incoming: Path | null;
  /** Part of the incoming flight that is still to come, in seconds after their hit. */
  come: [number, number];
  cut: Cut | null;
  /** A second choice to compare with: its path, and where I went afterwards. */
  other?: { path: Path; landed: number; spot: { x: number; y: number } } | null;
}

/** How many standard deviations the drawn ellipse holds: nine balls out of ten. */
const NINE_OF_TEN = 2.15;
const LINE = 0.09;
const FILL = 0.34;
/** Makes up for the film-like grading, which dulls pure colours. */
const BOOST = 1.7;
const COLORS = { target: '#ffe14d', ink: '#06102a', mine: '#ff6a3d', mineFill: '#cfe4ff', white: '#f3f6fb', dark: '#02081f', out: '#ff4a2a' };

const FLOOR = /* glsl */ `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const COMMON = /* glsl */ `
  uniform sampler2D zones; uniform float show, line, fill; varying vec2 vP;
  const vec2 CELL = vec2(${(1 / GRID_X).toFixed(5)}, ${(1 / GRID_Y).toFixed(5)});
  // Soft look-up: four taps around the cell round off the corners of the grid.
  vec2 at(vec2 uv) {
    vec2 h = CELL * 0.5;
    return (texture2D(zones, uv + vec2(h.x, h.y)).rg + texture2D(zones, uv + vec2(-h.x, h.y)).rg + texture2D(zones, uv + vec2(h.x, -h.y)).rg + texture2D(zones, uv - h).rg) * 0.25;
  }
  // Distance to the edge of a zone in metres, positive inside.
  vec4 zone(vec2 uv) {
    vec2 v = at(uv);
    vec2 dx = (at(uv + vec2(CELL.x, 0.0)) - at(uv - vec2(CELL.x, 0.0))) / (2.0 * CELL.x * 10.0);
    vec2 dy = (at(uv + vec2(0.0, CELL.y)) - at(uv - vec2(0.0, CELL.y))) / (2.0 * CELL.y * 10.0);
    return vec4(v / max(sqrt(dx * dx + dy * dy), vec2(0.04)), v);
  }
  float stripes(float v, float gapw, float on) { float f = abs(fract(v / gapw) - 0.5) * 2.0; float w = fwidth(v / gapw) * 2.0; return 1.0 - smoothstep(on - w, on + w, f); }
  void over(inout vec4 o, vec3 c, float a) { float t = a + o.a * (1.0 - a); o = vec4(t > 0.0 ? (c * a + o.rgb * o.a * (1.0 - a)) / t : c, t); }
`;

const color = (c: string, boost = BOOST): THREE.IUniform<THREE.Color> => ({ value: new THREE.Color(c).multiplyScalar(boost) });

class Zones {
  readonly texture: THREE.DataTexture;
  private readonly data = new Uint16Array(GRID_X * GRID_Y * 2);
  constructor() {
    this.texture = new THREE.DataTexture(this.data, GRID_X, GRID_Y, THREE.RGFormat, THREE.HalfFloatType);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
  }
  set(a: Field, b: Field): void {
    for (let i = 0; i < a.length; i++) {
      this.data[i * 2] = THREE.DataUtils.toHalfFloat(a[i]!);
      this.data[i * 2 + 1] = THREE.DataUtils.toHalfFloat(b[i]!);
    }
    this.texture.needsUpdate = true;
  }
}

const v2 = (m: THREE.ShaderMaterial, k: string): THREE.Vector2 => m.uniforms[k]!.value as THREE.Vector2;

export class Overlay {
  readonly group = new THREE.Group();
  private readonly far: THREE.ShaderMaterial;
  private readonly near: THREE.ShaderMaterial;
  private readonly farZones = new Zones();
  private readonly nearZones = new Zones();
  private readonly path = new Ribbon(48, new THREE.Color(COLORS.target).multiplyScalar(BOOST), { casing: COLORS.dark });
  private readonly after = new Ribbon(48, new THREE.Color(COLORS.target).multiplyScalar(BOOST), { dash: 0.5, opacity: 0.9 });
  private readonly drop = new Ribbon(48, COLORS.dark, { opacity: 0.55, dash: 0.5 });
  private readonly come = new Ribbon(32, new THREE.Color(COLORS.target).multiplyScalar(BOOST), { fade: true, opacity: 0.55 });
  private readonly rival = new Ribbon(48, new THREE.Color(COLORS.white).multiplyScalar(1.3), { casing: COLORS.dark, dash: 0.45 });
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private readonly cut: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly targetMesh: THREE.Mesh;
  private layers: Layers | null = null;

  constructor() {
    const base = { transparent: true, depthWrite: false, vertexShader: FLOOR, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;
    const common = (z: Zones): Record<string, THREE.IUniform> => ({ zones: { value: z.texture }, show: { value: 0 }, line: { value: LINE }, fill: { value: FILL } });
    const floor = (w: number, z0: number, z1: number, y: number, m: THREE.ShaderMaterial, order: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, z1 - z0).rotateX(-Math.PI / 2).translate(0, y, (z0 + z1) / 2), m);
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    this.far = new THREE.ShaderMaterial({
      ...base,
      uniforms: {
        ...common(this.farZones), c: { value: new THREE.Vector2() }, r: { value: new THREE.Vector2(1, 1) }, spin: { value: 0 }, foes: { value: 0 },
        box: { value: new THREE.Vector4(-5, -10, 5, 0) }, serve: { value: 0 },
        col: color(COLORS.target), ink: color(COLORS.ink), white: color(COLORS.white, 1.2), dark: color(COLORS.dark, 1), bad: color(COLORS.out, 1.3),
      },
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec2 c, r; uniform vec4 box; uniform float spin, foes, serve; uniform vec3 col, ink, white, dark, bad;
        void main() {
          vec4 o = vec4(0.0);
          float onCourt = step(abs(vP.x), 5.0) * step(-10.0, vP.y);
          if (foes > 0.0) {
            // Bright floor is open. What they reach is shaded and hatched, one direction per player.
            vec4 z = zone(vec2(vP.x / 10.0 + 0.5, -vP.y / 10.0));
            float w = length(fwidth(vP)) * 0.75;
            float a = smoothstep(-w, w, z.x);
            float b = smoothstep(-w, w, z.y);
            float edge = max(1.0 - smoothstep(0.03 - w, 0.03 + w, abs(z.x)) , 1.0 - smoothstep(0.03 - w, 0.03 + w, abs(z.y)));
            over(o, dark, max(a, b) * 0.3 * onCourt * foes);
            over(o, white, max(a * stripes(vP.x + vP.y, 0.5, 0.1), b * stripes(vP.x - vP.y, 0.5, 0.1)) * 0.3 * onCourt * foes);
            over(o, white, edge * 0.62 * onCourt * foes);
          }
          if (serve > 0.0) {
            vec2 lo = vP - box.xy; vec2 hi = box.zw - vP;
            float d = min(min(lo.x, lo.y), min(hi.x, hi.y));
            float w = fwidth(d) + 1e-4;
            over(o, col, smoothstep(-w, w, d) * (1.0 - smoothstep(0.08, 0.08 + w, d)) * 0.9);
          }
          vec2 d = vP - c;
          d = vec2(d.x * cos(spin) + d.y * sin(spin), d.y * cos(spin) - d.x * sin(spin));
          float k = length(d / r);
          float g = length(d / (r * r)) / max(k, 1e-3);
          float dist = (k - 1.0) / max(g, 1e-3);
          float w = fwidth(dist) + 1e-4;
          float body = 1.0 - smoothstep(-w, w, dist);
          float ring = 1.0 - smoothstep(line * 0.5 - w, line * 0.5 + w, abs(dist));
          float halo = 1.0 - smoothstep(line * 1.3 - w, line * 1.3 + w, abs(dist));
          float dk = (k - 0.465) / max(g, 1e-3);
          float inner = (1.0 - smoothstep(line * 0.25 - w, line * 0.25 + w, abs(dk))) * 0.6;
          vec2 q = abs(vP - c);
          float cross = max(step(q.x, line * 0.4) * step(q.y, 0.24), step(q.y, line * 0.4) * step(q.x, 0.24));
          // The part of the spread that is out: red stripes, so it also reads without colour.
          float good = step(box.x, vP.x) * step(vP.x, box.z) * step(box.y, vP.y) * step(vP.y, box.w);
          over(o, ink, halo * 0.75);
          over(o, col, body * fill * (0.75 - 0.4 * k) * good);
          over(o, bad, body * (1.0 - good) * (0.35 + 0.6 * stripes(vP.x + vP.y, 0.28, 0.5)));
          over(o, mix(bad, col, good), max(ring, inner));
          over(o, col, cross);
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    });
    this.targetMesh = floor(12.4, -11.6, -0.03, 0.022, this.far, 3);
    this.near = new THREE.ShaderMaterial({
      ...base,
      uniforms: {
        ...common(this.nearZones), me: { value: new THREE.Vector2() }, goal: { value: new THREE.Vector2() }, pa: { value: new THREE.Vector2() },
        mine: color(COLORS.mine), mineFill: color(COLORS.mineFill, 1), partner: color(COLORS.white), gap: color(COLORS.dark),
      },
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec2 me, goal, pa; uniform vec3 mine, mineFill, partner, gap;
        float ringAt(vec2 c, float r, float t) { float d = abs(length(vP - c) - r); float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(t - w, t + w, d); }
        void main() {
          vec4 z = zone(vec2(vP.x / 10.0 + 0.5, vP.y / 10.0));
          float w = length(fwidth(vP)) * 0.75;
          float inA = smoothstep(-w, w, z.x);
          float inB = smoothstep(-w, w, z.y);
          float ringA = 1.0 - smoothstep(line * 0.5 - w, line * 0.5 + w, abs(z.x));
          float ringB = (1.0 - smoothstep(line * 0.4 - w, line * 0.4 + w, abs(z.y))) * (1.0 - inA * 0.55);
          // My zone is a plain tint, my partner's is hatched: readable without colour.
          float hatchB = inB * stripes(vP.x + vP.y, 0.42, 0.24);
          // The gap: between us, out of reach for both.
          float lo = min(me.x, pa.x); float hi = max(me.x, pa.x);
          float between = smoothstep(lo, lo + 0.3, vP.x) * (1.0 - smoothstep(hi - 0.3, hi, vP.x));
          float deep = max(me.y, pa.y) + 2.5;
          float hole = (1.0 - inA) * (1.0 - inB) * between * (1.0 - smoothstep(deep, deep + 0.1, vP.y)) * stripes(vP.x - vP.y, 0.3, 0.42);
          vec4 o = vec4(gap, hole * 0.75);
          over(o, mineFill, inA * fill * 0.5);
          over(o, partner, max(inB * fill * 0.25, hatchB * 0.45));
          over(o, partner, ringB * 0.9);
          over(o, mine, ringA);
          // Where I go: a solid disc, and a dashed line from where I really get to when I am too late.
          vec2 way = goal - me;
          float len = length(way);
          if (len > 0.35) {
            float s = clamp(dot(vP - me, way) / (len * len), 0.0, 1.0);
            float d = length(vP - me - way * s);
            float dash = step(0.45, fract(s * len / 0.4));
            over(o, mine, (1.0 - smoothstep(0.045, 0.06, d)) * dash);
            over(o, mine, ringAt(goal, 0.3, 0.04));
          }
          float dot0 = 1.0 - smoothstep(0.2, 0.2 + w, length(vP - me));
          over(o, gap, 1.0 - smoothstep(0.27, 0.27 + w, length(vP - me)));
          over(o, mine, dot0);
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    });
    floor(10, 0.05, 10, 0.02, this.near, 2);
    // Somebody can take the ball out of the air here.
    this.cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { show: { value: 0 }, white: color(COLORS.white), dark: color(COLORS.dark, 1) },
      vertexShader: /* glsl */ `varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * 0.95; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `uniform float show; uniform vec3 white, dark; varying vec2 vQ;
        void main() {
          float r = length(vQ); float w = fwidth(r);
          float ring = 1.0 - smoothstep(0.09 - w, 0.09 + w, abs(r - 0.66));
          float halo = 1.0 - smoothstep(0.2 - w, 0.2 + w, abs(r - 0.66));
          float bar = 1.0 - smoothstep(0.09 - w, 0.09 + w, abs(vQ.x + vQ.y) * 0.707);
          bar *= 1.0 - step(0.66, r);
          float a = max(ring, bar);
          gl_FragColor = vec4(mix(dark, white, a), max(a, halo * 0.8) * show);
          #include <colorspace_fragment>
        }`,
    }));
    this.cut.renderOrder = 10;
    this.cut.frustumCulled = false;
    this.group.add(this.cut);
    for (const [r, o] of [[this.drop, 4], [this.come, 8], [this.rival, 8], [this.after, 9], [this.path, 9]] as const) {
      r.mesh.renderOrder = o;
      this.group.add(r.mesh);
    }
    this.rings = [0.34, 0.3].map((r) => {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.09, r, 36).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS.white).multiplyScalar(1.3), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
      );
      mesh.renderOrder = 5;
      this.group.add(mesh);
      return mesh;
    });
    this.group.visible = false;
  }

  get current(): Layers | null {
    return this.layers;
  }

  /** New numbers to draw. Call it when the choice changes, not every frame. */
  set(l: Layers | null): void {
    if (l) {
      this.nearZones.set(l.mine, l.partner);
      if (l.foes) this.farZones.set(l.foes[0], l.foes[1]);
    }
    this.layers = l;
  }

  update(show: number, eye: THREE.Vector3, pulse: number): void {
    const l = this.layers;
    this.group.visible = show > 0.01 && l !== null;
    if (!this.group.visible || !l) return;
    this.near.uniforms.show!.value = show;
    v2(this.near, 'me').set(l.me.x, -l.me.y);
    v2(this.near, 'goal').set(l.goal.x, -l.goal.y);
    v2(this.near, 'pa').set(l.mate.x, -l.mate.y);
    const e = l.ellipse;
    this.targetMesh.visible = e !== null;
    this.far.uniforms.foes!.value = l.foes ? 1 : 0;
    if (e) {
      const grow = NINE_OF_TEN * (0.6 + 0.4 * show);
      v2(this.far, 'c').set(e.x, -e.y);
      v2(this.far, 'r').set(Math.max(0.12, e.long * grow), Math.max(0.12, e.short * grow));
      this.far.uniforms.spin!.value = -e.angle;
      this.far.uniforms.show!.value = show * (0.93 + 0.07 * pulse);
      const whole = l.box.y1 > 9;
      this.far.uniforms.serve!.value = whole ? 0 : 1;
      (this.far.uniforms.box!.value as THREE.Vector4).set(l.box.x0, -l.box.y1, l.box.x1, -l.box.y0);
    }
    const p = l.path;
    for (const r of [this.path, this.after, this.drop]) r.mesh.visible = p !== null;
    if (p) {
      const reach = l.landed * Math.min(1, show * 1.15);
      this.path.set(along(p, 0, reach, 48), eye, 0.17);
      this.drop.set(along(p, 0, reach, 48, true), eye, 0.07);
      this.after.set(along(p, l.landed, l.landed + (p.dead - l.landed) * 0.95, 48), eye, 0.09);
      this.path.mesh.material.uniforms.opacity!.value = show;
      this.drop.mesh.material.uniforms.opacity!.value = show * 0.6;
      this.after.mesh.material.uniforms.opacity!.value = Math.max(0, show - 0.5) * 1.8;
    }
    this.come.mesh.visible = l.incoming !== null;
    if (l.incoming) {
      this.come.set(along(l.incoming, l.come[0], l.come[1], 32), eye, 0.09);
      this.come.mesh.material.uniforms.opacity!.value = show * 0.6;
    }
    const o = l.other ?? null;
    this.rival.mesh.visible = o !== null;
    for (const r of this.rings) r.visible = o !== null;
    if (o) {
      this.rival.set(along(o.path, 0, o.landed, 48), eye, 0.15);
      this.rival.mesh.material.uniforms.opacity!.value = show * 0.95;
      const [, x, y] = ballOn(o.path, o.landed);
      this.rings[0]!.position.set(x, 0.03, -y);
      this.rings[1]!.position.set(o.spot.x, 0.03, -o.spot.y);
      for (const r of this.rings) r.material.opacity = show;
    }
    this.cut.visible = l.cut !== null;
    if (l.cut) {
      this.cut.position.set(l.cut.x, l.cut.z, -l.cut.y);
      this.cut.material.uniforms.show!.value = Math.max(0, show - 0.4) * 1.66;
    }
  }
}

/** Points along a path between two moments, for a ribbon. Touches are always included. */
function along(p: Path, t0: number, t1: number, n: number, flat = false): THREE.Vector3[] {
  const { keys } = p;
  const total = keys.length / 4;
  const out: THREE.Vector3[] = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + ((t1 - t0) * i) / (n - 1);
    while (k + 2 < total && keys[(k + 1) * 4]! < t) k++;
    const a = k * 4;
    const span = keys[a + 4]! - keys[a]!;
    const s = span > 1e-9 ? Math.max(0, Math.min(1, (t - keys[a]!) / span)) : 1;
    const v = (j: number): number => keys[a + j]! + (keys[a + 4 + j]! - keys[a + j]!) * s;
    out.push(new THREE.Vector3(v(1), flat ? 0.03 : Math.max(0.055, v(3)), -v(2)));
  }
  return out;
}
