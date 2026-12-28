/** What the players are made of for the light: skin, cloth with folds, seams and prints, and faces with their hair. */
import * as THREE from 'three';
import { bodies, facePictures, paint } from './bodies.ts';
import { dyeOf, skinOf, tintOf } from './faces.ts';
import type { Figure } from './figure.ts';
import { world } from './fx.ts';
import { printTexture } from './print.ts';

const texture = (image: ImageBitmap | undefined, color: boolean): THREE.Texture => {
  const t = new THREE.Texture(image);
  t.flipY = false;
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (image) t.needsUpdate = true;
  return t;
};

let shared: { skin: THREE.Texture; folds: THREE.Texture; crowd: THREE.Texture; blank: THREE.Texture } | null = null;

/** These pictures are the same for everybody, so they are on the graphics card once. */
function textures(): NonNullable<typeof shared> {
  if (shared) return shared;
  const p = paint();
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  shared = { skin: texture(p?.skin, true), folds: texture(p?.folds, false), crowd: texture(p?.crowd, true), blank };
  return shared;
}

/** The picture with everybody's face on it, small, for whoever watches. */
export const crowdPicture = (): THREE.Texture => textures().crowd;

/** Somebody's face on the graphics card. It is there from the first moment, but without a face until its picture is in. */
interface Portrait { map: THREE.Texture; folds: THREE.Texture; users: number }
const portraits = new Map<string, Portrait>();
/** How many faces stay on the card when nobody on court has them. */
const KEEP = 3;

function portrait(name: string): Portrait {
  let had = portraits.get(name);
  if (!had) {
    const spot = (color: readonly [number, number, number, number], light: boolean): THREE.Texture => {
      const t = new THREE.DataTexture(new Uint8Array(color), 1, 1);
      if (light) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const { skin } = bodies().faces[name]!;
    const c = new THREE.Color(...skin).convertLinearToSRGB();
    had = { map: spot([c.r * 255, c.g * 255, c.b * 255, 0], true), folds: spot([128, 128, 255, 255], false), users: 0 };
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
  const [map, folds] = await facePictures(name).catch(() => facePictures(name)).catch(() => [null, null]);
  if (!map || !folds || portraits.get(name) !== p) return;
  const old = [p.map, p.folds];
  p.map = texture(map, true);
  p.folds = texture(folds, false);
  for (const t of old) t.dispose();
  for (const l of listeners) l(name);
}
const listeners = new Set<(name: string) => void>();

/** Takes the faces off the card that nobody has had for a while. */
function tidy(): void {
  const idle = [...portraits].filter(([, p]) => p.users === 0);
  for (const [name, p] of idle.slice(0, Math.max(0, idle.length - KEEP))) {
    portraits.delete(name);
    for (const t of [p.map, p.folds]) {
      t.dispose();
      if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close();
    }
  }
}

const VERTEX = /* glsl */ `
  attribute vec4 stuff; attribute vec2 print; varying vec4 vStuff; varying vec2 vPrint;
`;
/** Less light gets to where the body or its clothes are in the way. Lamps get there a little better than the sky. */
const SHADE = /* glsl */ `
  float dim = gl_FrontFacing ? vStuff.x : 0.45;
  reflectedLight.indirectDiffuse *= dim;
  reflectedLight.indirectSpecular *= dim;
  reflectedLight.directDiffuse *= mix(1.0, smoothstep(0.0, 0.75, dim), 0.6);
  reflectedLight.directSpecular *= smoothstep(0.1, 0.7, dim);
`;

/** Light goes a little way into skin and comes out red: the edge between light and shadow is soft on a face. */
export const SOFT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
  `vec3 round_ = saturate((dot(geometryNormal, directLight.direction) + vec3(0.42, 0.2, 0.14)) / vec3(1.42, 1.2, 1.14)) * directLight.color;
  reflectedLight.directDiffuse += mix(irradiance, round_, step(0.4, vStuff.w)) * diffuseBRDF`,
);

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
export interface Wardrobe { body: THREE.MeshStandardMaterial; head: THREE.MeshStandardMaterial; dispose(): void }

export function wardrobe({ look, face }: Pick<Figure, 'look' | 'face'>): Wardrobe {
  const t = textures();
  const print = look.print ? printTexture(look) : null;
  const uniforms = { uPrint: { value: print ?? t.blank }, uTrim: { value: new THREE.Color(look.trim) }, uCollar: { value: new THREE.Color(look.collar ?? look.shirt) } };
  const common = { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 } as const;
  // On the picture of the bodies is how light something is compared to its colour, up to twice as much, and how far the hem or the collar is.
  const body = also(world(new THREE.MeshStandardMaterial({ map: t.skin, normalMap: t.folds, ...common }), { still: true }), 'body', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = `varying vec4 vStuff; varying vec2 vPrint;
      uniform sampler2D uPrint; uniform vec3 uTrim, uCollar;\n${s.fragmentShader}`
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat edge = gl_FrontFacing ? sampledDiffuseColor.a : 0.5;\ndiffuseColor.a = 1.0;')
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
        diffuseColor.rgb = cloth * folds_;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStuff.y;')
      .replace('#include <lights_physical_pars_fragment>', SOFT)
      .replace('#include <aomap_fragment>', SHADE);
  });

  const known = bodies().faces[face]!;
  const p = portrait(face);
  p.users++;
  const dye = dyeOf(known, look.hairColor);
  const own = {
    uTint: { value: tintOf(known, look.skin) }, uSkin: { value: skinOf(known, look.skin) }, uDye: { value: dye.color }, uMuch: { value: dye.much },
    uHairs: { value: new THREE.Vector3(...known.hair_).dot(new THREE.Vector3(0.2126, 0.7152, 0.0722)) },
  };
  // On the picture of a face is how much of it is hair, and between loose hair how much of it is there.
  const head = also(world(new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.folds, alphaTest: 0.45, alphaToCoverage: true, ...common }), { still: true }), 'head', (s) => {
    Object.assign(s.uniforms, own);
    s.fragmentShader = `varying vec4 vStuff; varying vec2 vPrint;
      uniform vec3 uTint, uSkin, uDye; uniform float uMuch, uHairs;\n${s.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `
        bool loose = vStuff.z > 0.99, eye = vStuff.z > 0.9 && !loose;
        float hair = eye ? 0.0 : loose ? 1.0 : diffuseColor.a;
        vec3 seen = diffuseColor.rgb;
        // Another colour of hair keeps the light and dark of every hair.
        vec3 dyed = uDye * pow(clamp(dot(seen, vec3(0.2126, 0.7152, 0.0722)) / uHairs, 0.05, 6.0), 0.65);
        diffuseColor.rgb = eye ? seen : mix(seen * uTint, mix(seen, dyed, uMuch), hair);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSkin, eye || loose ? 0.0 : clamp(vStuff.z / ${(200 / 255).toFixed(4)}, 0.0, 1.0));
        diffuseColor.a = loose ? diffuseColor.a : 1.0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vStuff.y, 0.72, hair);')
      .replace('#include <lights_physical_pars_fragment>', SOFT.replace('step(0.4, vStuff.w)', '(vStuff.z > 0.9 ? 0.0 : 1.0)'))
      // Hair hardly shines, or the sky would make it grey.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 1.0 - 0.75 * hair;')
      // A lock of hair is as light as the head it lies on, from both sides.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (loose) normal = normalize(vNormal);')
      .replace('#include <aomap_fragment>', SHADE.replace('gl_FrontFacing', '(gl_FrontFacing || hair > 0.5)'));
  });
  const arrived = (name: string): void => {
    if (name !== face) return;
    head.map = p.map;
    head.normalMap = p.folds;
  };
  listeners.add(arrived);
  return {
    body, head,
    dispose() {
      listeners.delete(arrived);
      body.dispose();
      head.dispose();
      print?.dispose();
      p.users--;
      tidy();
    },
  };
}
