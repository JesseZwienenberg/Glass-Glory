/**
 * What lies on the floor while the rally runs: a ring around my feet, where the two of us go when I have just called that, and where I take
 * a ball over my head. Orange is me, white is my partner and yellow is my ball.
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
  stand: Stand | null;
  /** Where the two of us are going, as long as that is news. */
  going: { me: Place | null; mate: Place | null } | null;
}

interface Place { x: number; y: number }

const BOOST = 1.7;
/** Seconds that the outer ring takes to close in on the place to stand. */
const CLOSING = 1.1;
const color = (c: string, boost = BOOST): THREE.IUniform<THREE.Color> => ({ value: new THREE.Color(c).multiplyScalar(boost) });

export class Guide {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stand: Stand | null = null;
  private seen = 0;
  private inside = 0;
  /** Of the lines to where we go: how clear they are, and where they end. */
  private readonly lines = [0, 1].map(() => ({ seen: 0, to: { x: 0, y: 0 } }));

  constructor() {
    this.mesh = new THREE.Mesh(
      // Beside the court I may have to run on past the net.
      new THREE.PlaneGeometry(2 * OUTER_WIDTH, 2 * OUTER_LENGTH).rotateX(-Math.PI / 2).translate(0, 0.024, 0),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: {
          show: { value: 0 }, me: { value: new THREE.Vector2() },
          // The last number is how clear it is, which a new vector would have at 1: a yellow dot in the middle of the court until the first place to stand.
          stand: { value: new THREE.Vector4(0, 0, 0, 0) }, closing: { value: 0 }, inside: { value: 0 },
          ways: { value: [new THREE.Vector4(), new THREE.Vector4()] }, clear: { value: new THREE.Vector2() },
          mine: color('#ff6a3d'), ball: color('#ffe14d'), mates: color('#ffffff', 1.3), ink: color('#06102a', 1),
        },
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float show, closing, inside; uniform vec2 me, clear; uniform vec4 stand, ways[2]; uniform vec3 mine, ball, mates, ink; varying vec2 vP;
          void over(inout vec4 o, vec3 c, float a) { float t = a + o.a * (1.0 - a); o = vec4(t > 0.0 ? (c * a + o.rgb * o.a * (1.0 - a)) / t : c, t); }
          float ring(float d, float r, float wide) { float e = abs(d - r); float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(wide - w, wide + w, e); }
          float disc(float d, float r) { float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(r - w, r + w, d); }
          // A dashed line from somebody's feet to a ring where they are going.
          void way(inout vec4 o, vec4 w, vec3 c, float a) {
            vec2 to = w.zw - w.xy;
            float far = length(to);
            float d = length(vP - w.zw);
            over(o, c, disc(d, 0.5) * 0.26 * a);
            over(o, ink, ring(d, 0.5, 0.075) * 0.55 * a);
            over(o, c, ring(d, 0.5, 0.045) * a);
            if (far < 1.2) return;
            to /= far;
            float along = dot(vP - w.xy, to);
            float side = abs(dot(vP - w.xy, vec2(-to.y, to.x)));
            float f = fwidth(side) + 1e-4;
            float on = smoothstep(0.6 - f, 0.6 + f, along) * (1.0 - smoothstep(far - 0.6 - f, far - 0.6 + f, along)) * step(fract(along / 0.5), 0.6);
            over(o, ink, on * (1.0 - smoothstep(0.085 - f, 0.085 + f, side)) * 0.55 * a);
            over(o, c, on * (1.0 - smoothstep(0.05 - f, 0.05 + f, side)) * a);
          }
          void main() {
            vec4 o = vec4(0.0);
            if (clear.y > 0.0) way(o, ways[1], mates, clear.y);
            if (clear.x > 0.0) way(o, ways[0], mine, clear.x);
            if (stand.w > 0.0) {
              float d = length(vP - stand.xy);
              over(o, ball, disc(d, stand.z) * (0.16 + 0.3 * inside) * stand.w);
              over(o, ink, ring(d, stand.z, 0.1) * 0.7 * stand.w);
              over(o, ball, ring(d, stand.z, 0.055) * stand.w);
              // The ball is there when the outer ring meets the inner one.
              over(o, ball, ring(d, stand.z * (1.0 + 1.5 * closing), 0.035) * 0.85 * stand.w * step(0.001, closing));
            }
            float d = length(vP - me);
            over(o, ink, ring(d, 0.5, 0.085) * 0.75);
            over(o, mine, ring(d, 0.5, 0.045));
            gl_FragColor = vec4(o.rgb, o.a * show);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.renderOrder = 3;
    this.mesh.layers.set(1);
    this.mesh.visible = false;
  }

  /** `me` and `mate` are where our feet are on court, `t` is film time, and `ease(a, b, k)` moves a towards b. */
  update(show: number, m: Marks | null, me: Place, mate: Place, t: number, ease: (a: number, b: number, k: number) => number): void {
    this.mesh.visible = show > 0.01 && m !== null;
    if (!m) return;
    const { uniforms: u } = this.mesh.material;
    u.show!.value = show;
    (u.me!.value as THREE.Vector2).set(me.x, -me.y);
    this.lines.forEach((line, i) => {
      const to = (i ? m.going?.mate : m.going?.me) ?? null;
      if (to) line.to = to;
      line.seen = ease(line.seen, to ? 1 : 0, to ? 20 : 7);
      const from = i ? mate : me;
      (u.ways!.value as THREE.Vector4[])[i]!.set(from.x, -from.y, line.to.x, -line.to.y);
      (u.clear!.value as THREE.Vector2).setComponent(i, line.seen < 0.02 ? 0 : line.seen);
    });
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
