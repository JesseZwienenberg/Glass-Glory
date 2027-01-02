/** For the tests at GitHub: writes down which test files passed, by the code of `test-plan.ts`, so that they need not run again. */
import { appendFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import type { Reporter, TestModule, Vitest } from 'vitest/node';
import { Fingerprints } from './fingerprint.ts';
import { codeOf } from './test-plan.ts';

const FILE = 'passed.txt';

export default class Passed implements Reporter {
  private root = '';
  private prints!: Fingerprints;

  onInit(vitest: Vitest): void {
    this.root = vitest.config.root;
    this.prints = new Fingerprints(this.root);
  }

  // One by one: when a machine is stopped halfway, what it did still counts.
  onTestModuleEnd(module: TestModule): void {
    if (module.state() !== 'passed') return;
    appendFileSync(FILE, `${codeOf(relative(this.root, module.moduleId).split(sep).join('/'), this.prints)}\n`);
  }
}
