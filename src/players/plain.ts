/**
 * What somebody from the Padel app looks like as long as nothing was said about it. Jesse: "I want them to be pretty generic, white, male, around 30 years old, short hair, either
 * blonde or dark hair". It is worked out every time and never kept, so that what is said later counts. Pure.
 */
import type { Body } from '../data/cast.ts';
import { hash, hashText } from '../sim/rng.ts';

/** White, young, and without a beard. Women mostly wear their hair up. */
export const PLAIN_FACES = { man: ['m01', 'm02', 'm12', 'm16'], woman: ['w01', 'w02', 'w03', 'w09', 'w10', 'w12'] } as const;
/** Whose hair is blonde on their picture. Everybody keeps their own kind: dyed from dark to blonde it looks worse. */
const BLONDE: readonly string[] = ['m02', 'w01', 'w02', 'w09', 'w12'];
const DARK_HAIRS = ['#1d1512', '#2f1d13', '#3b2417', '#4a3020'];
const BLONDE_HAIRS = ['#c3a06a', '#b08a5a', '#a5824f'];

/** `said` is what is known: with a face of their own somebody has the hair of that face. */
export function plainLook(id: string, woman: boolean, said: Partial<Body> = {}): Partial<Body> {
  const chance = (k: number): number => (hash(hashText(id), k) >>> 0) / 2 ** 32;
  const one = <T,>(list: readonly T[], k: number): T => list[Math.floor(chance(k) * list.length)]!;
  const out: Partial<Body> = { woman, girth: 0.88 + 0.12 * chance(71), belly: 0.2 * chance(72), cap: undefined, headband: undefined };
  if (said.face) return out;
  const face = one<string>(PLAIN_FACES[woman ? 'woman' : 'man'], 73);
  // Half of them have the hair of the picture, and the others some other shade of it.
  return { ...out, face, hairColor: chance(74) < 0.5 ? undefined : one(BLONDE.includes(face) ? BLONDE_HAIRS : DARK_HAIRS, 75) };
}
