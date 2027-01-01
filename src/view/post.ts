/** One small post chain: bloom from bright parts, or a tilt-shift blur, plus grading. And the look of a film for the front page: `cinema`. */
import * as THREE from 'three';

/** What makes a place look like itself. */
export interface Grade { bloom: number; vignette: number; exposure: number; lift: THREE.ColorRepresentation }

export interface PostOptions extends Grade {
  threshold: number;
  /** Blur above and below these heights of the screen (0 bottom, 1 top); null switches it off. */
  tilt: { low: number; high: number; soft: number } | null;
  grain: number;
}

/**
 * One point of the picture that is not a number, is endless or is absurdly bright would light up everything around it, and on some phones it would stay
 * white or black itself. Nothing here gets brighter than about 7, not even a lamp. This looks at the bits, in which all of those are higher than those of
 * 64: a phone may leave out a comparison of numbers that it thinks always comes out the same.
 */
export const VALID = /* glsl */ `
  bool valid(vec3 c) { return all(lessThan(floatBitsToUint(c) & uvec3(0x7fffffffu), uvec3(0x42800000u))); }
`;

/** How a film is shot: metres to what is sharp, and how quickly the rest gets blurred; 0 keeps everything sharp. */
export interface Lens { focus: number; aperture: number }

/** Points that are looked at around every point of a blurred background, and how far away they are at the most, as a part of the height. */
const TAPS = 28;
const BLUR = 0.018;
/** And how much grain a film has. */
const GRAIN = 0.028;

/** Metres from the camera to a point of the picture, and how far out of focus that is, from 0 to 1. */
const AWAY = /* glsl */ `
      uniform sampler2D depth; uniform vec2 range; uniform float focus, aperture;
      float away(vec2 p) { float d = texture2D(depth, p).r * 2.0 - 1.0; return 2.0 * range.x * range.y / (range.y + range.x - d * (range.y - range.x)); }
      float soft(float z) { return clamp(aperture * abs(1.0 / focus - 1.0 / z) - 0.1, 0.0, 1.0); }`;

/**
 * What a film camera adds. The background is blurred by how far it is from what is sharp, and whatever is sharp never spreads over it. That is a lot of
 * work, so it is done on a picture of half the size, and only what is out of focus is taken from there. `a` says where something blurred stands in front.
 */
const BLURRED = /* glsl */ `
      uniform sampler2D map; uniform vec2 size; varying vec2 vUv;${VALID}${AWAY}
      void main() {
        float z = away(vUv), own = soft(z), n = 0.0, before = 0.0;
        vec3 c = vec3(0.0);
        for (int i = 0; i < ${TAPS}; i++) {
          float r = sqrt(float(i) / ${TAPS}.0), turn = float(i) * 2.39996;
          vec2 p = vUv + vec2(cos(turn) * size.y / size.x, sin(turn)) * r * ${BLUR};
          vec3 d = texture2D(map, p).rgb;
          if (!valid(d)) continue;
          float there = away(p), k = soft(there);
          float counts = i == 0 ? 1.0 : smoothstep(r - 0.12, r + 0.02, there < z ? k : min(k, own));
          c += min(d, vec3(6.0)) * counts;
          n += counts;
          before += there < z * 0.9 ? counts : 0.0;
        }
        gl_FragColor = vec4(c / max(n, 1.0), clamp(before / ${TAPS}.0 * 2.0, 0.0, 1.0));
      }`;
/** Lamps leave a line of light to either side. */
const FLARE = /* glsl */ `
      uniform sampler2D map; varying vec2 vUv;
      void main() {
        vec3 c = vec3(0.0);
        for (int i = -16; i <= 16; i++) { float x = float(i) / 16.5; c += texture2D(map, vUv + vec2(x * 0.33, 0.0)).rgb * (1.0 - abs(x)); }
        gl_FragColor = vec4(c / 16.5 * vec3(0.2, 0.36, 0.78), 1.0);
      }`;
/** The parts of the last step that only a film has. Dark is a little blue where light is a little warm. */
const CINEMA = {
  head: `uniform sampler2D blurred, flare;${AWAY}`,
  blur: /* glsl */ `
        if (aperture > 0.0) {
          vec4 q = texture2D(blurred, vUv);
          c = mix(c, q.rgb, max(q.a, smoothstep(0.02, 0.22, soft(away(vUv)))));
        }`,
  flare: 'c += texture2D(flare, vUv).rgb;',
  tone: /* glsl */ `
        float light = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(vec3(light), c, 0.94) * mix(vec3(0.84, 0.98, 1.1), vec3(1.08, 1.0, 0.9), smoothstep(0.05, 0.7, light));
        c = clamp(c, 0.0, 1.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.45);`,
};

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The last step: everything together, with the colours of the place. */
const mixer = (film: boolean): string => /* glsl */ `
      uniform sampler2D map, a, b; uniform float bloom, exposure, vignette, grain, aspect; uniform vec4 tilt; uniform vec3 lift; varying vec2 vUv;${VALID}
      vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
${film ? CINEMA.head : ''}
      void main() {
        // Exactly this point: between two points, a bad one would shine through in the one next to it.
        ivec2 last = textureSize(map, 0) - 1, at = min(ivec2(gl_FragCoord.xy), last);
        vec3 c = texelFetch(map, at, 0).rgb;
        if (!valid(c)) {
          // Such a point looks like the ones around it.
          float n = 0.0;
          c = vec3(0.0);
          for (int i = 0; i < 9; i++) {
            vec3 d = texelFetch(map, clamp(at + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), last), 0).rgb;
            if (valid(d)) { c += d; n += 1.0; }
          }
          c /= max(n, 1.0);
        }
${film ? CINEMA.blur : ''}
        vec3 s = texture2D(a, vUv).rgb;
        vec3 w = texture2D(b, vUv).rgb;
        float t = max(smoothstep(tilt.x, tilt.x - tilt.z, vUv.y), smoothstep(tilt.y, tilt.y + tilt.z, vUv.y)) * tilt.w;
        c = mix(c, mix(s, w, t * 0.6), smoothstep(0.0, 0.35, t));
        c += (s * 0.55 + w * 0.75) * bloom;
${film ? CINEMA.flare : ''}
        vec2 q = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.4), 1.0);
        c *= 1.0 - vignette * smoothstep(0.25, 0.95, length(q) * 1.45);
        c = film(c * exposure + lift * 0.02);
${film ? CINEMA.tone : ''}
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) * grain;
      }`;

export class Post {
  readonly target: THREE.WebGLRenderTarget;
  private readonly small: THREE.WebGLRenderTarget[];
  private readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.Camera();
  private readonly down: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly mix: THREE.ShaderMaterial;
  /** Only there while a film is shown, because it needs to know how far away everything is. */
  private film: { target: THREE.WebGLRenderTarget; half: THREE.WebGLRenderTarget; line: THREE.WebGLRenderTarget; blurred: THREE.ShaderMaterial; flare: THREE.ShaderMaterial; mix: THREE.ShaderMaterial } | null = null;
  readonly lens: Lens = { focus: 5, aperture: 0 };
  private readonly o: PostOptions;
  soft = true;
  /** Whether what is out of focus in a film is blurred: that is the most work of all of it. */
  blurs = true;

  constructor(o: PostOptions) {
    this.o = o;
    const small = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
    this.small = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, small));
    const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
    this.down = mat({ map: { value: null }, px: { value: new THREE.Vector2() }, threshold: { value: o.threshold } }, /* glsl */ `
      uniform sampler2D map; uniform vec2 px; uniform float threshold; varying vec2 vUv;${VALID}
      vec3 from(vec2 at) { vec3 c = texture2D(map, vUv + px * at).rgb; return valid(c) ? clamp(c, 0.0, 8.0) : vec3(0.0); }
      void main() {
        vec3 c = (from(vec2(-1., -1.)) + from(vec2(1., -1.)) + from(vec2(-1., 1.)) + from(vec2(1., 1.))) * 0.25;
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * (threshold > 0.0 ? max(0.0, l - threshold) / max(l, 1e-4) : 1.0), 1.0);
      }`);
    this.blur = mat({ map: { value: null }, step: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform sampler2D map; uniform vec2 step; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(map, vUv).rgb * 0.227;
        c += (texture2D(map, vUv + step * 1.385).rgb + texture2D(map, vUv - step * 1.385).rgb) * 0.316;
        c += (texture2D(map, vUv + step * 3.231).rgb + texture2D(map, vUv - step * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.mix = mat({ ...this.looks(o) }, mixer(false));
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  private looks(o: PostOptions): Record<string, THREE.IUniform> {
    return {
      map: { value: null }, a: { value: null }, b: { value: null }, bloom: { value: o.bloom }, exposure: { value: o.exposure },
      tilt: { value: new THREE.Vector4(o.tilt?.low ?? -9, o.tilt?.high ?? 9, o.tilt?.soft ?? 1, 0) },
      vignette: { value: o.vignette }, grain: { value: o.grain }, lift: { value: new THREE.Color(o.lift) }, aspect: { value: 1 },
    };
  }

  /** The look of a film from now on, or that of the game again. */
  cinema(on: boolean): void {
    if (on === (this.film !== null)) return;
    if (!on) {
      const { target, half, line, blurred, flare, mix } = this.film!;
      target.depthTexture!.dispose();
      for (const x of [target, half, line, blurred, flare, mix]) x.dispose();
      this.film = null;
      return;
    }
    const { width, height } = this.target;
    const depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedInt248Type);
    depthTexture.format = THREE.DepthStencilFormat;
    const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true, depthTexture });
    const plain = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const [half, line] = [plain(), plain()];
    const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
    const sees = { depth: { value: depthTexture }, range: { value: new THREE.Vector2(0.3, 160) }, focus: { value: 5 }, aperture: { value: 0 } };
    const own = this.looks(this.o);
    // The colours of the place go on as they are.
    for (const k of ['bloom', 'vignette', 'exposure', 'lift', 'aspect', 'tilt'] as const) own[k] = this.mix.uniforms[k]!;
    own.grain = { value: GRAIN };
    this.film = {
      target, half, line,
      blurred: mat({ map: { value: target.texture }, size: { value: new THREE.Vector2(1, 1) }, ...sees }, BLURRED),
      flare: mat({ map: { value: null } }, FLARE),
      mix: mat({ ...own, ...sees, blurred: { value: half.texture }, flare: { value: line.texture } }, mixer(true)),
    };
    this.size(width, height);
  }

  grade(g: Grade): void {
    const u = this.mix.uniforms;
    u.bloom!.value = g.bloom;
    u.vignette!.value = g.vignette;
    u.exposure!.value = g.exposure;
    (u.lift!.value as THREE.Color).set(g.lift);
  }

  /** Turns the lights up or down: 1 is as the place has it. Until the next `grade`. */
  light(much: number, { exposure }: Grade): void {
    this.mix.uniforms.exposure!.value = exposure * much;
  }

  size(w: number, h: number): void {
    this.target.setSize(w, h);
    this.small.forEach((t, i) => t.setSize(Math.max(1, Math.ceil(w / (i < 2 ? 4 : 12))), Math.max(1, Math.ceil(h / (i < 2 ? 4 : 12)))));
    this.mix.uniforms.aspect!.value = w / h;
    if (!this.film) return;
    const { target, half, line, blurred } = this.film;
    target.setSize(w, h);
    half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    line.setSize(this.small[0]!.width, this.small[0]!.height);
    (blurred.uniforms.size!.value as THREE.Vector2).set(w, h);
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.scene, this.cam);
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, tilt: number): void {
    const target = this.film?.target ?? this.target;
    const mix = this.film?.mix ?? this.mix;
    r.setRenderTarget(target);
    r.clear();
    r.render(scene, camera);
    const [a, a2, b, b2] = this.small as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
    const soften = (from: THREE.WebGLRenderTarget, x: THREE.WebGLRenderTarget, y: THREE.WebGLRenderTarget, threshold: number): void => {
      this.down.uniforms.map!.value = from.texture;
      this.down.uniforms.threshold!.value = threshold;
      (this.down.uniforms.px!.value as THREE.Vector2).set(1 / from.width, 1 / from.height);
      this.pass(r, this.down, x);
      for (const [src, dst, dx, dy] of [[x, y, 1, 0], [y, x, 0, 1]] as const) {
        this.blur.uniforms.map!.value = src.texture;
        (this.blur.uniforms.step!.value as THREE.Vector2).set(dx / x.width, dy / x.height);
        this.pass(r, this.blur, dst);
      }
    };
    soften(target, a, a2, this.o.threshold);
    soften(a, b, b2, 0);
    mix.uniforms.map!.value = target.texture;
    mix.uniforms.a!.value = a.texture;
    mix.uniforms.b!.value = b.texture;
    (mix.uniforms.tilt!.value as THREE.Vector4).w = this.soft && this.o.tilt ? tilt : 0;
    if (this.film) this.develop(r, camera, this.film, a);
    this.pass(r, mix, null);
  }

  /** What a film needs before its last step. */
  private develop(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, { half, line, blurred, flare }: NonNullable<Post['film']>, glow: THREE.WebGLRenderTarget): void {
    // The same ones as those of the last step.
    const { range, focus, aperture } = blurred.uniforms;
    (range!.value as THREE.Vector2).set(camera.near, camera.far);
    focus!.value = Math.max(0.1, this.lens.focus);
    aperture!.value = this.blurs ? this.lens.aperture : 0;
    if (aperture!.value > 0) this.pass(r, blurred, half);
    flare.uniforms.map!.value = glow.texture;
    this.pass(r, flare, line);
  }
}
