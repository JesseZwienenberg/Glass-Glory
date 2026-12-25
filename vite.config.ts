import { existsSync, globSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// The site is served from https://jessezwienenberg.github.io/Glass-Glory/
const BASE = '/Glass-Glory/';

// Every page in styles/ is built as its own standalone page, next to the game.
const pages = ['index.html', ...globSync('styles/**/index.html')].filter((p) => existsSync(p));

export default defineConfig({
  base: BASE,
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: Object.fromEntries(
        pages.map((p) => [p.replace(/\/?index\.html$/, '').replaceAll('/', '-') || 'main', resolve(p)]),
      ),
    },
  },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
