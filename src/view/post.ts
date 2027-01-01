/** One small post chain: bloom from bright parts, or a tilt-shift blur, plus grading. */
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

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Post {
  readonly target: THREE.WebGLRenderTarget;
  private readonly small: THREE.WebGLRenderTarget[];
  private readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.Camera();
  private readonly down: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly mix: THREE.ShaderMaterial;
  private readonly o: PostOptions;
  soft = true;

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
    this.mix = mat({
      map: { value: null }, a: { value: null }, b: { value: null }, bloom: { value: o.bloom }, exposure: { value: o.exposure },
      tilt: { value: new THREE.Vector4(o.tilt?.low ?? -9, o.tilt?.high ?? 9, o.tilt?.soft ?? 1, 0) },
      vignette: { value: o.vignette }, grain: { value: o.grain }, lift: { value: new THREE.Color(o.lift) }, aspect: { value: 1 },
    }, /* glsl */ `
      uniform sampler2D map, a, b; uniform float bloom, exposure, vignette, grain, aspect; uniform vec4 tilt; uniform vec3 lift; varying vec2 vUv;${VALID}
      vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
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
        vec3 s = texture2D(a, vUv).rgb;
        vec3 w = texture2D(b, vUv).rgb;
        float t = max(smoothstep(tilt.x, tilt.x - tilt.z, vUv.y), smoothstep(tilt.y, tilt.y + tilt.z, vUv.y)) * tilt.w;
        c = mix(c, mix(s, w, t * 0.6), smoothstep(0.0, 0.35, t));
        c += (s * 0.55 + w * 0.75) * bloom;
        vec2 q = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.4), 1.0);
        c *= 1.0 - vignette * smoothstep(0.25, 0.95, length(q) * 1.45);
        c = film(c * exposure + lift * 0.02);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) * grain;
      }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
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
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.scene, this.cam);
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, tilt: number): void {
    r.setRenderTarget(this.target);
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
    soften(this.target, a, a2, this.o.threshold);
    soften(a, b, b2, 0);
    this.mix.uniforms.map!.value = this.target.texture;
    this.mix.uniforms.a!.value = a.texture;
    this.mix.uniforms.b!.value = b.texture;
    (this.mix.uniforms.tilt!.value as THREE.Vector4).w = this.soft && this.o.tilt ? tilt : 0;
    this.pass(r, this.mix, null);
  }
}
