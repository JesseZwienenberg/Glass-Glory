/** What the players are made of for the light: skin with stubble and brows, cloth with folds, seams and prints, and hair. */
import * as THREE from 'three';
import { paint } from './bodies.ts';
import { isWoman, real, type Look } from './figure.ts';
import { world } from './fx.ts';
import { printTexture } from './print.ts';

let shared: { skin: THREE.Texture; folds: THREE.Texture; hair: THREE.Texture; blank: THREE.Texture } | null = null;

/** The pictures are the same for everybody, so they are on the graphics card once. */
function textures(): NonNullable<typeof shared> {
  if (shared) return shared;
  const of = (image: ImageBitmap | undefined, color: boolean): THREE.Texture => {
    const t = new THREE.Texture(image);
    t.flipY = false;
    t.anisotropy = 4;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (image) t.needsUpdate = true;
    return t;
  };
  const p = paint();
  const folds = of(p?.folds, false);
  folds.channel = 1;
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  shared = { skin: of(p?.skin, true), folds, hair: of(p?.hair, true), blank };
  return shared;
}

/** The picture with the skin, eyes and shoes on it. */
export const skinPicture = (): THREE.Texture => textures().skin;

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

/** Skin and clothes in the first place, hair in the second. */
export interface Wardrobe { body: THREE.MeshStandardMaterial; hair: THREE.MeshStandardMaterial; dispose(): void }

export function wardrobe(look: Look): Wardrobe {
  const t = textures();
  const print = look.print ? printTexture(look) : null;
  const uniforms = {
    uPrint: { value: print ?? t.blank },
    uTrim: { value: new THREE.Color(look.trim) },
    uCollar: { value: new THREE.Color(look.collar ?? look.shirt) },
    uHair: { value: real(look.hairColor, 0.42) },
    /** How much shaven hair shows on the head, and how much beard. */
    uGrow: { value: new THREE.Vector2(look.hair === 'bald' ? 0.1 : 0.75, look.beard && !isWoman(look) ? 0.86 : 0.1) },
  };
  const body = also(world(new THREE.MeshStandardMaterial({ map: t.skin, normalMap: t.folds, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 }), { still: true }), 'body', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = `varying vec4 vStuff; varying vec2 vPrint;
      uniform sampler2D uPrint; uniform vec3 uTrim, uCollar, uHair; uniform vec2 uGrow;\n${s.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        diffuseColor.rgb *= vStuff.w * 4.0;
        float grow = sampledDiffuseColor.a * 4.0 - 3.01;
        diffuseColor.a = 1.0;
        grow = max(smoothstep(0.08, 1.0, grow) * uGrow.x, smoothstep(0.08, 0.9, -grow) * uGrow.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHair * 0.7, grow);
        // A stripe along every hem, the collar, and a seam next to them.
        float edge = gl_FrontFacing ? vStuff.z : 0.5, soft = max(fwidth(edge), 0.004);
        diffuseColor.rgb = mix(uTrim, diffuseColor.rgb, smoothstep(0.13 - soft, 0.13 + soft, edge));
        diffuseColor.rgb = mix(diffuseColor.rgb, uCollar, smoothstep(0.84 - soft, 0.84 + soft, edge));
        diffuseColor.rgb *= 1.0 - 0.3 * (smoothstep(0.02 + soft, 0.0, abs(edge - 0.15)) + smoothstep(0.02 + soft, 0.0, abs(edge - 0.825)));
        // The front is on the left half of the print and the back on the right.
        if (vPrint.y > 0.0 && vPrint.y < 1.0) {
          float at = fract(vPrint.x), half_ = floor(vPrint.x);
          vec4 ink = texture2D(uPrint, vec2((clamp(at, 0.005, 0.995) + half_) * 0.5, 1.0 - vPrint.y));
          if (vPrint.x > 0.0 && vPrint.x < 2.0) diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStuff.y;')
      .replace('#include <lights_physical_pars_fragment>', SOFT)
      .replace('#include <aomap_fragment>', SHADE);
  });
  const hair = also(world(new THREE.MeshStandardMaterial({ map: t.hair, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, envMapIntensity: 0.35 }), { still: true }), 'hair', (s) => {
    s.fragmentShader = `varying vec4 vStuff; varying vec2 vPrint;\n${s.fragmentShader}`
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vStuff.w * 4.0;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStuff.y;')
      .replace('#include <aomap_fragment>', SHADE);
  });
  return {
    body, hair,
    dispose() {
      body.dispose();
      hair.dispose();
      print?.dispose();
    },
  };
}
