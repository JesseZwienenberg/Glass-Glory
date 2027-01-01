/** Which of the faces in `bodies.ts` somebody has. Whoever has none of their own gets the one that fits the rest of their look best, always the same. */
import * as THREE from 'three';
import { NOT_WHITE } from '../data/faces.ts';
import { hashText } from '../sim/rng.ts';
import { bodies, hasHead, infoOf, type Face } from './bodies.ts';
import { isWoman, seedOf, type Build, type Look } from './figure.ts';

const clamp = THREE.MathUtils.clamp;
const lum = ([r, g, b]: readonly number[]): number => 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
const light = (hex: string): number[] => new THREE.Color(hex).toArray();

/** Hair that looks a little like other hair, for when nobody has exactly that. */
const NEAR: Record<Face['hair'], Partial<Record<Face['hair'], number>>> = {
  crop: { bald: 1.2, curls: 1.2, bun: 0.9 }, bald: { crop: 0.9, bun: 1.3 }, curls: { crop: 0.9, ponytail: 1, bun: 1.1 }, ponytail: { bun: 0.5, curls: 0.9 }, bun: { ponytail: 0.5, crop: 0.9 },
};

/** What somebody should look like. */
interface Wish { hair: Face['hair']; beard: boolean; old: boolean; skin: readonly number[]; color: readonly number[]; white?: boolean | undefined }

/** Grey hair is for faces that go with it. */
const isGrey = ([r, g, b]: readonly number[]): boolean => Math.max(r!, g!, b!) - Math.min(r!, g!, b!) < 0.03 && g! > 0.15;

/** From what was chosen, and the rest from the face that was asked for. */
function wishOf(l: Build): Wish {
  const f = l.face ? infoOf(l.face) : undefined;
  const color = l.hairColor ? light(l.hairColor) : (f?.hair_ ?? light('#3b2417'));
  return { hair: f?.hair ?? l.hair, beard: l.facial ? false : f ? !!f.beard : !!l.beard, old: f ? !!f.old : isGrey(color), skin: l.skin ? light(l.skin) : (f?.skin ?? light('#d99f78')), color, white: l.face && !l.skin && /^[mw]\d/.test(l.face) ? !NOT_WHITE.includes(l.face) : undefined };
}

/** How much a face is unlike a wish. */
function unlike(name: string, f: Face, w: Wish, seed: number): number {
  const shaven = w.hair === 'bald' && f.hair === 'bald';
  return (f.hair === w.hair ? 0 : 1.2 + (NEAR[w.hair][f.hair] ?? 1.6))
    + 1.5 * Math.abs(Math.log(lum(w.skin) / lum(f.skin)))
    + (shaven ? 0 : (w.old ? (f.old ? 0 : 1.6) : f.old ? 1.1 : 0) + (w.old ? 0 : 0.3 * Math.abs(Math.log(lum(w.color) / lum(f.hair_)))))
    + (w.beard === !!f.beard ? 0 : w.beard ? 1 : 1.4)
    // Whoever has to give up their own face because somebody else on court has it stays white, or not.
    + (w.white === undefined || w.white === !NOT_WHITE.includes(name) ? 0 : 3)
    // Two that fit as well as each other: chance decides, the same way every time.
    + 0.9 * ((hashText(`${name}${seed}`) >>> 8) % 101) / 100;
}

/**
 * `not` are faces that somebody else on court already has. A professional has their own face as soon as it has been fetched, and until then the one that looks most like it.
 * Nobody else ever gets one of those.
 */
export function faceOf(l: Build, woman: boolean, not: ReadonlySet<string> = new Set()): string {
  const { faces } = bodies();
  const sex = woman ? 'w' : 'm';
  if (l.face && infoOf(l.face) && hasHead(l.face) && l.face[0] === sex && !not.has(l.face)) return l.face;
  const [seed, wish] = [seedOf(l), wishOf(l)];
  const all = Object.entries(faces).filter(([name]) => name[0] === sex);
  const free = all.filter(([name]) => !not.has(name));
  const score = new Map((free.length ? free : all).map(([name, f]) => [name, unlike(name, f, wish, seed)]));
  return [...score].reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

/** Gives everybody on court a face that nobody else there has. Whoever comes first in `order` keeps their own. */
export function apart<T extends Build>(looks: readonly T[], order: readonly number[]): T[] {
  const out = [...looks];
  const taken = new Set<string>();
  for (const i of order) {
    const face = faceOf(out[i]!, isWoman(out[i]!), taken);
    taken.add(face);
    out[i] = { ...out[i]!, face };
  }
  return out;
}

/** What the picture of a face is multiplied by, so that it has this skin: mostly lighter or darker, and a little of the colour itself. */
export function tintOf(face: Face, skin?: string): THREE.Color {
  if (!skin) return new THREE.Color(1, 1, 1);
  const want = light(skin);
  const much = clamp(lum(want) / lum(face.skin), 0.4, 6);
  // Far from the skin of the photo its own colour shows too much: a light skin on a dark face would be yellow.
  const own = clamp(0.45 + 0.12 * (much - 1.5), 0.45, 0.75);
  const [r, g, b] = want.map((c, i) => THREE.MathUtils.lerp(much, clamp(c / face.skin[i]!, 0.3, 20), own)) as [number, number, number];
  return new THREE.Color(r, g, b);
}

/** The skin of the body is the skin of the face: the pictures have one colour from the crown to the collar (`even` in `tools/bodies/pictures.py`). */
export const skinOf = (face: Face, skin?: string): THREE.Color => new THREE.Color(...face.skin).multiply(tintOf(face, skin));

/** The colour that hair gets, and how much of its own is left: hair that nearly has the right colour stays as it was photographed. */
export function dyeOf(face: Face, hairColor?: string): { color: THREE.Color; much: number } {
  if (!hairColor) return { color: new THREE.Color(...face.hair_), much: 0 };
  const color = new THREE.Color(hairColor);
  const [a, b] = [color.toArray(), face.hair_];
  const off = Math.hypot(...a.map((c, i) => Math.log((c + 0.02) / (b[i]! + 0.02))));
  return { color, much: clamp((off - 0.35) / 0.5, 0, 1) };
}

/** Facial hair of whoever has no hair to take the colour from. */
const SHAVEN = { young: '#4a3526', old: '#8d8a86' } as const;
/** The colour of facial hair: that of the hair, unless something else was said. */
export function facialColorOf(face: Face, { facialColor, hairColor }: Pick<Look, 'facialColor' | 'hairColor'>): THREE.Color {
  const hex = facialColor ?? hairColor ?? (face.hair === 'bald' && lum(face.hair_) > 0.15 ? SHAVEN[face.old ? 'old' : 'young'] : undefined);
  return hex ? new THREE.Color(hex) : new THREE.Color(...face.hair_);
}
