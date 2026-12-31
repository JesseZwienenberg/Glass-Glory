import { defineConfig } from 'vitest/config';
import { offlineCopy } from './tools/offline.ts';
import { Parts } from './tools/test-parts.ts';

// The site is served from https://jessezwienenberg.github.io/Glass-Glory/
const BASE = '/Glass-Glory/';

export default defineConfig({
  base: BASE,
  plugins: [offlineCopy()],
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/offline/sw.ts' },
      // The browser looks for the offline copy at a fixed address, next to the page.
      output: { entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
  worker: { format: 'es' },
  // The slowest tests take 50 seconds here, and more than twice that on a slow day at GitHub.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 180_000, hookTimeout: 180_000, sequence: { sequencer: Parts } },
});
