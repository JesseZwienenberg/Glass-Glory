/** Which test files run in which part when the tests are split over several machines (`vitest run --shard=1/4`), and in which order. */
import { relative, sep } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds that the slowest files take at GitHub (1 January, the mean of three runs, with two or three of them next to each other), by their name in `tests`.
 * It only decides which part they go to, so it needn't be exact: a file that is missing here still runs, and counts as `OTHER`.
 */
const SLOW: Readonly<Record<string, number>> = {
  'strokes': 315,
  'bodies': 300,
  'friendly': 290,
  'rally': 280,
  'session': 220,
  'fence': 165,
  'dodge': 155,
  'punch': 145,
  'stretch': 145,
  'takes': 140,
  'venture': 125,
  'career/season': 120,
  'between': 110,
  'lookout': 105,
  'aim': 95,
  'cover': 95,
  'moves': 95,
  'boast': 85,
  'heft': 85,
  'sharp': 85,
  'dash': 80,
  'rushes': 80,
  'tries': 80,
  'groups': 75,
  'returns': 70,
  'tapped': 70,
  'traits': 70,
  'bring': 65,
  'bandeja': 60,
  'caught': 60,
  'match': 60,
  'replay': 60,
  'solid': 60,
  'bullet': 55,
  'home': 55,
  'rise': 55,
  'obvious': 50,
  'around': 45,
  'jerks': 45,
  'thrown': 45,
  'landings': 45,
  'weak': 45,
  'close-up': 40,
  'onward': 35,
  'outside': 35,
  'patient': 35,
  'reflex': 35,
  'smash': 35,
  'team/people': 35,
  'crossed': 30,
  'decide': 30,
  'fakes': 30,
  'opened': 30,
  'steps': 30,
  'unaided': 30,
  'weight': 30,
  'force': 25,
  'legs': 25,
  'puzzles/set': 25,
  'sidewall': 25,
  'spin': 25,
  'stays': 25,
  'tweener': 25,
  'braced': 20,
  'drape': 20,
  'film': 20,
  'five': 20,
  'height': 20,
  'together': 20,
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
