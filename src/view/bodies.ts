/**
 * The two bodies that every player is made of, a man and a woman, with their clothes and hair. They are baked by
 * `tools/bodies/bake.py` from free human models (see `bodies/SOURCE.txt`). Measures in the file are in decimetres:
 * x to the left of the body, y up from the floor, z forward.
 */
import dataUrl from './bodies/bodies.bin?url';
import foldsUrl from './bodies/folds.webp';
import hairUrl from './bodies/hair.webp';
import skinUrl from './bodies/skin.webp';

/** Something that can be added to a body: light, heavy, belly, old and so on. */
export interface Shape { name: string; from: number; n: number; at: Int8Array; size: number }
export interface Part {
  /** Which of `STUFF` it is made of. */
  stuff: number;
  /** Its corners. */
  at: number; n: number;
  /** Its triangles in `tri`, the few of them for mirrors and shadows in `few`, and the fewest for whoever watches in `crowd`: where they start and how many corners. */
  tri: [number, number]; few: [number, number]; crowd: [number, number];
}
export interface Baked {
  n: number;
  parts: Record<string, Part>;
  /** Every joint, for the body as it is and then what each shape adds to it. */
  joints: Record<string, [number, number, number][]>;
  shapes: Shape[];
  pos: Int16Array; size: number;
  uv: Uint16Array; bump: Uint16Array; bone: Uint8Array; weight: Uint8Array;
  /** How far a corner is from the edge of a piece of clothing: from 0 at a hem and back from 1 at the collar. */
  band: Uint8Array;
  /** How much light gets to a corner. */
  light: Uint8Array;
  /** Corners in the same place have the same number. */
  weld: Uint16Array;
  tri: Uint16Array; few: Uint16Array; crowd: Uint16Array;
}
export interface Bodies { bones: string[]; man: Baked; woman: Baked }

export const STUFF = { skin: 0, sock: 1, shirt: 2, shorts: 3, shoe: 4, eye: 5, hair: 6 } as const;

type Raw = Omit<Baked, 'shapes' | 'pos' | 'size' | 'uv' | 'bump' | 'bone' | 'weight' | 'band' | 'light' | 'weld' | 'tri' | 'few' | 'crowd'> & {
  shapes: { name: string; from: number; n: number; at: number; size: number }[];
  pos: [number, number]; uv: number; bump: number; bone: number; weight: number; band: number; light: number; weld: number; tri: number; few: number; crowd: number;
};

function read(file: ArrayBuffer): Bodies {
  const long = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as { bones: string[]; bodies: { man: Raw; woman: Raw } };
  const start = 4 + long;
  const baked = (r: Raw): Baked => {
    const parts = Object.values(r.parts);
    const count = (k: 'tri' | 'few' | 'crowd'): number => Math.max(...parts.map((p) => p[k][0] + p[k][1]));
    return {
      n: r.n, parts: r.parts, joints: r.joints,
      shapes: r.shapes.map((s) => ({ ...s, at: new Int8Array(file, start + s.at, 3 * s.n) })),
      pos: new Int16Array(file, start + r.pos[0], 3 * r.n), size: r.pos[1],
      uv: new Uint16Array(file, start + r.uv, 2 * r.n), bump: new Uint16Array(file, start + r.bump, 2 * r.n),
      bone: new Uint8Array(file, start + r.bone, 4 * r.n), weight: new Uint8Array(file, start + r.weight, 4 * r.n),
      band: new Uint8Array(file, start + r.band, r.n), light: new Uint8Array(file, start + r.light, r.n),
      weld: new Uint16Array(file, start + r.weld, r.n),
      tri: new Uint16Array(file, start + r.tri, count('tri')), few: new Uint16Array(file, start + r.few, count('few')), crowd: new Uint16Array(file, start + r.crowd, count('crowd')),
    };
  };
  return { bones: head.bones, man: baked(head.bodies.man), woman: baked(head.bodies.woman) };
}

let known: Bodies | null = null;
let pictures: { skin: ImageBitmap; folds: ImageBitmap; hair: ImageBitmap } | null = null;

/** Takes the contents of `bodies.bin`: for the tests, which have no page to load it with. */
export async function useBodies(packed: Blob): Promise<void> {
  known = read(await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export function bodies(): Bodies {
  if (!known) throw new Error('loadBodies() has to be done first');
  return known;
}

/** The pictures on the bodies, or null where there is no page. */
export const paint = (): typeof pictures => pictures;

/** Straight from the file: the colour of what is see-through matters too. */
async function picture(url: string): Promise<ImageBitmap> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** Has to be done before anybody goes on court. */
export async function loadBodies(): Promise<void> {
  const file = async (): Promise<void> => {
    const r = await fetch(dataUrl);
    if (!r.ok) throw new Error(`${dataUrl}: ${r.status}`);
    await useBodies(await r.blob());
  };
  const [, skin, folds, hair] = await Promise.all([file(), picture(skinUrl), picture(foldsUrl), picture(hairUrl)]);
  pictures = { skin, folds, hair };
}
