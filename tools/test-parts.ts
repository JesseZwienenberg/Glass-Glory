/** Which test files run in which part when the tests are split over several machines (`vitest run --shard=1/3`), and in which order. */
import { relative, sep } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds that the slowest files take on a quick day at GitHub, by their name in `tests`. It only decides which part they go to,
 * so it needn't be exact: a file that is missing here still runs, and counts as `OTHER`.
 */
const SLOW: Readonly<Record<string, number>> = {
  'bodies': 275,
  'force': 120,
  'rally': 120,
  'strokes': 105,
  'lookout': 95,
  'friendly': 95,
  'fence': 85,
  'caught': 80,
  'session': 70,
  'returns': 65,
  'venture': 60,
  'boast': 50,
  'career/season': 50,
  'cover': 45,
  'groups': 40,
  'stretch': 40,
  'aim': 40,
  'rise': 35,
  'takes': 30,
  'close-up': 30,
  'tries': 40,
  'traits': 30,
  'home': 30,
  'early-racket': 30,
  'replay': 30,
  'thrown': 30,
  'match': 25,
  'solid': 25,
  'between': 25,
  'dash': 25,
  'dodge': 70,
  'opened': 25,
  'decide': 20,
  'walk-back': 20,
  'round': 20,
  'as-described': 8,
};
const OTHER = 5;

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
