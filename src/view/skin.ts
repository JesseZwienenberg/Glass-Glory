/** What the players are made of for the light: skin, cloth with folds, seams and prints, and faces with their hair. */
import * as THREE from 'three';
import { facePictures, infoOf, marksPicture, paint } from './bodies.ts';
import { dyeOf, facialColorOf, skinOf, tintOf } from './faces.ts';
import { FACIAL, ON_ARM, SLEEVE, type Figure } from './figure.ts';
import { world } from './fx.ts';
import { printTexture } from './print.ts';

/** A picture with colours, one with directions, or one with a single number for every place. */
const texture = (image: ImageBitmap | undefined, kind: 'color' | 'folds' | 'number'): THREE.Texture => {
  const t = new THREE.Texture(image);
  t.flipY = false;
  t.anisotropy = 4;
  if (kind === 'color') t.colorSpace = THREE.SRGBColorSpace;
  if (kind === 'number') t.format = THREE.RedFormat;
  if (image) t.needsUpdate = true;
  return t;
};

let shared: Record<'skin' | 'edge' | 'folds' | 'crowd' | 'blank', THREE.Texture> | null = null;

/** These pictures are the same for everybody, so they are on the graphics card once. */
function textures(): NonNullable<typeof shared> {
  if (shared) return shared;
  const p = paint();
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  shared = { skin: texture(p?.skin, 'color'), edge: texture(p?.edge, 'number'), folds: texture(p?.folds, 'folds'), crowd: texture(p?.crowd, 'color'), blank };
  return shared;
}

/** The picture with everybody's face on it, small, for whoever watches. */
export const crowdPicture = (): THREE.Texture => textures().crowd;

/** Somebody's face on the graphics card. It is there from the first moment, but without a face until its picture is in. */
interface Portrait { map: THREE.Texture; hair: THREE.Texture; folds: THREE.Texture; users: number }
const portraits = new Map<string, Portrait>();
/** How many faces stay on the card when nobody on court has them. */
const KEEP = 3;

function portrait(name: string): Portrait {
  let had = portraits.get(name);
  if (!had) {
    const spot = (color: readonly [number, number, number], light = false): THREE.Texture => {
      const t = new THREE.DataTexture(new Uint8Array([...color, 255]), 1, 1);
      if (light) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const { skin } = infoOf(name)!;
    const c = new THREE.Color(...skin).convertLinearToSRGB();
    had = { map: spot([c.r * 255, c.g * 255, c.b * 255], true), hair: spot([0, 0, 0]), folds: spot([128, 128, 255]), users: 0 };
    portraits.set(name, had);
    if (paint()) void bring(name, had);
  }
  // The last one used is at the end.
  portraits.delete(name);
  portraits.set(name, had);
  return had;
}

async function bring(name: string, p: Portrait): Promise<void> {
  // Twice, because the connection may be gone for a moment.
  const [map, hair, folds] = await facePictures(name).catch(() => facePictures(name)).catch(() => [null, null, null]);
  if (!map || !hair || !folds || portraits.get(name) !== p) return;
  const old = [p.map, p.hair, p.folds];
  p.map = texture(map, 'color');
  p.hair = texture(hair, 'number');
  p.folds = texture(folds, 'folds');
  for (const t of old) t.dispose();
  for (const l of listeners) l(name);
}
const listeners = new Set<(name: string) => void>();

/** Done when the picture of a face is on the card, or can't be had. */
export const faceThere = (name: string): Promise<void> => {
  const p = portrait(name);
  return new Promise((done) => {
    if (!(p.map instanceof THREE.DataTexture)) return done();
    const end = (x?: string): void => {
      if (x !== undefined && x !== name) return;
      listeners.delete(end);
      clearTimeout(late);
      done();
    };
    const late = setTimeout(end, 4000);
    listeners.add(end);
  });
};

/** Takes the faces off the card that nobody has had for a while. */
function tidy(): void {
  const idle = [...portraits].filter(([, p]) => p.users === 0);
  for (const [name, p] of idle.slice(0, Math.max(0, idle.length - KEEP))) {
    portraits.delete(name);
    for (const t of [p.map, p.hair, p.folds]) {
      t.dispose();
      if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close();
    }
  }
}

/** Facial hair and tattoos, which go over any face. Fetched when the first one who has any comes on court, and until then there is nothing on it. */
const marks: { map: THREE.Texture | null; asked: boolean } = { map: null, asked: false };
function bringMarks(): void {
  if (marks.asked || !paint()) return;
  marks.asked = true;
  void marksPicture().catch(() => marksPicture()).then((image) => {
    marks.map = texture(image, 'number');
    for (const l of listeners) l('');
  }, () => { marks.asked = false; });
}

/**
 * Where that is on the picture of a face, in dots of the 1024 x 1024 that all of them share, and how `tools/bodies/marks.py` has laid it out: two parts next to each other
 * and three below each other, each 512 x 256.
 */
const MARKS = /* glsl */ `
  #define PART(at, x, y) texture2D(uMarks, (clamp(at, 0.01, 0.99) + vec2(x, y)) / vec2(2.0, 3.0)).r
  #define WITHIN(at) (step(0.01, at.x) * step(at.x, 0.99) * step(0.01, at.y) * step(at.y, 0.99))
  vec2 dots = vec2(vMapUv.x * uWide, vMapUv.y) * 1024.0;
  vec2 jaw = (dots - vec2(256.0, 316.0)) / vec2(512.0, 256.0);
  // Both sides of the neck lie next to each other.
  vec2 neck = (vec2(abs(dots.x - 512.0) + 512.0, dots.y) - vec2(612.0, 476.0)) / 256.0;
  // Where the skin goes on under the collar the picture is a few streaks.
  float ink = uInk * (1.0 - smoothstep(0.35, 0.7, vStuff.z)) * WITHIN(neck) * PART(vec2((clamp(neck.x, 0.01, 0.99) + step(512.0, dots.x)) * 0.5, neck.y), 0.0, 2.0);
  // And one that goes all around it, from behind to behind.
  vec2 round_ = vec2(dots.x, dots.y - 400.0) / vec2(1024.0, 340.0);
  ink = max(ink, uRound * (1.0 - hair) * step(round_.x, 1.0) * step(0.0, round_.y) * step(round_.y, 1.0) * PART(0.02 + 0.96 * round_, 1.0, 2.0));
  vec3 covers = uFacial * vec3(PART(jaw, 0.0, 0.0), PART(jaw, 1.0, 0.0), PART(jaw, 0.0, 1.0));
  // A little skin between dark hairs already makes them brown.
  float grows = smoothstep(0.05, 1.0, 1.0 - (1.0 - covers.x) * (1.0 - covers.y) * (1.0 - covers.z)) * WITHIN(jaw);
  if (!eye && !loose) {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.05, 0.08, 0.11) + vec3(0.004, 0.006, 0.009), 0.92 * ink);
    diffuseColor.rgb = mix(diffuseColor.rgb, uFacialColor * (0.45 + 1.1 * PART(jaw, 1.0, 1.0)), 0.94 * grows);
    hair = max(hair, grows);
  }
`;

/** A compression sleeve: tight cloth with a hem at both ends and a wider band that holds it above the elbow. The skin of the arm is where it stops. */
const ON = /* glsl */ `
  float sleeved = 0.0;
  if (vPrint.x < ${(ON_ARM + 0.5).toFixed(1)}) {
    float up = vPrint.y, fine = max(fwidth(up), 0.003);
    vec2 ends = vec2(${SLEEVE.map((x) => x.toFixed(3)).join(', ')});
    sleeved = smoothstep(ends.x - fine, ends.x + fine, up) * (1.0 - smoothstep(ends.y - fine, ends.y + fine, up));
    float line = 2.0 - smoothstep(0.008, 0.008 + fine, abs(up - ends.x - 0.05)) - smoothstep(0.008, 0.008 + fine, abs(up - ends.y + 0.15));
    float edge_ = 1.0 - smoothstep(0.0, 0.03, min(up - ends.x, ends.y - up));
    vec3 worn = uSleeve * (1.0 - 0.35 * edge_) * mix(1.0, uSleeve.g > 0.3 ? 0.72 : 2.2, min(line, 1.0));
    // Of the light and dark on the skin below only the muscles are seen.
    folds_ = mix(folds_, vec3(mix(1.0, dot(folds_, vec3(0.333)), 0.6)), sleeved);
    cloth = mix(uBare, worn, sleeved);
  }
`;

const VERTEX = /* glsl */ `
  attribute vec4 stuff; attribute vec2 print; varying vec4 vStuff; varying vec2 vPrint;
`;
/**
 * Less light gets to where the body or its clothes are in the way. Lamps get there a little better than the sky. Skin hands light on to skin, most of
 * all red: without that, eyes lie in dark holes. What a triangle hands on can be a little below zero or above one at its edge, above all when it is small
 * and far away. A power of something below zero is not a number, and one such point lights up everything around it on a phone, so that is cut off first.
 */
const SHADE = /* glsl */ `
  float dim = gl_FrontFacing ? clamp(vStuff.x, 0.004, 1.0) : 0.45;
  vec3 gets = mix(vec3(dim), pow(vec3(dim), vec3(0.56, 0.62, 0.66)), step(0.4, vStuff.w));
  reflectedLight.indirectDiffuse *= gets;
  reflectedLight.indirectSpecular *= dim;
  reflectedLight.directDiffuse *= mix(vec3(1.0), smoothstep(0.0, 0.75, gets), 0.6);
  reflectedLight.directSpecular *= smoothstep(0.1, 0.7, dim);
`;

/** Light goes a little way into skin and comes out red: the edge between light and shadow is soft on a face. */
export const SOFT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
  `vec3 round_ = saturate((dot(geometryNormal, directLight.direction) + vec3(0.5, 0.41, 0.37)) / vec3(1.5, 1.41, 1.37)) * directLight.color;
  reflectedLight.directDiffuse += mix(irradiance, round_, step(0.4, vStuff.w)) * diffuseBRDF`,
);

/** The light of a hall and the film on top of it make skin redder than it is, like that of a wax figure. This takes as much away before. */
const PALE = /* glsl */ `
  if (vStuff.w > 0.4) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, 0.85);
`;

/** Adds to what a material already does before it is made. */
function also<T extends THREE.Material>(m: T, key: string, change: (s: THREE.WebGLProgramParametersWithUniforms) => void): T {
  const [first, name] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    s.vertexShader = VERTEX + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = stuff; vPrint = print;');
    change(s);
  };
  m.customProgramCacheKey = () => name + key;
  return m;
}

/** Skin and clothes in the first place, the head in the second. */
export interface Wardrobe {
  body: THREE.MeshStandardMaterial; head: THREE.MeshStandardMaterial;
  /** What somebody with glasses looks through. */
  lens: THREE.MeshStandardMaterial | null;
  dispose(): void;
}

/** How much of what is behind it a lens takes away, and its colour. Where it shines it is there all the way. */
const LENSES = { clear: { opacity: 0.07, color: '#dfe8ee' }, sport: { opacity: 0.44, color: '#1c232b' } } as const;
function lensOf(kind: keyof typeof LENSES): THREE.MeshStandardMaterial {
  const m = world(new THREE.MeshStandardMaterial({ ...LENSES[kind], transparent: true, depthWrite: false, roughness: 0.12, envMapIntensity: 0.9 }), { still: true });
  const first = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float shines = clamp(max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)), 0.0, 1.0);
      diffuseColor.a = max(diffuseColor.a, 0.8 * shines);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lens';
  return m;
}

export function wardrobe({ look, face, mood, moves, lenses }: Pick<Figure, 'look' | 'face' | 'mood' | 'moves' | 'lenses'>): Wardrobe {
  const t = textures();
  const print = look.print ? printTexture(look) : null;
  const uniforms = { uEdge: { value: t.edge }, uPrint: { value: print ?? t.blank }, uTrim: { value: new THREE.Color(look.trim) }, uCollar: { value: new THREE.Color(look.collar ?? look.shirt) }, uMood: { value: mood }, uMoves: { value: moves } };
  const sleeve = look.sleeve !== undefined;
  const arm = { uSleeve: { value: new THREE.Color(look.sleeve) }, uBare: { value: skinOf(infoOf(face)!, look.skin) } };
  const common = { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 } as const;
  // On the picture of the bodies is how light something is compared to its colour, up to twice as much. Another one says how far the hem or the collar is.
  const body = also(world(new THREE.MeshStandardMaterial({ map: t.skin, normalMap: t.folds, ...common }), { still: true }), sleeve ? 'sleeved' : 'body', (s) => {
    Object.assign(s.uniforms, uniforms, sleeve ? arm : {});
    // The hand without the racket closes.
    s.vertexShader = `attribute vec4 fistGo, fistTurn; uniform vec3 uMood, uMoves;\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + 2.0 * uMood.z * fistTurn.xyz);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += uMood.z * uMoves.z * fistGo.xyz;');
    s.fragmentShader = `varying vec4 vStuff; varying vec2 vPrint;
      uniform sampler2D uEdge, uPrint; uniform vec3 uTrim, uCollar${sleeve ? ', uSleeve, uBare' : ''};\n${s.fragmentShader}`
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat edge = gl_FrontFacing ? texture2D(uEdge, vMapUv).r : 0.5;')
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 cloth = vColor.rgb, folds_ = diffuseColor.rgb * 2.0;
        // A stripe along every hem, the collar, and a seam next to them.
        float soft = max(fwidth(edge), 0.004);
        cloth = mix(uTrim, cloth, smoothstep(0.13 - soft, 0.13 + soft, edge));
        cloth = mix(cloth, uCollar, smoothstep(0.84 - soft, 0.84 + soft, edge));
        cloth *= 1.0 - 0.3 * (smoothstep(0.02 + soft, 0.0, abs(edge - 0.15)) + smoothstep(0.02 + soft, 0.0, abs(edge - 0.825)));
        // The front is on the left half of the print and the back on the right.
        if (vPrint.y > 0.0 && vPrint.y < 1.0) {
          float at = fract(vPrint.x), half_ = floor(vPrint.x);
          vec4 ink = texture2D(uPrint, vec2((clamp(at, 0.005, 0.995) + half_) * 0.5, 1.0 - vPrint.y));
          if (vPrint.x > 0.0 && vPrint.x < 2.0) cloth = mix(cloth, ink.rgb, ink.a);
        }
        ${sleeve ? ON : ''}
        diffuseColor.rgb = cloth * folds_;${PALE}`)
      .replace('#include <roughnessmap_fragment>', sleeve ? 'float roughnessFactor = mix(vStuff.y, 0.8, sleeved);' : 'float roughnessFactor = vStuff.y;')
      .replace('#include <lights_physical_pars_fragment>', SOFT)
      .replace('#include <aomap_fragment>', SHADE);
  });

  const known = infoOf(face)!;
  const p = portrait(face);
  p.users++;
  const dye = dyeOf(known, look.hairColor);
  const own = {
    uHair: { value: p.hair }, uTint: { value: tintOf(known, look.skin) }, uSkin: { value: skinOf(known, look.skin) }, uDye: { value: dye.color }, uMuch: { value: dye.much },
    uMood: { value: mood }, uMoves: { value: moves },
    uHairs: { value: new THREE.Vector3(...known.hair_).dot(new THREE.Vector3(0.2126, 0.7152, 0.0722)) },
  };
  // Next to the picture of a face is one of how much of it is hair, and of loose hair how much of it is there.
  const marked = !!look.facial || !!look.tattoo;
  if (marked) bringMarks();
  const facial = look.facial ? FACIAL.indexOf(look.facial) : -1;
  const over = {
    uMarks: { value: marks.map ?? t.blank }, uWide: { value: known.wide }, uInk: { value: look.tattoo === 'neck' ? 1 : 0 }, uRound: { value: look.tattoo === 'whole neck' ? 1 : 0 },
    uFacial: { value: new THREE.Vector3(...[0, 1, 2].map((i) => (facial >= i ? 1 : 0))) }, uFacialColor: { value: facialColorOf(known, look) },
  };
  const head = also(world(new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.folds, normalScale: new THREE.Vector2(0.55, 0.55), alphaTest: 0.45, alphaToCoverage: true, ...common }), { still: true }), marked ? 'marked' : 'head', (s) => {
    if (marked) Object.assign(s.uniforms, over);
    Object.assign(s.uniforms, own);
    s.vertexShader = `attribute vec4 joyGo, joyTurn, strainGo, strainTurn; uniform vec3 uMood, uMoves;\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + 2.0 * (uMood.x * joyTurn.xyz + uMood.y * strainTurn.xyz));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += uMood.x * uMoves.x * joyGo.xyz + uMood.y * uMoves.y * strainGo.xyz;')
      // It gets light in a mouth that opens.
      .replace('vPrint = print;', 'vPrint = print;\nvStuff.x = min(1.0, vStuff.x + 0.7 * joyGo.w * smoothstep(0.1, 0.9, uMood.x + uMood.y));');
    s.fragmentShader = `varying vec4 vStuff; varying vec2 vPrint;
      uniform sampler2D uHair; uniform vec3 uTint, uSkin, uDye; uniform float uMuch, uHairs;
      ${marked ? 'uniform sampler2D uMarks; uniform vec3 uFacial, uFacialColor; uniform float uWide, uInk, uRound;' : ''}\n${s.fragmentShader}`
      // From a few metres the small versions of the picture mix the iris with the white around it, and everybody has pale grey eyes: eyes take a larger one.
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, vStuff.z > 0.96 && vStuff.z < 0.99 ? -1.0 : 0.0);')
      .replace('#include <color_fragment>', /* glsl */ `
        bool loose = vStuff.z > 0.99, eye = vStuff.z > 0.9 && !loose;
        float there = texture2D(uHair, vMapUv).r, hair = eye ? 0.0 : loose ? 1.0 : there;
        vec3 seen = diffuseColor.rgb;
        // Another colour of hair keeps the light and dark of every hair.
        vec3 dyed = uDye * pow(clamp(dot(seen, vec3(0.2126, 0.7152, 0.0722)) / uHairs, 0.25, 1.5), 0.65);
        diffuseColor.rgb = eye ? seen : mix(seen * uTint, mix(seen, dyed, uMuch), hair);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSkin, eye || loose ? 0.0 : clamp(vStuff.z / ${(200 / 255).toFixed(4)}, 0.0, 1.0));
        ${marked ? MARKS : ''}
        if (!eye) {${PALE.replace('0.85', '0.85 + 0.07 * hair')}}
        diffuseColor.a = loose ? there : 1.0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vStuff.y + 0.08, 0.72, hair);')
      .replace('#include <lights_physical_pars_fragment>', SOFT.replace('step(0.4, vStuff.w)', '(vStuff.z > 0.96 ? 0.0 : 1.0)'))
      // Hair hardly shines, or the sky would make it grey, and skin shines less than plastic.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= eye ? 1.0 : 0.4 - 0.2 * hair;\nmaterial.specularF90 = eye ? 1.0 : 0.5 - 0.4 * hair;')
      // A lock of hair is as light as the head it lies on, from both sides.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (loose) normal = normalize(vNormal);')
      .replace('#include <aomap_fragment>', SHADE.replace('gl_FrontFacing', '(gl_FrontFacing || hair > 0.5)').replace('step(0.4, vStuff.w)', '(eye ? 1.0 : 1.0 - hair)')
        // No lamp shines into a mouth that is nearly closed, or there is a bright line between the lips.
        .replace('gets), 0.6)', 'gets), eye && vStuff.z < 0.96 ? 1.0 : 0.6)'));
  });
  const arrived = (name: string): void => {
    over.uMarks.value = marks.map ?? t.blank;
    if (name !== face) return;
    head.map = p.map;
    own.uHair.value = p.hair;
    head.normalMap = p.folds;
  };
  listeners.add(arrived);
  const lens = lenses ? lensOf(look.glasses!) : null;
  return {
    body, head, lens,
    dispose() {
      lens?.dispose();
      listeners.delete(arrived);
      body.dispose();
      head.dispose();
      print?.dispose();
      p.users--;
      tidy();
    },
  };
}
