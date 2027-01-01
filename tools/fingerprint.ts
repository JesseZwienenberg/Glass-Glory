/** What a test file depends on, as one short code: while that stays the same, the test cannot end in another way than the last time. */
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

/** Changes how every test is run. */
const ALWAYS = ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', '.nvmrc'];

/** Read by a test that looks at files itself, so that nobody can tell which ones. */
const ANYTHING = ['src/**', 'public/**', 'tests/**', 'tools/**', 'index.html'];

const CODE = /\.tsx?$/;
/** `from './a.ts'`, `import './a.ts'`, `import('./a.ts')`; not `import type`, of which nothing is left when the test runs. */
const IMPORTS = /(?:^|[\s;}*])(?:import|export)(?!\s+type\s)(?:[\s\w$*{},]*?from)?\s*['"]([^'"\n]+)['"]|\bimport\(\s*['"]([^'"\n]+)['"]/g;
const ADDRESSES = /new URL\(\s*['"](\.[^'"\n]+)['"],\s*import\.meta\.url/g;
const GLOBS = /import\.meta\.glob(?:<[^(]*>)?\(\s*(\[[^\]]*\]|['"][^'"]*['"])/g;

const posix = (path: string): string => path.split(sep).join('/');

export class Fingerprints {
  private readonly hashes = new Map<string, string>();
  private readonly found = new Map<string, readonly string[] | null>();
  private readonly root: string;
  private anything: readonly string[] | undefined;

  constructor(root: string) {
    this.root = root;
  }

  private glob(patterns: readonly string[], from = '.'): string[] {
    return patterns
      .flatMap((p) => globSync(posix(join(from, p)), { cwd: this.root }))
      .filter((p) => statSync(join(this.root, p)).isFile())
      .map(posix);
  }

  /** The files that one file names, or nothing when that cannot be said. */
  private namedIn(file: string): readonly string[] | null {
    const before = this.found.get(file);
    if (before !== undefined) return before;
    const code = readFileSync(join(this.root, file), 'utf8');
    const folder = dirname(file);
    const named: string[] = [];
    let sure = true;
    for (const m of [...code.matchAll(IMPORTS), ...code.matchAll(ADDRESSES)]) {
      const name = (m[1] ?? m[2])!;
      // A package: `package-lock.json` says which one.
      if (!name.startsWith('.')) continue;
      const path = posix(join(folder, name.replace(/\?.*$/, '')));
      if (existsSync(join(this.root, path)) && statSync(join(this.root, path)).isFile()) named.push(path);
      else sure = false;
    }
    for (const m of code.matchAll(GLOBS)) named.push(...this.glob([...m[1]!.matchAll(/['"]([^'"]+)['"]/g)].map((g) => g[1]!), folder));
    const result = sure ? named : null;
    this.found.set(file, result);
    return result;
  }

  /** Everything that runs or is read when this test runs, itself included. */
  filesOf(test: string): string[] {
    const all = new Set<string>([test]);
    for (const file of all) {
      if (!CODE.test(file)) continue;
      const named = this.namedIn(file);
      const looksAround = file.endsWith('.test.ts') && /['"]node:(?:fs|child_process)/.test(readFileSync(join(this.root, file), 'utf8'));
      for (const f of named === null || looksAround ? (this.anything ??= this.glob(ANYTHING)) : named) all.add(f);
    }
    return [...all].sort();
  }

  private hashOf(file: string): string {
    let hash = this.hashes.get(file);
    if (hash === undefined) this.hashes.set(file, (hash = createHash('sha256').update(readFileSync(join(this.root, file))).digest('hex')));
    return hash;
  }

  /** With `own` only the files that it says yes to count, next to what changes every test. */
  of(test: string, own: (file: string) => boolean = () => true): string {
    const files = [...ALWAYS, ...this.filesOf(test).filter(own)];
    return createHash('sha256').update([test, ...files.map((f) => `${f} ${this.hashOf(f)}`)].join('\n')).digest('hex').slice(0, 20);
  }
}

export const testFiles = (root: string): string[] => globSync('tests/**/*.test.ts', { cwd: root }).map((p) => posix(relative('.', p))).sort();
