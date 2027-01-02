/** The court itself: glass with true reflections, steel, wire, net and lines, and the light on it. What stands around it is a `Venue`. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { gate, glassRects, lines, meshRects, netPosts, netSheet, netTape, onWall, panes, steel, wireTexture, type Steel, type Wall } from './court.ts';
import type { CourtId } from '../data/courts.ts';
import { figureMesh, type Figure } from './figure.ts';
import { HALF_LENGTH, HALF_WIDTH, netHeight } from '../sim/court.ts';
import { CALM_GLSL, glowTexture, shared, world } from './fx.ts';
import { buildLamplight, shaded } from './lamplight.ts';
import { endBit, lampBit, type Side } from './solids.ts';
import { bend, type Dent } from './netting.ts';
import type { Grade } from './post.ts';
import { buildWeather, type Evening, type Weather } from './weather.ts';
import { drapes } from './drape.ts';
import { crowdPicture, wardrobe } from './skin.ts';
import { mix, smooth, type P3 } from './space.ts';
import { threaded } from './turf.ts';
import { VENUES } from './venues/index.ts';
import { givesWay } from './venues/next-door.ts';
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
  /** 1 when the camera looks at the floor beside the court. */
  beside: number;
  /** The camera can be anywhere, also outside the court on any side of it. */
  roams: boolean;
  /** The film crew has it, for a few seconds. */
  crew: boolean;
}

/** A player in the scene, with shadows: `group.visible` hides everything at once. */
export interface Entry { group: THREE.Group; leave: () => void }

export interface Hall {
  ball: THREE.Mesh;
  /** Lets the net give where a ball has hit it. */
  net(dent: Dent | null): void;
  /** Puts a player on court; the result takes them off again. */
  player(f: Figure): Entry;
  update(f: Frame): void;
  /** Draws the shadows as everybody stands now. Has to be done before the picture itself. */
  light(): void;
  /** Where it is, the sky or the roof, and how wet it is. */
  evening(e: Evening, at: CourtId): void;
  /** Turns everything around the court by half a turn, for when the pairs have changed ends: we stay on the near side. True when that is new. */
  turn(swapped: boolean): boolean;
  /** How the picture of this place is finished. */
  readonly grade: Grade;
  /** What a ball meets around the court, in a film in which the pairs play at the other end or not: whatever can be seen now, and with `lamps` also the ones over the court. */
  around(swapped: boolean, lamps: boolean): Side;
  /** The colour of the light of this place, for what belongs to it but stands somewhere else. */
  readonly accent: string;
  /** By day the floor is light, and what shines needs more than its shine. */
  readonly day: boolean;
  readonly weather: Pick<Weather, 'wind' | 'update'>;
  /** 2 is everything, 1 lighter, 0 lightest. */
  quality(level: number): void;
}

/** Without a post in front of it the joint between two panes is one thin line: half its width in metres, and how much is left of the bright edge beside it. */
const SEAM = 0.003;
const THIN = 0.35;
/** What only the mirrors see. */
const MIRRORED = 2;

/** Everything a venue has made for itself goes with it, but not the picture that spectators share with the players. */
function discard(o: THREE.Object3D): void {
  o.traverse((x) => {
    if (x instanceof THREE.InstancedMesh) x.dispose();
    if (!(x instanceof THREE.Mesh || x instanceof THREE.Sprite)) return;
    // All sprites share one geometry that belongs to Three.js.
    if (x instanceof THREE.Mesh) x.geometry.dispose();
    const m = x.material as THREE.Material & { map?: THREE.Texture | null };
    if (m.map !== crowdPicture()) m.map?.dispose();
    m.dispose();
  });
}

/** From 0 to 1: a lamp here would hang in front of the court for a camera at `eye`, because what is right behind it is our floor. */
function covers(eye: THREE.Vector3, x: number, y: number, z: number): number {
  const over = eye.y - y;
  if (over < 0.2) return 0;
  const k = y / over;
  return smooth((HALF_WIDTH + LAMP - Math.abs(x + (x - eye.x) * k)) / LAMP) * smooth((HALF_LENGTH + LAMP - Math.abs(z + (z - eye.z) * k)) / LAMP);
}
/** From this far from the net on a camera stands behind an end of the court. */
const BEHIND = 9.5;
/** How many metres further the haze starts for a camera that is low and far away. */
const CLEAR = 22;
/** How far beside the court that still counts, because a lamp is wide and players are tall, in metres. */
const LAMP = 3;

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

  // Dry turf hardly shines, and what little it does is the same everywhere. That is a lot cheaper to draw, for something that fills half of the picture.
  const dry = threaded(shaded(world(new THREE.MeshLambertMaterial({ emissive: new THREE.Color(0.026, 0.026, 0.026) }))));
  const wet = threaded(shaded(world(new THREE.MeshStandardMaterial())));
  const turf = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(10, 20).rotateX(-Math.PI / 2), dry);
  scene.add(turf);
  const line = new THREE.Mesh(lines(0.075), shaded(world(new THREE.MeshStandardMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }))));
  scene.add(line);

  const steelMat = world(new THREE.MeshStandardMaterial());
  // What a camera looks through is hardly there: our own end, and any other one while it can be anywhere.
  const thin = (): THREE.MeshStandardMaterial => world(new THREE.MeshStandardMaterial({ transparent: true }));
  const thinSteel: Record<Wall, THREE.MeshStandardMaterial> = { far: thin(), left: thin(), right: thin(), near: thin() };
  /** Every piece of steel and glass, for a place with and without posts between the panes. */
  const built: ((framed: boolean) => void)[] = [];
  const frame = (part: Steel, k?: number): THREE.Mesh<THREE.BufferGeometry, THREE.Material> => {
    const [open, posts] = [steel(part, false, k), steel(part, true, k)];
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(open, steelMat);
    built.push((framed) => { m.geometry = framed ? posts : open; });
    scene.add(m);
    return m;
  };
  const frames = { far: frame('far'), left: frame('left'), right: frame('right') };
  const nearFrames = { near: frame('near', 0.055), left: frame('nearLeft', 0.055), right: frame('nearRight', 0.055) };
  // Around the gates, where a place has a colour for that. They fade along with the steel.
  const gates = (['left', 'right'] as const).map((wall) => {
    const m = new THREE.Mesh(gate(wall), world(new THREE.MeshStandardMaterial()));
    scene.add(m);
    return { m, wall };
  });
  for (const m of Object.values(nearFrames)) {
    m.material = thinSteel.near;
    m.renderOrder = 20;
    m.layers.set(1);
  }

  // Wire mesh.
  const wire = wireTexture(0.08, 0.075);
  const wireMat = (): THREE.MeshStandardMaterial => world(new THREE.MeshStandardMaterial({ map: wire, transparent: true, side: THREE.DoubleSide, depthWrite: false, metalness: 0.4, roughness: 0.6 }));
  const wires: Record<Wall, THREE.MeshStandardMaterial> = { far: wireMat(), left: wireMat(), right: wireMat(), near: wireMat() };
  for (const wall of ['far', 'left', 'right', 'near'] as Wall[]) {
    const m = onWall(new THREE.Mesh(panes(meshRects(wall)), wires[wall]), wall);
    m.renderOrder = wall === 'near' ? 21 : 6;
    m.layers.set(1);
    scene.add(m);
  }

  // Glass: a real mirror image of the court, stronger at a glancing angle, plus a sheen and polished edges.
  const glassShader = {
    name: 'glass',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uCalm: shared.uCalm, uChill: shared.uChill, uHit: { value: new THREE.Vector3() }, uAge: { value: 9 }, mirror: { value: 1 }, seam: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix; attribute vec2 pane; varying vec4 vR; varying vec2 vPane; varying vec2 vM; varying vec3 vW; varying vec3 vN;
      void main() {
        vR = textureMatrix * vec4(position, 1.0); vPane = pane; vM = uv;
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color, uHit; uniform sampler2D tDiffuse; uniform float uCalm, uAge, mirror, seam; uniform vec3 uChill; varying vec4 vR; varying vec2 vPane, vM; varying vec3 vW, vN;
      void main() {
        vec3 v = normalize(cameraPosition - vW);
        float f = 0.12 + 0.88 * pow(max(0.0, 1.0 - abs(dot(v, vN))), 3.0);
        vec4 q = vR;
        float d = distance(vW, uHit);
        float ripple = exp(-uAge * 9.0) * exp(-d * 1.5) * sin(d * 9.0 - uAge * 60.0);
        q.xy += ripple * 0.035 * q.w;
        vec3 r = texture2DProj(tDiffuse, q).rgb * mirror;
        vec2 e = min(vPane, 1.0 - vPane);
        float edge = 1.0 - smoothstep(0.0, 0.022, min(e.x / seam, e.y * 1.4));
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
    const [g, tight] = [panes(glassRects(wall), 0.012), panes(glassRects(wall), SEAM)];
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
    built.push((framed) => {
      m.geometry = plain.geometry = framed ? g : tight;
      mat.uniforms.seam!.value = plainMat.uniforms.seam!.value = framed ? 1 : THIN;
    });
    mirrors.push(m);
    mirrorMats.push(mat, plainMat);
    stands.set(m, plain);
    scene.add(m, plain);
  }
  const nearPanes = [panes(glassRects('near'), SEAM), panes(glassRects('near'), 0.012)] as const;
  const nearGlass = onWall(new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(nearPanes[1], new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { o: { value: 1 }, seam: { value: 1 }, color: { value: new THREE.Color() } },
    vertexShader: 'attribute vec2 pane; varying vec2 vP; varying vec2 vM; void main() { vP = pane; vM = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float o, seam; uniform vec3 color; varying vec2 vP, vM; void main() {
      vec2 e = min(vP, 1.0 - vP); float edge = 1.0 - smoothstep(0.0, 0.015, min(e.x / seam, e.y));
      float s = smoothstep(0.75, 0.95, sin((vM.x * 0.8 + vM.y) * 1.25 + 0.6));
      gl_FragColor = vec4(color * vec3(1.4, 1.25, 1.0) * (edge * 0.16 + s * 0.02), 1.0) * o; }`,
  })), 'near');
  built.push((framed) => {
    nearGlass.geometry = nearPanes[framed ? 1 : 0];
    nearGlass.material.uniforms.seam!.value = framed ? 1 : THIN;
  });
  nearGlass.renderOrder = 20;
  nearGlass.layers.set(1);
  scene.add(nearGlass);

  // Net.
  const tape = world(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }));
  const net = new THREE.Mesh(netSheet(100, 8), world(new THREE.MeshStandardMaterial({ map: wireTexture(0.045, 0.15), color: '#0b1326', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })));
  net.renderOrder = 7;
  let hangs = true;
  scene.add(net, new THREE.Mesh(netTape(), world(tape)));
  // Letters on the net, once for each side of it. They are on the same sheet, so they give along with it.
  const prints = [THREE.FrontSide, THREE.BackSide].map((side) => {
    const m = new THREE.Mesh(net.geometry, world(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, side, depthWrite: false })));
    m.renderOrder = 7;
    m.visible = false;
    scene.add(m);
    return m;
  });
  const print = (map: THREE.Texture | undefined): void => prints.forEach((m, i) => {
    m.material.map?.dispose();
    m.material.map = null;
    m.visible = !!map;
    if (!map) return;
    const own = map.clone();
    own.repeat.set((i ? -1 : 1) / (2 * HALF_WIDTH), 1 / netHeight(0));
    own.offset.x = 0.5;
    m.material.map = own;
    m.material.needsUpdate = true;
  });
  const postMat = world(new THREE.MeshStandardMaterial());
  scene.add(new THREE.Mesh(netPosts(), postMat));

  const weather = buildWeather(scene);
  // Players have a soft shadow for every lamp. In a mirror nobody sees more than their colours.
  const lamplight = buildLamplight(renderer, scene);
  const plainMat = world(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.9 }), { still: true });
  const blob = glowTexture([[0, 'rgba(0,4,24,.75)'], [0.5, 'rgba(0,4,24,.32)'], [1, 'rgba(0,4,24,0)']]);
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
    for (const m of [dry, wet]) {
      m.map = v.turf;
      m.needsUpdate = true;
    }
    line.material.color.set(v.line.color);
    line.material.emissive.set(v.line.emissive);
    line.material.emissiveIntensity = v.line.glow;
    for (const m of [steelMat, postMat, ...Object.values(thinSteel)]) {
      m.color.set(v.steel.color);
      m.metalness = v.steel.metalness;
      m.roughness = v.steel.roughness;
    }
    for (const f of built) f(!!v.framed);
    lamplight.framed(!!v.framed);
    if (v.posts) postMat.color.set(v.posts);
    for (const { m } of gates) {
      m.visible = !!v.gates;
      if (v.gates) m.material.color.set(v.gates);
    }
    print(v.print);
    v.print?.dispose();
    for (const w of Object.values(wires)) w.color.set(v.wire.color);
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
    lamplight.set(v.shadows.from.map(([x, y, z]) => [k * x, y, k * z] as const), v.shadows.color);
    weather.turn(swapped);
  };

  const evening = (e: Evening, at: CourtId): void => {
    if (at !== here) move(at);
    const v = venue!;
    v.evening?.(e);
    // A wet floor holds the light of the lamps.
    const shine = e.indoor ? 0 : Math.min(1, e.damp * 1.3);
    turf.material = shine > 0 ? wet : dry;
    wet.roughness = 0.95 - 0.55 * shine;
    wet.envMapIntensity = 0.3 + 0.5 * shine;
    // Clouds take the sun away, and with it the shadows.
    const sun = v.day && !e.indoor ? 1 - 0.8 * smooth((e.damp - 0.1) / 0.5) : 1;
    lamps.forEach((l, i) => { l.intensity = v.lamps[i]!.strength * (i === 0 ? sun : 1); });
    lamplight.dark(v.shadows.dark * sun);
    if (v.shade) v.shade.material.opacity = sun;
    weather.set(e, v.day ? 'day' : e.indoor && !v.open ? 'roof' : 'night', v.horizon);
  };

  /** What isn't drawn now: the end behind the camera, and the lamps that make way for it. */
  let unseen = 0;
  /** When everybody who watches last looked at the ball. */
  let seen = 0;

  return {
    ball,
    evening,
    net(dent) {
      if (dent || !hangs) hangs = bend(net.geometry, dent);
    },
    turn(now) {
      if (now === swapped) return false;
      swapped = now;
      face();
      return true;
    },
    get grade() {
      return venue!.grade;
    },
    get accent() {
      return venue!.accent ?? venue!.around[0];
    },
    around: (now, lamps) => venue!.solids.around(now, lamps ? unseen : venue!.heads.reduce((all, _, i) => all | lampBit(i), unseen)),
    get day() {
      return venue!.day ?? false;
    },
    weather,
    player(f) {
      const clothes = wardrobe(f);
      drapes(clothes.body, f.drape, true);
      drapes(clothes.head, f.drape, false);
      const body = figureMesh(f, [clothes.body, clothes.head, ...(clothes.lens ? [clothes.lens] : [])]);
      body.layers.set(1);
      const image = figureMesh(f, plainMat, f.few);
      image.layers.set(MIRRORED);
            const group = new THREE.Group();
      group.add(body, image);
      scene.add(group);
      const dark = lamplight.add(f, group);
      const leave = (): void => {
        // It may be in another scene by now: see `opening`.
        group.removeFromParent();
        dark();
        f.geometry.dispose();
        f.few.dispose();
        clothes.dispose();
        f.skeleton.dispose();
      };
      return { group, leave };
    },
    update(f: Frame) {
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
      // One that is low as well, as on television, has the whole far end in the picture: there the haze starts behind it.
      const stands = f.camera.position.length();
      const clear = CLEAR * smooth((14 - f.camera.position.y) / 4) * smooth((stands - 18) / 6);
      fog.near = Math.max(30, stands + 4) + clear;
      fog.far = fog.near + 32;
      const hide = Math.max(f.calm, f.top);
      // From right behind the glass a post would stand in front of whoever is filmed.
      const eye = f.camera.position;
      const against = eye.y < 3 && eye.z > 10 && eye.z < 14;
      // Wire between the camera and the court is hardly there. That is our own end, unless the camera can be anywhere.
      const { wire } = venue!;
      const out: Record<Wall, number> = f.roams ? { far: -10 - eye.z, near: eye.z - 10, left: -5 - eye.x, right: eye.x - 5 } : { far: -9, near: 9, left: -9, right: -9 };
      for (const wall of ['far', 'left', 'right', 'near'] as const) wires[wall].opacity = mix(wire.opacity, wire.near * (1 - hide), smooth(out[wall] + 0.5));
      // And so is its steel, above all from low and close by: there a post can cover a whole player.
      const through = (wall: Wall): number => (f.roams ? smooth(out[wall] + 0.5) : 0);
      const thinned = mix(0.15, 0.5, smooth((eye.y - 2) / 3));
      for (const wall of ['far', 'left', 'right', 'near'] as const) thinSteel[wall].opacity = mix(1, thinned, through(wall));
      if (!f.roams) thinSteel.near.opacity = against ? 0.12 : 0.7 - 0.5 * hide;
      for (const wall of ['far', 'left', 'right'] as const) {
        frames[wall].material = through(wall) > 0 ? thinSteel[wall] : steelMat;
        frames[wall].renderOrder = through(wall) > 0 ? 20 : 0;
      }
      for (const { m, wall } of gates) {
        const { opacity } = thinSteel[wall];
        if (m.material.transparent !== opacity < 1) m.material.needsUpdate = true;
        m.material.transparent = opacity < 1;
        m.material.opacity = opacity;
        m.renderOrder = opacity < 1 ? 20 : 0;
      }
      for (const wall of ['left', 'right'] as const) nearFrames[wall].material = f.roams ? thinSteel[wall] : thinSteel.near;
      nearGlass.material.uniforms.o!.value = 1 - 0.8 * hide;
      venue!.update?.(hide, eye);
      // The lamps closest to a high camera would hang in front of whoever runs there.
      const lit = Math.max(1e-3, 1 - f.beside);
      unseen = 0;
      // From inside the court the end behind us can be looked at, and stands in nobody's way.
      venue!.ends.forEach((end, i) => {
        const ours = (i === 1) !== swapped;
        end.visible = (ours ? eye.z : -eye.z) < BEHIND && !(ours && venue!.flat && f.top > 0);
        if (!end.visible) unseen |= endBit(i ? 1 : -1);
      });
      venue!.heads.forEach((h, i) => {
        const { y } = h.position;
        const [x, z] = swapped ? [-h.position.x, -h.position.z] : [h.position.x, h.position.z];
        // Those on the side of a free camera only stand in the way, also with the post or the arm that they hang on.
        const ours = (x * eye.x + z * eye.z) / (Math.hypot(eye.x, eye.z) || 1);
        const near = Math.max(smooth((ours - 2.5) / 1.5), smooth((eye.y - y + 1) / 1.5) * smooth((ours + 2) / 2));
        const seen = f.roams ? 1 - Math.max(near, covers(eye, x, y, z)) : z > 0 ? lit : 1;
        h.scale.setScalar(Math.max(1e-3, seen));
        if (seen < 0.5 || !h.parent!.visible) unseen |= lampBit(i);
      });
      // A camera can stand behind the glass of the court next door. From there it is only a hint, so that nothing bounces off thin air.
      for (const s of venue!.screens ?? []) {
        s.fade(givesWay(s.at, s.side > 0 !== swapped ? eye.x : -eye.x, eye.y, f.crew));
      }
    },
    light: lamplight.draw,
    quality(level) {
      mirrors.forEach((m, i) => {
        const on = level === 2 || (level === 1 && i === 0);
        m.visible = on;
        stands.get(m)!.visible = !on;
      });
    },
  };
}
