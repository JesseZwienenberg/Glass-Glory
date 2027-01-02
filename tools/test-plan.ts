/**
 * Which tests have to run at GitHub, and on how many machines.
 *
 * A test file that passed before and of which nothing has changed since, itself and everything it uses, is not run again.
 * The career, the puzzles, the story and the team are parked (Jesse, 1 January): their tests only run when their own files change.
 * Every night all of it runs, whatever passed before.
 *
 * node tools/test-plan.ts [--all] [--passed=file]   prints the parts as JSON, for `.github/workflows/pages.yml`
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Fingerprints, testFiles } from './fingerprint.ts';
import { partsOf, secondsOf } from './test-parts.ts';

const PARKED = /^(?:src|tests)\/(?:career|story|content|puzzles|team)\//;

/** One more machine for every so many seconds of tests, and never more than `MACHINES`: GitHub lends us twenty at the same time. */
const EACH = 600;
const MACHINES = 6;

/** What stays the same as long as a test does not have to run again. */
export function codeOf(test: string, prints: Fingerprints): string {
  return PARKED.test(test) ? `parked-${prints.of(test, (file) => PARKED.test(file))}` : prints.of(test);
}

/** The tests of which the code is not among those that have passed. */
export const toRun = (codes: ReadonlyMap<string, string>, passed: ReadonlySet<string>): string[] =>
  [...codes].filter(([, code]) => !passed.has(code)).map(([test]) => test);

export interface Part {
  part: number;
  of: number;
  files: string;
}

const nameOf = (test: string): string => test.replace(/^tests\/|\.test\.ts$/g, '');

export function planFor(tests: readonly string[]): Part[] {
  if (!tests.length) return [];
  const seconds = tests.reduce((sum, t) => sum + secondsOf(nameOf(t)), 0);
  const count = Math.min(MACHINES, tests.length, Math.max(1, Math.ceil(seconds / EACH)));
  return partsOf(tests.map(nameOf), count).map((names, i) => ({ part: i + 1, of: count, files: names.map((n) => `tests/${n}.test.ts`).join(' ') }));
}

if (process.argv[1]?.endsWith('test-plan.ts')) {
  const root = process.cwd();
  const file = process.argv.find((a) => a.startsWith('--passed='))?.slice('--passed='.length);
  const passed = new Set(file && existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []);
  const prints = new Fingerprints(root);
  const codes = new Map(testFiles(root).map((t) => [t, codeOf(t, prints)]));
  const tests = process.argv.includes('--all') ? [...codes.keys()] : toRun(codes, passed);
  const parts = planFor(tests);
  // What is known about this version goes along to the runs after it.
  if (file) appendFileSync(`${file}.known`, [...codes.values()].filter((c) => passed.has(c)).map((c) => `${c}\n`).join(''));
  console.error(`${tests.length} of ${codes.size} test files have to run, on ${parts.length} machines.`);
  for (const t of tests) console.error(`  ${t}`);
  console.log(JSON.stringify(parts));
}
