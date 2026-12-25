/** Finishes the offline copy after a build: lists every file of the site in `sw.js`, with its hash. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const WORKER = 'sw.js';

/** Every file below a folder with the hash of its contents, in a fixed order. */
export function listFiles(folder: string): Record<string, string> {
  const paths = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => relative(folder, join(f.parentPath, f.name)).split(sep).join('/'))
    .filter((p) => p !== WORKER)
    .sort();
  return Object.fromEntries(paths.map((p) => [p, createHash('sha256').update(readFileSync(join(folder, p))).digest('hex')]));
}

export function offlineCopy(): Plugin {
  let folder = '';
  return {
    name: 'offline-copy',
    apply: 'build',
    configResolved(c) {
      folder = join(c.root, c.build.outDir);
    },
    writeBundle() {
      const path = join(folder, WORKER);
      const code = readFileSync(path, 'utf8');
      if (code.split('__FILES__').length !== 2 || /^\s*(import|export)\b/m.test(code)) throw new Error('src/offline/sw.ts must stay one plain script that uses __FILES__ once');
      writeFileSync(path, code.replace('__FILES__', () => JSON.stringify(listFiles(folder))));
    },
  };
}
