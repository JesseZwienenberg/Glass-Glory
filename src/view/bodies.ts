/**
 * The two bodies that every player is made of, a man and a woman, with their clothes and everybody's head. They are baked by
 * `tools/bodies/bake.py` from people who were photographed all around (see `bodies/SOURCE.txt`). Measures in the file are in
 * decimetres: x to the left of the body, y up from the floor, z forward.
 */
import crowdUrl from './bodies/crowd.webp';
import dataUrl from './bodies/bodies.bin?url';
import proList from './bodies/pros/pros.json';
import movesUrl from './bodies/moves.bin?url';
import edgeUrl from './bodies/edge.webp';
import marksUrl from './bodies/marks.webp';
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

/** Facial hair and tattoos: see `tools/bodies/marks.py`. */
export const marksPicture = (): Promise<ImageBitmap> => picture(marksUrl);

const FACES = import.meta.glob<string>(['./bodies/faces/*.webp', './bodies/pros/*.webp', './bodies/pros/*.bin'], { eager: true, query: '?url', import: 'default' });
const urlOf = (face: string, end: string): string => FACES[`./bodies/${isPro(face) ? 'pros' : 'faces'}/${face}${end}`]!;

type Pictures = [ImageBitmap, ImageBitmap, ImageBitmap];
/** Pictures of professionals that came in with their head, until they are used. */
const early = new Map<string, Pictures>();
/** The picture of a face, where its hair is, and its relief. They are fetched when somebody with that face comes on court. */
export async function facePictures(face: string): Promise<Pictures> {
  const had = early.get(face);
  early.delete(face);
  return had ?? Promise.all([picture(urlOf(face, '.webp')), picture(urlOf(face, '-hair.webp')), picture(urlOf(face, '-folds.webp'))]);
}

/**
 * The professionals each have a head of their own, that nobody else ever gets: `tools/bodies/likeness.py` makes them. Forty more heads would make the file with the bodies
 * twice as large for everybody, so each is in a small file that is fetched when somebody needs it.
 */
export const PROS = proList as unknown as Readonly<Record<string, Face>>;
export const isPro = (face: string): boolean => face in PROS;

/** What is known about a face, also about one of a professional. */
export const infoOf = (face: string): Face | undefined => bodies().faces[face] ?? PROS[face];

/** A head in a file of its own. Its corners are counted from 0. */
interface RawHead extends Record<'pos' | 'uv' | 'bone' | 'weight' | 'fade' | 'light' | 'weld', number> {
  n: number; size: number; tri: [number, number]; few: [number, number]; moods: Record<Mood, { at: number; size: number }>;
}
/** The body of a man or a woman with only the head of this professional on it. */
const heads = new Map<string, Baked>();

function joined(body: Baked, face: string, file: ArrayBuffer): Baked {
  const long = new DataView(file).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as RawHead;
  const start = 4 + long;
  const parts = Object.entries(body.parts).filter(([name]) => !name.startsWith('head-'));
  const count = (k: 'tri' | 'few' | 'crowd'): number => Math.max(...parts.map(([, p]) => p[k][0] + p[k][1]));
  // The heads are the last of the corners.
  const first = Math.max(...parts.map(([, p]) => p.at + p.n));
  const after = <T extends Uint8Array | Uint16Array | Int16Array>(own: T, more: T, each: number): T => {
    const out = new (own.constructor as new (n: number) => T)(each * (first + h.n));
    out.set(own.subarray(0, each * first));
    out.set(more, each * first);
    return out;
  };
  const u16 = (at: number, n: number): Uint16Array => new Uint16Array(file, start + at, n);
  const u8 = (at: number, n: number): Uint8Array => new Uint8Array(file, start + at, n);
  const triangles = (own: Uint16Array, n: number, [at, more]: [number, number]): Uint16Array => {
    const out = new Uint16Array(n + more);
    out.set(own.subarray(0, n));
    out.set(u16(at, more).map((i) => i + first), n);
    return out;
  };
  // Hair that is tied up is higher than anybody of the library.
  const size = Math.max(body.size, h.size);
  const scaled = (own: Int16Array, was: number): Int16Array => was === size ? own : own.map((v) => Math.round((v * was) / size));
  const way = ({ at, size }: { at: number; size: number }): Way => ({ from: first, n: h.n, at: new Int8Array(file, start + at, 3 * h.n), size });
  const welds = 1 + body.weld.subarray(0, first).reduce((a, b) => Math.max(a, b), 0);
  return {
    ...body, n: first + h.n, size,
    parts: { ...Object.fromEntries(parts), [`head-${face}`]: { stuff: STUFF.head, at: first, n: h.n, tri: [count('tri'), h.tri[1]], few: [count('few'), h.few[1]], crowd: [count('crowd'), 0] } },
    moods: { joy: way(h.moods.joy), strain: way(h.moods.strain) },
    pos: after(scaled(body.pos, body.size), scaled(new Int16Array(file, start + h.pos, 3 * h.n), h.size), 3),
    uv: after(body.uv, u16(h.uv, 2 * h.n), 2), bone: after(body.bone, u8(h.bone, 4 * h.n), 4), weight: after(body.weight, u8(h.weight, 4 * h.n), 4),
    fade: after(body.fade, u8(h.fade, h.n), 1), light: after(body.light, u8(h.light, h.n), 1), weld: after(body.weld, u16(h.weld, h.n).map((w) => w + welds), 1),
    tri: triangles(body.tri, count('tri'), h.tri), few: triangles(body.few, count('few'), h.few),
  };
}

/** Takes the contents of the file with the head of a professional: for the tests as well. */
export async function useHead(face: string, packed: Blob): Promise<void> {
  const file = await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  heads.set(face, joined(face[0] === 'w' ? bodies().woman : bodies().man, face, file));
}

/** Whether there is a head to put on a body: everybody's is, but that of a professional has to be fetched. */
export const hasHead = (face: string): boolean => face in bodies().faces || heads.has(face);

/** The body that has this head on it. */
export const bodyWith = (face: string, woman: boolean): Baked => heads.get(face) ?? (woman ? bodies().woman : bodies().man);

const coming = new Map<string, Promise<boolean>>();
/** Fetches the heads that aren't there yet. True when at least one came in. */
export async function fetchHeads(faces: readonly (string | undefined)[]): Promise<boolean> {
  const missing = faces.filter((f): f is string => f !== undefined && isPro(f) && !heads.has(f));
  const get = async (face: string): Promise<boolean> => {
    // The pictures come along, or there would be somebody without a face for a moment.
    const [r, seen] = await Promise.all([fetch(urlOf(face, '.bin')), facePictures(face).catch(() => null)]);
    if (!r.ok) return false;
    await useHead(face, await r.blob());
    if (seen) early.set(face, seen);
    return true;
  };
  const all = await Promise.all(missing.map((face) => {
    const had = coming.get(face);
    if (had) return had;
    // Twice, because the connection may be gone for a moment. After that they keep the face that looks most like it.
    const now = get(face).catch(() => get(face)).catch(() => false).finally(() => coming.delete(face));
    coming.set(face, now);
    return now;
  }));
  return all.some(Boolean);
}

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
