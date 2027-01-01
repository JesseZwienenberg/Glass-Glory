/**
 * Full stands for a big hall. Thousands of people would be millions of triangles, so everybody here is a picture that turns to the camera, taken of the
 * same people as in `watchers.ts` from three sides (`tools/bodies/stands.cjs`): two triangles each, and one draw call for a whole end of the hall.
 */
import * as THREE from 'three';
import { picture } from '../bodies.ts';
import standUrl from '../bodies/stand.webp';
import { world } from '../fx.ts';
import { partOf, type End } from '../solids.ts';
import { dice, onlyDirect, type Place, type Props } from './kit.ts';

/**
 * The picture: so many people, seen from so many degrees to their left, quiet and clapping, `row` pictures in a row. Every one of them shows a piece of the
 * world of `wide` by `tall` metres that starts `low` metres above the floor. Below all that is the same again in black and white: where they are.
 */
export const SHEET = { people: 16, turns: [0, 40, 80], wide: 96 / 88, tall: 112 / 88, low: 0.12, px: 88, row: 12 } as const;
const CELLS = 2 * SHEET.turns.length;
const ROWS = Math.ceil((SHEET.people * CELLS) / SHEET.row);
const SEAT = 0.42;
/** Metres between two people beside each other, and how wide the stairs are. */
const APART = 0.5;
const STAIRS = 1.3;

/** Rows of seats that look at the court. `along` is the axis that they follow: x at an end of the court, z beside it. */
export interface Block {
  along: 'x' | 'z';
  /** On which side of the court, and how far from its middle the first row is. */
  side: -1 | 1;
  at: number;
  /** Where the rows start and stop, and the middles of the stairs in between. */
  from: number;
  to: number;
  stairs: readonly number[];
  /** The floor of the first row, and how much higher and further back every next one is. */
  y: number;
  rows: number;
  rise: number;
  deep: number;
  /** The light on the first row and on the last one. */
  light: readonly [THREE.ColorRepresentation, THREE.ColorRepresentation];
  /** Which share of the seats is taken. */
  full?: number;
}

const VERTEX = /* glsl */ `
  attribute vec4 spot; attribute vec3 corner; uniform float uTime, uCheer;
`;
const TURN = /* glsl */ `
  #include <begin_vertex>
  vec2 away = (vec4(cameraPosition, 1.0) * modelMatrix).xz - spot.xy;
  float yaw = atan(away.x, away.y), seen = mod(yaw - spot.z + PI, PI2) - PI;
  float whose = floor(spot.w), mood = fract(spot.w), glad = smoothstep(0.05 + 0.45 * mood, 0.15 + 0.45 * mood, uCheer);
  // Some get up for a good point, and nobody sits completely still.
  float up = glad * (step(0.72, fract(mood * 7.3)) * 0.34 + 0.03 * sin(uTime * (11.0 + 5.0 * mood) + mood * 50.0));
  transformed.xz = spot.xy + vec2(cos(yaw), -sin(yaw)) * (corner.x + 0.012 * corner.y * sin(uTime * 0.7 + mood * 40.0));
  transformed.y += up;
  float view = step(${THREE.MathUtils.degToRad(22).toFixed(3)}, abs(seen)) + step(${THREE.MathUtils.degToRad(60).toFixed(3)}, abs(seen));
  float cell = whose * ${CELLS}.0 + step(0.5, glad) * ${SHEET.turns.length}.0 + view;
  float across = (corner.x * (seen < 0.0 ? -1.0 : 1.0)) / ${SHEET.wide.toFixed(5)} * 0.98 + 0.5;
  vStand = vec2((mod(cell, ${SHEET.row}.0) + across) / ${SHEET.row}.0, (floor(cell / ${SHEET.row}.0) + 0.99 - 0.98 * corner.y) / ${2 * ROWS}.0);
`;

function material(): THREE.MeshBasicMaterial {
  const map = new THREE.Texture<ImageBitmap>();
  Object.assign(map, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
  // The smooth edges of the picture go into the samples of every point, so nothing has to be drawn in order.
  const m = world(new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, visible: false }));
  let gone = false;
  m.addEventListener('dispose', () => { gone = true; });
  // Twice, because the connection may be gone for a moment. Without it the seats stay empty.
  picture(standUrl).catch(() => picture(standUrl)).then((image) => {
    if (gone) return image.close();
    map.image = image;
    map.needsUpdate = true;
    m.visible = true;
  }).catch(() => {});
  const [first, name] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    s.vertexShader = `varying vec2 vStand;\n${VERTEX}${s.vertexShader}`.replace('#include <begin_vertex>', TURN);
    // The picture is read as a colour, so the part in black and white has to become a share again.
    s.fragmentShader = `varying vec2 vStand;\n${s.fragmentShader}`.replace('#include <map_fragment>', /* glsl */ `
      diffuseColor.rgb *= texture2D(map, vStand).rgb;
      diffuseColor.a = sqrt(texture2D(map, vStand + vec2(0.0, 0.5)).g);`);
  };
  m.customProgramCacheKey = () => `${name}stand`;
  return m;
}

/** Everybody in one part of the hall. */
class Crowd {
  readonly pos: number[] = [];
  readonly spot: number[] = [];
  readonly corner: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];

  add(x: number, y: number, z: number, turn: number, who: number, light: THREE.Color): void {
    const n = this.pos.length / 3;
    for (const [u, v] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const) {
      const across = u * SHEET.wide;
      this.pos.push(x + Math.cos(turn) * across, y + SHEET.low + v * SHEET.tall, z - Math.sin(turn) * across);
      this.spot.push(x, z, turn, who);
      this.corner.push(across, v, 0);
      this.col.push(light.r, light.g, light.b);
    }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  mesh(m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    for (const [name, all, size] of [['position', this.pos, 3], ['spot', this.spot, 4], ['corner', this.corner, 3], ['color', this.col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(all, size));
    g.setIndex(this.idx);
    // They turn, so they reach a little further than their corners say.
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 1;
    return onlyDirect(new THREE.Mesh(g, m));
  }
}

/** Puts these stands around the court: steps and stairs, and people on them. */
export function stands(place: Place, lit: Props, blocks: readonly Block[], look: { step: string; seat: string; stair: readonly [string, string] }): void {
  const rnd = dice(41);
  const crowds = new Map<End, Crowd>();
  for (const b of blocks) lit.whole(() => {
    const across = b.along === 'x';
    const part = across ? (b.side as End) : partOf(b.from, b.to);
    const crowd = crowds.get(part) ?? new Crowd();
    crowds.set(part, crowd);
    const turn = across ? (b.side < 0 ? 0 : Math.PI) : (-b.side * Math.PI) / 2;
    /** A box from `s0` to `s1` along the rows, `d0` to `d1` further back. */
    const put = (s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, color: string): void => {
      const [s, d] = [(s0 + s1) / 2, b.side * (b.at + (d0 + d1) / 2)];
      const [w, deep] = [s1 - s0, d1 - d0];
      lit.box(across ? s : d, (y0 + y1) / 2, across ? d : s, across ? w : deep, y1 - y0, across ? deep : w, color);
    };
    const edges = [b.from, ...b.stairs.flatMap((s) => [s - STAIRS / 2, s + STAIRS / 2]), b.to];
    const [near, far] = b.light.map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color];
    for (let r = 0; r < b.rows; r++) {
      const [y, d] = [b.y + r * b.rise, r * b.deep];
      // Down to the floor, or from aside there would be nothing under them.
      put(b.from, b.to, d, d + b.deep, 0, y, look.step);
      for (const s of b.stairs) {
        put(s - STAIRS / 2, s + STAIRS / 2, d - 0.02, d + b.deep / 2, y - b.rise / 2, y + 0.012, look.stair[0]);
        put(s - STAIRS / 2, s + STAIRS / 2, d + b.deep / 2, d + b.deep, y, y + b.rise / 2, look.stair[1]);
      }
      for (let i = 0; i < edges.length; i += 2) {
        const [s0, s1] = [edges[i]!, edges[i + 1]!];
        if (s1 - s0 < 1) continue;
        put(s0 + 0.05, s1 - 0.05, d + b.deep * 0.5, d + b.deep * 0.5 + 0.34, y + SEAT - 0.07, y + SEAT - 0.01, look.seat);
        // What they stand on, behind the legs of whoever sits there.
        put(s0 + 0.05, s1 - 0.05, d + b.deep * 0.5 + 0.22, d + b.deep * 0.5 + 0.3, y, y + SEAT - 0.07, look.seat);
        const n = Math.floor((s1 - s0 - 0.2) / APART);
        for (let k = 0; k < n; k++) {
          if (rnd() > (b.full ?? 0.96)) continue;
          const s = (s0 + s1) / 2 + (k - (n - 1) / 2) * APART + (rnd() - 0.5) * 0.12;
          const back = b.side * (b.at + d + b.deep * 0.5 + 0.16);
          const light = near.clone().lerp(far, r / Math.max(1, b.rows - 1)).multiplyScalar(0.72 + 0.5 * rnd());
          crowd.add(across ? s : back, y, across ? back : s, turn, Math.floor(rnd() * SHEET.people) + 0.98 * rnd(), light);
        }
      }
    }
  });
  const m = material();
  for (const [part, crowd] of crowds) {
    const mesh = crowd.mesh(m);
    place.put(mesh, part * 100);
    place.solids.add(mesh.geometry, 'people');
  }
}
