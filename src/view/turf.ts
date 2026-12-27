/** The turf from close by: threads with sand between them, much finer than the picture of the whole court. From far away they are gone. */
import * as THREE from 'three';

/** How much of the floor one tile of threads covers, in metres. */
const TILE = 0.62;

function threads(): THREE.DataTexture {
  const n = 256;
  const at = new Float32Array(n * n).fill(0.4);
  let s = 77;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  // Short threads that lie more or less the same way, over each other, and then grains of sand.
  for (let i = 0; i < 5200; i++) {
    const [x, y, turn, long, light] = [rnd() * n, rnd() * n, 1.57 + (rnd() - 0.5) * 1.9, 7 + 15 * rnd(), 0.22 + 0.62 * rnd()];
    for (let k = 0; k < long; k += 0.7) {
      const bend = turn + 0.5 * (k / long);
      const p = (Math.floor(y + Math.sin(bend) * k) & (n - 1)) * n + (Math.floor(x + Math.cos(bend) * k) & (n - 1));
      at[p] = light * (0.75 + (0.45 * k) / long);
    }
  }
  for (let i = 0; i < 1500; i++) at[Math.floor(rnd() * n * n)] = 0.75 + 0.35 * rnd();
  const mean = at.reduce((a, b) => a + b, 0) / at.length;
  const px = new Uint8Array(4 * n * n);
  // Half of the scale is what the picture of the court says.
  at.forEach((v, i) => px.fill(Math.max(0, Math.min(255, Math.round((127.5 * v) / mean))), 4 * i, 4 * i + 4));
  const t = new THREE.DataTexture(px, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const uThreads = { value: null as THREE.Texture | null };

/** Threads on a floor that lies flat, in the measures of its own geometry. */
export function threaded<T extends THREE.Material>(m: T): T {
  const [first, name] = [m.onBeforeCompile, m.customProgramCacheKey()];
  uThreads.value ??= threads();
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    s.uniforms.uThreads = uThreads;
    s.vertexShader = `varying vec2 vThread;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\nvThread = position.xz / ${TILE};`);
    // Twice, at sizes that never meet, so that no tile can be seen.
    s.fragmentShader = `uniform sampler2D uThreads; varying vec2 vThread;\n${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= texture2D(uThreads, vThread).r * (0.6 + 0.8 * texture2D(uThreads, vThread.yx * 0.37).r) * 2.0;`);
  };
  m.customProgramCacheKey = () => `${name}threads`;
  return m;
}
