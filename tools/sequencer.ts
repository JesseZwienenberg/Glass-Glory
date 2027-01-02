/** Lets Vitest run the test files in the order and the parts of `test-parts.ts`. Apart from it, so that the plan at GitHub needs no packages. */
import { relative, sep } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { partsOf, secondsOf } from './test-parts.ts';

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
