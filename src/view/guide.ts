/**
 * What lies on the floor while the rally runs: a ring around my feet, the place I sent myself to, and where to stand for a ball
 * over my head. Orange is me and yellow is my ball, as everywhere else.
 */
import * as THREE from 'three';
import { OUTER_LENGTH, OUTER_WIDTH } from '../sim/court.ts';

/** A place to stand, and how long until the ball is there. */
export interface Stand {
  x: number;
  y: number;
  /** Anywhere within this many metres will do. */
  r: number;
  /** Film time at which the ball can be hit there. */
  at: number;
}

export interface Marks {
  /** The way I am pushed, or null. */
  push: { x: number; y: number } | null;
  /** The place I was sent to, or null. */
  goal: { x: number; y: number } | null;
  stand: Stand | null;
  /** Where I am going to take the ball that comes to me, or null. */
  take: { x: number; y: number } | null;
}

/** An arrow on the floor at (x, y) that points the way to that ring, `size` metres from the middle to the tip. */
export interface Lead {
  x: number;
  y: number;
  size: number;
  /** The way it points, of length 1. */
  to: { x: number; y: number };
}

/** How large that ring is, in metres: it lies around the one at my feet when I am there. */
const TAKE = 0.68;
const BOOST = 1.7;
/** Seconds that the outer ring takes to close in on the place to stand. */
const CLOSING = 1.1;
const color = (c: string, boost = BOOST): THREE.IUniform<THREE.Color> => ({ value: new THREE.Color(c).multiplyScalar(boost) });

export class Guide {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stand: Stand | null = null;
  private seen = 0;
  private inside = 0;
  private readonly take = { x: 0, y: 0, seen: 0, there: 0 };
  private leading = 0;

  constructor() {
    this.mesh = new THREE.Mesh(
      // Beside the court I may have to run on past the net.
      new THREE.PlaneGeometry(2 * OUTER_WIDTH, 2 * OUTER_LENGTH).rotateX(-Math.PI / 2).translate(0, 0.024, 0),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: {
          show: { value: 0 }, me: { value: new THREE.Vector2() }, push: { value: new THREE.Vector2() }, goal: { value: new THREE.Vector3() },
          stand: { value: new THREE.Vector4() }, closing: { value: 0 }, inside: { value: 0 }, take: { value: new THREE.Vector4() },
          lead: { value: new THREE.Vector4() }, leadTo: { value: new THREE.Vector2(0, -1) },
          mine: color('#ff6a3d'), ball: color('#ffe14d'), ink: color('#06102a', 1),
        },
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float show, closing, inside; uniform vec2 me, push; uniform vec3 goal; uniform vec4 stand, take, lead; uniform vec2 leadTo; uniform vec3 mine, ball, ink; varying vec2 vP;
          void over(inout vec4 o, vec3 c, float a) { float t = a + o.a * (1.0 - a); o = vec4(t > 0.0 ? (c * a + o.rgb * o.a * (1.0 - a)) / t : c, t); }
          float ring(float d, float r, float wide) { float e = abs(d - r); float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(wide - w, wide + w, e); }
          float disc(float d, float r) { float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(r - w, r + w, d); }
          void main() {
            vec4 o = vec4(0.0);
            if (stand.w > 0.0) {
              float d = length(vP - stand.xy);
              over(o, ball, disc(d, stand.z) * (0.16 + 0.3 * inside) * stand.w);
              over(o, ink, ring(d, stand.z, 0.1) * 0.7 * stand.w);
              over(o, ball, ring(d, stand.z, 0.055) * stand.w);
              // The ball is there when the outer ring meets the inner one.
              over(o, ball, ring(d, stand.z * (1.0 + 1.5 * closing), 0.035) * 0.85 * stand.w * step(0.001, closing));
            }
            if (take.z > 0.0) {
              float d = length(vP - take.xy);
              over(o, ball, disc(d, float(${TAKE})) * (0.05 + 0.14 * take.w) * take.z);
              over(o, ink, ring(d, float(${TAKE}), 0.07) * 0.55 * take.z);
              over(o, ball, ring(d, float(${TAKE}), 0.035) * take.z);
            }
            if (lead.w > 0.0) {
              vec2 p = (vP - lead.xy) / lead.z;
              float ahead = dot(p, leadTo);
              float side = abs(dot(p, vec2(-leadTo.y, leadTo.x)));
              float head = max(-ahead, (side - (1.0 - ahead) * 0.8) * 0.78);
              float shaft = max(max(-0.9 - ahead, ahead - 0.1), side - 0.26);
              float d = min(head, shaft);
              float w = fwidth(d) + 1e-4;
              over(o, ink, (1.0 - smoothstep(0.1 - w, 0.1 + w, d)) * 0.6 * lead.w);
              over(o, ball, (1.0 - smoothstep(-w, w, d)) * lead.w);
            }
            if (goal.z > 0.0) {
              float d = length(vP - goal.xy);
              over(o, ink, disc(d, 0.24) * 0.8 * goal.z);
              over(o, mine, disc(d, 0.15) * goal.z);
            }
            vec2 v = vP - me;
            float d = length(v);
            over(o, ink, ring(d, 0.5, 0.085) * 0.75);
            over(o, mine, ring(d, 0.5, 0.045));
            if (dot(push, push) > 0.0) {
              // An arrow head in front of the ring.
              float ahead = dot(v, push);
              float side = abs(dot(v, vec2(-push.y, push.x)));
              float w = fwidth(ahead) + 1e-4;
              float tip = smoothstep(0.62 - w, 0.62 + w, ahead) * (1.0 - smoothstep(-w, w, side - (0.98 - ahead) * 0.75));
              float edge = smoothstep(0.57 - w, 0.57 + w, ahead) * (1.0 - smoothstep(-w, w, side - (1.09 - ahead) * 0.75));
              over(o, ink, edge * 0.75);
              over(o, mine, tip);
            }
            gl_FragColor = vec4(o.rgb, o.a * show);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.renderOrder = 3;
    this.mesh.layers.set(1);
    this.mesh.visible = false;
  }

  /** `me` is where my feet are on court, `lead` is for a ring that is out of the picture, `t` is film time, and `ease(a, b, k)` moves a towards b. */
  update(show: number, m: Marks | null, me: { x: number; y: number }, lead: Lead | null, t: number, ease: (a: number, b: number, k: number) => number): void {
    this.mesh.visible = show > 0.01 && m !== null;
    if (!m) return;
    const { uniforms: u } = this.mesh.material;
    u.show!.value = show;
    (u.me!.value as THREE.Vector2).set(me.x, -me.y);
    (u.push!.value as THREE.Vector2).set(m.push?.x ?? 0, m.push ? -m.push.y : 0);
    (u.goal!.value as THREE.Vector3).set(m.goal?.x ?? 0, m.goal ? -m.goal.y : 0, m.goal ? 1 : 0);
    const { take } = this;
    if (m.take) {
      // From one place to the other it slides, a new one is there at once.
      const [x, y] = take.seen < 0.05 ? [m.take.x, m.take.y] : [ease(take.x, m.take.x, 14), ease(take.y, m.take.y, 14)];
      take.x = x;
      take.y = y;
    }
    take.seen = ease(take.seen, m.take ? 1 : 0, 16);
    take.there = ease(take.there, Math.hypot(me.x - take.x, me.y - take.y) < TAKE / 2 ? 1 : 0, 12);
    (u.take!.value as THREE.Vector4).set(take.x, -take.y, take.seen < 0.02 ? 0 : take.seen, take.there);
    this.leading = ease(this.leading, lead ? 1 : 0, 14);
    const arrow = u.lead!.value as THREE.Vector4;
    if (lead) {
      arrow.set(lead.x, -lead.y, lead.size, 0);
      (u.leadTo!.value as THREE.Vector2).set(lead.to.x, -lead.to.y);
    }
    arrow.w = this.leading < 0.02 ? 0 : this.leading;
    if (m.stand) this.stand = m.stand;
    this.seen = ease(this.seen, m.stand ? 1 : 0, 9);
    const s = this.stand;
    if (!s) return;
    this.inside = ease(this.inside, Math.hypot(me.x - s.x, me.y - s.y) < s.r ? 1 : 0, 12);
    (u.stand!.value as THREE.Vector4).set(s.x, -s.y, s.r, this.seen < 0.02 ? 0 : this.seen);
    u.closing!.value = Math.max(0, Math.min(1, (s.at - t) / CLOSING));
    u.inside!.value = this.inside;
  }
}
