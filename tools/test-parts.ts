/** Which test files run in which part when the tests are split over several machines (by `test-plan.ts`, or `vitest run --shard=1/4`), and in which order. */
import { relative, sep } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds that the slowest files take at GitHub (1 January, the mean of eleven runs, with two or three of them next to each other), by their name in `tests`.
 * It only decides which part they go to, so it needn't be exact: a file that is missing here still runs, and counts as `OTHER`.
 */
const SLOW: Readonly<Record<string, number>> = {
  'strokes': 380,
  'session': 335,
  'bodies': 330,
  'rally': 330,
  'friendly': 250,
  'dodge': 185,
  'fence': 185,
  'punch': 170,
  'takes': 165,
  'stretch': 145,
  'career/season': 135,
  'cover': 125,
  'venture': 125,
  'between': 120,
  'lookout': 120,
  'sharp': 120,
  'aim': 100,
  'replay': 100,
  'traits': 95,
  'boast': 90,
  'dash': 90,
  'groups': 90,
  'heft': 90,
  'moves': 90,
  'returns': 85,
  'tries': 85,
  'rushes': 80,
  'rise': 75,
  'caught': 70,
  'force': 70,
  'home': 70,
  'solid': 70,
  'bandeja': 65,
  'bring': 65,
  'obvious': 65,
  'lofts': 60,
  'match': 60,
  'tapped': 60,
  'bullet': 55,
  'thrown': 55,
  'close-up': 50,
  'jerks': 50,
  'blocks': 45,
  'outside': 45,
  'smash': 45,
  'unaided': 45,
  'weak': 45,
  'fakes': 40,
  'patient': 40,
  'reflex': 40,
  'around': 35,
  'crossed': 35,
  'decide': 35,
  'onward': 35,
  'opened': 35,
  'stays': 35,
  'drape': 30,
  'puzzles/set': 30,
  'spin': 30,
  'steps': 30,
  'team/people': 30,
  'together': 30,
  'braced': 25,
  'film': 25,
  'five': 25,
  'legs': 25,
  'tweener': 25,
  'voices': 25,
  'early': 20,
  'earned': 20,
  'hammer': 20,
  'height': 20,
  'moved': 20,
  'sidewall': 20,
  'vibora': 20,
};
const OTHER = 4;

export const secondsOf = (name: string): number => SLOW[name] ?? OTHER;

/** Divides the files so that every part takes about as long: the slowest first, each to the part with the least work so far. */
export function partsOf(names: readonly string[], count: number): string[][] {
  const parts = Array.from({ length: count }, () => ({ names: [] as string[], seconds: 0 }));
  // Every machine works this out for itself, so files of the same length need a fixed order too.
  for (const name of [...names].sort((a, b) => secondsOf(b) - secondsOf(a) || (a < b ? -1 : 1))) {
    const part = parts.reduce((least, p) => (p.seconds < least.seconds ? p : least));
    part.names.push(name);
    part.seconds += secondsOf(name);
  }
  return parts.map((p) => p.names);
}

export class Parts extends BaseSequencer {
  private name(file: TestSpecification): string {
    return relative(this.ctx.config.root, file.moduleId).split(sep).join('/').replace(/^tests\/|\.test\.ts$/g, '');
  }

  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const mine = new Set(partsOf(files.map((f) => this.name(f)), count)[index - 1]);
    return files.filter((f) => mine.has(this.name(f)));
  }

  /** The slowest first: one that starts last keeps the whole part waiting. */
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return (await super.sort(files)).sort((a, b) => secondsOf(this.name(b)) - secondsOf(this.name(a)));
  }
}
