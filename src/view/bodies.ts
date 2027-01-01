/**
 * The two bodies that every player is made of, a man and a woman, with their clothes and everybody's head. They are baked by
 * `tools/bodies/bake.py` from people who were photographed all around (see `bodies/SOURCE.txt`). Measures in the file are in
 * decimetres: x to the left of the body, y up from the floor, z forward.
 */
import crowdUrl from './bodies/crowd.webp';
import dataUrl from './bodies/bodies.bin?url';
import movesUrl from './bodies/moves.bin?url';
import edgeUrl from './bodies/edge.webp';
import foldsUrl from './bodies/folds.webp';
import skinUrl from './bodies/bodies.webp';
import { choices } from './flow.ts';
import { useMoves } from './moves.ts';

export interface Part {
  /** Which of `STUFF` it is made of. */
  stuff: number;
  /** Its corners. */
  at: number; n: number;
  /** Its triangles in `tri`, the few of them for mirrors and shadows in `few`, and the fewest for whoever watches in `crowd`: where they start and how many corners. */
  tri: [number, number]; few: [number, number]; crowd: [number, number];
}
/** How far corners go: a hand that closes around a handle, or a face that smiles. */
export interface Way { from: number; n: number; at: Int8Array; size: number }
/** What a face can do, besides nothing. Each goes from 0 to 1. */
export const MOODS = ['joy', 'strain'] as const;
export type Mood = (typeof MOODS)[number];
export interface Baked {
  n: number;
  parts: Record<string, Part>;
  joints: Record<string, [number, number, number]>;
  /** A hand around the handle of a racket, and one without anything in it. */
  grips: { L: Way; R: Way }; fists: { L: Way; R: Way };
  /** For all heads together, which are the last of the corners. */
  moods: Record<Mood, Way>;
  /** Points on a head without hair, one after the other: headbands and caps go around it. */
  skull: number[];
  pos: Int16Array; size: number;
  uv: Uint16Array; bone: Uint8Array; weight: Uint8Array;
  /** On a head: `LOOSE` hair, an `EYE`, what is in the `MOUTH`, and below that how much of the skin of the body is there instead of the picture, up to `BARE`. */
  fade: Uint8Array;
  /** How much light gets to a corner. */
  light: Uint8Array;
  /** Corners in the same place have the same number. */
  weld: Uint16Array;
  tri: Uint16Array; few: Uint16Array; crowd: Uint16Array;
}
/** Somebody's face, with the hair that belongs to it. Colours are as light: red, green and blue from 0 to 1. */
export interface Face {
  hair: 'crop' | 'ponytail' | 'bald' | 'curls' | 'bun';
  beard?: boolean; old?: boolean;
  /** The colour of the skin, everywhere, and of the hair. */
  skin: Rgb; hair_: Rgb;
  /** How much wider than high the picture is. */
  wide: number;
}
type Rgb = [number, number, number];
export interface Bodies {
  bones: string[]; man: Baked; woman: Baked;
  /** By name, men with an m and women with a w. */
  faces: Record<string, Face>;
  /** How the faces lie on the picture for whoever watches: how many in a row, how many rows, and how much of the picture of a face is on it. */
  crowd: { row: number; rows: number; shown: number };
}

export const STUFF = { skin: 0, sock: 1, shirt: 2, shorts: 3, shoe: 4, head: 5 } as const;
export const LOOSE = 255;
export const EYE = 250;
export const MOUTH = 240;
export const BARE = 200;

type Lists = 'pos' | 'size' | 'uv' | 'bone' | 'weight' | 'fade' | 'light' | 'weld' | 'tri' | 'few' | 'crowd';
type RawWay = Omit<Way, 'at'> & { at: number };
type Raw = Omit<Baked, Lists | 'grips' | 'fists' | 'moods'> & {
  grips: Record<'L' | 'R', RawWay>; fists: Record<'L' | 'R', RawWay>; moods: Record<Mood, RawWay>;
  pos: [number, number];
} & Record<Exclude<Lists, 'pos' | 'size'>, number>;

function read(file: ArrayBuffer): Bodies {
  const long = new DataView(file).getUint32(0, true);
  const { bodies: both, ...head } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Omit<Bodies, 'man' | 'woman'> & { bodies: { man: Raw; woman: Raw } };
  const start = 4 + long;
  const baked = (r: Raw): Baked => {
    const parts = Object.values(r.parts);
    const count = (k: 'tri' | 'few' | 'crowd'): number => Math.max(...parts.map((p) => p[k][0] + p[k][1]));
    const way = (w: RawWay): Way => ({ ...w, at: new Int8Array(file, start + w.at, 3 * w.n) });
    return {
      n: r.n, parts: r.parts, joints: r.joints, skull: r.skull, grips: { L: way(r.grips.L), R: way(r.grips.R) }, fists: { L: way(r.fists.L), R: way(r.fists.R) }, moods: { joy: way(r.moods.joy), strain: way(r.moods.strain) },
      pos: new Int16Array(file, start + r.pos[0], 3 * r.n), size: r.pos[1],
      uv: new Uint16Array(file, start + r.uv, 2 * r.n), bone: new Uint8Array(file, start + r.bone, 4 * r.n), weight: new Uint8Array(file, start + r.weight, 4 * r.n),
      fade: new Uint8Array(file, start + r.fade, r.n), light: new Uint8Array(file, start + r.light, r.n), weld: new Uint16Array(file, start + r.weld, r.n),
      tri: new Uint16Array(file, start + r.tri, count('tri')), few: new Uint16Array(file, start + r.few, count('few')), crowd: new Uint16Array(file, start + r.crowd, count('crowd')),
    };
  };
  return { ...head, man: baked(both.man), woman: baked(both.woman) };
}

let known: Bodies | null = null;
let pictures: Record<'skin' | 'edge' | 'folds' | 'crowd', ImageBitmap> | null = null;

/** Takes the contents of `bodies.bin`: for the tests, which have no page to load it with. */
export async function useBodies(packed: Blob): Promise<void> {
  known = read(await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export function bodies(): Bodies {
  if (!known) throw new Error('loadBodies() has to be done first');
  return known;
}

/** The pictures on the bodies and on whoever watches, or null where there is no page. */
export const paint = (): typeof pictures => pictures;

/** Straight from the file. A picture may not be see-through: many phones forget the colour there, whatever is asked for here. */
export async function picture(url: string): Promise<ImageBitmap> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

const FACES = import.meta.glob<string>('./bodies/faces/*.webp', { eager: true, query: '?url', import: 'default' });

/** The picture of a face, where its hair is, and its relief. They are fetched when somebody with that face comes on court. */
export const facePictures = (face: string): Promise<[ImageBitmap, ImageBitmap, ImageBitmap]> =>
  Promise.all([picture(FACES[`./bodies/faces/${face}.webp`]!), picture(FACES[`./bodies/faces/${face}-hair.webp`]!), picture(FACES[`./bodies/faces/${face}-folds.webp`]!)]);

/** Has to be done before anybody goes on court. */
export async function loadBodies(): Promise<void> {
  const file = async (url: string, use: (packed: Blob) => Promise<void>): Promise<void> => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    await use(await r.blob());
  };
  const [, , skin, edge, folds, crowd] = await Promise.all([file(dataUrl, useBodies), file(movesUrl, useMoves), picture(skinUrl), picture(edgeUrl), picture(foldsUrl), picture(crowdUrl)]);
  pictures = { skin, edge, folds, crowd };
  choices();
}
