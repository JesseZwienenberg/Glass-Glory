import { defineConfig } from 'vitest/config';

// The site is served from https://jessezwienenberg.github.io/Glass-Glory/
const BASE = '/Glass-Glory/';

export default defineConfig({
  base: BASE,
  build: { target: 'es2022' },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
