/** The weather outside: an open sky by night or by day, drizzle, flags and leaves in the wind. Under a roof there is none of it. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from './court.ts';
import { CALM_GLSL, shared } from './fx.ts';
import { clamp } from './space.ts';

/** What can be seen of the conditions. */
export interface Evening {
  indoor: boolean;
  /** 0 is dry, 1 is dripping. From `RAIN` on it drizzles. */
  damp: number;
}

export const INDOORS: Evening = { indoor: true, damp: 0 };
const RAIN = 0.6;
/** Below this nobody would call it wind, in m/s. */
const STILL = 1;

const DROPS = 300;
const LEAVES = 34;
/** The space they fall and fly through: half its width, its height, and its length. */
const ROOM = { x: 9, y: 9, z: 27 };

/** What is overhead: nothing to see, or the sky. */
/** The trees of an autumn in the Netherlands. */
const WOOD: readonly [[number, number, number], [number, number, number]] = [[0.075, 0.1, 0.03], [0.23, 0.15, 0.04]];
export type Sky = 'roof' | 'night' | 'day';

export interface Weather {
  set(e: Evening, sky: Sky, horizon?: readonly [string, string]): void;
  /** In the scene, in m/s. It turns around when the players change ends. */
  wind(x: number, z: number): void;
  /** The players have changed ends, so we look at the other half of the sky. */
  turn(swapped: boolean): void;
  /** `calm` is 1 when time stands still: then the drops hang in the air. */
  update(dt: number, calm: number, still: boolean): void;
}

const noise = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function buildWeather(scene: THREE.Scene): Weather {
  const uT = { value: 0 };
  const uWind = { value: new THREE.Vector2() };
  const uDamp = { value: 0 };
  const uDay = { value: 0 };
  /** What grows along the horizon by day. */
  const uWoods = { value: WOOD.map((c) => new THREE.Color(...c)) };
  /** From 1 while the ball flies to 0.35 while I aim: the court comes first then. Leaves are gone. */
  const uShow = { value: 1 };
  const group = new THREE.Group();
  const add = (m: THREE.Object3D, order: number): void => {
    // Not in the mirrors: those only show the court and the players.
    m.layers.set(1);
    m.renderOrder = order;
    m.frustumCulled = false;
    group.add(m);
  };

  // Sky: stars and a moon, or clouds, above the trees behind the club.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(75, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uDamp, uDay, uWoods, uCalm: shared.uCalm, uChill: shared.uChill },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uDamp, uDay, uCalm; uniform vec3 uChill; uniform vec3 uWoods[2]; varying vec3 vD;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vD);
        float a = atan(d.x, -d.z);
        float clouds = smoothstep(0.35, 0.8, soft(d.xz / max(d.y + 0.25, 0.1) * 2.2) * 0.65 + soft(d.xz / max(d.y + 0.25, 0.1) * 5.0) * 0.35 + uDamp * 0.55 - 0.12);
        vec3 c = mix(vec3(0.030, 0.085, 0.200), vec3(0.004, 0.011, 0.035), smoothstep(0.0, 0.6, d.y));
        vec2 g = vec2(a * 46.0, asin(d.y) * 46.0);
        float size = hash(floor(g) + 7.0);
        float star = step(0.86, hash(floor(g))) * smoothstep(0.16 + 0.1 * size, 0.0, length(fract(g) - 0.5));
        float moon = length(vec2(a + 0.26, asin(d.y) - 0.40));
        float shade = length(vec2(a + 0.285, asin(d.y) - 0.41));
        c += vec3(0.7, 0.8, 1.0) * star * (0.25 + 0.75 * size) * (1.0 - clouds);
        c += (vec3(0.95, 0.93, 0.82) * smoothstep(0.047, 0.042, moon) * smoothstep(0.036, 0.046, shade) + vec3(0.10, 0.14, 0.24) * exp(-moon * 7.0)) * (1.0 - 0.9 * clouds);
        c = mix(c, vec3(0.030, 0.052, 0.098), clouds * 0.75);
        float trees = 0.12 + 0.05 * soft(vec2(a * 9.0, 0.0)) + 0.025 * soft(vec2(a * 34.0, 3.0));
        if (uDay > 0.5) {
          c = mix(vec3(0.62, 0.74, 0.84), vec3(0.16, 0.36, 0.72), smoothstep(0.05, 0.75, d.y));
          c = mix(c, mix(vec3(0.86, 0.88, 0.90), vec3(0.42, 0.46, 0.50), uDamp), clouds * 0.85);
          c *= 1.0 - 0.3 * uDamp;
        }
        // Far trees: black at night, all colours of autumn by day.
        vec3 wood = mix(uWoods[0], uWoods[1], soft(vec2(a * 14.0, d.y * 40.0))) * (0.7 + 2.0 * d.y) * (1.0 - 0.35 * uDamp);
        c = mix(uDay > 0.5 ? wood : vec3(0.004, 0.010, 0.020), c, smoothstep(trees, trees + 0.006, d.y));
        gl_FragColor = vec4(c, 1.0);
        ${CALM_GLSL}
      }`,
  }));
  add(sky, -10);

  // Drizzle: short streaks that lean with the wind.
  const at = new Float32Array(DROPS * 6);
  const end = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    for (const k of [0, 1]) {
      at.set([(noise(i, 1) - 0.5) * 2 * ROOM.x, noise(i, 2) * ROOM.y, noise(i, 3) * ROOM.z - 15], (2 * i + k) * 3);
      end[2 * i + k] = k;
    }
  }
  const drops = new THREE.BufferGeometry();
  drops.setAttribute('position', new THREE.BufferAttribute(at, 3));
  drops.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const rain = new THREE.LineSegments(drops, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT, uWind, uShow },
    vertexShader: /* glsl */ `
      uniform float uT; uniform vec2 uWind; attribute float end; varying float vA;
      void main() {
        float fall = 6.5;
        vec3 v = vec3(uWind.x, -fall, uWind.y);
        float y = mod(position.y - uT * fall, ${ROOM.y.toFixed(1)});
        // Every drop comes in upwind, so it passes its own place halfway down.
        vec3 p = vec3(position.x, y, position.z) + vec3(uWind.x, 0.0, uWind.y) * (${(ROOM.y / 2).toFixed(1)} - y) / fall;
        p -= v * 0.045 * end;
        vA = 1.0 - end;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'uniform float uShow; varying float vA; void main() { gl_FragColor = vec4(0.62, 0.76, 1.0, (0.12 + 0.4 * vA) * uShow); }',
  }));
  add(rain, 9);

  // Leaves: brown, so nobody takes one for the ball.
  const seeds = new Float32Array(LEAVES * 3);
  for (let i = 0; i < LEAVES; i++) seeds.set([noise(i, 5), noise(i, 6), noise(i, 7)], i * 3);
  const litter = new THREE.BufferGeometry();
  litter.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const leaves = new THREE.Points(litter, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT, uWind, uShow },
    vertexShader: /* glsl */ `
      uniform float uT; uniform vec2 uWind; varying float vTurn; varying float vTint;
      void main() {
        vec2 room = vec2(26.0, 34.0);
        vec2 q = mod(position.xy * room + uWind * uT * (0.6 + 0.5 * position.z), room) - room * 0.5;
        float hop = abs(sin(uT * (0.7 + position.z) + position.x * 40.0));
        vec3 p = vec3(q.x, 0.06 + hop * (0.5 + 3.0 * position.z * position.z), q.y - 3.0);
        vTurn = uT * (2.0 + 5.0 * position.z) + position.y * 30.0;
        vTint = position.z;
        vec4 e = viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(105.0 * projectionMatrix[1][1] / -e.z, 2.5, 13.0);
        gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uShow; varying float vTurn, vTint;
      void main() {
        vec2 p = gl_PointCoord - 0.5; float c = cos(vTurn), s = sin(vTurn);
        p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.y *= 2.6 + 1.6 * sin(vTurn * 1.7);
        if (length(p) > 0.42) discard;
        gl_FragColor = vec4(mix(vec3(0.20, 0.10, 0.05), vec3(0.36, 0.22, 0.10), vTint), 0.9 * (uShow - 0.35) / 0.65);
      }`,
  }));
  add(leaves, 8);

  // Two flags on the far corners of the cage: they say which way it blows, and how hard.
  const POLES = [-5.25, 5.25];
  const poles = new THREE.Mesh(mergeGeometries(POLES.map((x) => box(x, 4.9, -10.4, 0.05, 2.1, 0.05))), new THREE.MeshBasicMaterial({ color: '#7f92b5' }));
  add(poles, 6);
  const cloth = mergeGeometries(POLES.map((x) => {
    const g = new THREE.PlaneGeometry(1, 0.62, 10, 1).translate(0.5, 0, 0);
    g.setAttribute('foot', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 3).map((_, i) => [x, 5.62, -10.4][i % 3]!), 3));
    return g;
  }));
  const uBlow = { value: new THREE.Vector4(1, 0, 0, 0) };
  const flags = new THREE.Mesh(cloth, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uT, uBlow },
    vertexShader: /* glsl */ `
      uniform float uT; uniform vec4 uBlow; attribute vec3 foot; varying vec2 vP; varying float vFold;
      void main() {
        float s = position.x; float force = uBlow.z;
        float wave = sin(s * 7.0 - uT * (3.0 + 9.0 * force) + foot.x) * 0.13 * s * (0.35 + force);
        // Without wind the cloth hangs along the pole.
        float down = mix(1.45, 0.08, force);
        vec2 along = vec2(cos(down), -sin(down)) * s * 1.15;
        vec3 p = foot + vec3(uBlow.x, 0.0, uBlow.y) * along.x + vec3(-uBlow.y, 0.0, uBlow.x) * wave;
        p.y += along.y + position.y * mix(0.55, 1.0, force);
        vP = vec2(s, position.y); vFold = wave;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'varying vec2 vP; varying float vFold; void main() { vec3 c = mix(vec3(0.93, 0.96, 1.0), vec3(0.18, 0.40, 0.92), step(abs(vP.y), 0.1)); gl_FragColor = vec4(c * (0.72 + vFold * 2.2), 1.0); }',
  }));
  add(flags, 6);
  scene.add(group);

  let now: Evening = INDOORS;
  let above: Sky = 'roof';
  let still = false;
  const show = (): void => {
    const v = uWind.value.length();
    group.visible = above !== 'roof';
    poles.visible = flags.visible = !now.indoor;
    // Whoever wants less movement keeps the sky and the flags.
    rain.visible = !now.indoor && now.damp >= RAIN && !still;
    leaves.visible = v >= STILL && !still;
    uBlow.value.set(v > 0 ? uWind.value.x / v : 1, v > 0 ? uWind.value.y / v : 0, clamp((v - 0.6) / 5, 0, 1), 0);
  };
  show();
  return {
    set(e, kind, horizon) {
      now = e;
      uWoods.value.forEach((c, i) => (horizon ? c.set(horizon[i]!) : c.setRGB(...WOOD[i]!)));
      above = kind;
      uDamp.value = e.indoor ? 0 : e.damp;
      uDay.value = kind === 'day' ? 1 : 0;
      show();
    },
    wind(x, z) {
      uWind.value.set(x, z);
      show();
    },
    turn(swapped) {
      sky.rotation.y = swapped ? Math.PI : 0;
    },
    update(dt, calm, quiet) {
      if (!group.visible) return;
      if (quiet !== still) {
        still = quiet;
        show();
      }
      uT.value += dt * (1 - calm) * (still ? 0.25 : 1);
      uShow.value = 1 - 0.65 * calm;
    },
  };
}
