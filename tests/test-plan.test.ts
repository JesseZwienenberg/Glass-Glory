/** At GitHub a test is left out when nothing it uses has changed since it passed. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeEach, expect, test } from 'vitest';
import { Fingerprints, testFiles } from '../tools/fingerprint.ts';
import { codeOf, planFor, toRun } from '../tools/test-plan.ts';

const root = mkdtempSync(join(tmpdir(), 'plan-'));
afterAll(() => rmSync(root, { recursive: true }));

const write = (file: string, text: string): void => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};

const codes = (): Map<string, string> => {
  const prints = new Fingerprints(root);
  return new Map(testFiles(root).map((t) => [t, codeOf(t, prints)]));
};

/** The tests that run after a change. */
const after = (file: string, text: string): string[] => {
  const passed = new Set(codes().values());
  write(file, text);
  return toRun(codes(), passed).map((t) => t.replace(/^tests\/|\.test\.ts$/g, ''));
};

beforeEach(() => {
  for (const f of ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', '.nvmrc', 'index.html']) write(f, '');
  write('src/sim/ball.ts', "export const ball = 1;\n");
  write('src/sim/deep.ts', "import {\n  ball,\n} from './ball.ts';\nexport * from './ball.ts';\nexport const deep = ball;\n");
  write('src/view/type.ts', 'export type Look = 1;\n');
  write('src/view/look.ts', "import type { Look } from './type.ts';\nconst all = import.meta.glob(['./faces/*.webp'], { eager: true });\nconst at = new URL('./body.bin', import.meta.url);\n");
  write('src/view/body.bin', 'body');
  write('src/view/faces/a.webp', 'a');
  write('src/career/year.ts', "import { deep } from '../sim/deep.ts';\n");
  write('tests/ball.test.ts', "import { deep } from '../src/sim/deep.ts';\n");
  write('tests/look.test.ts', "const look = await import('../src/view/look.ts');\n");
  write('tests/files.test.ts', "import { readdirSync } from 'node:fs';\n");
  write('tests/career/year.test.ts', "import '../../src/career/year.ts';\n");
});

test('nothing runs again when nothing has changed, or only the documents', () => {
  expect(after('docs/SPEC.md', 'new')).toEqual([]);
});

test('whatever uses a changed file runs, however far away it is', () => {
  expect(after('src/sim/ball.ts', 'export const ball = 2;\n')).toEqual(['ball', 'files']);
});

test('pictures and other files count as well, also a new one', () => {
  expect(after('src/view/body.bin', 'other')).toEqual(['files', 'look']);
  expect(after('src/view/faces/b.webp', 'b')).toEqual(['files', 'look']);
});

test('a test that imports something we cannot find runs after any change', () => {
  write('tests/odd.test.ts', "import '../src/odd';\n");
  expect(after('src/view/type.ts', 'export type Look = 2;\n')).toEqual(['files', 'odd']);
  rmSync(join(root, 'tests/odd.test.ts'));
});

test('the career is parked: its tests only run when its own files change', () => {
  expect(after('src/career/year.ts', "import { deep } from '../sim/deep.ts';\nexport const year = 1;\n")).toEqual(['career/year', 'files']);
  expect(after('tests/career/year.test.ts', "import '../../src/career/year.ts';\n// new\n")).toEqual(['career/year', 'files']);
});

test('everything runs when a package or the settings of the tests change', () => {
  expect(after('package-lock.json', 'new')).toHaveLength(4);
});

test('a small change needs one machine, a change of the engine six, and no change none', () => {
  expect(planFor([])).toEqual([]);
  expect(planFor(['tests/taps.test.ts', 'tests/career/desk.test.ts'])).toEqual([{ part: 1, of: 1, files: 'tests/career/desk.test.ts tests/taps.test.ts' }]);
  const all = Object.keys(import.meta.glob('./**/*.test.ts')).map((p) => p.replace('./', 'tests/'));
  const parts = planFor(all);
  expect(parts).toHaveLength(6);
  expect(parts.flatMap((p) => p.files.split(' ')).sort()).toEqual([...all].sort());
});
