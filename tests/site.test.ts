import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import config from '../vite.config.ts';

test('the site is built for the GitHub Pages address', () => {
  expect((config as { base?: string }).base).toBe('/Glass-Glory/');
});

test('the front page loads its files relative to the base path', () => {
  const html = readFileSync('index.html', 'utf8');
  expect(html).not.toMatch(/(src|href)="\/(?!\/)/);
});
