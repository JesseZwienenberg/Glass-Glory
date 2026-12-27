/** The court itself: glass with true reflections, steel, wire, net and lines, and the light on it. What stands around it is a `Venue`. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { glassRects, lines, meshRects, netPosts, netSheet, netTape, onWall, panes, steel, wireTexture, type Wall } from './court.ts';
import type { CourtId } from '../data/courts.ts';
import { figureMesh, type Figure } from './figure.ts';
import { CALM_GLSL, flatten, glowTexture, shadowMaterial, shared, world } from './fx.ts';
import type { Grade } from './post.ts';
import { buildWeather, type Evening, type Weather } from './weather.ts';
import { skinPicture, wardrobe } from './skin.ts';
import { smooth, type P3 } from './space.ts';
import { VENUES } from './venues/index.ts';
import type { Venue } from './venues/venue.ts';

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
  /** Where it is, the sky or the roof, and how wet it is. */
  evening(e: Evening, at: CourtId): void;
  /** Turns everything around the court by half a turn, for when the pairs have changed ends: we stay on the near side. True when that is new. */
  turn(swapped: boolean): boolean;
  /** How the picture of this place is finished. */
  readonly grade: Grade;
  /** By day the floor is light, and what shines needs more than its shine. */
  readonly day: boolean;
  readonly weather: Pick<Weather, 'wind' | 'update'>;
  /** 2 is everything, 1 lighter, 0 lightest. */
  quality(level: number): void;
}

/** What only the mirrors see. */
const MIRRORED = 2;
/** The most shadows that a player has, one for every lamp. */
const SHADOWS = 4;

/** Everything a venue has made for itself goes with it, but not the picture that spectators share with the players. */
function discard(o: THREE.Object3D): void {
  o.traverse((x) => {
    if (x instanceof THREE.InstancedMesh) x.dispose();
    if (!(x instanceof THREE.Mesh || x instanceof THREE.Sprite)) return;
    // All sprites share one geometry that belongs to Three.js.
    if (x instanceof THREE.Mesh) x.geometry.dispose();
    const m = x.material as THREE.Material & { map?: THREE.Texture | null };
    if (m.map !== skinPicture()) m.map?.dispose();
    m.dispose();
  });
}

export function buildHall(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Hall {
  const fog = new THREE.Fog('#000000', 30, 62);
  scene.fog = fog;
  const background = new THREE.Color();
  scene.background = background;

  // The lights are always the same four, so no material has to be made again for another place.
  const lamps = [0, 1, 2].map(() => {
    const l = new THREE.DirectionalLight();
    scene.add(l);
    return l;
  });
  const around = new THREE.HemisphereLight();
  scene.add(around);

  // A simple room of light strips, for highlights on racket, ball and steel.
  const pmrem = new THREE.PMREMGenerator(renderer);
  let mirrored: THREE.WebGLRenderTarget | null = null;
  const reflect = ({ room }: Venue): void => {
    const box = new THREE.Scene();
    box.background = new THREE.Color(room.walls);
    const strip = new THREE.BoxGeometry(2.4, 0.4, 1.4);
    const bright = new THREE.MeshBasicMaterial({ color: new THREE.Color(...room.lamp) });
    for (const at of room.at) {
      const lamp = new THREE.Mesh(strip, bright);
      lamp.position.set(...at);
      box.add(lamp);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: room.floor }));
    floor.position.y = -2;
    box.add(floor);
    const old = mirrored;
    mirrored = pmrem.fromScene(box, 0.03);
    scene.environment = mirrored.texture;
    scene.environmentIntensity = room.strength;
    old?.dispose();
    discard(box);
  };

  const turf = new THREE.Mesh(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), world(new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.3 })));
  scene.add(turf);
  const wet = turf.material;
  const line = new THREE.Mesh(lines(0.075), world(new THREE.MeshStandardMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 })));
  scene.add(line);

  const steelMat = world(new THREE.MeshStandardMaterial());
  scene.add(new THREE.Mesh(steel('rest'), steelMat));
  const nearSteel = world(new THREE.MeshStandardMaterial({ transparent: true }));
  const nearFrame = new THREE.Mesh(steel('near', 0.055), nearSteel);
  nearFrame.renderOrder = 20;
  nearFrame.layers.set(1);
  scene.add(nearFrame);

  // Wire mesh.
  const wire = wireTexture(0.16, 0.075);
  const wireMat = (): THREE.MeshStandardMaterial => world(new THREE.MeshStandardMaterial({ map: wire, transparent: true, side: THREE.DoubleSide, depthWrite: false, metalness: 0.4, roughness: 0.6 }));
  const farWire = wireMat();
  const nearWire = wireMat();
  for (const wall of ['far', 'left', 'right', 'near'] as Wall[]) {
    const m = onWall(new THREE.Mesh(panes(meshRects(wall)), wall === 'near' ? nearWire : farWire), wall);
    m.renderOrder = wall === 'near' ? 21 : 6;
    m.layers.set(1);
    scene.add(m);
  }

  // Glass: a real mirror image of the court, stronger at a glancing angle, plus a sheen and polished edges.
  const glassShader = {
    name: 'glass',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uCalm: shared.uCalm, uChill: shared.uChill, uHit: { value: new THREE.Vector3() }, uAge: { value: 9 }, mirror: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix; attribute vec2 pane; varying vec4 vR; varying vec2 vPane; varying vec2 vM; varying vec3 vW; varying vec3 vN;
      void main() {
        vR = textureMatrix * vec4(position, 1.0); vPane = pane; vM = uv;
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color, uHit; uniform sampler2D tDiffuse; uniform float uCalm, uAge, mirror; uniform vec3 uChill; varying vec4 vR; varying vec2 vPane, vM; varying vec3 vW, vN;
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
        vec3 c = r * f * 0.85 + color * (0.022 + sheen) + color * vec3(1.26, 1.3, 1.0) * edge * 0.32;
        c += color * vec3(1.76, 1.42, 1.0) * max(0.0, ripple) * 0.45;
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
    // Mirrors show the court and the players only: no crowd, no mirrors in mirrors, and bodies with few triangles.
    const reflected = m.getReflectionCamera.bind(m);
    m.getReflectionCamera = (c) => {
      const r = reflected(c);
      r.layers.set(0);
      r.layers.enable(MIRRORED);
      return r;
    };
    const mat = m.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.uniforms.uCalm = shared.uCalm;
    mat.uniforms.uChill = shared.uChill;
    m.renderOrder = 5;
    m.layers.set(1);
    // The same pane without a mirror image, for slower phones.
    const image = mat.uniforms.tDiffuse!.value as THREE.Texture;
    mat.uniforms.tDiffuse!.value = null;
    const plainMat = mat.clone();
    mat.uniforms.tDiffuse!.value = image;
    plainMat.uniforms.uCalm = shared.uCalm;
    plainMat.uniforms.uChill = shared.uChill;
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
    uniforms: { o: { value: 1 }, color: { value: new THREE.Color() } },
    vertexShader: 'attribute vec2 pane; varying vec2 vP; varying vec2 vM; void main() { vP = pane; vM = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float o; uniform vec3 color; varying vec2 vP, vM; void main() {
      vec2 e = min(vP, 1.0 - vP); float edge = 1.0 - smoothstep(0.0, 0.015, min(e.x, e.y));
      float s = smoothstep(0.75, 0.95, sin((vM.x * 0.8 + vM.y) * 1.25 + 0.6));
      gl_FragColor = vec4(color * vec3(1.4, 1.25, 1.0) * (edge * 0.16 + s * 0.02), 1.0) * o; }`,
  })), 'near');
  nearGlass.renderOrder = 20;
  nearGlass.layers.set(1);
  scene.add(nearGlass);

  // Net.
  const tape = world(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }));
  const net = new THREE.Mesh(netSheet(), world(new THREE.MeshStandardMaterial({ map: wireTexture(0.09, 0.13), color: '#0b1326', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
  net.renderOrder = 7;
  scene.add(net, new THREE.Mesh(netTape(), world(tape)));
  scene.add(new THREE.Mesh(netPosts(), steelMat));

  const weather = buildWeather(scene);
  // Players have a soft shadow for every lamp. In a mirror nobody sees more than their colours.
  const plainMat = world(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.9 }), { still: true });
  const shadows = Array.from({ length: SHADOWS }, (_, i) => ({ m: new THREE.Matrix4(), mat: shadowMaterial('#000000', 0, i + 1) }));
  const cast = new Set<{ mesh: THREE.Mesh; m: THREE.Matrix4 }>();
  const blob = glowTexture([[0, 'rgba(0,4,24,.75)'], [0.5, 'rgba(0,4,24,.32)'], [1, 'rgba(0,4,24,0)']]);
  const under: { mesh: THREE.Mesh; bone: THREE.Bone }[] = [];
  const ballGeo = new THREE.IcosahedronGeometry(0.033, 2);
  const ball = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: '#e6f23c', emissive: '#cfe000', emissiveIntensity: 1.5, roughness: 0.6 }));
  const ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
  ballShadow.renderOrder = 4;
  scene.add(ballShadow);

  const gaze = new THREE.Vector3();

  let venue: Venue | null = null;
  let here: CourtId | null = null;
  /** Puts another place around the court. */
  const move = (at: CourtId): void => {
    if (venue) {
      scene.remove(venue.group);
      discard(venue.group);
      venue.turf.dispose();
    }
    const v = VENUES[at]();
    venue = v;
    here = at;
    scene.add(v.group);
    wet.map = v.turf;
    wet.needsUpdate = true;
    line.material.color.set(v.line.color);
    line.material.emissive.set(v.line.emissive);
    line.material.emissiveIntensity = v.line.glow;
    for (const m of [steelMat, nearSteel]) {
      m.color.set(v.steel.color);
      m.metalness = v.steel.metalness;
      m.roughness = v.steel.roughness;
    }
    farWire.color.set(v.wire.color);
    nearWire.color.set(v.wire.color);
    farWire.opacity = v.wire.opacity;
    for (const m of mirrorMats) (m.uniforms.color!.value as THREE.Color).set(v.glass);
    (nearGlass.material.uniforms.color!.value as THREE.Color).set(v.glass);
    tape.emissive.set(v.tape.emissive);
    tape.emissiveIntensity = v.tape.glow;
    background.set(v.background);
    fog.color.set(v.fog);
    lamps.forEach((l, i) => l.color.set(v.lamps[i]!.color));
    around.color.set(v.around[0]);
    around.groundColor.set(v.around[1]);
    around.intensity = v.around[2];
    shared.uChill.value.setRGB(...v.chill);
    reflect(v);
    for (const s of shadows) s.mat.color.set(v.shadows.color);
    face();
  };
  /** Which end of the place is behind them, and from where the light falls. */
  let swapped = false;
  const face = (): void => {
    const v = venue!;
    const k = swapped ? -1 : 1;
    const yaw = swapped ? Math.PI : 0;
    v.group.rotation.y = turf.rotation.y = scene.environmentRotation.y = yaw;
    v.turn?.(swapped);
    lamps.forEach((l, i) => {
      const [x, y, z] = v.lamps[i]!.at;
      l.position.set(k * x, y, k * z);
    });
    shadows.forEach((s, i) => {
      const from = v.shadows.from[i];
      s.mat.visible = from !== undefined;
      if (from) s.m.copy(flatten(new THREE.Vector3(k * from[0], from[1], k * from[2]), 0.012));
    });
    for (const { mesh, m } of cast) {
      mesh.matrix.copy(m);
      mesh.matrixWorldNeedsUpdate = true;
    }
    weather.turn(swapped);
  };

  const evening = (e: Evening, at: CourtId): void => {
    if (at !== here) move(at);
    const v = venue!;
    v.evening?.(e);
    // A wet floor holds the light of the lamps.
    const shine = e.indoor ? 0 : Math.min(1, e.damp * 1.3);
    wet.roughness = 0.95 - 0.55 * shine;
    wet.envMapIntensity = 0.3 + 0.5 * shine;
    // Clouds take the sun away, and with it the shadows.
    const sun = v.day && !e.indoor ? 1 - 0.8 * smooth((e.damp - 0.1) / 0.5) : 1;
    lamps.forEach((l, i) => { l.intensity = v.lamps[i]!.strength * (i === 0 ? sun : 1); });
    for (const s of shadows) s.mat.opacity = v.shadows.dark * sun;
    if (v.shade) v.shade.material.opacity = sun;
    weather.set(e, v.day ? 'day' : e.indoor ? 'roof' : 'night');
  };

  /** When everybody who watches last looked at the ball. */
  let seen = 0;

  return {
    ball,
    evening,
    turn(now) {
      if (now === swapped) return false;
      swapped = now;
      face();
      return true;
    },
    get grade() {
      return venue!.grade;
    },
    get day() {
      return venue!.day ?? false;
    },
    weather,
    player(f) {
      const clothes = wardrobe(f.look);
      const body = figureMesh(f, [clothes.body, clothes.hair]);
      body.layers.set(1);
      const image = figureMesh(f, plainMat, f.few);
      image.layers.set(MIRRORED);
      const parts: THREE.Mesh[] = [body, image];
      const mine: { mesh: THREE.Mesh; m: THREE.Matrix4 }[] = [];
      for (const s of shadows) {
        const mesh = figureMesh(f, s.mat, f.few);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(s.m);
        const one = { mesh, m: s.m };
        cast.add(one);
        mine.push(one);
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
        for (const one of mine) cast.delete(one);
        under.splice(under.indexOf(spot), 1);
        mesh.geometry.dispose();
        mesh.material.dispose();
        f.geometry.dispose();
        f.few.dispose();
        clothes.dispose();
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
      // Heads follow the ball a little later than eyes do.
      const k = swapped ? -1 : 1;
      const dt = shared.uTime.value - seen;
      seen = shared.uTime.value;
      shared.uBall.value.lerp(gaze.set(k * f.ball.x, f.ball.y, k * f.ball.z), 1 - Math.exp(-7 * dt));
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
      nearWire.opacity = venue!.wire.near * (1 - hide);
      nearGlass.material.uniforms.o!.value = 1 - 0.8 * hide;
      venue!.update?.(hide);
      // From inside the court the end behind us can be looked at, and stands in nobody's way.
      venue!.ends.forEach((end, i) => { end.visible = (i === 1) === swapped || eye.z < 9.5; });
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
