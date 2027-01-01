/** Which test files run in which part when the tests are split over several machines (`vitest run --shard=1/4`), and in which order. */
import { relative, sep } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds that the slowest files take at GitHub (1 January, with two or three of them next to each other), by their name in `tests`.
 * It only decides which part they go to, so it needn't be exact: a file that is missing here still runs, and counts as `OTHER`.
 */
const SLOW: Readonly<Record<string, number>> = {
  'bodies': 550,
  'strokes': 430,
  'session': 275,
  'rally': 265,
  'friendly': 215,
  'punch': 165,
  'dodge': 160,
  'fence': 140,
  'takes': 140,
  'moves': 135,
  'stretch': 130,
  'lookout': 115,
  'venture': 110,
  'cover': 100,
  'career/season': 90,
  'traits': 85,
  'between': 80,
  'boast': 80,
  'dash': 75,
  'sharp': 70,
  'bring': 70,
  'heft': 70,
  'tries': 65,
  'returns': 65,
  'bullet': 65,
  'aim': 65,
  'replay': 60,
  'obvious': 60,
  'caught': 55,
  'bandeja': 55,
  'groups': 55,
  'solid': 50,
  'rushes': 50,
  'home': 50,
  'tapped': 45,
  'match': 45,
  'weak': 45,
  'thrown': 45,
  'rise': 45,
  'jerks': 40,
  'close-up': 35,
  'around': 35,
  'opened': 35,
  'patient': 35,
  'smash': 30,
  'steps': 30,
  'decide': 30,
  'puzzles/set': 30,
  'spin': 30,
  'onward': 25,
  'crossed': 25,
  'force': 25,
  'team/people': 25,
  'outside': 25,
  'tweener': 25,
  'unaided': 25,
  'five': 25,
  'fakes': 20,
  'reflex': 20,
  'legs': 20,
  'film': 20,
  'vibora': 20,
  'stays': 20,
  'height': 20,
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
