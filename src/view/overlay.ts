/**
 * What is drawn on the court while time stands still. The rule is one question at a time: while I
 * aim, only their open floor shows; while I choose where to stand, only ours.
 */
import * as THREE from 'three';
import { GRID_X, GRID_Y, type Field } from '../match/read.ts';
import { ballOn, type Path } from '../match/film.ts';
import { SERVICE_LINE } from '../sim/court.ts';
import { FENCE_ROWS } from '../sim/preview.ts';
import { Ribbon } from './fx.ts';

export interface Layers {
  /** One standard deviation of the landing point, in court coordinates. Null when I only move. */
  ellipse: { x: number; y: number; long: number; short: number; angle: number } | null;
  /** Where the ball has to land: the far half, or a service box. */
  box: { x0: number; x1: number; y0: number; y1: number };
  /** For a serve: how far from the middle it may land before it bounces on into the side fence, see `fenceEdge`. */
  fence?: number[] | null;
  /** Which half is explained: theirs while I aim, ours while I choose where to stand. */
  focus: 'aim' | 'stand';
  /** Light on the open floor of each half. */
  ours: Field | null;
  foes: Field | null;
  /** Where I start to run, where I will be when they hit, and where I am heading. */
  from: { x: number; y: number };
  me: { x: number; y: number };
  goal: { x: number; y: number };
  path: Path | null;
  /** Seconds from the hit to the first bounce. */
  landed: number;
  /** Show where it goes after the bounce all the time, and not only while the target moves. */
  onward?: boolean;
  incoming: Path | null;
  /** Part of the incoming flight that is still to come, in seconds after their hit. */
  come: [number, number];
  /** Where it would go if I let it, for somebody who reads the glass: seconds after their hit when it is dead. */
  beyond?: number | null;
  /** Where I take the ball. */
  contact: { x: number; y: number; z: number } | null;
  /** Where they put it away if it goes as planned. */
  danger: { x: number; y: number; z: number } | null;
  /** Where it may hit the net: the middle, half the width, and how often. */
  low?: { x: number; wide: number; often: number } | null;
  /** Where it goes into the side fence, and how far that may throw it off: the arrows there point every way, and this is how many there are in a row. */
  wild?: { x: number; y: number; z: number; far: 1 | 2 | 3 } | null;
  /** Where it crosses the net, and how far it may come up there: that many arrows point up from my line. */
  high?: { x: number; z: number; far: 1 | 2 | 3 } | null;
  /** Before a shot is picked: where I want it to go, or null as long as I have not said so. Without this nobody can. */
  wish?: { x: number; y: number } | null;
  /** I have put the target there myself. */
  mine?: boolean;
  /** I aim at the net from their side: it is right beside me then, and not ahead like everything else. */
  toNet?: boolean;
  /** A second choice to compare with: its path, and where I went afterwards. */
  other?: { path: Path; landed: number; spot: { x: number; y: number } } | null;
}

/** How many standard deviations the drawn ellipse holds: nine balls out of ten. */
const NINE_OF_TEN = 2.15;
const LINE = 0.09;
const FILL = 0.34;
/** Makes up for the film-like grading, which dulls pure colours. */
const BOOST = 1.7;
const COLORS = { target: '#ffe14d', ink: '#06102a', mine: '#ff6a3d', white: '#f3f6fb', dark: '#02081f', out: '#ff4a2a', open: '#3dffa2', weak: '#ff2d3f' };

const FLOOR = /* glsl */ `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const COMMON = /* glsl */ `
  uniform sampler2D light; uniform float show, line; varying vec2 vP;
  float stripes(float v, float gapw, float on) { float f = abs(fract(v / gapw) - 0.5) * 2.0; float w = fwidth(v / gapw) * 2.0; return 1.0 - smoothstep(on - w, on + w, f); }
  void over(inout vec4 o, vec3 c, float a) { float t = a + o.a * (1.0 - a); o = vec4(t > 0.0 ? (c * a + o.rgb * o.a * (1.0 - a)) / t : c, t); }
`;

const color = (c: string, boost = BOOST): THREE.IUniform<THREE.Color> => ({ value: new THREE.Color(c).multiplyScalar(boost) });

class Glow {
  readonly texture: THREE.DataTexture;
  private readonly data = new Uint16Array(GRID_X * GRID_Y);
  constructor() {
    this.texture = new THREE.DataTexture(this.data, GRID_X, GRID_Y, THREE.RedFormat, THREE.HalfFloatType);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
  }
  set(f: Field): void {
    for (let i = 0; i < f.length; i++) this.data[i] = THREE.DataUtils.toHalfFloat(f[i]!);
    this.texture.needsUpdate = true;
  }
}

const v2 = (m: THREE.ShaderMaterial, k: string): THREE.Vector2 => m.uniforms[k]!.value as THREE.Vector2;

export class Overlay {
  readonly group = new THREE.Group();
  private readonly far: THREE.ShaderMaterial;
  private readonly near: THREE.ShaderMaterial;
  private readonly farGlow = new Glow();
  private readonly nearGlow = new Glow();
  private readonly path = new Ribbon(48, new THREE.Color(COLORS.target).multiplyScalar(BOOST), { casing: COLORS.dark });
  private readonly after = new Ribbon(48, new THREE.Color(COLORS.target).multiplyScalar(BOOST), { casing: COLORS.dark, dash: 0.42, opacity: 0.9 });
  private readonly come = new Ribbon(32, new THREE.Color(COLORS.white).multiplyScalar(1.2), { casing: COLORS.dark });
  private readonly beyond = new Ribbon(48, new THREE.Color(COLORS.white).multiplyScalar(1.2), { casing: COLORS.dark, dash: 0.35 });
  private readonly rival = new Ribbon(48, new THREE.Color(COLORS.white).multiplyScalar(1.3), { casing: COLORS.dark, dash: 0.45 });
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private readonly danger: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Where I take the ball. */
  private readonly mark: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Red stripes on the net. */
  private readonly low: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Arrows on the fence, away from where the ball meets it. */
  private readonly wild: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly high: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly targetMesh: THREE.Mesh;
  private layers: Layers | null = null;

  constructor() {
    const base = { transparent: true, depthWrite: false, vertexShader: FLOOR, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;
    const common = (g: Glow): Record<string, THREE.IUniform> => ({ light: { value: g.texture }, show: { value: 0 }, line: { value: LINE } });
    const floor = (w: number, z0: number, z1: number, y: number, m: THREE.ShaderMaterial, order: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, z1 - z0).rotateX(-Math.PI / 2).translate(0, y, (z0 + z1) / 2), m);
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    this.far = new THREE.ShaderMaterial({
      ...base,
      uniforms: {
        ...common(this.farGlow), c: { value: new THREE.Vector2() }, r: { value: new THREE.Vector2(1, 1) }, spin: { value: 0 }, foes: { value: 0 },
        box: { value: new THREE.Vector4(-5, -10, 5, 0) }, serve: { value: 0 }, fence: { value: new Array<number>(FENCE_ROWS).fill(5) },
        col: color(COLORS.target), ink: color(COLORS.ink), bad: color(COLORS.out, 1.3), free: color(COLORS.open, 1.1),
      },
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec2 c, r; uniform vec4 box; uniform float spin, foes, serve, fence[${FENCE_ROWS}]; uniform vec3 col, ink, bad, free;
        void main() {
          vec4 o = vec4(0.0);
          float onCourt = step(abs(vP.x), 5.0) * step(-10.0, vP.y);
          if (foes > 0.0) over(o, free, texture2D(light, vec2(vP.x / 10.0 + 0.5, -vP.y / 10.0)).r * 0.6 * onCourt * foes);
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
          vec2 q = abs(vP - c);
          float cross = max(step(q.x, line * 0.4) * step(q.y, 0.24), step(q.y, line * 0.4) * step(q.x, 0.24));
          // The part of the spread that is out: red stripes, so it also reads without colour.
          float good = step(box.x, vP.x) * step(vP.x, box.z) * step(box.y, vP.y) * step(vP.y, box.w);
          if (serve > 0.0) {
            float row = clamp(-vP.y / ${SERVICE_LINE.toFixed(2)}, 0.0, 1.0) * ${(FENCE_ROWS - 1).toFixed(1)};
            int i = int(min(row, ${(FENCE_ROWS - 2).toFixed(1)}));
            good *= step(abs(vP.x), mix(fence[i], fence[i + 1], row - float(i)));
          }
          over(o, ink, halo * 0.75);
          over(o, col, body * ${FILL} * (0.8 - 0.4 * k) * good);
          over(o, bad, body * (1.0 - good) * (0.35 + 0.6 * stripes(vP.x + vP.y, 0.28, 0.5)));
          over(o, mix(bad, col, good), ring);
          over(o, col, cross);
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    });
    this.targetMesh = floor(12.4, -11.6, -0.03, 0.022, this.far, 3);
    this.near = new THREE.ShaderMaterial({
      ...base,
      uniforms: {
        ...common(this.nearGlow), from: { value: new THREE.Vector2() }, me: { value: new THREE.Vector2() }, goal: { value: new THREE.Vector2() }, ours: { value: 0 },
        mine: color(COLORS.mine), ink: color(COLORS.ink), weak: color(COLORS.weak, 1.1),
      },
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec2 from, me, goal; uniform float ours; uniform vec3 mine, ink, weak;
        // Distance to the line a-b, and how far along it we are in metres.
        vec2 along(vec2 a, vec2 b) { vec2 d = b - a; float l = max(length(d), 1e-3); float s = clamp(dot(vP - a, d) / l, 0.0, l); return vec2(length(vP - a - d / l * s), s); }
        float inside(float d, float r) { float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(r - w, r + w, d); }
        void main() {
          vec4 o = vec4(0.0);
          if (ours > 0.0) over(o, weak, texture2D(light, vec2(vP.x / 10.0 + 0.5, vP.y / 10.0)).r * 0.66 * ours);
          // My run: a line to where I get in time, dashes for the part I don't make, a disc at the end.
          vec2 run = along(from, me);
          vec2 rest = along(me, goal);
          float late = step(0.35, length(goal - me));
          float trail = inside(run.x, line * 0.5);
          float dashes = late * inside(rest.x, line * 0.4) * step(0.45, fract(rest.y / 0.4));
          float end = length(vP - goal);
          over(o, ink, max(inside(run.x, line * 0.95) * 0.6, inside(end, 0.36) * 0.8));
          over(o, mine, max(trail, dashes));
          over(o, ink, inside(end, 0.36));
          over(o, mine, late > 0.0 ? inside(abs(end - 0.24), 0.05) : inside(end, 0.27));
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    });
    floor(10, 0.05, 10, 0.02, this.near, 2);
    // They can put the ball away here.
    this.danger = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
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
    this.danger.renderOrder = 10;
    this.danger.frustumCulled = false;
    this.group.add(this.danger);
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { show: { value: 0 }, ball: color(COLORS.target, 1.3), dark: color(COLORS.dark, 1) },
      vertexShader: /* glsl */ `varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * 0.44; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `uniform float show; uniform vec3 ball, dark; varying vec2 vQ;
        void main() {
          float r = abs(length(vQ) - 0.62); float w = fwidth(r) + 1e-4;
          float ring = 1.0 - smoothstep(0.13 - w, 0.13 + w, r);
          float halo = 1.0 - smoothstep(0.26 - w, 0.26 + w, r);
          gl_FragColor = vec4(mix(dark, ball, ring), max(ring, halo * 0.8) * show);
          #include <colorspace_fragment>
        }`,
    }));
    this.mark.renderOrder = 10;
    this.mark.frustumCulled = false;
    this.group.add(this.mark);
    // On my side of the net, and on top of it for whoever looks from above.
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0.94, 0.05, 1, 0.94, 0.05, -1, 0.42, 0.05, 1, 0.42, 0.05, -1, 0.95, -0.1, 1, 0.95, -0.1, -1, 0.95, 0.1, 1, 0.95, 0.1], 3));
    sheet.setIndex([0, 2, 1, 1, 2, 3, 4, 6, 5, 5, 6, 7]);
    this.low = new THREE.Mesh(sheet, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { show: { value: 0 }, at: { value: new THREE.Vector2() }, bad: color(COLORS.out, 1.3) },
      vertexShader: /* glsl */ `uniform vec2 at; varying vec3 vN; varying vec2 vQ; void main() { vec3 p = position; p.x = at.x + p.x * at.y; vN = p; vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float show; uniform vec3 bad; varying vec3 vN; varying vec2 vQ;
        void main() {
          float v = (vN.x + vN.y - vN.z) / 0.2;
          float w = fwidth(v) * 2.0;
          float stripe = 1.0 - smoothstep(0.55 - w, 0.55 + w, abs(fract(v) - 0.5) * 2.0);
          float edge = 1.0 - smoothstep(0.75, 1.0, abs(vQ.x));
          float down = smoothstep(0.42, 0.72, vQ.y);
          gl_FragColor = vec4(bad, (0.45 + 0.55 * stripe) * edge * down * show);
          #include <colorspace_fragment>
        }`,
    }));
    this.low.renderOrder = 8;
    this.low.frustumCulled = false;
    this.group.add(this.low);
    // It faces me, because along the fence I would hardly see it.
    this.wild = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { show: { value: 0 }, far: { value: 0 }, ball: color(COLORS.target, 1.3), dark: color(COLORS.dark, 1) },
      vertexShader: /* glsl */ `varying vec2 vQ; void main() { vQ = position.xy; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * 0.95; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `uniform float show, far; uniform vec3 ball, dark; varying vec2 vQ;
        void main() {
          // One arm of the cross, and the other three are the same.
          vec2 q = abs(vQ.x) > abs(vQ.y) ? vec2(abs(vQ.x), abs(vQ.y)) : vec2(abs(vQ.y), abs(vQ.x));
          vec4 o = vec4(0.0);
          for (int i = 0; i < 3; i++) {
            if (float(i) + 0.5 > far) break;
            float d = abs(q.x + q.y * 0.8 - (0.42 + 0.24 * float(i)));
            float w = fwidth(d) + 1e-4;
            float line = (1.0 - smoothstep(0.05 - w, 0.05 + w, d)) * (1.0 - smoothstep(0.16, 0.18, q.y));
            float halo = (1.0 - smoothstep(0.09 - w, 0.09 + w, d)) * (1.0 - smoothstep(0.2, 0.23, q.y));
            o = mix(o, vec4(mix(dark, ball, line), max(line, halo * 0.8)), max(line, halo));
          }
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    }));
    this.wild.renderOrder = 10;
    this.wild.frustumCulled = false;
    this.group.add(this.wild);
    // The same arrows in a column above the net, as high as the ball may come.
    this.high = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { show: { value: 0 }, far: { value: 0 }, ball: color(COLORS.target, 1.3), dark: color(COLORS.dark, 1) },
      vertexShader: /* glsl */ `varying vec2 vQ; void main() { vQ = vec2(position.x * 0.4, position.y * 0.6 + 0.6); vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += vQ; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `uniform float show, far; uniform vec3 ball, dark; varying vec2 vQ;
        void main() {
          vec4 o = vec4(0.0);
          for (int i = 0; i < 3; i++) {
            if (float(i) + 0.5 > far) break;
            float d = abs(vQ.y + abs(vQ.x) * 0.8 - (0.38 + 0.27 * float(i)));
            float w = fwidth(d) + 1e-4;
            float line = (1.0 - smoothstep(0.055 - w, 0.055 + w, d)) * (1.0 - smoothstep(0.19, 0.21, abs(vQ.x)));
            float halo = (1.0 - smoothstep(0.095 - w, 0.095 + w, d)) * (1.0 - smoothstep(0.23, 0.26, abs(vQ.x)));
            o = mix(o, vec4(mix(dark, ball, line), max(line, halo * 0.8)), max(line, halo));
          }
          gl_FragColor = vec4(o.rgb, o.a * show);
          #include <colorspace_fragment>
        }`,
    }));
    this.high.renderOrder = 10;
    this.high.frustumCulled = false;
    this.group.add(this.high);
    for (const [r, o] of [[this.come, 8], [this.beyond, 8], [this.rival, 8], [this.after, 9], [this.path, 9]] as const) {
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
    // The mirrors show the court, not my thoughts about it.
    this.group.traverse((o) => o.layers.set(1));
    this.group.visible = false;
  }

  get current(): Layers | null {
    return this.layers;
  }

  /** New numbers to draw. Call it when the choice changes, not every frame. */
  set(l: Layers | null): void {
    if (l) {
      if (l.ours) this.nearGlow.set(l.ours);
      if (l.foes) this.farGlow.set(l.foes);
    }
    this.layers = l;
  }

  /** Eased from 0 to 1: the target is being dragged, and the picture is about aiming. */
  private touch = 0;
  private aim = 1;

  /** `close`: the camera stands where I stand, so nothing has to say where that is. */
  update(show: number, eye: THREE.Vector3, how: { pulse?: number; dragging?: boolean; close?: boolean; dt?: number } = {}): void {
    const { pulse = 1, dragging = false, close = false, dt = 0 } = how;
    const l = this.layers;
    this.group.visible = show > 0.01 && l !== null;
    if (!this.group.visible || !l) return;
    this.near.uniforms.show!.value = show;
    // One half at a time: the other one goes dark.
    const aiming = l.focus === 'aim' ? 1 : 0;
    this.aim = show < 0.05 ? aiming : this.aim + (aiming - this.aim) * (1 - Math.exp(-9 * dt));
    this.near.uniforms.ours!.value = 1 - this.aim;
    const shot = show * (0.4 + 0.6 * this.aim);
    v2(this.near, 'from').set(l.from.x, -l.from.y);
    v2(this.near, 'me').set(l.me.x, -l.me.y);
    v2(this.near, 'goal').set(l.goal.x, -l.goal.y);
    const e = l.ellipse;
    this.targetMesh.visible = e !== null;
    this.far.uniforms.foes!.value = l.foes ? this.aim : 0;
    if (e) {
      const grow = NINE_OF_TEN * (0.6 + 0.4 * show);
      v2(this.far, 'c').set(e.x, -e.y);
      v2(this.far, 'r').set(Math.max(0.12, e.long * grow), Math.max(0.12, e.short * grow));
      this.far.uniforms.spin!.value = -e.angle;
      this.far.uniforms.show!.value = shot * (0.93 + 0.07 * pulse);
      const whole = l.box.y1 > 9;
      this.far.uniforms.serve!.value = whole ? 0 : 1;
      if (l.fence) this.far.uniforms.fence!.value = l.fence;
      (this.far.uniforms.box!.value as THREE.Vector4).set(l.box.x0, -l.box.y1, l.box.x1, -l.box.y0);
    }
    const p = l.path;
    // After the bounce only while the target moves: that is when the glass matters.
    this.touch += ((dragging || l.onward ? 1 : 0) - this.touch) * (1 - Math.exp(-12 * dt));
    this.path.mesh.visible = p !== null;
    this.after.mesh.visible = p !== null && this.touch > 0.02;
    if (p) {
      const reach = l.landed * Math.min(1, show * 1.15);
      this.path.set(along(p, 0, reach, 48), eye, 0.17);
      // Up to the side fence: from there on nobody knows.
      const wire = p.marks.find((m) => m.strays !== undefined)?.t;
      this.after.set(along(p, l.landed, wire ?? l.landed + (p.dead - l.landed) * 0.95, 48), eye, l.onward ? 0.15 : 0.11);
      this.path.mesh.material.uniforms.opacity!.value = shot;
      this.after.mesh.material.uniforms.opacity!.value = Math.max(0, show - 0.5) * 1.8 * this.touch;
    }
    this.come.mesh.visible = l.incoming !== null;
    if (l.incoming) {
      this.come.set(along(l.incoming, l.come[0], l.come[1], 32), eye, 0.09);
      this.come.mesh.material.uniforms.opacity!.value = show * (close ? 0.4 : 0.7);
    }
    const far = l.incoming && l.beyond && l.beyond > l.come[1] + 0.05 ? l.beyond : 0;
    this.beyond.mesh.visible = far > 0;
    if (far) {
      this.beyond.set(along(l.incoming!, l.come[1], far, 48), eye, 0.08);
      this.beyond.mesh.material.uniforms.opacity!.value = show * (close ? 0.4 : 0.75) * this.aim;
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
    this.danger.visible = l.danger !== null;
    if (l.danger) {
      this.danger.position.set(l.danger.x, l.danger.z, -l.danger.y);
      this.danger.material.uniforms.show!.value = Math.max(0, show - 0.4) * 1.66;
    }
    this.wild.visible = !!l.wild;
    if (l.wild) {
      this.wild.position.set(l.wild.x, Math.max(0.6, l.wild.z), -l.wild.y);
      this.wild.material.uniforms.far!.value = l.wild.far;
      this.wild.material.uniforms.show!.value = shot;
    }
    this.high.visible = !!l.high;
    if (l.high) {
      this.high.position.set(l.high.x, l.high.z, 0);
      this.high.material.uniforms.far!.value = l.high.far;
      this.high.material.uniforms.show!.value = shot;
    }
    this.low.visible = !!l.low;
    if (l.low) {
      v2(this.low.material, 'at').set(l.low.x, Math.max(0.3, l.low.wide));
      this.low.material.uniforms.show!.value = shot * Math.min(1, 0.35 + 2.6 * l.low.often);
    }
    const hit = l.contact;
    this.mark.visible = hit !== null && !close;
    if (hit) {
      this.mark.position.set(hit.x, hit.z, -hit.y);
      this.mark.material.uniforms.show!.value = show;
    }
  }
}

/** Points along a path between two moments, for a ribbon. Touches are always included. */
function along(p: Path, t0: number, t1: number, n: number): THREE.Vector3[] {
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
    out.push(new THREE.Vector3(v(1), Math.max(0.055, v(3)), -v(2)));
  }
  return out;
}
